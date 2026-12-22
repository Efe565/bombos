import { useEffect, useRef, useState } from "react";

type Recognition = EventTarget & {
  lang: string;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
type Ctor = new () => Recognition;
const w = window as unknown as { SpeechRecognition?: Ctor; webkitSpeechRecognition?: Ctor };
const Speech = w.SpeechRecognition ?? w.webkitSpeechRecognition;

/** Tarayıcının kendi konuşma tanıması. Desteklemeyen tarayıcıda mikrofon düğmesi hiç görünmez. */
export function useSpeech(onText: (text: string) => void) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState("");
  const active = useRef<Recognition | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  function toggle() {
    if (active.current) return active.current.stop();
    if (!Speech) return;
    setError("");
    const rec = new Speech();
    rec.lang = "tr-TR";
    rec.onresult = (e) => {
      const heard = e.results[0]?.[0]?.transcript;
      if (heard) onText(heard);
    };
    rec.onerror = (e) => {
      if (e.error === "aborted") return;
      setError(
        e.error === "not-allowed" ? "Mikrofon izni verilmedi. Tarayıcının adres çubuğundan izin verebilirsin."
          : e.error === "no-speech" ? "Bir şey duyamadım. Yeniden dene."
          : "Ses tanıma çalışmadı. İsteğini yazarak da iletebilirsin.",
      );
    };
    rec.onend = () => {
      active.current = null;
      setListening(false);
    };
    active.current = rec;
    rec.start();
    setListening(true);
  }
  return { supported: Boolean(Speech), listening, error, toggle, clearError: () => setError("") };
}
