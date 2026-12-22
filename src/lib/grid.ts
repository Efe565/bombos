import { CATALOG, COLS, MAX_H, type Box, type Rect } from "./schema.ts";

/** Geniş ekranda 12, telefonda 4 sütun. Her görünümün yerleşimi ayrı hatırlanır. */
export type View = "wide" | "narrow";
export const VIEW_COLS: Record<View, number> = { wide: COLS, narrow: 4 };
export type Item = Rect & { i: string };

const byPosition = (a: Rect, b: Rect) => a.y - b.y || a.x - b.x;
export const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Üstten alta, soldan sağa ilk boş yer. Boş yer yoksa en alta iner. */
export function findFreeSpot(placed: readonly Rect[], w: number, h: number, cols: number): { x: number; y: number } {
  const bottom = placed.reduce((max, r) => Math.max(max, r.y + r.h), 0);
  for (let y = 0; y < bottom; y++) {
    for (let x = 0; x + w <= cols; x++) {
      if (!placed.some((r) => overlaps(r, { x, y, w, h }))) return { x, y };
    }
  }
  return { x: 0, y: bottom };
}

/**
 * Çakışmaları çözer: öncelikli kutu olduğu yerde kalır, üstüne gelen kutular yalnızca aşağı kayar.
 * Kutular kendiliğinden yukarı toplanmaz; kullanıcı nereye koyduysa orada durur.
 */
export function settle<T extends Item>(items: readonly T[], priorityId?: string | null): T[] {
  const order = [...items].sort((a, b) => Number(b.i === priorityId) - Number(a.i === priorityId) || byPosition(a, b));
  const placed: T[] = [];
  for (const item of order) {
    let y = item.y;
    for (let hit; (hit = placed.find((p) => overlaps(p, { ...item, y }))); ) y = hit.y + hit.h;
    placed.push({ ...item, y });
  }
  const result = new Map(placed.map((p) => [p.i, p]));
  return items.map((item) => result.get(item.i)!);
}

export function getLayout(boxes: readonly Box[], view: View): Item[] {
  if (view === "wide") return boxes.map((b) => ({ i: b.id, x: b.x, y: b.y, w: b.def.w, h: b.def.h }));
  const cols = VIEW_COLS.narrow;
  const placed: Item[] = settle(boxes.filter((b) => b.narrow).map((b) => ({ i: b.id, ...b.narrow! })));
  const rest = boxes.filter((b) => !b.narrow).sort((a, b) => byPosition({ ...a, w: 0, h: 0 }, { ...b, w: 0, h: 0 }));
  for (const b of rest) {
    const w = b.def.w <= 2 ? 2 : cols;
    placed.push({ i: b.id, w, h: b.def.h, ...findFreeSpot(placed, w, b.def.h, cols) });
  }
  return placed;
}

export function withLayout(boxes: readonly Box[], layout: readonly Item[], view: View): Box[] {
  const rects = new Map(layout.map((r) => [r.i, r]));
  return boxes.map((b) => {
    const r = rects.get(b.id);
    if (!r) return b;
    if (view === "narrow") return { ...b, narrow: { x: r.x, y: r.y, w: r.w, h: r.h } };
    return { ...b, x: r.x, y: r.y, def: { ...b.def, w: r.w, h: r.h } };
  });
}

/** Bir kutunun yerini/boyutunu sınırlar içinde değiştirir, çakışanları aşağı iter. */
export function place(boxes: readonly Box[], id: string, change: Partial<Rect>, view: View): Box[] {
  const cols = VIEW_COLS[view];
  const layout = getLayout(boxes, view);
  const box = boxes.find((b) => b.id === id);
  if (!box) return [...boxes];
  const { minW, minH } = CATALOG[box.def.type];
  const next = layout.map((item) => {
    if (item.i !== id) return item;
    const w = Math.min(cols, Math.max(Math.min(minW, cols), change.w ?? item.w));
    const h = Math.min(MAX_H, Math.max(minH, change.h ?? item.h));
    return { ...item, w, h, x: Math.min(cols - w, Math.max(0, change.x ?? item.x)), y: Math.max(0, change.y ?? item.y) };
  });
  return withLayout(boxes, settle(next, id), view);
}
