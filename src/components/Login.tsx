import { useState, type FormEvent } from "react";
import { login, register } from "../lib/auth.ts";

export function Login({ onLogin }: { onLogin: (user: string) => void }) {
  const [mode, setMode] = useState<"login" | "register">("register");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const isNew = mode === "register";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const name = String(form.get("username") ?? "");
    const password = String(form.get("password") ?? "");
    setBusy(true);
    setError("");
    try {
      const result = await (isNew ? register : login)(name, password);
      if (result.ok) return onLogin(result.user);
      setError(result.message);
    } catch {
      setError("Bu tarayıcı güvenli parola işlemini desteklemiyor. Sayfayı https üzerinden aç.");
    }
    setBusy(false);
  }

  return (
    <main className="login">
      <div className="login-intro">
        <h1 className="wordmark">Bomboş</h1>
        <p>Boş bir tuval. Ne istediğini yaz, kutusunu yapsın. Beğenirsen sakla.</p>
      </div>
      <form className="login-box" onSubmit={submit}>
        <span className="pin" aria-hidden="true" />
        <h2>{isNew ? "Hesap aç" : "Giriş yap"}</h2>
        <label>
          Kullanıcı adı
          <input name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required maxLength={20} />
        </label>
        <label>
          Parola
          <input name="password" type="password" autoComplete={isNew ? "new-password" : "current-password"} required />
        </label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="btn primary" disabled={busy}>{isNew ? "Hesap aç" : "Giriş yap"}</button>
        <button type="button" className="btn quiet" onClick={() => { setMode(isNew ? "login" : "register"); setError(""); }}>
          {isNew ? "Hesabım var, giriş yap" : "Hesabım yok, hesap aç"}
        </button>
        <p className="small">Hesabın ve kutuların yalnızca bu tarayıcıda durur. Başka yerde kullandığın bir parolayı yazma.</p>
      </form>
    </main>
  );
}
