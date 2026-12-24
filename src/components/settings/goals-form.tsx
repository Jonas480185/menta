"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { NumberInput } from "@/components/ui/number-input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { ruledList } from "@/components/ui/tokens";
import { computeMacroTargets, MACRO_PRESETS, type MacroPercents } from "@/domain/macros";
import { formatNumber } from "@/lib/format";
import { MacroSplit } from "@/components/recipes/macro-split";
import { useAction } from "@/lib/use-action";
import { cn } from "@/lib/utils";
import { addDayProfileAction, archiveDayProfileAction, saveGoalsAction } from "@/app/(app)/settings/actions";

type Mode = "percent" | "grams" | "auto";
const WEEKDAYS = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
const KINDS = [
  { value: "training", label: "Trainingstag" },
  { value: "rest", label: "Ruhetag" },
  { value: "high_carb", label: "High Carb" },
  { value: "low_carb", label: "Low Carb" },
  { value: "refeed", label: "Refeed" },
] as const;

export interface GoalsFormProps {
  current: { calorieTarget: number; macroMode: Mode; proteinG: number; carbsG: number; fatG: number; percents: MacroPercents | null } | null;
  calculated: { tdee: number; target: number } | null;
  auto: { weightKg: number; goal: "lose" | "maintain" | "gain"; activityLevel: "sedentary" | "light" | "moderate" | "active" | "very_active"; heightCm: number | null; targetWeightKg: number | null } | null;
  dayProfiles: { id: string; name: string; calorieTarget: number; proteinG: number; carbsG: number; fatG: number; weekdays: number[] }[];
}

export function GoalsForm({ current, calculated, auto, dayProfiles }: GoalsFormProps) {
  const router = useRouter();
  const [kcal, setKcal] = useState<number | null>(current?.calorieTarget ?? calculated?.target ?? 2000);
  const [mode, setMode] = useState<Mode>(current?.macroMode ?? "auto");
  const [percents, setPercents] = useState<MacroPercents>(current?.percents ?? { protein: 30, carbs: 40, fat: 30 });
  const [proteinG, setProteinG] = useState<number | null>(current?.proteinG ?? 150);
  const [fatG, setFatG] = useState<number | null>(current?.fatG ?? 70);
  const [kind, setKind] = useState<(typeof KINDS)[number]["value"]>("training");
  const [weekdays, setWeekdays] = useState<number[]>([]);

  const preview = useMemo(() => {
    const k = kcal ?? 0;
    try {
      if (mode === "percent") return computeMacroTargets({ mode, kcal: k, percents });
      if (mode === "grams") return computeMacroTargets({ mode, kcal: k, proteinG: proteinG ?? 0, fatG: fatG ?? 0 });
      if (!auto) return { error: "Für die Empfehlung fehlt dein Gewicht." };
      return computeMacroTargets({ mode, kcal: k, ...auto });
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [kcal, mode, percents, proteinG, fatG, auto]);

  const refresh = () => router.refresh();
  const save = useAction(saveGoalsAction, { onSuccess: () => { toast.success("Ziele gespeichert"); refresh(); } });
  const addProfile = useAction(addDayProfileAction, { onSuccess: () => { toast.success("Tagesprofil angelegt"); setWeekdays([]); refresh(); } });
  const archive = useAction(archiveDayProfileAction, { onSuccess: refresh });

  const submit = () => {
    if (!kcal || "error" in preview) return;
    void save.execute({
      calorieTarget: Math.round(kcal),
      calorieSource: calculated && Math.round(kcal) === Math.round(calculated.target) ? "calculated" : "manual",
      macroMode: mode,
      percents: mode === "percent" ? percents : undefined,
      grams: mode === "grams" ? { proteinG: proteinG ?? 0, fatG: fatG ?? 0 } : undefined,
    } as Parameters<typeof saveGoalsAction>[0]);
  };

  return (
    <div className="grid gap-section lg:grid-cols-2 lg:items-start lg:gap-16">
      <div className="flex flex-col gap-section">
      <section className="space-y-3">
        <h2 className="text-heading">Kalorienziel</h2>
        {calculated && (
          <div>
            <p className="text-body-sm text-muted-foreground">
              Geschätzter Erhaltungsbedarf {formatNumber(calculated.tdee)} kcal, empfohlenes Ziel{" "}
              {formatNumber(calculated.target)} kcal.
            </p>
            <button
              type="button"
              className="focus-ring inline-flex min-h-11 items-center rounded-xs text-body-sm font-semibold text-primary-strong hover:underline"
              onClick={() => setKcal(Math.round(calculated.target))}
            >
              Empfehlung übernehmen
            </button>
          </div>
        )}
        <NumberInput value={kcal} onValueChange={setKcal} min={800} max={10000} step={50} unit="kcal" aria-label="Kalorienziel" />
      </section>

      <section className="space-y-4">
        <h2 className="text-heading">Makros</h2>
        <SegmentedControl<Mode>
          block
          value={mode}
          onValueChange={setMode}
          aria-label="Makro-Modus"
          options={[
            { value: "auto", label: "Empfehlung" },
            { value: "percent", label: "Prozent" },
            { value: "grams", label: "Gramm" },
          ]}
        />
        {mode === "percent" && (
          <>
            <div className="flex flex-wrap gap-2">
              {MACRO_PRESETS.map((p) => (
                <Button key={p.id} size="sm" variant="secondary" onClick={() => setPercents(p.percents)}>
                  {p.label}
                </Button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(["protein", "carbs", "fat"] as const).map((k) => (
                <label key={k} className="block">
                  <span className="mb-1.5 block text-body-sm font-medium">{{ protein: "Protein", carbs: "KH", fat: "Fett" }[k]}</span>
                  <NumberInput aria-label={k} value={percents[k]} onValueChange={(v) => setPercents((p) => ({ ...p, [k]: v ?? 0 }))} min={0} max={100} unit="%" />
                </label>
              ))}
            </div>
          </>
        )}
        {mode === "grams" && (
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="mb-1.5 block text-body-sm font-medium">Protein</span>
              <NumberInput aria-label="Protein (g)" value={proteinG} onValueChange={setProteinG} min={0} max={500} unit="g" />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-body-sm font-medium">Fett</span>
              <NumberInput aria-label="Fett (g)" value={fatG} onValueChange={setFatG} min={0} max={300} unit="g" />
            </label>
          </div>
        )}
        {"error" in preview ? (
          <p className="text-body-sm text-destructive">{preview.error}</p>
        ) : (
          <div className="border-t border-border pt-4">
            <MacroSplit {...preview.macros} />
            <p className="tabular mt-3 text-caption text-muted-foreground">
              Zusammen {formatNumber(preview.macroKcal)} kcal
            </p>
          </div>
        )}
        <Button block onClick={submit} loading={save.isPending} disabled={"error" in preview}>
          Ziele speichern
        </Button>
      </section>
      </div>

      <section className="space-y-4">
        <h2 className="text-heading">Tagesprofile</h2>
        <p className="text-body-sm text-muted-foreground">
          Andere Ziele an bestimmten Wochentagen, z. B. mehr Kohlenhydrate an Trainingstagen.
        </p>
        {dayProfiles.length > 0 && (
        <ul className={ruledList}>
          {dayProfiles.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-2 py-3">
              <div>
                <div className="text-body font-medium">{p.name}</div>
                <div className="tabular text-body-sm text-muted-foreground">
                  {formatNumber(p.calorieTarget)} kcal · {p.weekdays.map((d) => WEEKDAYS[d - 1]).join(", ") || "kein Wochentag"}
                </div>
              </div>
              <Button size="icon" variant="ghost" aria-label={`${p.name} entfernen`} onClick={() => archive.execute(p.id)}>
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
        )}
        <label className="block">
          <span className="mb-1.5 block text-body-sm font-medium">Neues Profil</span>
          <select
            aria-label="Profiltyp"
            value={kind}
            onChange={(e) => setKind(e.target.value as typeof kind)}
            className="focus-ring h-11 w-full rounded-control border border-input bg-card px-3 text-body"
          >
            {KINDS.map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </select>
        </label>
        <div className="flex gap-1" role="group" aria-label="Wochentage">
          {WEEKDAYS.map((d, i) => {
            const on = weekdays.includes(i + 1);
            return (
              <button
                key={d}
                type="button"
                aria-pressed={on}
                onClick={() => setWeekdays((w) => (on ? w.filter((x) => x !== i + 1) : [...w, i + 1]))}
                className={cn(
                  "focus-ring h-11 min-w-0 flex-1 rounded-control border text-body-sm font-medium",
                  on ? "border-foreground bg-secondary" : "border-border text-muted-foreground hover:bg-accent",
                )}
              >
                {d}
              </button>
            );
          })}
        </div>
        <Button variant="soft" block loading={addProfile.isPending} onClick={() => addProfile.execute({ kind, weekdays })}>
          Tagesprofil hinzufügen
        </Button>
      </section>
    </div>
  );
}
