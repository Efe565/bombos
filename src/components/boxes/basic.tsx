import { useState, type FormEvent } from "react";
import { pad, splitDuration, toLocalIso } from "../../lib/time.ts";
import { useNow, type BoxProps } from "./shared.ts";

export function Note({ def, readOnly, onDef }: BoxProps<"note">) {
  return (
    <textarea
      className="note"
      aria-label={`${def.title} metni`}
      placeholder="Buraya yaz"
      value={def.text}
      readOnly={readOnly}
      maxLength={2000}
      onChange={(e) => onDef({ ...def, text: e.target.value })}
    />
  );
}

export function Todo({ def, readOnly, onDef }: BoxProps<"todo">) {
  const [draft, setDraft] = useState("");
  const add = (event: FormEvent) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || def.items.length >= 40) return;
    onDef({ ...def, items: [...def.items, { text, done: false }] });
    setDraft("");
  };
  return (
    <div className="todo">
      <ul>
        {def.items.map((item, i) => (
          <li key={i}>
            <label>
              <input
                type="checkbox"
                checked={item.done}
                disabled={readOnly}
                onChange={() => onDef({ ...def, items: def.items.map((it, j) => (j === i ? { ...it, done: !it.done } : it)) })}
              />
              <span>{item.text}</span>
            </label>
            {!readOnly && (
              <button aria-label={`${item.text} maddesini sil`} onClick={() => onDef({ ...def, items: def.items.filter((_, j) => j !== i) })}>×</button>
            )}
          </li>
        ))}
      </ul>
      {!readOnly && (
        <form onSubmit={add}>
          <input aria-label={`${def.title} listesine madde ekle`} placeholder="Madde ekle" maxLength={160} value={draft} onChange={(e) => setDraft(e.target.value)} />
        </form>
      )}
      {readOnly && !def.items.length && <p className="muted">Henüz madde yok.</p>}
    </div>
  );
}

export function Countdown({ box, def }: BoxProps<"countdown">) {
  const now = useNow();
  const target = new Date(def.target).getTime();
  const start = new Date(def.start ?? box.createdAt).getTime();
  const left = target - now;
  const t = splitDuration(left);
  const date = new Intl.DateTimeFormat("tr", { day: "numeric", month: "long", year: "numeric", weekday: "long" }).format(target);
  const clock = toLocalIso(new Date(target)).slice(11);
  const progress = target > start ? Math.min(1, Math.max(0, (now - start) / (target - start))) : 1;
  const percent = Math.floor(progress * 100);
  return (
    <div className="countdown">
      {left <= 0 ? (
        <p className="figure">Vakit geldi</p>
      ) : (
        <p className="figure">
          {t.days > 0 && <>{t.days}<small>gün</small></>}
          <span className={t.days > 0 ? "rest" : ""}>{pad(t.hours)}:{pad(t.minutes)}:{pad(t.seconds)}</span>
        </p>
      )}
      {def.showProgress && (
        <div className="progress" role="progressbar" aria-label="Geçen süre" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
          <div style={{ width: `${progress * 100}%` }} />
          <span>%{percent}</span>
        </div>
      )}
      <p className="sub">{date}{clock !== "00:00" && `, ${clock}`}</p>
    </div>
  );
}

export function Link({ def }: BoxProps<"link">) {
  return (
    <ul className="links">
      {def.links.map((link, i) => (
        <li key={i}>
          <a href={link.url} target="_blank" rel="noopener noreferrer">
            <span>{link.label}</span>
            <small>{new URL(link.url).hostname.replace(/^www\./, "")}</small>
          </a>
        </li>
      ))}
    </ul>
  );
}

export function Clock({ def }: BoxProps<"clock">) {
  const now = useNow();
  const time = new Intl.DateTimeFormat("tr", {
    timeZone: def.timezone, hour: "2-digit", minute: "2-digit", ...(def.showSeconds ? { second: "2-digit" } : {}),
  }).format(now);
  const date = new Intl.DateTimeFormat("tr", { timeZone: def.timezone, weekday: "long", day: "numeric", month: "long" }).format(now);
  return (
    <div className="clock">
      <p className="figure">{time}</p>
      <p className="sub">{date}</p>
    </div>
  );
}

export function Timer({ box, def, readOnly, onRun }: BoxProps<"timer">) {
  const total = def.minutes * 60_000;
  const run = box.run ?? { endsAt: null, left: total };
  const now = useNow(run.endsAt !== null);
  const left = Math.min(total, run.endsAt === null ? run.left : Math.max(0, run.endsAt - now));
  const running = run.endsAt !== null && left > 0;
  const s = Math.ceil(left / 1000);
  return (
    <div className="timer">
      <p className="figure" role="timer">{left === 0 ? "Bitti" : `${pad(Math.floor(s / 60))}:${pad(s % 60)}`}</p>
      <div className="progress" aria-hidden="true"><div style={{ width: `${(1 - left / total) * 100}%` }} /></div>
      <div className="row">
        {left > 0 && (
          <button className="btn" disabled={readOnly} onClick={() => onRun(running ? { endsAt: null, left } : { endsAt: Date.now() + left, left })}>
            {running ? "Durdur" : left < total ? "Sürdür" : "Başlat"}
          </button>
        )}
        {left < total && <button className="btn" disabled={readOnly} onClick={() => onRun(undefined)}>Sıfırla</button>}
      </div>
    </div>
  );
}
