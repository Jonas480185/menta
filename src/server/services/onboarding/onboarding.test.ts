import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { todayInTimezone } from "@/lib/dates";
import { weightEntries } from "@/server/db/schema";
import type { Db } from "@/server/db/create";
import { getDefaultGoalProfile } from "@/server/services/goals";
import { getProfile } from "@/server/services/profile";
import { createTestDb, createTestUser } from "@/test/db";
import { completeOnboarding, type OnboardingInput } from "./index";

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
});

const underweight: OnboardingInput = {
  sex: "female",
  birthDate: "1995-05-01",
  heightCm: 175,
  weightKg: 45,
  targetWeightKg: 35,
  activityLevel: "light",
  goalType: "lose",
  goalPace: "moderate",
  calorieTarget: 2000,
  calorieSource: "manual",
  macroMode: "auto",
};

describe("completeOnboarding without a deficit for underweight", () => {
  it("stores maintenance instead of losing weight", async () => {
    const ctx = await createTestUser(db);
    await completeOnboarding(ctx, underweight);
    expect(await getProfile(ctx)).toMatchObject({
      goalType: "maintain",
      goalPace: null,
      targetWeightKg: null,
    });
  });

  it("refuses a target below maintenance", async () => {
    const ctx = await createTestUser(db);
    await expect(completeOnboarding(ctx, { ...underweight, calorieTarget: 1270 })).rejects.toMatchObject({
      code: "VALIDATION",
    });
    expect(await getDefaultGoalProfile(ctx)).toBeNull();
  });
});

describe("completeOnboarding and the time zone", () => {
  it("stores the browser's time zone and dates the first weight by it", async () => {
    // Kiritimati is UTC+14: its calendar day differs from Berlin's for half of every day.
    const ctx = await createTestUser(db);
    await completeOnboarding(ctx, { ...underweight, goalType: "maintain", timezone: "Pacific/Kiritimati" });
    expect(await getProfile(ctx)).toMatchObject({ timezone: "Pacific/Kiritimati" });
    const [entry] = await ctx.db.select().from(weightEntries).where(eq(weightEntries.userId, ctx.userId));
    expect(entry.date).toBe(todayInTimezone("Pacific/Kiritimati"));
  });

  it("finishes and keeps the default when the browser reports nonsense", async () => {
    const ctx = await createTestUser(db);
    await completeOnboarding(ctx, { ...underweight, goalType: "maintain", timezone: "Mars/Olympus" });
    expect(await getProfile(ctx)).toMatchObject({ timezone: "Europe/Berlin" });
  });
});
