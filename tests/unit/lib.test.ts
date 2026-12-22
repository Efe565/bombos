import { beforeEach, describe, expect, it, vi } from "vitest";
import { ticksFor } from "../../src/components/boxes/Chart.tsx";
import { parseDate } from "../../src/engine/local.ts";
import { currentUser, login, logout, register } from "../../src/lib/auth.ts";
import { findFreeSpot, getLayout, overlaps, place, settle } from "../../src/lib/grid.ts";
import { loadApiKey, loadCanvas, saveApiKey, saveCanvas } from "../../src/lib/storage.ts";
import { countdown, NOW, todo } from "./fixtures.ts";

let store: Map<string, string>;
beforeEach(() => {
  store = new Map();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  });
});

describe("ızgara", () => {
  const r = (i: string, x: number, y: number, w: number, h: number) => ({ i, x, y, w, h });
  it("ilk boş yeri bulur", () => {
    expect(findFreeSpot([], 4, 3, 12)).toEqual({ x: 0, y: 0 });
    expect(findFreeSpot([r("a", 0, 0, 4, 3), r("b", 6, 0, 6, 3)], 3, 2, 12)).toEqual({ x: 0, y: 3 });
    expect(findFreeSpot([r("a", 0, 0, 4, 3), r("b", 6, 0, 6, 3)], 2, 2, 12)).toEqual({ x: 4, y: 0 });
  });
  it("çakışanı aşağı iter, öncelikliyi ve uzaktakini oynatmaz", () => {
    const out = settle([r("a", 0, 0, 4, 3), r("b", 2, 1, 4, 3), r("c", 8, 5, 2, 2)], "b");
    expect(out).toEqual([r("a", 0, 4, 4, 3), r("b", 2, 1, 4, 3), r("c", 8, 5, 2, 2)]);
  });
  it("rastgele yerleşimlerde hiçbir kutu üst üste kalmaz", () => {
    let seed = 7;
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let t = 0; t < 200; t++) {
      const out = settle(Array.from({ length: 12 }, (_, i) => r(`k${i}`, rnd(9), rnd(8), 2 + rnd(3), 2 + rnd(3))), "k3");
      out.forEach((a, i) => out.slice(i + 1).forEach((b) => expect(overlaps(a, b)).toBe(false)));
    }
  });
  it("kenardan taşırmaz, en küçük boyutun altına inmez", () => {
    const [moved] = place([countdown()], "k1", { x: 99, w: 1, h: 1 }, "wide");
    expect(moved).toMatchObject({ x: 10, def: { w: 2, h: 2 } });
  });
  it("telefonda taşımak geniş ekran yerleşimini bozmaz", () => {
    const wall = [countdown(), todo()];
    const next = place(wall, "k2", { y: 0 }, "narrow");
    expect(getLayout(next, "wide")).toEqual(getLayout(wall, "wide"));
    expect(getLayout(next, "narrow").find((l) => l.i === "k2")).toMatchObject({ y: 0 });
  });
});

describe("kalıcılık", () => {
  it("kaydedilen tuval aynen geri gelir ve kullanıcılar karışmaz", () => {
    const wall = [countdown(), todo()];
    saveCanvas("ada", wall);
    saveApiKey("ada", "anahtar");
    expect(loadCanvas("ada")).toEqual({ boxes: wall, dropped: 0 });
    expect(loadCanvas("can")).toEqual({ boxes: [], dropped: 0 });
    expect(loadApiKey("can")).toBe("");
  });
  it("bozuk kutuyu atlar, sağlamı yükler, ham kaydı yedekler", () => {
    const raw = JSON.stringify({ v: 1, boxes: [countdown(), { id: "k2", def: { type: "iframe" } }] });
    store.set("bombos:canvas:ada", raw);
    expect(loadCanvas("ada")).toMatchObject({ boxes: [{ id: "k1" }], dropped: 1 });
    expect(store.get("bombos:canvas:ada:bozuk")).toBe(raw);
  });
  it.each(["{", "null", "[]", '{"boxes":5}'])("okunamayan kayıt çökertmez: %s", (raw) => {
    store.set("bombos:canvas:ada", raw);
    expect(loadCanvas("ada").boxes).toEqual([]);
  });
  it("kota dolunca false döner", () => {
    vi.stubGlobal("localStorage", { setItem: () => { throw new DOMException("dolu", "QuotaExceededError"); } });
    expect(saveCanvas("ada", [])).toBe(false);
  });
});

describe("giriş", () => {
  it("kayıt, çıkış ve yeniden giriş", async () => {
    expect(await register("Işık", "parola1")).toEqual({ ok: true, user: "ışık" });
    expect(currentUser()).toBe("ışık");
    logout();
    expect(currentUser()).toBeNull();
    expect((await login("ışık", "yanlış!")).ok).toBe(false);
    expect((await login(" IŞIK ", "parola1")).ok).toBe(true);
  });
  it("parolayı düz metin saklamaz, aynı adı iki kez açmaz", async () => {
    await register("ada", "cok-gizli-parola");
    expect([...store.values()].join()).not.toContain("cok-gizli-parola");
    expect((await register("ADA", "baska-parola")).ok).toBe(false);
  });
});

describe("tarih okuma", () => {
  it.each([
    ["15 Ocak", "2027-01-15T00:00"], ["25 Aralık", "2026-12-25T00:00"], ["15 Ocak 2028 saat 14:30", "2028-01-15T14:30"],
    ["03.02.2027", "2027-02-03T00:00"], ["yarın saat 9.30", "2026-12-23T09:30"], ["iki hafta sonra", "2027-01-05T00:00"], ["yılbaşı", "2027-01-01T00:00"],
  ])("%s", (text, expected) => expect(parseDate(text, NOW)).toBe(expected));
  it.each(["31 Şubat", "bir gün", "45.13.2027"])("%s tarih değildir", (text) => expect(parseDate(text, NOW)).toBeNull());
});

describe("grafik ekseni", () => {
  it.each([[[2, 3.5, 5], [0, 2, 4, 6]], [[-3, 4], [-4, -2, 0, 2, 4]], [[0, 0], [0, 0.5]], [[1200, 4800], [0, 2000, 4000, 6000]]])("%j", (values, ticks) =>
    expect(ticksFor(values)).toEqual(ticks));
  it("çizgi grafiğinde sıfırdan başlamaz", () => {
    expect(ticksFor([71, 70, 68, 69], 4, false)).toEqual([68, 69, 70, 71]);
    expect(ticksFor([70, 70], 4, false)).toEqual([70, 70.5]);
  });
});
