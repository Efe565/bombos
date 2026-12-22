import { z } from "zod";

/** Kutu kataloğu. Yapay zekâ yalnızca bu türlerden birini seçip parametrelerini doldurabilir. */
export const BOX_TYPES = ["note", "todo", "countdown", "link", "clock", "weather", "chart", "timer"] as const;
export const COLORS = ["paper", "yellow", "coral", "pink", "green", "blue", "ink"] as const;
export type BoxType = (typeof BOX_TYPES)[number];
export type Color = (typeof COLORS)[number];

export const COLS = 12;
export const MAX_H = 12;

/** Tür başına varsayılan boyut, en küçük boyut, renk ve arayüzdeki ad. */
export const CATALOG: Record<BoxType, { label: string; w: number; h: number; minW: number; minH: number; color: Color }> = {
  note: { label: "Not", w: 3, h: 3, minW: 2, minH: 2, color: "yellow" },
  todo: { label: "Yapılacaklar", w: 3, h: 4, minW: 2, minH: 3, color: "paper" },
  countdown: { label: "Geri sayım", w: 4, h: 3, minW: 2, minH: 2, color: "coral" },
  link: { label: "Bağlantılar", w: 3, h: 3, minW: 2, minH: 2, color: "pink" },
  clock: { label: "Saat", w: 3, h: 2, minW: 2, minH: 2, color: "ink" },
  weather: { label: "Hava durumu", w: 4, h: 3, minW: 2, minH: 2, color: "blue" },
  chart: { label: "Grafik", w: 5, h: 4, minW: 3, minH: 3, color: "paper" },
  timer: { label: "Zamanlayıcı", w: 3, h: 3, minW: 2, minH: 3, color: "green" },
};

export function isRealDateTime(value: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!m) return false;
  const [y, mo, d, h, mi] = m.slice(1).map(Number) as [number, number, number, number, number];
  const date = new Date(y, mo - 1, d, h, mi);
  return date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d && h < 24 && mi < 60;
}

function isHttpUrl(value: string): boolean {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("tr", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

const base = {
  title: z.string().trim().min(1).max(60),
  color: z.enum(COLORS),
  w: z.number().int().min(2).max(COLS),
  h: z.number().int().min(2).max(MAX_H),
};
const localDateTime = z.string().refine(isRealDateTime, "YYYY-AA-GGTSS:DD biçiminde gerçek bir tarih olmalı");

export const boxDefSchema = z.discriminatedUnion("type", [
  z.strictObject({ ...base, type: z.literal("note"), text: z.string().max(2000) }),
  z.strictObject({
    ...base,
    type: z.literal("todo"),
    items: z.array(z.strictObject({ text: z.string().trim().min(1).max(160), done: z.boolean() })).max(40),
  }),
  z.strictObject({
    ...base,
    type: z.literal("countdown"),
    target: localDateTime,
    start: localDateTime.optional(),
    showProgress: z.boolean(),
  }),
  z.strictObject({
    ...base,
    type: z.literal("link"),
    links: z
      .array(
        z.strictObject({
          label: z.string().trim().min(1).max(60),
          url: z.string().max(500).refine(isHttpUrl, "yalnızca http(s) bağlantısı olabilir"),
        }),
      )
      .min(1)
      .max(12),
  }),
  z.strictObject({
    ...base,
    type: z.literal("clock"),
    timezone: z.string().refine(isTimeZone, "geçerli bir saat dilimi olmalı"),
    showSeconds: z.boolean(),
  }),
  z.strictObject({
    ...base,
    type: z.literal("weather"),
    city: z.string().trim().min(2).max(60),
    days: z.number().int().min(1).max(5),
  }),
  z.strictObject({
    ...base,
    type: z.literal("chart"),
    chartKind: z.enum(["bar", "line"]),
    unit: z.string().trim().max(12),
    data: z.array(z.strictObject({ label: z.string().trim().min(1).max(24), value: z.number() })).min(2).max(24),
  }),
  z.strictObject({ ...base, type: z.literal("timer"), minutes: z.number().int().min(1).max(180) }),
]);
export type BoxDef = z.infer<typeof boxDefSchema>;
export type DefOf<T extends BoxType> = Extract<BoxDef, { type: T }>;

const rect = z.strictObject({
  x: z.number().int().min(0),
  y: z.number().int().min(0),
  w: z.number().int().min(1),
  h: z.number().int().min(1),
});
export type Rect = z.infer<typeof rect>;

/** Tuvalde saklanan kutu: yapay zekânın tanımı + bizim eklediğimiz konum ve durum. */
export const boxSchema = z.strictObject({
  id: z.string().min(1).max(20),
  createdAt: localDateTime,
  def: boxDefSchema,
  x: z.number().int().min(0).max(COLS - 1),
  y: z.number().int().min(0),
  /** Telefonda (4 sütun) elle taşındıysa oradaki yeri. */
  narrow: rect.optional(),
  /** Zamanlayıcının çalışma durumu. */
  run: z.strictObject({ endsAt: z.number().nullable(), left: z.number().min(0) }).optional(),
});
export type Box = z.infer<typeof boxSchema>;

/** Türün kendi alanları; ortak alanlar (type, title, color, w, h) hariç. */
const FIELDS: Record<BoxType, readonly string[]> = {
  note: ["text"],
  todo: ["items"],
  countdown: ["target", "start", "showProgress"],
  link: ["links"],
  clock: ["timezone", "showSeconds"],
  weather: ["city", "days"],
  chart: ["chartKind", "unit", "data"],
  timer: ["minutes"],
};
const FILL: Partial<Record<BoxType, Record<string, unknown>>> = {
  todo: { items: [] },
  countdown: { showProgress: false },
  clock: { showSeconds: false },
  weather: { days: 3 },
  chart: { chartKind: "bar", unit: "" },
};

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/**
 * Ham kutu tanımını kesin şemaya çevirir. Seçimlik alanlar varsayılanla dolar, boyut sınırlara çekilir;
 * zorunlu alan eksikse ya da değer bozuksa hata fırlatır. `previous` verilirse yalnızca gelen alanlar değişir.
 */
export function toBoxDef(raw: Record<string, unknown>, previous?: BoxDef): BoxDef {
  const type = (raw.type ?? previous?.type) as BoxType;
  if (!BOX_TYPES.includes(type)) throw new Error(`Katalogda olmayan kutu türü: ${String(type)}`);
  const cat = CATALOG[type];
  const keep = previous?.type === type ? previous : previous && { title: previous.title, color: previous.color };
  const merged: Record<string, unknown> = { title: cat.label, color: cat.color, w: cat.w, h: cat.h, ...FILL[type], ...keep, type };
  for (const key of ["title", "color", "w", "h", ...FIELDS[type]]) {
    if (raw[key] !== null && raw[key] !== undefined) merged[key] = raw[key];
  }
  if (typeof merged.w === "number") merged.w = clamp(Math.round(merged.w), cat.minW, COLS);
  if (typeof merged.h === "number") merged.h = clamp(Math.round(merged.h), cat.minH, MAX_H);
  return boxDefSchema.parse(merged);
}
