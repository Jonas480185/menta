"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { NumberInput } from "@/components/ui/number-input";
import { Row, RowGroup } from "@/components/settings/row";
import {
  ACTIVITY_LEVELS,
  calculateAge,
  DEFICIT_BLOCK_MESSAGES,
  deficitBlock,
  GOAL_PACES,
  GOAL_TYPES,
  INPUT_LIMITS,
  lowestHealthyWeightKg,
  type ActivityLevel,
  type GoalPace,
  type GoalType,
} from "@/domain/calories";
import { formatNumber } from "@/lib/format";
import { useAction } from "@/lib/use-action";
import { saveProfileAction } from "@/app/(app)/settings/actions";

export interface ProfileFormValues {
  sex: "female" | "male" | "unspecified";
  birthDate: string | null;
  heightCm: number | null;
  targetWeightKg: number | null;
  activityLevel: ActivityLevel;
  goalType: GoalType;
  goalPace: GoalPace | null;
  waterGoalMl: number;
  stepGoal: number;
  timezone: string;
}

const selectClass = "focus-ring h-11 w-full rounded-control border border-input bg-card px-3 text-body";

const outside = (value: number | null, { min, max }: { min: number; max: number }) =>
  value !== null && (value < min || value > max);

const ageOn = (birthDate: string | null, today: string): number | null => {
  if (!birthDate) return null;
  try {
    return calculateAge(birthDate, today);
  } catch {
    return null;
  }
};

export function ProfileForm({
  initial,
  today,
  weightKg,
  timezones,
}: {
  initial: ProfileFormValues;
  today: string;
  weightKg: number | null;
  timezones: string[];
}) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const set = <K extends keyof ProfileFormValues>(k: K, val: ProfileFormValues[K]) =>
    setV((s) => ({ ...s, [k]: val }));
  const save = useAction(saveProfileAction, {
    onSuccess: (r) => {
      toast.success(`Gespeichert · Erhaltungsbedarf ${formatNumber(r.tdee)} kcal`, {
        description: "Dein Kalorienziel passt du unter „Ziele“ an.",
      });
      router.refresh();
    },
  });

  const age = ageOn(v.birthDate, today);
  const ageError = v.birthDate !== null && (age === null || outside(age, INPUT_LIMITS.ageYears));
  const bodyBlock = deficitBlock({ ageYears: ageError ? null : age, heightCm: v.heightCm, weightKg });
  const goalType: GoalType = v.goalType === "lose" && bodyBlock ? "maintain" : v.goalType;
  const targetTooLow =
    goalType === "lose" &&
    v.targetWeightKg !== null &&
    deficitBlock({ heightCm: v.heightCm, targetWeightKg: v.targetWeightKg }) !== null;
  const blocked =
    ageError ||
    outside(v.heightCm, INPUT_LIMITS.heightCm) ||
    (goalType !== "maintain" && (outside(v.targetWeightKg, INPUT_LIMITS.weightKg) || targetTooLow)) ||
    outside(v.waterGoalMl, { min: 500, max: 6000 }) ||
    outside(v.stepGoal, { min: 0, max: 50000 });

  return (
    <form
      className="flex flex-col gap-section"
      onSubmit={(e) => {
        e.preventDefault();
        if (blocked) return;
        void save.execute({
          ...v,
          goalType,
          birthDate: v.birthDate ?? undefined,
          heightCm: v.heightCm ?? undefined,
          goalPace: goalType === "maintain" ? null : (v.goalPace ?? "moderate"),
        });
      }}
    >
      <RowGroup title="Körper">
        <Row label="Geschlecht">
          <select
            className={selectClass}
            value={v.sex}
            onChange={(e) => set("sex", e.target.value as ProfileFormValues["sex"])}
          >
            <option value="female">Weiblich</option>
            <option value="male">Männlich</option>
            <option value="unspecified">Keine Angabe</option>
          </select>
        </Row>
        <Row label="Geburtsdatum">
          <input
            type="date"
            className={selectClass}
            max={today}
            aria-invalid={ageError || undefined}
            value={v.birthDate ?? ""}
            onChange={(e) => set("birthDate", e.target.value || null)}
          />
          {ageError && (
            <p role="alert" className="text-body-sm text-destructive">
              Menta ist für Menschen von {INPUT_LIMITS.ageYears.min} bis {INPUT_LIMITS.ageYears.max} Jahren.
            </p>
          )}
        </Row>
        <Row label="Größe">
          <NumberInput
            value={v.heightCm}
            onValueChange={(x) => set("heightCm", x)}
            {...INPUT_LIMITS.heightCm}
            unit="cm"
            aria-label="Größe"
          />
        </Row>
        <Row label="Aktivität">
          <select
            className={selectClass}
            value={v.activityLevel}
            onChange={(e) => set("activityLevel", e.target.value as ActivityLevel)}
          >
            {ACTIVITY_LEVELS.map((a) => (
              <option key={a.id} value={a.id}>
                {a.label}
              </option>
            ))}
          </select>
        </Row>
      </RowGroup>

      <RowGroup title="Ziel">
        <Row label="Richtung">
          <select
            className={selectClass}
            value={goalType}
            onChange={(e) => set("goalType", e.target.value as GoalType)}
          >
            {GOAL_TYPES.filter((g) => g.id !== "lose" || !bodyBlock).map((g) => (
              <option key={g.id} value={g.id}>
                {g.label}
              </option>
            ))}
          </select>
          {bodyBlock && <p className="text-body-sm text-pretty">{DEFICIT_BLOCK_MESSAGES[bodyBlock]}</p>}
        </Row>
        {goalType !== "maintain" && (
          <>
            <Row label="Tempo">
              <select
                className={selectClass}
                value={v.goalPace ?? "moderate"}
                onChange={(e) => set("goalPace", e.target.value as GoalPace)}
              >
                {GOAL_PACES.filter((p) => p.goal === goalType).map((p) => (
                  <option key={p.pace} value={p.pace}>
                    {/* The full label does not fit the control column. */}
                    {p.shortLabel}, ≈ {formatNumber(p.approxWeeklyKg, { maxFractionDigits: 2 })} kg pro Woche
                  </option>
                ))}
              </select>
            </Row>
            <Row label="Zielgewicht">
              <NumberInput
                value={v.targetWeightKg}
                onValueChange={(x) => set("targetWeightKg", x)}
                {...INPUT_LIMITS.weightKg}
                decimals={1}
                unit="kg"
                aria-label="Zielgewicht"
              />
              {targetTooLow && v.heightCm && (
                <p role="alert" className="text-body-sm text-destructive">
                  Unter dem Normalbereich (BMI unter 18,5). Für deine Größe sind es mindestens{" "}
                  {formatNumber(lowestHealthyWeightKg(v.heightCm), { maxFractionDigits: 1 })} kg.
                </p>
              )}
            </Row>
          </>
        )}
      </RowGroup>

      <RowGroup title="Tagesziele">
        <Row label="Wasser">
          <NumberInput
            value={v.waterGoalMl}
            onValueChange={(x) => set("waterGoalMl", x ?? 2500)}
            min={500}
            max={6000}
            step={250}
            unit="ml"
            aria-label="Wasserziel"
          />
        </Row>
        <Row label="Schritte">
          <NumberInput
            value={v.stepGoal}
            onValueChange={(x) => set("stepGoal", x ?? 8000)}
            min={0}
            max={50000}
            step={500}
            aria-label="Schrittziel"
          />
        </Row>
      </RowGroup>

      <RowGroup title="Tag und Uhrzeit">
        <Row label="Zeitzone">
          <select
            className={selectClass}
            value={v.timezone}
            onChange={(e) => set("timezone", e.target.value)}
          >
            {timezones.map((zone) => (
              <option key={zone} value={zone}>
                {zone.replaceAll("_", " ")}
              </option>
            ))}
          </select>
        </Row>
      </RowGroup>

      <Button
        type="submit"
        size="lg"
        loading={save.isPending}
        disabled={blocked}
        className="sm:self-end sm:px-12"
      >
        Speichern
      </Button>
    </form>
  );
}
