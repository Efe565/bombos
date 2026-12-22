import { expect, test, type Page } from "@playwright/test";
import { boxes, prepare, register } from "./helpers.ts";

/** Sekiz türün hepsini içeren sabit tuval. */
const base = { createdAt: "2026-12-10T10:00" };
const WALL = [
  { ...base, id: "k1", x: 0, y: 0, def: { type: "countdown", title: "Final sınavı", color: "coral", w: 5, h: 3, target: "2027-01-15T09:00", showProgress: true } },
  { ...base, id: "k2", x: 5, y: 0, def: { type: "weather", title: "İstanbul hava durumu", color: "blue", w: 4, h: 3, city: "İstanbul", days: 4 } },
  { ...base, id: "k3", x: 9, y: 0, def: { type: "todo", title: "Bugün yapılacaklar", color: "paper", w: 3, h: 5, items: [{ text: "Raporu bitir", done: true }, { text: "Kütüphaneye kitapları götür", done: false }, { text: "Ayşe’yi ara", done: false }] } },
  { ...base, id: "k4", x: 0, y: 3, def: { type: "chart", title: "Çalışma saatlerim", color: "paper", w: 5, h: 4, chartKind: "bar", unit: "saat", data: [["Pzt", 2], ["Sal", 3.5], ["Çar", 5], ["Per", 1], ["Cum", 4]].map(([label, value]) => ({ label, value })) } },
  { ...base, id: "k5", x: 5, y: 3, def: { type: "clock", title: "Tokyo saati", color: "ink", w: 4, h: 2, timezone: "Asia/Tokyo", showSeconds: false } },
  { ...base, id: "k6", x: 5, y: 5, def: { type: "note", title: "Kapı", color: "yellow", w: 2, h: 3, text: "Yedek anahtar\nkomşuda." } },
  { ...base, id: "k7", x: 7, y: 5, def: { type: "timer", title: "Pomodoro", color: "green", w: 2, h: 3, minutes: 25 }, run: { endsAt: null, left: 900_000 } },
  { ...base, id: "k8", x: 9, y: 5, def: { type: "link", title: "Bağlantılar", color: "pink", w: 3, h: 3, links: [{ label: "GitHub", url: "https://github.com" }, { label: "YouTube", url: "https://www.youtube.com" }] } },
];

async function openWall(page: Page) {
  await prepare(page);
  await register(page);
  await page.evaluate((list) => localStorage.setItem("bombos:canvas:deneme", JSON.stringify({ v: 1, boxes: list })), WALL);
  await page.reload();
  await expect(boxes(page)).toHaveCount(8);
  await expect(page.getByText("Parçalı bulutlu")).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
}

test("boş tuval", async ({ page }) => {
  await prepare(page);
  await register(page);
  await page.evaluate(() => document.fonts.ready);
  await expect(page).toHaveScreenshot("bos.png");
});
test("dolu tuval", async ({ page }) => {
  await openWall(page);
  await expect(page).toHaveScreenshot("dolu.png");
});
test("dolu tuval, telefon", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await openWall(page);
  await expect(page).toHaveScreenshot("telefon.png", { fullPage: true });
});
