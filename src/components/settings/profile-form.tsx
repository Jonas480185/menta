"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { NumberInput } from "@/components/ui/number-input";
import { Row, RowGroup } from "@/components/settings/row";
import { ACTIVITY_LEVELS, GOAL_PACES, GOAL_TYPES, type ActivityLevel, type GoalPace, type GoalType } from "@/domain/calories";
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
}

const selectClass = "focus-ring h-11 w-full rounded-control border border-input bg-card px-3 text-body";

export function ProfileForm({ initial }: { initial: ProfileFormValues }) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const set = <K extends keyof ProfileFormValues>(k: K, val: ProfileFormValues[K]) => setV((s) => ({ ...s, [k]: val }));
  const save = useAction(saveProfileAction, {
    onSuccess: (r) => {
      toast.success(`Gespeichert · Erhaltungsbedarf ${formatNumber(r.tdee)} kcal`, {
        description: "Dein Kalorienziel passt du unter „Ziele“ an.",
      });
      router.refresh();
    },
  });

  return (
    <form
      className="flex flex-col gap-section"
      onSubmit={(e) => {
        e.preventDefault();
        void save.execute({
          ...v,
          birthDate: v.birthDate ?? undefined,
          heightCm: v.heightCm ?? undefined,
          goalPace: v.goalType === "maintain" ? null : (v.goalPace ?? "moderate"),
        });
      }}
    >
      <RowGroup title="Körper">
        <Row label="Geschlecht">
          <select className={selectClass} value={v.sex} onChange={(e) => set("sex", e.target.value as ProfileFormValues["sex"])}>
            <option value="female">Weiblich</option>
            <option value="male">Männlich</option>
            <option value="unspecified">Keine Angabe</option>
          </select>
        </Row>
        <Row label="Geburtsdatum">
          <input type="date" className={selectClass} value={v.birthDate ?? ""} onChange={(e) => set("birthDate", e.target.value || null)} />
        </Row>
        <Row label="Größe">
          <NumberInput value={v.heightCm} onValueChange={(x) => set("heightCm", x)} min={100} max={250} unit="cm" aria-label="Größe" />
        </Row>
        <Row label="Aktivität">
          <select className={selectClass} value={v.activityLevel} onChange={(e) => set("activityLevel", e.target.value as ActivityLevel)}>
            {ACTIVITY_LEVELS.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
          </select>
        </Row>
      </RowGroup>

      <RowGroup title="Ziel">
        <Row label="Richtung">
          <select className={selectClass} value={v.goalType} onChange={(e) => set("goalType", e.target.value as GoalType)}>
            {GOAL_TYPES.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
          </select>
        </Row>
        {v.goalType !== "maintain" && (
          <>
            <Row label="Tempo">
              <select className={selectClass} value={v.goalPace ?? "moderate"} onChange={(e) => set("goalPace", e.target.value as GoalPace)}>
                {GOAL_PACES.filter((p) => p.goal === v.goalType).map((p) => <option key={p.pace} value={p.pace}>{p.label}</option>)}
              </select>
            </Row>
            <Row label="Zielgewicht">
              <NumberInput value={v.targetWeightKg} onValueChange={(x) => set("targetWeightKg", x)} min={30} max={300} decimals={1} unit="kg" aria-label="Zielgewicht" />
            </Row>
          </>
        )}
      </RowGroup>

      <RowGroup title="Tagesziele">
        <Row label="Wasser">
          <NumberInput value={v.waterGoalMl} onValueChange={(x) => set("waterGoalMl", x ?? 2500)} min={500} max={6000} step={250} unit="ml" aria-label="Wasserziel" />
        </Row>
        <Row label="Schritte">
          <NumberInput value={v.stepGoal} onValueChange={(x) => set("stepGoal", x ?? 8000)} min={0} max={50000} step={500} aria-label="Schrittziel" />
        </Row>
      </RowGroup>

      <Button type="submit" size="lg" loading={save.isPending} className="sm:self-end sm:px-12">
        Speichern
      </Button>
    </form>
  );
}
