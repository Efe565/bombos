import { getLayout } from "../lib/grid.ts";
import { CATALOG, COLORS, type Box, type BoxType, type Color } from "../lib/schema.ts";
import { toLocalIso } from "../lib/time.ts";
import { parseDecision, viewCols, type Context, type Decision } from "./decision.ts";

/**
 * Anahtarsız mod: yapay zekâ değildir, sabit kurallarla çalışır. Sitenin anahtar girilmeden de denenebilmesi
 * ve testlerin ağa çıkmadan koşması için vardır. Çıktısı Gemini'ninkiyle aynı `parseDecision` denetiminden geçer.
 */
const lower = (s: string) => s.toLocaleLowerCase("tr");
const capitalize = (s: string) => s.charAt(0).toLocaleUpperCase("tr") + s.slice(1);
const words = (s: string) => lower(s).match(/[\p{L}\p{N}]+/gu) ?? [];
/** Türkçe harfler \b ile çalışmadığı için kelime başı elle aranır. */
const has = (s: string, ...stems: string[]) => stems.some((stem) => new RegExp(`(?<![\\p{L}\\p{N}])${stem}`, "u").test(s));
const word = (s: string, ...list: string[]) => list.some((w) => new RegExp(`(?<![\\p{L}\\p{N}])${w}(?![\\p{L}\\p{N}])`, "u").test(s));

/** "Not al: süt" → komut ve içerik. 14:30 gibi saatlerdeki iki nokta ayırıcı sayılmaz. */
function splitColon(text: string): { head: string; body: string } {
  const m = /(?<!\d)[:：]\s*(\S.*)$|(?<=\d)[:：](?!\d)\s*(\S.*)$/su.exec(text);
  return m ? { head: text.slice(0, m.index), body: (m[1] ?? m[2] ?? "").trim() } : { head: text, body: "" };
}
const afterColon = (text: string) => splitColon(text).body;

const MONTHS = ["ocak", "şubat", "mart", "nisan", "mayıs", "haziran", "temmuz", "ağustos", "eylül", "ekim", "kasım", "aralık"];
const NUMBERS: Record<string, number> = { bir: 1, iki: 2, üç: 3, dört: 4, beş: 5, altı: 6, yedi: 7, sekiz: 8, dokuz: 9, on: 10 };
const num = (s: string) => NUMBERS[s] ?? Number(s);
const NUM = `(\\d+|${Object.keys(NUMBERS).join("|")})`;

const COLOR_WORDS: [Color, string[]][] = [
  ["yellow", ["sarı"]],
  ["coral", ["turuncu", "kırmızı", "mercan"]],
  ["pink", ["pembe"]],
  ["green", ["yeşil"]],
  ["blue", ["mavi"]],
  ["ink", ["siyah", "lacivert", "koyu"]],
  ["paper", ["beyaz"]],
];
const findColor = (s: string) => COLOR_WORDS.find(([, stems]) => has(s, ...stems))?.[0] ?? null;

const CITIES: Record<string, string> = {
  istanbul: "Europe/Istanbul", ankara: "Europe/Istanbul", izmir: "Europe/Istanbul", türkiye: "Europe/Istanbul",
  londra: "Europe/London", paris: "Europe/Paris", berlin: "Europe/Berlin", amsterdam: "Europe/Amsterdam", roma: "Europe/Rome",
  madrid: "Europe/Madrid", moskova: "Europe/Moscow", bakü: "Asia/Baku", dubai: "Asia/Dubai", tokyo: "Asia/Tokyo",
  seul: "Asia/Seoul", pekin: "Asia/Shanghai", sidney: "Australia/Sydney", "new york": "America/New_York", "los angeles": "America/Los_Angeles",
};
const SITES: Record<string, string> = {
  github: "https://github.com", youtube: "https://www.youtube.com", google: "https://www.google.com", gmail: "https://mail.google.com",
  spotify: "https://open.spotify.com", netflix: "https://www.netflix.com", wikipedia: "https://tr.wikipedia.org", linkedin: "https://www.linkedin.com",
  chatgpt: "https://chatgpt.com", claude: "https://claude.ai", notion: "https://www.notion.so", drive: "https://drive.google.com",
};

export function parseDate(text: string, now: Date): string | null {
  const s = lower(text);
  let day: Date | null = null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const addDays = (n: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + n);
  const fromParts = (d: number, m: number, y?: number) => {
    let date = new Date(y ?? today.getFullYear(), m, d);
    if (date.getDate() !== d || date.getMonth() !== m) return null;
    if (y === undefined && date < today) date = new Date(today.getFullYear() + 1, m, d);
    return date;
  };

  const named = new RegExp(`(\\d{1,2})\\s+(${MONTHS.join("|")})(?:\\s+(\\d{4}))?`, "u").exec(s);
  const dotted = /(?<!\d)(\d{1,2})[./](\d{1,2})(?:[./](\d{4}))?(?!\d)/.exec(s);
  const relative = new RegExp(`${NUM}\\s+(gün|hafta|ay)\\s+(?:sonra|kaldı)`, "u").exec(s);
  let rest = s;
  if (named) {
    day = fromParts(Number(named[1]), MONTHS.indexOf(named[2]!), named[3] ? Number(named[3]) : undefined);
    rest = s.replace(named[0], " ");
  } else if (dotted && Number(dotted[2]) <= 12 && !new RegExp(`saat\\s+${dotted[0].replace(".", "\\.")}`).test(s)) {
    day = fromParts(Number(dotted[1]), Number(dotted[2]) - 1, dotted[3] ? Number(dotted[3]) : undefined);
    rest = s.replace(dotted[0], " ");
  } else if (relative) {
    const n = num(relative[1]!);
    day = relative[2] === "ay" ? new Date(today.getFullYear(), today.getMonth() + n, today.getDate()) : addDays(relative[2] === "hafta" ? n * 7 : n);
    rest = s.replace(relative[0], " ");
  } else if (has(s, "yılbaşı")) day = new Date(today.getFullYear() + 1, 0, 1);
  else if (word(s, "yarın")) day = addDays(1);
  else if (word(s, "haftaya")) day = addDays(7);
  else if (word(s, "bugün")) day = today;
  if (!day) return null;

  const time = /(?:saat\s+(\d{1,2})(?:[:.](\d{2}))?|(?<!\d)(\d{1,2}):(\d{2}))/.exec(rest);
  if (time) day.setHours(Number(time[1] ?? time[3]), Number(time[2] ?? time[4] ?? 0));
  return toLocalIso(day);
}

const splitList = (s: string) =>
  s.split(/[,;\n]|\s+ve\s+/u).map((p) => p.trim().replace(/[.]$/, "")).filter(Boolean).map(capitalize);

const TITLES: [string, string][] = [
  ["final", "Final sınavı"], ["vize", "Vize sınavı"], ["sınav", "Sınav"], ["doğum günü", "Doğum günü"], ["yılbaşı", "Yılbaşı"],
  ["mezuniyet", "Mezuniyet"], ["ödev", "Ödev teslimi"], ["proje", "Proje teslimi"], ["tatil", "Tatil"], ["konser", "Konser"],
];

type Raw = Record<string, unknown>;
const create = (message: string, box: Raw): Raw => ({ action: "create", message, box });
const ask = (message: string): Raw => ({ action: "ask", message });

const pairs = (s: string) => [...s.matchAll(/(\p{L}+)\s*[:=]?\s*(-?\d+(?:[.,]\d+)?)/gu)];
/** "15 Ocak", "3 hafta sonra" gibi sayıyla yazılmış gün. Yalnız "yarın" ya da "bugün" geri sayım isteği sayılmaz. */
const hasExplicitDate = (s: string) =>
  new RegExp(`\\d{1,2}\\s+(${MONTHS.join("|")})|(?<!\\d)\\d{1,2}[./]\\d{1,2}[./]\\d{4}|${NUM}\\s+(gün|hafta|ay)\\s+sonra`, "u").test(s);

function byKeyword(s: string): BoxType | null {
  if (has(s, "geri say", "kaç gün", "ne kadar kaldı", "ne kadar var", "kaç saat kaldı")) return "countdown";
  if (has(s, "pomodoro", "zamanlayıcı", "dakikalık", "kronometre") || (has(s, "sayaç", "kur", "say") && /\d+\s*(dakika|dk)/u.test(s))) return "timer";
  if (has(s, "hava", "yağmur", "kar yağ", "sıcaklık", "kaç derece")) return "weather";
  if (has(s, "grafi")) return "chart";
  if (/https?:\/\//.test(s) || has(s, "link", "bağlantı", "kısayol", "site")) return "link";
  if (has(s, "yapılacak", "yapacak", "liste", "görev", "todo")) return "todo";
  if (word(s, "not", "notu", "notum", "not al") || has(s, "nota ", "hatırlat")) return "note";
  return null;
}

/** Önce komut kısmındaki kelimelere, sonra içeriğin biçimine bakar. İçerikteki kelimeler ("not al: hava güzel") türü belirlemez. */
function detectType(s: string): BoxType | null {
  const { head, body } = splitColon(s);
  const type = /https?:\/\//.test(s) ? (byKeyword(head) ?? "link") : byKeyword(head);
  if (type) return type;
  if (pairs(body).length >= 2) return "chart";
  if (hasExplicitDate(s)) return "countdown";
  if (word(head, "saat", "saati", "saatini", "saatler")) return "clock";
  if (/[,;]/.test(body) || has(head, "program", "plan")) return "todo";
  return byKeyword(s);
}

function buildBox(type: BoxType, text: string, ctx: Context): Raw {
  const s = lower(text);
  switch (type) {
    case "countdown": {
      const title = TITLES.find(([stem]) => has(s, stem))?.[1] ?? "Geri sayım";
      const target = parseDate(text, ctx.now);
      if (!target) return ask(`${title} için hangi güne sayayım?`);
      return create("Geri sayımı hazırladım.", { type, title, target, showProgress: has(s, "ilerleme") });
    }
    case "timer": {
      const m = new RegExp(`${NUM}\\s*(?:dakika|dk)`, "u").exec(s);
      const pomodoro = has(s, "pomodoro");
      return create("Zamanlayıcıyı hazırladım.", { type, title: pomodoro ? "Pomodoro" : "Zamanlayıcı", minutes: m ? num(m[1]!) : 25 });
    }
    case "weather": {
      const skip = /^(hava\p{L}*|durum\p{L}*|bugün\p{L}*|yarın\p{L}*|haftalık|günlük|nasıl|için|yağ\p{L}*|kar|sıcaklık|derece|kaç|m[ıiuü]|var|göster|koy|ekle|yap|olsun|değiştir|çevir|bana|bir|kutu\p{L}*|şehr\p{L}*|\d+|de|da|te|ta|nin|nın|nun|nün|in|ın|un|ün)$/u;
      const city = words(text.replace(/['’]\p{L}+/gu, "")).filter((w) => !skip.test(w) && !findColor(w));
      if (!city.length) return ask("Hangi şehrin hava durumunu göstereyim?");
      const name = city.slice(0, 2).map(capitalize).join(" ");
      const days = has(s, "haftalık") ? 5 : Number(/(\d)\s*günlük/u.exec(s)?.[1] ?? 3);
      return create(`${name} için hava durumunu hazırladım.`, { type, title: `${name} hava durumu`, city: name, days });
    }
    case "clock": {
      const city = Object.keys(CITIES).find((c) => has(s, c));
      const name = city?.split(" ").map(capitalize).join(" ");
      return create("Saati hazırladım.", {
        type,
        title: name ? `${name} saati` : "Saat",
        timezone: city ? CITIES[city] : ctx.timezone,
        showSeconds: has(s, "saniye"),
      });
    }
    case "chart": {
      const source = afterColon(text) || text;
      const data = pairs(source).map((m) => ({
        label: capitalize(m[1]!),
        value: Number(m[2]!.replace(",", ".")),
      }));
      if (data.length < 2) return ask("Hangi değerleri çizeyim? Örnek: pazartesi 2, salı 3, çarşamba 5");
      const unit = ["saat", "sayfa", "km", "kg", "tl", "dakika"].find((u) => has(s, u)) ?? "";
      const title = capitalize(text.split(/[:：]/)[0]!.replace(/\s*(çizgi|çubuk)?\s*(grafi\p{L}+).*$/iu, "").trim().replace(/(?<=\p{L}{3})n?[ıiuü]n$/u, "")).slice(0, 60);
      return create("Grafiği hazırladım.", {
        type,
        title: afterColon(text) && title ? title : "Grafik",
        chartKind: has(s, "çizgi") ? "line" : "bar",
        unit: unit === "tl" ? "TL" : unit,
        data,
      });
    }
    case "link": {
      const urls = (text.match(/(?:https?:\/\/)?(?:[\w-]+\.)+[a-z]{2,}(?:\/[^\s,]*)?/gi) ?? []).map((u) => (/^https?:/i.test(u) ? u : `https://${u}`));
      const known = Object.entries(SITES).filter(([name, url]) => word(s, name) && !urls.some((u) => u.includes(name) || u === url));
      const links = [
        ...urls.map((url) => ({ label: new URL(url).hostname.replace(/^www\./, ""), url })),
        ...known.map(([name, url]) => ({ label: name === "github" ? "GitHub" : name === "youtube" ? "YouTube" : capitalize(name), url })),
      ];
      if (!links.length) return ask("Hangi adresleri ekleyeyim? Örnek: github.com, youtube.com");
      return create("Bağlantıları hazırladım.", { type, title: links.length === 1 ? links[0]!.label : "Bağlantılar", links });
    }
    case "todo": {
      const items = splitList(afterColon(text)).map((t) => ({ text: t, done: false }));
      const { head } = splitColon(text);
      const h = lower(head);
      const named = capitalize(head.replace(/\s+(yap|koy|ekle|oluştur|aç|hazırla)\p{L}*[.!]?$/iu, "").trim()).slice(0, 60);
      const generic = has(h, "yapılacak", "yapacak", "liste", "görev", "todo") || !named;
      const title = has(h, "alışveriş") ? "Alışveriş" : has(h, "bugün") ? "Bugün yapılacaklar" : generic ? "Yapılacaklar" : named;
      return create(items.length ? "Listeyi hazırladım." : "Boş listeyi açtım, maddeleri içine yazabilirsin.", { type, title, items });
    }
    case "note":
      return create("Notu hazırladım.", { type, title: "Not", text: capitalize(afterColon(text)) });
  }
}

/** İsteğin hangi kutudan söz ettiğini bulur: önce seçili kutu, sonra başlık ve tür eşleşmesi. */
function findTarget(s: string, ctx: Context): Box | null {
  const focused = ctx.boxes.find((b) => b.id === ctx.focusId);
  if (focused) return focused;
  const scored = ctx.boxes.map((box) => {
    const title = words(box.def.title).filter((w) => w.length > 2 && has(s, w)).length;
    const stems: Record<BoxType, string[]> = {
      note: ["not"], todo: ["liste", "yapılacak"], countdown: ["geri say", "saya[cç]"], link: ["bağlantı", "link"],
      clock: ["saat"], weather: ["hava"], chart: ["grafi"], timer: ["zamanlayıcı", "pomodoro", "saya[cç]"],
    };
    return { box, score: title * 2 + Number(has(s, ...stems[box.def.type])) };
  });
  const best = Math.max(0, ...scored.map((x) => x.score));
  const winners = scored.filter((x) => x.score === best && best > 0);
  if (winners.length === 1) return winners[0]!.box;
  return best === 0 && ctx.boxes.length === 1 ? ctx.boxes[0]! : null;
}

/** Yeni tarihte saat söylenmediyse eski saat korunur. */
const keepTime = (box: Box, date: string | null) =>
  date?.endsWith("T00:00") && box.def.type === "countdown" ? date.slice(0, 11) + box.def.target.slice(11) : date;

function editBox(text: string, ctx: Context): Raw | null {
  const s = lower(splitColon(text).head);
  const wants = {
    remove: word(s, "sil", "silsene", "siler misin", "kaldır", "at"),
    move: has(s, "taşı", "götür", "kaydır") || (has(s, "sağa", "sola", "yukarı", "aşağı", "üste", "alta") && word(s, "al", "çek", "geç", "gitsin")),
    grow: has(s, "büyüt", "büyüsün", "genişlet", "daha büyük", "daha geniş"),
    shrink: has(s, "küçült", "küçülsün", "daralt", "daha küçük", "daha dar"),
    progress: has(s, "ilerleme"),
    color: has(s, "yap", "olsun", "boya", "rengi") ? findColor(s) : null,
    append: has(s, "ekle", "yaz"),
    rename: /(?:^|\s)(?:adını|adı|ismini|ismi|başlığını|başlığı)\s+(.+?)\s+(?:yap|olsun|koy)/iu.exec(text)?.[1] ?? null,
  };
  // "listeye", "grafiği" gibi sözler yalnızca o türden bir kutu varsa düzenleme sayılır.
  const forms: Partial<Record<BoxType, string[]>> = {
    countdown: ["geri sayıma"], todo: ["listeye", "listeme", "yapılacaklara", "yapılacaklarıma"], note: ["nota", "notuma"], chart: ["grafiğe", "grafiği"],
  };
  const isRedate = (b: Box) => b.def.type === "countdown" && words(b.def.title).some((w) => w.length > 3 && has(s, w.slice(0, -1)));
  const redate = hasExplicitDate(s) && word(s, "yap", "olsun", "al", "değiştir", "ertele", "ertelendi") ? ctx.boxes.find(isRedate) : undefined;
  if (redate && !ctx.focusId) {
    return { action: "update", targetId: redate.id, message: "Tarihi değiştirdim.", box: { type: "countdown", target: keepTime(redate, parseDate(text, ctx.now)) } };
  }
  const newChart = detectType(lower(text)) === "chart" && /\d/.test(afterColon(text));
  const mentionsBox = ctx.focusId !== null || (!newChart && ctx.boxes.some((b) => has(s, ...(forms[b.def.type] ?? []).map((f) => `${f}(?!\\p{L})`))));
  const isEdit = (wants.remove && !wants.progress) || wants.move || wants.grow || wants.shrink || wants.rename || (mentionsBox || !detectType(s) ? wants.progress || wants.color || mentionsBox : wants.color && word(s, "yap", "boya"));
  if (!isEdit || !ctx.boxes.length) return null;
  const target = findTarget(s, ctx);
  if (!target) return ask("Hangi kutudan söz ediyorsun? Kutunun kalemine basıp yeniden yazabilirsin.");

  const { id: targetId, def } = target;
  // Bir kutu seçiliyken başka türden bir kutu istenirse bu düzenleme değil, yeni kutudur.
  const type = detectType(s);
  const explicit = wants.remove || wants.move || wants.grow || wants.shrink || wants.color || wants.rename || wants.progress;
  if (type && type !== def.type && !explicit) return null;
  const here = getLayout(ctx.boxes, ctx.view).find((r) => r.i === targetId)!;
  const update = (message: string, box: Raw): Raw => ({ action: "update", targetId, message, box: { type: def.type, ...box } });

  if (wants.remove && !wants.progress) return { action: "delete", targetId, message: `“${def.title}” kutusu silinecek.` };
  if (wants.move) {
    const cols = viewCols(ctx.view);
    const far = has(s, "en ");
    let { x, y } = here;
    if (has(s, "sağ")) x = far ? cols : x + 3;
    else if (has(s, "sol")) x = far ? 0 : x - 3;
    if (has(s, "üst", "yukarı")) y = far ? 0 : y - 2;
    else if (has(s, "alt", "aşağı")) y = far ? Math.max(...getLayout(ctx.boxes, ctx.view).map((r) => r.y + r.h)) : y + 2;
    if (x === here.x && y === here.y) return ask("Nereye taşıyayım? Sağa, sola, yukarı ya da aşağı diyebilirsin.");
    x = Math.max(0, Math.min(cols - here.w, x));
    return { action: "move", targetId, message: `“${def.title}” kutusunu taşıdım.`, x, y: Math.max(0, y) };
  }
  if (wants.grow || wants.shrink) {
    const step = wants.grow ? 1 : -1;
    return { action: "resize", targetId, message: `“${def.title}” kutusunu ${wants.grow ? "büyüttüm" : "küçülttüm"}.`, w: here.w + step, h: here.h + step };
  }
  if (wants.rename) return update("Adını değiştirdim.", { title: capitalize(wants.rename).slice(0, 60) });
  if (wants.color) return update("Rengini değiştirdim.", { color: wants.color });
  if (def.type === "countdown") {
    if (wants.progress) return update(wants.remove ? "İlerleme çubuğunu kaldırdım." : "İlerleme çubuğunu ekledim.", { showProgress: !wants.remove });
    const date = parseDate(text, ctx.now);
    if (date) return update("Tarihi değiştirdim.", { target: keepTime(target, date) });
  }
  if (wants.append || afterColon(text)) {
    const body = afterColon(text) || text.replace(/^.*?(?:listeye|listeme|nota|notuma|yapılacaklar\p{L}*)\s+/iu, "").replace(/\s*(?:ekle|yaz)\p{L}*[.!]?\s*$/iu, "").trim();
    if (def.type === "todo" && body) return update("Listeye ekledim.", { items: [...def.items, ...splitList(body).map((t) => ({ text: t, done: false }))] });
    if (def.type === "note" && body) return update("Nota ekledim.", { text: [def.text, capitalize(body)].filter(Boolean).join("\n") });
  }
  if (def.type === "clock" && has(s, "saniye")) return update("Saniyeyi ayarladım.", { showSeconds: !wants.remove });
  if (def.type === "chart" && has(s, "çizgi", "çubuk")) return update("Grafik biçimini değiştirdim.", { chartKind: has(s, "çizgi") ? "line" : "bar" });
  if (def.type === "timer") {
    const m = new RegExp(`${NUM}\\s*(?:dakika|dk)`, "u").exec(s);
    if (m) return update("Süreyi değiştirdim.", { minutes: num(m[1]!) });
  }
  if ((def.type === "weather" && words(text).length <= 4) || (def.type === "clock" && Object.keys(CITIES).some((c) => has(s, c)))) {
    const next = buildBox(def.type, text, ctx);
    if (next.action === "create") return update("Kutuyu güncelledim.", next.box as Raw);
  }
  return null;
}

export function askLocal(input: string, ctx: Context): Decision {
  const text = ctx.pending ? `${ctx.pending.request} ${input}` : input;
  const type = detectType(lower(text));
  const raw =
    editBox(text, ctx) ??
    (type && buildBox(type, text, ctx)) ?? {
      action: "reject",
      message: `Anahtarsız modda bunu çıkaramadım. Yapabildiklerim: ${Object.values(CATALOG).map((c) => lower(c.label)).join(", ")}.`,
    };
  const color = raw.action === "create" ? findColor(lower(splitColon(text).head)) : null;
  if (color && COLORS.includes(color)) (raw.box as Raw).color = color;
  return parseDecision(raw, ctx);
}
