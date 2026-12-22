import type { ComponentType, KeyboardEvent } from "react";
import { CATALOG, type Box, type BoxDef, type BoxType } from "../lib/schema.ts";
import { Clock, Countdown, Link, Note, Timer, Todo } from "./boxes/basic.tsx";
import { Chart } from "./boxes/Chart.tsx";
import type { BoxProps } from "./boxes/shared.ts";
import { Weather } from "./boxes/Weather.tsx";
import { ErrorBoundary } from "./ErrorBoundary.tsx";

/** Katalogdaki her türü çizen hazır bileşen. Yapay zekâ buraya kod ekleyemez, yalnızca parametre verir. */
const COMPONENTS: { [T in BoxType]: ComponentType<BoxProps<T>> } = {
  note: Note, todo: Todo, countdown: Countdown, link: Link, clock: Clock, weather: Weather, chart: Chart, timer: Timer,
};

export type BoxState = "pinned" | "just-pinned" | "preview" | "leaving";
type Props = {
  box: Box;
  state: BoxState;
  selected: boolean;
  onDef: (def: BoxDef) => void;
  onRun: (run: Box["run"]) => void;
  onEdit: () => void;
  onDelete: () => void;
  onNudge: (dx: number, dy: number, dw: number, dh: number) => void;
};

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

export function BoxFrame({ box, state, selected, onDef, onRun, onEdit, onDelete, onNudge }: Props) {
  const { def } = box;
  const Body = COMPONENTS[def.type] as ComponentType<BoxProps>;
  const isDraft = state === "preview" || state === "leaving";
  const onKeyDown = (event: KeyboardEvent) => {
    const arrow = ARROWS[event.key];
    if (!arrow) return;
    event.preventDefault();
    if (event.shiftKey) onNudge(0, 0, ...arrow);
    else onNudge(...arrow, 0, 0);
  };
  return (
    <article className="box" data-type={def.type} data-color={def.color} data-state={state} data-selected={selected} aria-label={`${CATALOG[def.type].label}: ${def.title}`}>
      {isDraft ? (
        <span className="tag">{state === "leaving" ? "silinecek" : "önizleme"}</span>
      ) : (
        <button className="pin" onKeyDown={onKeyDown} aria-label={`${def.title} kutusunu taşı. Ok tuşları taşır, Shift ile ok tuşları boyutlandırır.`} />
      )}
      <header className="box-head">
        <h2>{def.title}</h2>
        {!isDraft && (
          <div className="tools">
            <button className="icon" onClick={onEdit} aria-label={`${def.title} kutusunu değiştir`} title="Değiştir">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 19 1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L9 18l-4 1Z" /></svg>
            </button>
            <button className="icon" onClick={onDelete} aria-label={`${def.title} kutusunu sil`} title="Sil">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
            </button>
          </div>
        )}
      </header>
      <div className="body">
        <ErrorBoundary fallback={(retry) => <p>Bu kutu çizilemedi. <button className="btn" onClick={retry}>Yeniden dene</button></p>}>
          <Body box={box} def={def} readOnly={isDraft} onDef={onDef} onRun={onRun} />
        </ErrorBoundary>
      </div>
    </article>
  );
}
