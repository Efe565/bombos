import { afterEach, describe, expect, it, vi } from "vitest";
import { applyChange, parseDecision, type Change, type ErrorCode } from "../../src/engine/decision.ts";
import { askGemini, buildRequest, MODEL } from "../../src/engine/gemini.ts";
import { askLocal } from "../../src/engine/local.ts";
import golden from "../golden.json";
import { box, countdown, ctx, NOW, todo } from "./fixtures.ts";

const wall = [countdown(), todo()];
const reply = (decision: unknown) =>
  new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: typeof decision === "string" ? decision : JSON.stringify(decision) }] } }] }));
const fails = (promise: Promise<unknown>, code: ErrorCode) => expect(promise).rejects.toMatchObject({ code });
afterEach(() => vi.unstubAllGlobals());

describe("Gemini isteği deterministiktir", () => {
  it("aynı girdi birebir aynı isteği üretir", () => {
    const one = JSON.stringify(buildRequest("İstanbul hava durumu", ctx({ boxes: wall })));
    expect(JSON.stringify(buildRequest("İstanbul hava durumu", ctx({ boxes: wall })))).toBe(one);
  });
  it("model, sıcaklık, seed ve şema sabittir", () => {
    expect(MODEL).toBe("gemini-3.8-flash");
    const { generationConfig } = buildRequest("x", ctx());
    expect(generationConfig).toMatchObject({ temperature: 0, seed: 42, responseMimeType: "application/json" });
    expect(generationConfig.responseJsonSchema).toMatchSnapshot();
  });
  it("anahtarı adrese değil başlığa koyar", async () => {
    const fetch = vi.fn(async (_url: string, _init: RequestInit) => reply({ action: "reject", message: "olmaz" }));
    vi.stubGlobal("fetch", fetch);
    await askGemini("x", ctx(), "gizli-anahtar");
    expect(fetch.mock.calls[0]![0]).not.toContain("gizli-anahtar");
    expect(fetch.mock.calls[0]![1].headers).toMatchObject({ "x-goog-api-key": "gizli-anahtar" });
  });
});

describe("Gemini yanıtı kesin şemadan geçer", () => {
  it.each(golden.cases)("$id: null dolu düz yanıt kutu tanımına çevrilir", async ({ intent, expected }) => {
    const blanks = Object.fromEntries(["text", "items", "target", "start", "links", "city", "days", "data", "minutes"].map((k) => [k, null]));
    vi.stubGlobal("fetch", async () => reply({ action: "create", message: "ok", targetId: null, box: { ...blanks, ...expected } }));
    expect(await askGemini(intent, ctx(), "k")).toEqual({ action: "create", message: "ok", box: expected });
  });

  it.each([
    ["katalog dışı tür", { type: "iframe", title: "x" }],
    ["olmayan tarih", { type: "countdown", title: "x", target: "2027-02-31T10:00" }],
    ["eksik tarih", { type: "countdown", title: "x" }],
    ["javascript: bağlantısı", { type: "link", title: "x", links: [{ label: "tıkla", url: "javascript:alert(1)" }] }],
    ["bilinmeyen saat dilimi", { type: "clock", title: "x", timezone: "Mars/Olympus" }],
    ["sayı olmayan grafik değeri", { type: "chart", title: "x", data: [{ label: "a", value: "çok" }, { label: "b", value: 1 }] }],
  ])("reddeder: %s", async (_name, bad) => {
    vi.stubGlobal("fetch", async () => reply({ action: "create", message: "", box: bad }));
    await fails(askGemini("x", ctx(), "k"), "bad-output");
  });
  it("var olmayan kutuya yapılan işlemi reddeder", () => {
    expect(() => parseDecision({ action: "delete", targetId: "k99", message: "" }, ctx({ boxes: wall }))).toThrow(/geçerli bir kutu tanımı değildi/);
  });
  it("taşan boyutu ızgaraya sığdırır", () => {
    const d = parseDecision({ action: "create", message: "", box: { type: "note", title: "x", text: "", w: 40, h: 1 } }, ctx());
    expect(d).toMatchObject({ box: { w: 12, h: 2 } });
  });
});

describe("hata yönetimi", () => {
  const respond = (status: number, body = "{}") => vi.stubGlobal("fetch", vi.fn(async () => new Response(body, { status })));
  it("geçersiz anahtar (API bunu 400 ile bildirir)", async () => {
    respond(400, '{"error":{"message":"API key not valid.","details":[{"reason":"API_KEY_INVALID"}]}}');
    await fails(askGemini("x", ctx(), "k"), "bad-key");
  });
  it("kota dolunca yeniden denemez", async () => {
    respond(429);
    await fails(askGemini("x", ctx(), "k"), "quota");
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("sunucu hatasında bir kez daha dener", async () => {
    respond(503);
    await fails(askGemini("x", ctx(), "k"), "server");
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it("ağ yoksa", async () => {
    vi.stubGlobal("fetch", async () => { throw new TypeError("Failed to fetch"); });
    await fails(askGemini("x", ctx(), "k"), "offline");
  });
  const hang = () => vi.stubGlobal("fetch", (_: string, init: RequestInit) => new Promise((_r, reject) => init.signal!.addEventListener("abort", () => reject(init.signal!.reason))));
  it("zaman aşımı", async () => {
    hang();
    await fails(askGemini("x", ctx(), "k", { timeoutMs: 20 }), "timeout");
  });
  it("kullanıcı vazgeçince", async () => {
    hang();
    const c = new AbortController();
    setTimeout(() => c.abort(), 10);
    await fails(askGemini("x", ctx(), "k", { signal: c.signal }), "cancelled");
  });
  it("JSON olmayan yanıt", async () => {
    vi.stubGlobal("fetch", async () => reply("Tabii! İşte kutun: <div>"));
    await fails(askGemini("x", ctx(), "k"), "bad-output");
  });
  it("güvenlik filtresine takılan boş yanıt", async () => {
    respond(200, '{"promptFeedback":{"blockReason":"SAFETY"}}');
    await fails(askGemini("x", ctx(), "k"), "blocked");
  });
});

describe("kural motoru: düzenleme ve sorular", () => {
  const ask = (text: string, over = {}) => askLocal(text, ctx({ boxes: wall, ...over }));
  it("geri sayıma ilerleme çubuğu ekler, ötekine dokunmaz", () => {
    expect(ask("geri sayıma ilerleme çubuğu ekle")).toMatchObject({ action: "update", id: "k1", box: { showProgress: true, target: "2027-01-15T09:00" } });
  });
  it("listeye madde ekler, eskileri ve işaretleri korur", () => {
    expect(ask("listeye süt ve ekmek ekle")).toMatchObject({
      action: "update", id: "k2", box: { items: [{ text: "Rapor", done: true }, { text: "Süt", done: false }, { text: "Ekmek", done: false }] },
    });
  });
  it("başlığından bulup siler", () => expect(ask("final kutusunu sil")).toMatchObject({ action: "delete", id: "k1" }));
  it("büyütür", () => expect(ask("geri sayımı büyüt")).toMatchObject({ action: "resize", id: "k1", w: 5, h: 4 }));
  it("taşır", () => expect(ask("geri sayımı en sağa taşı")).toMatchObject({ action: "move", id: "k1", x: 8, y: 0 }));
  it("seçili kutuyu boyar", () => expect(ask("sarı yap", { focusId: "k2" })).toMatchObject({ action: "update", id: "k2", box: { color: "yellow" } }));
  it("tarih yoksa sorar, yanıtı önceki istekle birleştirir", () => {
    const request = "Final sınavıma geri sayım koy";
    const q = askLocal(request, ctx());
    expect(q.action).toBe("ask");
    expect(askLocal("15 Ocak", ctx({ pending: { request, question: q.message } }))).toMatchObject({
      action: "create", box: { type: "countdown", title: "Final sınavı", target: "2027-01-15T00:00" },
    });
  });
  it("var olan listeye rağmen yeni liste açar", () => expect(ask("Alışveriş listesi: süt")).toMatchObject({ action: "create", box: { type: "todo" } }));
  it("değerleriyle yazılan grafik, var olan kutuları düzenleme sayılmaz", () => {
    const text = "Kilomun çizgi grafiği kg: ocak 71, şubat 70";
    const chart = askLocal(text, ctx({ boxes: wall }));
    expect(chart).toMatchObject({ action: "create", box: { type: "chart", title: "Kilom", chartKind: "line", unit: "kg" } });
    const withChart = [...wall, box("k3", { type: "chart", title: "Kilom", data: [{ label: "a", value: 1 }, { label: "b", value: 2 }] }, 0, 4)];
    expect(askLocal(text, ctx({ boxes: withChart })).action).toBe("create");
    expect(askLocal("grafiği çizgi yap", ctx({ boxes: withChart }))).toMatchObject({ action: "update", id: "k3", box: { chartKind: "line" } });
  });
  it.each([
    ["Final sınavım 15 ocakta", { type: "countdown", title: "Final sınavı", target: "2027-01-15T00:00" }],
    ["Vize haftası 12 Nisan'da", { type: "countdown", title: "Vize sınavı", target: "2027-04-12T00:00" }],
    ["bugün yapacaklarım: spor, ders, market", { type: "todo", title: "Bugün yapılacaklar", items: [{ text: "Spor" }, { text: "Ders" }, { text: "Market" }] }],
    ["Haftalık harcamalarım: yemek 500, ulaşım 200, kira 3000", { type: "chart", title: "Haftalık harcamalarım", data: [{ value: 500 }, { value: 200 }, { value: 3000 }] }],
    ["yarın İzmir'de yağmur yağacak mı", { type: "weather", city: "İzmir" }],
    ["30 dakika sayaç kur", { type: "timer", minutes: 30 }],
    ["ders programı yap", { type: "todo", title: "Ders programı", items: [] }],
    ["saat kaç", { type: "clock" }],
    ["Not: 15 Ocak'ta kira günü", { type: "note", text: "15 Ocak'ta kira günü" }],
  ])("farklı söyleyiş: %s", (text, expected) => expect(askLocal(text, ctx())).toMatchObject({ action: "create", box: expected }));
  it.each([
    ["bugün yapacaklarım: rapor yaz, spor, kitapları götür", { type: "todo", items: [{ text: "Rapor yaz" }, { text: "Spor" }, { text: "Kitapları götür" }] }],
    ["Not al: hava güzel, listeyi sil", { type: "note", color: "yellow", text: "Hava güzel, listeyi sil" }],
    ["Yapılacaklar: grafik ödevi, alışveriş, sarı dosyayı kaldır", { type: "todo", title: "Yapılacaklar", color: "paper" }],
    ["Final sınavım 15 Ocak 14:30", { type: "countdown", target: "2027-01-15T14:30" }],
    ["https://a.com, https://b.com", { type: "link", links: [{ url: "https://a.com" }, { url: "https://b.com" }] }],
  ])("iki noktadan sonrası komut sayılmaz: %s", (text, expected) => expect(ask(text)).toMatchObject({ action: "create", box: expected }));
  it("tarihsiz etkinlikte günü sorar", () => expect(askLocal("Mezuniyetime ne kadar var", ctx()).action).toBe("ask"));
  it.each([
    ["listeyi sağa al", { action: "move", id: "k2", x: 7 }],
    ["geri sayımı daha büyük yap", { action: "resize", id: "k1", w: 5, h: 4 }],
    ["sayacı sil", { action: "delete", id: "k1" }],
    ["final sınavını 20 Ocak yap", { action: "update", id: "k1", box: { target: "2027-01-20T09:00" } }],
    ["Yılbaşına 1 Ocak geri sayımı koy", { action: "create", box: { title: "Yılbaşı" } }],
  ])("farklı söyleyişle düzenleme: %s", (text, expected) => expect(ask(text)).toMatchObject(expected));
  describe("seçili kutu", () => {
    const weather = box("k3", { type: "weather", title: "İzmir hava durumu", city: "İzmir" }, 0, 4);
    const timer = box("k4", { type: "timer", title: "Pomodoro", minutes: 25 }, 4, 4);
    const boxes = [...wall, weather, timer];
    it("başka türden istek yeni kutu açar", () => {
      expect(ask("Bugünkü yapılacaklarım", { boxes, focusId: "k3" })).toMatchObject({ action: "create", box: { type: "todo" } });
      expect(ask("Tokyo saati ekle", { boxes, focusId: "k3" })).toMatchObject({ action: "create", box: { type: "clock" } });
    });
    it("şehir, süre ve ad değişir", () => {
      expect(ask("Ankara yap", { boxes, focusId: "k3" })).toMatchObject({ action: "update", id: "k3", box: { city: "Ankara", title: "Ankara hava durumu" } });
      expect(ask("10 dakika yap", { boxes, focusId: "k4" })).toMatchObject({ action: "update", id: "k4", box: { minutes: 10, title: "Pomodoro" } });
      expect(ask("adını Mola yap", { boxes, focusId: "k4" })).toMatchObject({ action: "update", id: "k4", box: { minutes: 25, title: "Mola" } });
    });
    it("anlaşılmayan istek kutuyu bozmaz", () => expect(ask("biraz daha havalı ve modern görünsün lütfen", { boxes, focusId: "k4" }).action).not.toBe("update"));
  });
  it("anlamadığını uydurmaz", () => expect(askLocal("bana bir şiir oku", ctx()).action).toBe("reject"));
});

describe("applyChange", () => {
  it("yeni kutuyu boş yere koyar, var olanları oynatmaz", () => {
    const { boxes, focusId } = applyChange(wall, { action: "create", message: "", box: todo().def }, "wide", NOW);
    expect(boxes.slice(0, 2)).toEqual(wall);
    expect(boxes[2]).toMatchObject({ id: "k3", x: 7, y: 0 });
    expect(focusId).toBe("k3");
  });
  it("girdiyi değiştirmez", () => {
    const before = structuredClone(wall);
    const changes: Change[] = [
      { action: "move", id: "k1", x: 5, y: 1, message: "" },
      { action: "resize", id: "k1", w: 9, h: 9, message: "" },
      { action: "update", id: "k1", box: { ...countdown().def, color: "pink" } as never, message: "" },
    ];
    for (const change of changes) applyChange(wall, change, "wide", NOW);
    expect(wall).toEqual(before);
  });
  it("süresi değişen zamanlayıcı baştan başlar, rengi değişen sürer", () => {
    const timer = { ...box("k1", { type: "timer", title: "Pomodoro", minutes: 25 }), run: { endsAt: 5, left: 5 } };
    const run = (patch: object) => applyChange([timer], { action: "update", id: "k1", message: "", box: { ...timer.def, ...patch } as never }, "wide", NOW).boxes[0]!.run;
    expect(run({ minutes: 10 })).toBeUndefined();
    expect(run({ color: "ink" })).toEqual({ endsAt: 5, left: 5 });
  });
});
