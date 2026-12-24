import { describe, expect, it } from "vitest";
import { IsoDateSchema } from "./activity";
import { isoDateSchema } from "./weight";

describe("date schemas", () => {
  it.each([
    ["activity and water", IsoDateSchema],
    ["weight", isoDateSchema],
  ])("%s reject days that do not exist", (_name, schema) => {
    expect(schema.safeParse("2026-02-28").success).toBe(true);
    expect(schema.safeParse("2026-02-31").success).toBe(false);
  });
});
