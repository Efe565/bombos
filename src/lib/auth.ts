import { read, write } from "./storage.ts";

/**
 * Yerel oturum: hesaplar bu tarayıcıda durur, sunucu yoktur. Parola düz metin saklanmaz (PBKDF2 özeti).
 * Aynı bilgisayardaki kullanıcıların tuvallerini ayırır; tarayıcıya erişimi olan birine karşı koruma değildir.
 */
const USERS = "bombos:users";
const SESSION = "bombos:session";
const ITERATIONS = 210_000;
type Account = { salt: string; hash: string };

const hex = (bytes: Uint8Array) => [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");
const unhex = (s: string) => new Uint8Array((s.match(/../g) ?? []).map((h) => parseInt(h, 16)));

async function derive(password: string, salt: Uint8Array<ArrayBuffer>): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: ITERATIONS }, key, 256);
  return hex(new Uint8Array(bits));
}

function accounts(): Map<string, Account> {
  try {
    return new Map(Object.entries(JSON.parse(read(USERS) ?? "{}") as Record<string, Account>));
  } catch {
    return new Map();
  }
}

export const normalizeName = (name: string) => name.trim().toLocaleLowerCase("tr");
export type AuthResult = { ok: true; user: string } | { ok: false; message: string };

export async function register(name: string, password: string): Promise<AuthResult> {
  const user = normalizeName(name);
  if (!/^[\p{L}\p{N}_.-]{3,20}$/u.test(user))
    return { ok: false, message: "Kullanıcı adı 3–20 karakter olmalı; harf, rakam, nokta, tire ve alt çizgi kullanabilirsin." };
  if (password.length < 6) return { ok: false, message: "Parola en az 6 karakter olmalı." };
  const all = accounts();
  if (all.has(user)) return { ok: false, message: "Bu kullanıcı adı bu tarayıcıda zaten var. Giriş yapmayı dene." };
  const salt = crypto.getRandomValues(new Uint8Array(16));
  all.set(user, { salt: hex(salt), hash: await derive(password, salt) });
  if (!write(USERS, JSON.stringify(Object.fromEntries(all))) || !write(SESSION, user))
    return { ok: false, message: "Tarayıcı kayda izin vermedi. Gizli pencerede olabilir ya da depolama dolu olabilir." };
  return { ok: true, user };
}

export async function login(name: string, password: string): Promise<AuthResult> {
  const user = normalizeName(name);
  const account = accounts().get(user);
  if (!account || (await derive(password, unhex(account.salt))) !== account.hash)
    return { ok: false, message: "Kullanıcı adı ya da parola yanlış. Hesaplar yalnızca açıldıkları tarayıcıda çalışır." };
  write(SESSION, user);
  return { ok: true, user };
}

export function currentUser(): string | null {
  const user = read(SESSION);
  return user && accounts().has(user) ? user : null;
}
export const logout = () => write(SESSION, null);
