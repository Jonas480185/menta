import { eq } from "drizzle-orm";
import { z } from "zod";
import { inTransaction, type ServiceContext } from "@/server/context";
import { userProfiles } from "@/server/db/schema";
import { calculateAge, deficitBlock, TimezoneSchema } from "@/domain/calories";
import { todayInTimezone } from "@/lib/dates";
import { updateProfile } from "@/server/services/profile";
import { assertTargetAllowed, recalculateAndStore } from "@/server/services/calories";
import { upsertDefaultGoalProfile } from "@/server/services/goals";
import { refreshTargetsFrom } from "@/server/services/nutrition";
import { upsertWeight } from "@/server/services/weight";

export const onboardingSchema = z.object({
  sex: z.enum(["female", "male", "unspecified"]),
  birthDate: z.string(),
  heightCm: z.number().min(50).max(300),
  weightKg: z.number().min(20).max(400),
  targetWeightKg: z.number().min(20).max(400).nullable(),
  activityLevel: z.enum(["sedentary", "light", "moderate", "active", "very_active"]),
  goalType: z.enum(["lose", "maintain", "gain"]),
  goalPace: z.enum(["slow", "moderate", "fast"]).nullable(),
  calorieTarget: z.number().int().min(800).max(10000),
  calorieSource: z.enum(["calculated", "manual"]),
  macroMode: z.enum(["percent", "grams", "auto"]),
  percents: z.object({ protein: z.number(), carbs: z.number(), fat: z.number() }).optional(),
  grams: z.object({ proteinG: z.number(), fatG: z.number() }).optional(),
  /** IANA name as the browser reports it; decides which calendar day "today" is. */
  timezone: z.string().optional(),
});
export type OnboardingInput = z.infer<typeof onboardingSchema>;

/**
 * Persists everything collected in onboarding in one transaction:
 * body data → weight entry → BMR/TDEE → default goal profile → today's targets → done flag.
 */
export async function completeOnboarding(ctx: ServiceContext, raw: OnboardingInput): Promise<void> {
  const input = onboardingSchema.parse(raw);
  // A zone the server cannot read must not stop the onboarding: the current one stays.
  const zone = TimezoneSchema.safeParse(input.timezone);
  const timezone = zone.success ? zone.data : ctx.timezone;
  await inTransaction({ ...ctx, timezone }, async (tx) => {
    const today = todayInTimezone(tx.timezone);
    const blocked =
      input.goalType === "lose" &&
      !!deficitBlock({
        ...input,
        ageYears: ageFrom(input.birthDate, today),
      });
    const goalType = blocked ? "maintain" : input.goalType;
    await updateProfile(tx, {
      sex: input.sex,
      birthDate: input.birthDate,
      heightCm: input.heightCm,
      startWeightKg: input.weightKg,
      targetWeightKg: goalType === "maintain" ? null : input.targetWeightKg,
      activityLevel: input.activityLevel,
      goalType,
      goalPace: goalType === "maintain" ? null : input.goalPace,
      timezone,
    });
    await upsertWeight(tx, { date: today, weightKg: input.weightKg });
    await recalculateAndStore(tx);
    await assertTargetAllowed(tx, input.calorieTarget);
    await upsertDefaultGoalProfile(tx, {
      calorieTarget: input.calorieTarget,
      calorieSource: input.calorieSource,
      macroMode: input.macroMode,
      percents: input.macroMode === "percent" ? input.percents : undefined,
      grams: input.macroMode === "grams" ? input.grams : undefined,
    });
    await refreshTargetsFrom(tx, today);
    await tx.db
      .update(userProfiles)
      .set({ onboardingCompletedAt: new Date() })
      .where(eq(userProfiles.userId, tx.userId));
  });
}

/** An unreadable date is left to the profile validation, which words the error. */
function ageFrom(birthDate: string, today: string): number | null {
  try {
    return calculateAge(birthDate, today);
  } catch {
    return null;
  }
}
