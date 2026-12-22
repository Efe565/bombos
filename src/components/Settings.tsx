import { useEffect, useRef, useState, type FormEvent } from "react";
import { EngineError } from "../engine/decision.ts";
import { checkKey, MODEL } from "../engine/gemini.ts";

type Props = { apiKey: string; onSave: (key: string) => void; onClose: () => void };

export function Settings({ apiKey, onSave, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const [status, setStatus] = useState<{ busy: boolean; error: string }>({ busy: false, error: "" });
  useEffect(() => ref.current?.showModal(), []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const key = String(new FormData(event.currentTarget).get("gemini") ?? "").trim();
    setStatus({ busy: true, error: "" });
    try {
      await checkKey(key);
      onSave(key);
      onClose();
    } catch (error) {
      setStatus({ busy: false, error: error instanceof EngineError ? error.message : "Anahtar denenemedi." });
    }
  }

  return (
    <dialog ref={ref} className="settings" onClose={onClose} aria-labelledby="settings-title">
      <h2 id="settings-title">Gemini anahtarı</h2>
      {apiKey ? (
        <>
          <p>Anahtarın kayıtlı. İsteklerini <code>{MODEL}</code> yorumluyor.</p>
          <div className="row">
            <button className="btn" onClick={() => { onSave(""); onClose(); }}>Anahtarı sil</button>
            <button className="btn primary" onClick={onClose}>Kapat</button>
          </div>
        </>
      ) : (
        <form onSubmit={submit}>
          <p>
            Anahtar yokken istekleri basit kurallar karşılar. Yapay zekâyı açmak için{" "}
            <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">Google AI Studio</a>’dan
            ücretsiz bir anahtar al ve buraya yapıştır.
          </p>
          <label>
            API anahtarı
            <input name="gemini" type="password" autoComplete="off" spellCheck={false} required />
          </label>
          {status.error && <p className="form-error" role="alert">{status.error}</p>}
          <p className="small">
            Anahtar yalnızca bu tarayıcıda saklanır ve yalnızca Google’a gönderilir. Her istekte yazdığın metinle birlikte
            tuvalindeki kutuların içeriği de Google’a gider.
          </p>
          <div className="row">
            <button type="button" className="btn" onClick={onClose}>Kapat</button>
            <button className="btn primary" disabled={status.busy}>{status.busy ? "Deneniyor…" : "Dene ve kaydet"}</button>
          </div>
        </form>
      )}
    </dialog>
  );
}
