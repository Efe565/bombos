/**
 * Golden set'i gerçek Gemini'ye sorar. Anahtar ortam değişkeninden ya da .env dosyasından okunur (.env commit edilmez):
 *   GEMINI_API_KEY=... npm run test:golden:live
 * Her niyet iki kez sorulur: doğruluk ve iki yanıtın birebir aynı olup olmadığı ölçülür. Sonuç tests/golden-live.md dosyasına yazılır.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { EngineError, type Decision } from "../src/engine/decision.ts";
import { askGemini, MODEL } from "../src/engine/gemini.ts";

type Case = { id: string; intent: string; expected: Record<string, unknown>; check: string[] };
const golden = JSON.parse(readFileSync(new URL("../tests/golden.json", import.meta.url), "utf8")) as { now: string; timezone: string; cases: Case[] };
const key = process.env.GEMINI_API_KEY;
if (!key) {
  console.error("GEMINI_API_KEY yok. .env dosyasına GEMINI_API_KEY=... yazıp yeniden çalıştır.");
  process.exit(1);
}

const ctx = { now: new Date(golden.now), timezone: golden.timezone, boxes: [], view: "wide" as const, focusId: null, pending: null };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Büyük/küçük harf, www ve sondaki / farkı hata sayılmaz. */
const normalize = (value: unknown) =>
  JSON.stringify(value ?? null).toLocaleLowerCase("tr").replaceAll("://www.", "://").replace(/\/"/g, '"').replace(/\."/g, '"');

async function ask(intent: string): Promise<Decision | string> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await askGemini(intent, ctx, key!);
    } catch (error) {
      if (!(error instanceof EngineError)) throw error;
      if (error.code === "bad-key") {
        console.error(error.message);
        process.exit(1);
      }
      if (error.code !== "quota" || attempt === 2) return `${error.code}: ${error.detail.replaceAll(key!, "***").slice(0, 120)}`; // hata metni anahtarı içerebilir
      await sleep(15_000);
    }
  }
}

async function run(c: Case) {
  const [one, two] = [await ask(c.intent), await ask(c.intent)];
  const box = typeof one !== "string" && one.action === "create" ? (one.box as Record<string, unknown>) : null;
  const wrong = box ? c.check.filter((f) => normalize(box[f]) !== normalize(c.expected[f])) : [];
  const got = box ? String(box.type) : typeof one === "string" ? one : one.action;
  const same = JSON.stringify(one) === JSON.stringify(two);
  return { id: c.id, type: got === c.expected.type, got, wrong, same };
}

const rows: Awaited<ReturnType<typeof run>>[] = [];
const queue = [...golden.cases];
await Promise.all([0, 1].map(async () => {
  for (let c; (c = queue.shift()); ) rows.push(await run(c));
}));
rows.sort((a, b) => golden.cases.findIndex((c) => c.id === a.id) - golden.cases.findIndex((c) => c.id === b.id));

const total = rows.length;
const typeOk = rows.filter((r) => r.type).length;
const fieldsOk = rows.filter((r) => r.type && !r.wrong.length).length;
const report = `# Golden set, gerçek Gemini

Model: \`${MODEL}\` · ${new Date().toISOString().slice(0, 10)}

- Tür doğru: ${typeOk}/${total}
- Denetlenen alanların hepsi doğru: ${fieldsOk}/${total}
- İki çağrıda birebir aynı yanıt: ${rows.filter((r) => r.same).length}/${total}

| Niyet | Gelen tür | Yanlış alan | İki yanıt aynı mı |
|---|---|---|---|
${rows.map((r) => `| ${r.id} | ${r.got}${r.type ? "" : " (yanlış)"} | ${r.wrong.join(", ") || "yok"} | ${r.same ? "evet" : "hayır"} |`).join("\n")}
`;
writeFileSync(new URL("../tests/golden-live.md", import.meta.url), report);
console.log(report);
process.exit(typeOk === total ? 0 : 1);
