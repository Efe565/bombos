import { expect, test } from "@playwright/test";
import { add, boxes, boxOf, drag, keep, prepare, rect, register, say } from "./helpers.ts";

test.beforeEach(({ page }) => prepare(page));

test("Z1, Z2: yeni kullanıcı bomboş tuval görür, herkes yalnızca kendi tuvalini görür", async ({ page }) => {
  await register(page, "ada");
  await expect(boxes(page)).toHaveCount(0);
  await add(page, "Bugünkü yapılacaklarım");
  await expect(boxes(page)).toHaveCount(1);
  await page.getByRole("button", { name: "Çıkış" }).click();

  await register(page, "can");
  await expect(boxes(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Çıkış" }).click();

  await page.getByRole("button", { name: "Hesabım var, giriş yap" }).click();
  await page.getByLabel("Kullanıcı adı").fill("ada");
  await page.getByLabel("Parola").fill("yanlış-parola");
  await page.getByRole("button", { name: "Giriş yap", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("parola yanlış");
  await page.getByLabel("Parola").fill("deneme-123");
  await page.getByRole("button", { name: "Giriş yap", exact: true }).click();
  await expect(boxOf(page, /Bugün yapılacaklar/)).toBeVisible();
});

test("Z3, Z4: istek önizleme olur; Hayır yok eder, Evet kaydeder", async ({ page }) => {
  await register(page);
  await say(page, "İstanbul hava durumu");
  await expect(page.getByText("Saklayayım mı?")).toBeVisible();
  await expect(boxOf(page, /Hava durumu/)).toContainText("13°");
  await page.reload();
  await expect(boxes(page), "onaylanmayan kutu kaydedilmemeli").toHaveCount(0);

  await say(page, "İstanbul hava durumu");
  await page.getByRole("button", { name: "Hayır" }).click();
  await expect(boxes(page)).toHaveCount(0);

  await say(page, "İstanbul hava durumu");
  await say(page, "evet");
  await page.reload();
  await expect(boxOf(page, /Hava durumu/)).toBeVisible();
});

test("önizleme açıkken yazılan istek önizlemeyi iyileştirir", async ({ page }) => {
  await register(page);
  await say(page, "Tokyo saatini göster");
  await say(page, "sarı yap");
  await expect(boxes(page)).toHaveCount(1);
  await expect(boxOf(page, /Tokyo/)).toHaveAttribute("data-color", "yellow");
  await expect(page.getByText("Saklayayım mı?")).toBeVisible();
  await say(page, "sil");
  await expect(boxes(page), "önizlemede sil demek onay sayılmamalı").toHaveCount(0);
});

test("eksik bilgide sorar, yanıtla tamamlar", async ({ page }) => {
  await register(page);
  await say(page, "Final sınavıma geri sayım koy");
  await expect(page.getByRole("status")).toContainText("hangi güne");
  await say(page, "15 Ocak saat 9");
  await expect(boxOf(page, /Final sınavı/)).toContainText("23gün");
  await expect(boxOf(page, /Final sınavı/)).toContainText("15 Ocak 2027");
});

test("Z5, Z7: sürüklenen ve boyutlanan kutu yenilemeden sonra aynı yerdedir", async ({ page }) => {
  await register(page);
  await add(page, "Not al: süt al");
  await add(page, "Tokyo saatini göster");
  const note = boxOf(page, /Not/);
  const other = boxOf(page, /Tokyo/);
  const before = await rect(note);
  const otherBefore = await rect(other);

  await drag(page, { x: before.x + 60, y: before.y + 20 }, 640, 140);
  const moved = await rect(note);
  expect(moved.x).toBeGreaterThan(before.x + 500);
  expect(moved.y).toBeGreaterThan(before.y + 60);
  expect(await rect(other), "üstünden geçilen kutu yerine dönmeli").toEqual(otherBefore);

  await drag(page, { x: moved.x + moved.width - 8, y: moved.y + moved.height - 8 }, 110, 75);
  const resized = await rect(note);
  expect(resized.width).toBeGreaterThan(moved.width + 60);
  expect(resized.height).toBeGreaterThan(moved.height + 40);

  await page.reload();
  expect(await rect(note)).toEqual(resized);
  expect(await rect(other)).toEqual(otherBefore);
});

test("klavyeyle taşınır ve boyutlanır", async ({ page }) => {
  await register(page);
  await add(page, "Not al: süt al");
  const note = boxOf(page, /Not/);
  const before = await rect(note);
  await page.getByRole("button", { name: /kutusunu taşı/ }).focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Shift+ArrowDown");
  await expect.poll(async () => (await rect(note)).x).toBeGreaterThan(before.x + 50);
  expect((await rect(note)).height).toBe(before.height + 70);
});

test("Z6: kutu yeni istekle iyileştirilir, silinir ve geri alınır", async ({ page }) => {
  await register(page);
  await add(page, "15 Ocak 2027 saat 9'daki final sınavıma geri sayım koy");
  await say(page, "geri sayıma ilerleme çubuğu ekle");
  await expect(page.getByText("Böyle saklayayım mı?")).toBeVisible();
  await keep(page).click();
  await expect(page.getByRole("progressbar")).toBeVisible();

  await page.getByRole("article").hover();
  await page.getByRole("button", { name: /kutusunu değiştir/ }).click();
  await say(page, "yeşil yap");
  await keep(page).click();
  await expect(boxes(page)).toHaveAttribute("data-color", "green");

  await say(page, "geri sayımı sil");
  await page.getByRole("button", { name: "Evet, sil" }).click();
  await expect(boxes(page)).toHaveCount(0);
  await page.getByRole("button", { name: "Geri al" }).click();
  await expect(boxes(page)).toHaveCount(1);
  await page.reload();
  await expect(boxes(page)).toHaveAttribute("data-color", "green");
});

test("liste maddeleri eklenir, işaretlenir ve kalıcıdır; önizleme reddedilse de kaybolmaz", async ({ page }) => {
  await register(page);
  await add(page, "Alışveriş listesi: süt, ekmek");
  await say(page, "Tokyo saatini göster");
  await page.getByLabel("Süt", { exact: true }).check();
  await page.getByRole("button", { name: "Hayır" }).click();
  await page.getByPlaceholder("Madde ekle").fill("Peynir");
  await page.keyboard.press("Enter");
  await page.reload();
  await expect(page.getByLabel("Süt", { exact: true })).toBeChecked();
  await expect(page.getByLabel("Peynir", { exact: true })).not.toBeChecked();
});

test("telefonda yatay taşma olmaz, onay düğmeleri görünür", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await register(page);
  await add(page, "İstanbul hava durumu");
  await say(page, "Çalışma saatlerimin grafiği: pazartesi 2, salı 3, çarşamba 5");
  await expect(keep(page)).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
});

for (const width of [1280, 375]) {
  test(`sayfa açılırken kutu yerinden oynamaz (${width}px)`, async ({ page }) => {
    // Her karede kutunun yerini not eder; tek bir yer görülmeli.
    await page.addInitScript(() => {
      const seen = new Set<string>();
      Object.assign(window, { seen });
      const look = () => {
        const r = document.querySelector("#kutu-k2 article")?.getBoundingClientRect();
        if (r) seen.add([r.x, r.y, r.width, r.height].map(Math.round).join(" "));
        requestAnimationFrame(look);
      };
      requestAnimationFrame(look);
    });
    await page.setViewportSize({ width, height: 800 });
    await register(page);
    await add(page, "Not al: süt al");
    await add(page, "İstanbul hava durumu");
    await page.reload();
    await expect(boxOf(page, /Hava durumu/)).toContainText("Hissedilen");
    expect(await page.evaluate(() => [...(window as unknown as { seen: Set<string> }).seen])).toHaveLength(1);
  });
}
