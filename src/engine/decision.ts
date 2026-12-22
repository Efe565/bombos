import { z } from "zod";
import { getLayout, place, settle, findFreeSpot, withLayout, VIEW_COLS, type View } from "../lib/grid.ts";
import { BOX_TYPES, COLORS, COLS, toBoxDef, type Box, type BoxDef } from "../lib/schema.ts";
import { toLocalIso } from "../lib/time.ts";

/** Motorun (Gemini ya da kural motoru) bir karar vermek için gördüğü her şey. */
export type Context = {
  now: Date;
  timezone: string;
  boxes: readonly Box[];
  view: View;
  /** Kullanıcı bir kutuyu seçtiyse ya da önizleme açıksa o kutu. */
  focusId: string | null;
  /** Önceki turda soru sorulduysa: asıl istek ve sorulan soru. */
  pending: { request: string; question: string } | null;
};

export type Decision =
  | { action: "create"; box: BoxDef; message: string }
  | { action: "update"; id: string; box: BoxDef; message: string }
  | { action: "move"; id: string; x: number; y: number; message: string }
  | { action: "resize"; id: string; w: number; h: number; message: string }
  | { action: "delete"; id: string; message: string }
  | { action: "ask"; message: string }
  | { action: "reject"; message: string };

export const ACTIONS = ["create", "update", "move", "resize", "delete", "ask", "reject"] as const;

export type ErrorCode = "offline" | "timeout" | "bad-key" | "quota" | "server" | "blocked" | "bad-output" | "cancelled";
const MESSAGES: Record<ErrorCode, string> = {
  offline: "Gemini'ye ulaşılamadı. İnternet bağlantını kontrol edip yeniden dene.",
  timeout: "Yanıt çok uzun sürdü, beklemeyi bıraktım. Yeniden dene.",
  "bad-key": "Gemini anahtarı kabul edilmedi. Ayarlar'dan anahtarını kontrol et.",
  quota: "Gemini kotan doldu. Bir dakika bekleyip yeniden dene; günlük kota dolduysa yarın açılır.",
  server: "Gemini şu an yanıt veremiyor. Birazdan yeniden dene.",
  blocked: "Gemini bu isteği yanıtlamadı. Başka türlü anlatmayı dene.",
  "bad-output": "Gelen yanıt geçerli bir kutu tanımı değildi, tuvale eklemedim. Yeniden dene ya da isteğini biraz daha açık yaz.",
  cancelled: "Vazgeçildi.",
};
export class EngineError extends Error {
  readonly code: ErrorCode;
  readonly detail: string;
  constructor(code: ErrorCode, detail = "") {
    super(MESSAGES[code]);
    this.code = code;
    this.detail = detail;
  }
}

const nullable = (type: string, extra: object = {}) => ({ type: [type, "null"], ...extra });
const list = (properties: Record<string, object>) =>
  nullable("array", { items: { type: "object", properties, required: Object.keys(properties), additionalProperties: false } });

/**
 * Gemini'ye verilen JSON şeması. Bilerek düz tutuldu: tür başına `anyOf` yerine tek nesne, kullanılmayan alanlar null.
 * Asıl denetim burada değil, `parseDecision` içindeki kesin şemada yapılır.
 */
export const DECISION_JSON_SCHEMA = {
  type: "object",
  properties: {
    action: { type: "string", enum: [...ACTIONS] },
    message: { type: "string", description: "Kullanıcıya tek kısa Türkçe cümle." },
    targetId: nullable("string", { description: "update, move, resize ve delete için var olan kutunun id'si." }),
    x: nullable("integer", { description: "move için yeni sütun." }),
    y: nullable("integer", { description: "move için yeni satır." }),
    w: nullable("integer", { description: "resize için yeni genişlik." }),
    h: nullable("integer", { description: "resize için yeni yükseklik." }),
    box: nullable("object", {
      description: "create ve update için kutu tanımı. Türün kullanmadığı alanlar null.",
      properties: {
        type: { type: "string", enum: [...BOX_TYPES] },
        title: { type: "string" },
        color: { type: ["string", "null"], enum: [...COLORS, null] },
        w: nullable("integer"),
        h: nullable("integer"),
        text: nullable("string", { description: "note" }),
        items: list({ text: { type: "string" }, done: { type: "boolean" } }),
        target: nullable("string", { description: "countdown: YYYY-AA-GGTSS:DD, yerel saat" }),
        start: nullable("string", { description: "countdown ilerleme çubuğunun başlangıcı: YYYY-AA-GGTSS:DD" }),
        showProgress: nullable("boolean", { description: "countdown" }),
        links: list({ label: { type: "string" }, url: { type: "string" } }),
        timezone: nullable("string", { description: "clock: IANA adı, örn. Europe/Istanbul" }),
        showSeconds: nullable("boolean", { description: "clock" }),
        city: nullable("string", { description: "weather" }),
        days: nullable("integer", { description: "weather: 1-5" }),
        chartKind: { type: ["string", "null"], enum: ["bar", "line", null] },
        unit: nullable("string", { description: "chart: değerlerin birimi" }),
        data: list({ label: { type: "string" }, value: { type: "number" } }),
        minutes: nullable("integer", { description: "timer: 1-180" }),
      },
      required: ["type", "title"],
      additionalProperties: false,
    }),
  },
  required: ["action", "message"],
  additionalProperties: false,
} as const;

const rawDecision = z.object({
  action: z.enum(ACTIONS),
  message: z.string().trim().max(400).default(""),
  targetId: z.string().nullish(),
  x: z.number().int().nullish(),
  y: z.number().int().nullish(),
  w: z.number().int().nullish(),
  h: z.number().int().nullish(),
  box: z.record(z.string(), z.unknown()).nullish(),
});

/** Ham çıktıyı denetler. Şemaya uymayan hiçbir şey buradan geçip tuvale ulaşamaz. */
export function parseDecision(raw: unknown, ctx: Context): Decision {
  try {
    const d = rawDecision.parse(raw);
    const { action, message } = d;
    if (action === "ask" || action === "reject") return { action, message: message || "Bunu anlayamadım, başka türlü yazar mısın?" };
    if (action === "create") return { action, message, box: toBoxDef(d.box ?? {}) };
    const target = ctx.boxes.find((b) => b.id === d.targetId);
    if (!target) throw new Error(`Bilinmeyen kutu: ${String(d.targetId)}`);
    const { id } = target;
    if (action === "delete") return { action, id, message };
    if (action === "update") return { action, id, message, box: toBoxDef(d.box ?? {}, target.def) };
    const now = getLayout(ctx.boxes, ctx.view).find((r) => r.i === id)!;
    if (action === "move") {
      if (d.x == null && d.y == null) throw new Error("move için konum yok");
      return { action, id, message, x: d.x ?? now.x, y: d.y ?? now.y };
    }
    if (d.w == null && d.h == null) throw new Error("resize için boyut yok");
    return { action, id, message, w: d.w ?? now.w, h: d.h ?? now.h };
  } catch (error) {
    if (error instanceof EngineError) throw error;
    throw new EngineError("bad-output", error instanceof Error ? error.message : String(error));
  }
}

export type Change = Exclude<Decision, { action: "ask" | "reject" }>;

function nextId(boxes: readonly Box[]): string {
  return `k${boxes.reduce((max, b) => Math.max(max, Number(/^k(\d+)$/.exec(b.id)?.[1] ?? 0)), 0) + 1}`;
}

/** Kararı kutulara uygular. Önizleme de kayıt da aynı işlevden geçer: gördüğün neyse saklanan odur. */
export function applyChange(boxes: readonly Box[], change: Change, view: View, now: Date): { boxes: Box[]; focusId: string } {
  if (change.action === "create") {
    const id = nextId(boxes);
    const spot = findFreeSpot(getLayout(boxes, "wide"), change.box.w, change.box.h, COLS);
    return { boxes: [...boxes, { id, createdAt: toLocalIso(now), def: change.box, ...spot }], focusId: id };
  }
  const focusId = change.id;
  if (change.action === "delete") return { boxes: [...boxes], focusId };
  if (change.action === "move") return { boxes: place(boxes, focusId, { x: change.x, y: change.y }, view), focusId };
  if (change.action === "resize") return { boxes: place(boxes, focusId, { w: change.w, h: change.h }, view), focusId };

  const updated = boxes.map((b): Box => {
    if (b.id !== focusId) return b;
    const { run, ...rest } = b;
    const sameTimer = b.def.type === "timer" && change.box.type === "timer" && b.def.minutes === change.box.minutes;
    return { ...rest, ...(run && sameTimer ? { run } : {}), def: change.box, x: Math.min(b.x, COLS - change.box.w) };
  });
  return { boxes: withLayout(updated, settle(getLayout(updated, "wide"), focusId), "wide"), focusId };
}

export const viewCols = (view: View) => VIEW_COLS[view];
