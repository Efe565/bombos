import { describe, expect, it } from "vitest";
import { askLocal } from "../../src/engine/local.ts";
import { boxDefSchema } from "../../src/lib/schema.ts";
import golden from "../golden.json";
import { ctx } from "./fixtures.ts";

const context = ctx({ now: new Date(golden.now), timezone: golden.timezone });

describe("golden set", () => {
  it("10 niyet içerir ve katalogdaki her türü en az bir kez dener", () => {
    expect(golden.cases).toHaveLength(10);
    expect(new Set(golden.cases.map((c) => c.expected.type)).size).toBe(8);
  });

  describe.each(golden.cases)("$id", ({ intent, expected }) => {
    it("beklenen tanım şemaya uyar", () => {
      expect(boxDefSchema.parse(expected)).toEqual(expected);
    });
    it("kural motoru doğru türü seçer ve parametreleri doldurur", () => {
      const decision = askLocal(intent, context);
      if (decision.action !== "create") throw new Error(`create beklenirken ${decision.action}: ${decision.message}`);
      expect(decision.box.type).toBe(expected.type);
      expect(decision.box).toEqual(expected);
    });
  });
});
