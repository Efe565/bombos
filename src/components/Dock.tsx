import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useSpeech } from "../lib/useSpeech.ts";

export type Notice = {
  tone: "info" | "error" | "ask";
  text: string;
  /** "Saklayayım mı?" gibi onay sorusu; `actions` bunun yanıtlarıdır. */
  question?: string;
  actions?: { label: string; run: () => void; primary?: boolean }[];
};

type Props = {
  notice: Notice | null;
  busy: boolean;
  hasKey: boolean;
  target: { title: string; clear: () => void } | null;
  examples: string[] | null;
  /** true dönerse metin kutusu temizlenir. Hata olursa yazılan kaybolmaz. */
  onSubmit: (text: string) => Promise<boolean>;
  onCancel: () => void;
  onOpenSettings: () => void;
};

export function Dock({ notice, busy, hasKey, target, examples, onSubmit, onCancel, onOpenSettings }: Props) {
  const [text, setText] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  const speech = useSpeech((heard) => {
    setText(heard);
    void send(heard);
  });

  useEffect(() => {
    if (target) input.current?.focus();
  }, [target?.title]);

  async function send(value: string) {
    if (!value.trim() || busy) return;
    if (await onSubmit(value.trim())) setText("");
    input.current?.focus();
  }
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void send(text);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void send(text);
    }
    if (event.key === "Escape") target?.clear();
  };

  const line = speech.error ? { tone: "error" as const, text: speech.error } : busy ? { tone: "info" as const, text: "Düşünüyorum…" } : notice;
  return (
    <section className="dock" aria-label="İstek">
      {examples && !line && (
        <ul className="examples">
          {examples.map((example) => (
            <li key={example}>
              <button onClick={() => { setText(example); input.current?.focus(); }}>{example}</button>
            </li>
          ))}
        </ul>
      )}
      <div className="panel">
        <div className="notice" role="status" data-tone={line?.tone}>
          {line && <p>{line.text} {!busy && !speech.error && notice?.question && <strong>{notice.question}</strong>}</p>}
          {!busy && !speech.error && notice?.actions && (
            <div className="row">
              {notice.actions.map((a) => (
                <button key={a.label} className={a.primary ? "btn primary" : "btn"} onClick={a.run}>{a.label}</button>
              ))}
            </div>
          )}
          {busy && <button className="btn" onClick={onCancel}>Vazgeç</button>}
        </div>
        <form onSubmit={submit}>
          {target && (
            <button type="button" className="target" onClick={target.clear} aria-label={`${target.title} seçimini kaldır`}>
              {target.title} <span aria-hidden="true">×</span>
            </button>
          )}
          <textarea
            ref={input}
            rows={1}
            maxLength={1000}
            aria-label="Ne istiyorsun?"
            placeholder={speech.listening ? "Dinliyorum…" : target ? "Bu kutuda ne değişsin?" : "Ne koyalım?"}
            value={text}
            onChange={(e) => { setText(e.target.value); speech.clearError(); }}
            onKeyDown={onKeyDown}
          />
          {speech.supported && (
            <button type="button" className="icon" aria-label={speech.listening ? "Dinlemeyi durdur" : "Sesle söyle"} aria-pressed={speech.listening} onClick={speech.toggle}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" /></svg>
            </button>
          )}
          <button className="send" aria-label="Gönder" disabled={busy || !text.trim()}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" /></svg>
          </button>
        </form>
      </div>
      {!hasKey && (
        <button className="mode" onClick={onOpenSettings}>Yapay zekâ kapalı. <u>Gemini anahtarı ekle</u></button>
      )}
    </section>
  );
}
