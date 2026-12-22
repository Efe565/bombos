/**
 * Demo videosunu çeker: uygulamayı gerçek tarayıcıda baştan sona kullanır, altyazıyla hangi maddenin gösterildiğini yazar.
 *   npm run build && npm run preview -- --port 4178     (ayrı bir terminalde)
 *   node scripts/demo-video.ts [adres] [çıktı.webm]
 * Altyazı ve imleç yalnızca kayıt için eklenir, uygulamanın parçası değildir. Hava durumu gerçek servisten gelir.
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium, type Locator } from "@playwright/test";

const [url = "http://localhost:4178/", out = "public/demo.webm"] = process.argv.slice(2);
const size = { width: 1280, height: 720 };
const dir = mkdtempSync(join(tmpdir(), "bombos-"));
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: size, locale: "tr-TR", timezoneId: "Europe/Istanbul", colorScheme: "light", recordVideo: { dir, size },
});
await context.addInitScript(() => {
  addEventListener("DOMContentLoaded", () => {
    const cursor = document.createElement("div");
    cursor.style.cssText = "position:fixed;z-index:99;left:0;top:0;width:22px;height:22px;margin:-11px;border-radius:50%;background:rgb(226 70 44/.35);border:2px solid #e2462c;pointer-events:none;translate:-50px -50px";
    const caption = document.createElement("div");
    caption.id = "altyazi";
    caption.style.cssText = "position:fixed;z-index:98;top:10px;left:50%;transform:translateX(-50%);padding:7px 18px;border-radius:9px;background:#17233b;color:#fff;font:600 19px/1.35 'Sofia Sans Variable',sans-serif;white-space:nowrap;pointer-events:none";
    caption.textContent = sessionStorage.getItem("altyazi") ?? "";
    caption.hidden = !caption.textContent;
    document.documentElement.append(caption, cursor);
    addEventListener("mousemove", (e) => (cursor.style.translate = `${e.clientX}px ${e.clientY}px`), true);
  });
});
const page = await context.newPage();
page.setDefaultTimeout(10_000);

const wait = (ms: number) => page.waitForTimeout(ms);
const caption = (text: string) =>
  page.evaluate((t) => {
    sessionStorage.setItem("altyazi", t);
    const el = document.getElementById("altyazi")!;
    el.textContent = t;
    el.hidden = !t;
  }, text);
const button = (name: string | RegExp) => page.getByRole("button", { name, exact: typeof name === "string" });
const box = (name: RegExp) => page.getByRole("article", { name });
const mouse = { x: 640, y: 400 };
async function moveTo(x: number, y: number) {
  await page.mouse.move(x, y, { steps: 18 });
  Object.assign(mouse, { x, y });
}
async function click(target: Locator) {
  const r = (await target.boundingBox())!;
  await moveTo(r.x + r.width / 2, r.y + r.height / 2);
  await wait(200);
  await page.mouse.down();
  await page.mouse.up();
}
async function type(target: Locator, text: string) {
  await click(target);
  await page.keyboard.type(text, { delay: 38 });
  await wait(350);
}
async function say(text: string) {
  await type(page.getByLabel("Ne istiyorsun?"), text);
  await page.keyboard.press("Enter");
  await wait(1300);
}
async function drag(dx: number, dy: number) {
  await page.mouse.down();
  await page.mouse.move(mouse.x + dx, mouse.y + dy, { steps: 35 });
  await wait(250);
  await page.mouse.up();
  Object.assign(mouse, { x: mouse.x + dx, y: mouse.y + dy });
  await wait(900);
}
const accept = async () => {
  await click(button("Evet, sakla"));
  await wait(900);
};

await page.goto(url);
await caption("Bomboş: istekten kutu yapan tuval");
await wait(2000);
await caption("Z1 · Giriş: her kullanıcının tuvali ayrı");
await type(page.getByLabel("Kullanıcı adı"), "demo");
await type(page.getByLabel("Parola"), "demo-parola");
await click(button("Hesap aç"));
await page.getByLabel("Ne istiyorsun?").waitFor();
await caption("Z2 · İlk girişte tuval bomboş");
await wait(2200);

await caption("Z3 · İstek yaz. Eksik bilgi varsa uydurmaz, sorar");
await say("Final sınavıma geri sayım koy");
await wait(900);
await say("15 Ocak saat 9");
await caption("Z4 · Önce önizleme gelir: “Saklayayım mı?”");
await wait(1500);
await accept();

await say("İstanbul hava durumu");
await box(/Hava durumu/).getByText("Hissedilen").waitFor();
await caption("Önizleme açıkken konuşarak iyileştir");
await say("sarı yap");
await wait(500);
await accept();
await caption("Kutuyu tek cümleyle doldur");
await say("bugün yapacaklarım: rapor yaz, spor, kitapları götür");
await accept();
await caption("Z4 · Hayır dersen hiç saklanmaz");
await say("Tokyo saati");
await click(button("Hayır"));
await wait(1300);

await caption("Z5 · Sürükleyerek taşı");
let r = (await box(/Hava durumu/).boundingBox())!;
await moveTo(r.x + 170, r.y + 22);
await drag(-420, 215);
await caption("Z5 · Köşesinden boyutlandır");
r = (await box(/Hava durumu/).boundingBox())!;
await moveTo(r.x + r.width - 9, r.y + r.height - 9);
await drag(110, 0);

await caption("Z6 · Var olan kutuyu yeni istekle iyileştir");
await say("geri sayıma ilerleme çubuğu ekle");
await accept();
await caption("Z6 · Sil, istersen geri al");
await say("listeyi sil");
await click(button("Evet, sil"));
await wait(1200);
await click(button("Geri al"));
await wait(1200);

await caption("Z7 · Sayfa yenileniyor…");
await wait(900);
await page.reload();
await box(/Hava durumu/).getByText("Hissedilen").waitFor();
await caption("Z7 · Kutular aynı yerinde ve boyutunda");
await wait(2200);

await caption("Z9 · Hatalı anahtar sayfayı bozmaz, nedenini söyler");
await click(button("Ayarlar"));
await wait(700);
await type(page.getByLabel("API anahtarı"), "yanlis-anahtar");
await click(button("Dene ve kaydet"));
await page.getByRole("alert").waitFor();
await wait(2200);
await click(button("Kapat"));
await caption("Bu kayıt anahtarsız modda çekildi. Gemini, Ayarlar’dan girilen anahtarla açılır");
await wait(3000);
await caption("Z8 · Yayında: efe565.github.io/bombos");
await wait(2500);

const video = page.video()!;
await context.close();
await video.saveAs(out);
await browser.close();
rmSync(dir, { recursive: true, force: true });
console.log("yazıldı:", out);
