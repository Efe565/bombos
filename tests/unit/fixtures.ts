import type { Context } from "../../src/engine/decision.ts";
import { toBoxDef, type Box } from "../../src/lib/schema.ts";

export const NOW = new Date(2026, 11, 22, 10, 0);

export const box = (id: string, raw: Record<string, unknown>, x = 0, y = 0): Box => ({
  id, createdAt: "2026-12-20T10:00", def: toBoxDef(raw), x, y,
});
export const countdown = (id = "k1", x = 0, y = 0) => box(id, { type: "countdown", title: "Final sınavı", target: "2027-01-15T09:00" }, x, y);
export const todo = (id = "k2", x = 4, y = 0) => box(id, { type: "todo", title: "Bugün yapılacaklar", items: [{ text: "Rapor", done: true }] }, x, y);

export const ctx = (over: Partial<Context> = {}): Context => ({
  now: NOW, timezone: "Europe/Istanbul", boxes: [], view: "wide", focusId: null, pending: null, ...over,
});
