import { expect, test, type Page, type Route } from "@playwright/test";
import { add, boxes, boxOf, keep, prepare, register, say } from "./helpers.ts";

const GENERATE = "**/models/*:generateContent";
const answer = (decision: unknown) => (r: Route) =>
  r.fulfill({ json: { candidates: [{ content: { parts: [{ text: typeof decision === "string" ? decision : JSON.stringify(decision) }] } }] } });

/** Anahtarı arayüzden girer. Gemini'nin yanıtları taklittir; gerçek anahtar kullanılmaz. */
async function withKey(page: Page) {
  await prepare(page);
  await page.route("**/v1beta/models/gemini-3.8-flash", (r) => r.fulfill({ json: { name: "models/gemini-3.8-flash" } }));
  await register(page);
  await add(page, "Not al: duruyor olmalı");
  await page.getByRole("button", { name: "Ayarlar" }).click();
  await page.getByLabel("API anahtarı").fill("sahte-anahtar");
  await page.getByRole("button", { name: "Dene ve kaydet" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
}

test("geçerli yanıt önizleme olur", async ({ page }) => {
  await withKey(page);
  await page.route(GENERATE, answer({ action: "create", message: "Saatini hazırladım.", box: { type: "clock", title: "Bakü saati", timezone: "Asia/Baku", showSeconds: true } }));
  await say(page, "Bakü'de saat kaç");
  await expect(boxOf(page, /Bakü saati/)).toContainText("11:00:00");
  await expect(keep(page)).toBeVisible();
});

const cases: [string, (r: Route) => unknown, string][] = [
  ["kota", (r) => r.fulfill({ status: 429, body: "{}" }), "kotan doldu"],
  ["sunucu hatası", (r) => r.fulfill({ status: 503, body: "{}" }), "şu an yanıt veremiyor"],
  ["ağ kopması", (r) => r.abort("internetdisconnected"), "Gemini'ye ulaşılamadı"],
  ["geçersiz anahtar", (r) => r.fulfill({ status: 400, body: '{"error":{"message":"API key not valid."}}' }), "anahtarı kabul edilmedi"],
  ["JSON olmayan çıktı", answer("Tabii ki! <div>kutu</div>"), "geçerli bir kutu tanımı değildi"],
  ["şemaya uymayan çıktı", answer({ action: "create", message: "", box: { type: "iframe", title: "x", src: "https://example.com" } }), "geçerli bir kutu tanımı değildi"],
];
for (const [name, respond, text] of cases) {
  test(`Z9: ${name} sayfayı çökertmez, yazılan metin kaybolmaz`, async ({ page }) => {
    await withKey(page);
    await page.route(GENERATE, respond);
    await say(page, "Ankara hava durumu");
    await expect(page.getByRole("status")).toContainText(text);
    await expect(page.getByLabel("Ne istiyorsun?")).toHaveValue("Ankara hava durumu");
    await expect(boxes(page)).toHaveCount(1);
    await page.unroute(GENERATE);
    await page.route(GENERATE, answer({ action: "create", message: "", box: { type: "note", title: "İkinci", text: "oldu" } }));
    await page.keyboard.press("Enter");
    await expect(boxOf(page, /İkinci/)).toBeVisible();
  });
}

test("Z9: modelden gelen HTML metin olarak görünür, çalışmaz", async ({ page }) => {
  await withKey(page);
  const html = "<img src=x onerror=\"document.title='xss'\">";
  await page.route(GENERATE, answer({ action: "create", message: html, box: { type: "todo", title: html, items: [{ text: html, done: false }] } }));
  await say(page, "x");
  await expect(boxOf(page, /img src/)).toContainText("<img src=x");
  await expect(page).toHaveTitle("Bomboş");
  await expect(page.locator("article img")).toHaveCount(0);
});

test("Z9: bekleyen istekten vazgeçilebilir", async ({ page }) => {
  await withKey(page);
  await page.route(GENERATE, () => {});
  await say(page, "Ankara hava durumu");
  await page.getByRole("button", { name: "Vazgeç" }).click();
  await expect(page.getByRole("status")).toContainText("Vazgeçildi");
});

test("Z9: hava durumu servisi çökünce yalnızca o kutu etkilenir", async ({ page }) => {
  await prepare(page);
  await page.route("https://geocoding-api.open-meteo.com/**", (r) => r.fulfill({ status: 500 }));
  await register(page);
  await add(page, "Not al: süt al");
  await add(page, "İstanbul hava durumu");
  await expect(boxOf(page, /Hava durumu/)).toContainText("Hava durumu alınamadı");
  await expect(boxOf(page, /Not/)).toBeVisible();
});
