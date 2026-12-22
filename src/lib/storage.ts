import { boxSchema, type Box } from "./schema.ts";

const canvasKey = (user: string) => `bombos:canvas:${user}`;
const apiKeyKey = (user: string) => `bombos:gemini-key:${user}`;

export const read = (key: string): string | null => {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
};
/** Kota dolduğunda ya da depolama kapalıyken false döner; çağıran kullanıcıya söyler. */
export const write = (key: string, value: string | null): boolean => {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
};

/** Bozuk kutular atlanır, sağlamlar yüklenir. Bozuk kayıt silinmez, `:bozuk` anahtarına yedeklenir. */
export function loadCanvas(user: string): { boxes: Box[]; dropped: number } {
  const raw = read(canvasKey(user));
  if (!raw) return { boxes: [], dropped: 0 };
  let list: unknown;
  try {
    list = (JSON.parse(raw) as { boxes?: unknown } | null)?.boxes;
  } catch {
    list = null;
  }
  const entries = Array.isArray(list) ? list : [null];
  const boxes = entries.flatMap((entry) => {
    const parsed = boxSchema.safeParse(entry);
    return parsed.success ? [parsed.data] : [];
  });
  const dropped = entries.length - boxes.length;
  if (dropped) write(`${canvasKey(user)}:bozuk`, raw);
  return { boxes, dropped };
}

export const saveCanvas = (user: string, boxes: readonly Box[]) => write(canvasKey(user), JSON.stringify({ v: 1, boxes }));
export const isCanvasKey = (user: string, key: string | null) => key === canvasKey(user);

export const loadApiKey = (user: string) => read(apiKeyKey(user)) ?? "";
export const saveApiKey = (user: string, key: string) => write(apiKeyKey(user), key || null);
