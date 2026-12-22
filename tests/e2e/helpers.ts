import { expect, type Locator, type Page } from "@playwright/test";

export const NOW = new Date("2026-12-22T10:00:00+03:00");

/** Hava durumu servisi testlerde sabit yanıt verir; hiçbir test ağa çıkmaz. */
export async function prepare(page: Page) {
  await page.clock.setFixedTime(NOW);
  await page.route("https://geocoding-api.open-meteo.com/**", (r) =>
    r.fulfill({ json: { results: [{ name: "İstanbul", latitude: 41, longitude: 29 }] } }));
  await page.route("https://api.open-meteo.com/**", (r) =>
    r.fulfill({
      json: {
        current: { temperature_2m: 12.6, apparent_temperature: 10.8, weather_code: 2 },
        daily: {
          time: ["2026-12-22", "2026-12-23", "2026-12-24", "2026-12-25", "2026-12-26"],
          weather_code: [61, 3, 0, 71, 95],
          temperature_2m_max: [15.9, 16, 14.5, 4, 9],
          temperature_2m_min: [10.6, 9.8, 8, -1, 5],
        },
      },
    }));
}

export async function register(page: Page, name = "deneme") {
  await page.goto("./");
  await page.getByLabel("Kullanıcı adı").fill(name);
  await page.getByLabel("Parola").fill("deneme-123");
  await page.getByRole("button", { name: "Hesap aç", exact: true }).click();
  await expect(page.getByLabel("Ne istiyorsun?")).toBeVisible();
}

export const boxes = (page: Page) => page.getByRole("article");
export const boxOf = (page: Page, name: string | RegExp) => page.getByRole("article", { name });
export const keep = (page: Page) => page.getByRole("button", { name: "Evet, sakla" });

export async function say(page: Page, text: string) {
  await page.getByLabel("Ne istiyorsun?").fill(text);
  await page.keyboard.press("Enter");
}
export async function add(page: Page, text: string) {
  await say(page, text);
  await keep(page).click();
  await expect(keep(page)).toBeHidden();
}

export async function rect(box: Locator) {
  const r = await box.boundingBox();
  if (!r) throw new Error("kutu görünmüyor");
  return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) };
}
export async function drag(page: Page, from: { x: number; y: number }, dx: number, dy: number) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(from.x + dx / 2, from.y + dy / 2, { steps: 5 });
  await page.mouse.move(from.x + dx, from.y + dy, { steps: 5 });
  await page.mouse.up();
}
