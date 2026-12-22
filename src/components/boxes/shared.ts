import { useEffect, useRef, useState } from "react";
import type { Box, BoxDef, BoxType, DefOf } from "../../lib/schema.ts";

export type BoxProps<T extends BoxType = BoxType> = {
  box: Box;
  def: DefOf<T>;
  /** Önizlemede içerik değiştirilemez. */
  readOnly: boolean;
  onDef: (def: BoxDef) => void;
  onRun: (run: Box["run"]) => void;
};

/** Saniyede bir yenilenen "şimdi". Saniye başına hizalanır ki saatler birlikte atsın. */
export function useNow(active = true): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    let id: ReturnType<typeof setTimeout>;
    const tick = () => {
      setNow(Date.now());
      id = setTimeout(tick, 1000 - (Date.now() % 1000));
    };
    tick();
    return () => clearTimeout(id);
  }, [active]);
  return now;
}

export function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setSize({ width: el.clientWidth, height: el.clientHeight }));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return { ref, ...size };
}
