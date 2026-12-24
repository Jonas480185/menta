"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NumberInput } from "@/components/ui/number-input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { type MiloMood } from "@/components/mascot/milo";
import { BandBalance, MacroMeters, Tagesband } from "@/components/day-band";
import { MacroSplit } from "@/components/recipes/macro-split";
import { MiloBuddy } from "@/components/mascot/milo-buddy";
import {
  ACTIVITY_LEVELS,
  GOAL_PACES,
  GOAL_TYPES,
  calculateAge,
  calculateCalories,
  type ActivityLevel,
  type GoalPace,
  type GoalType,
} from "@/domain/calories";
import { computeDayBand } from "@/domain/day-band";
import { EXAMPLE_DAY } from "@/domain/day-band/example";
import { computeMacroTargets, MACRO_PRESETS, type MacroPercents } from "@/domain/macros";
import { formatKcal, formatNumber } from "@/lib/format";
import { useAction } from "@/lib/use-action";
import { completeOnboardingAction } from "@/app/onboarding/actions";
import { Calculation } from "./calculation";
import { ChoiceList, Field } from "./parts";

type Sex = "female" | "male" | "unspecified";
const STEPS = ["welcome", "goal", "body", "activity", "weightGoal", "calories", "macros", "review"] as const;
type Step = (typeof STEPS)[number];

const QUESTIONS: Record<Exclude<Step, "welcome" | "review">, { title: string; why: string }> = {
  goal: { title: "Was ist dein Ziel?", why: "Davon hängt ab, ob dein Tagesziel unter oder über deinem Verbrauch liegt." },
  body: { title: "Ein paar Eckdaten", why: "Daraus schätze ich, was dein Körper in Ruhe verbraucht." },
  activity: { title: "Wie aktiv ist dein Alltag?", why: "Denk an einen normalen Tag. Sport kannst du später einzeln eintragen." },
  weightGoal: { title: "Zielgewicht & Tempo", why: "Ein moderates Tempo ist leichter durchzuhalten." },
  calories: { title: "Dein Kalorienziel", why: "So komme ich darauf. Alle Werte sind Schätzungen." },
  macros: { title: "Makros", why: "Wie sich dein Ziel auf Protein, Kohlenhydrate und Fett verteilt." },
};

const MOOD: Record<Step, MiloMood> = {
  welcome: "happy",
  goal: "thinking",
  body: "neutral",
  activity: "encouraging",
  weightGoal: "thinking",
  calories: "thinking",
  macros: "neutral",
  review: "goal_reached",
};

export function OnboardingWizard({ today }: { today: string }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("welcome");
  const [goalType, setGoalType] = useState<GoalType>("lose");
  const [pace, setPace] = useState<GoalPace>("moderate");
  const [sex, setSex] = useState<Sex>("unspecified");
  const [birthDate, setBirthDate] = useState("1995-01-01");
  const [heightCm, setHeight] = useState<number | null>(175);
  const [weightKg, setWeight] = useState<number | null>(80);
  const [targetKg, setTarget] = useState<number | null>(75);
  const [activity, setActivity] = useState<ActivityLevel>("light");
  const [manualKcal, setManualKcal] = useState<number | null>(null);
  const [macroMode, setMacroMode] = useState<"auto" | "percent" | "grams">("auto");
  const [percents, setPercents] = useState<MacroPercents>({ protein: 30, carbs: 40, fat: 30 });
  const [grams, setGrams] = useState<{ proteinG: number | null; fatG: number | null }>({ proteinG: 150, fatG: 70 });

  const age = useMemo(() => {
    try {
      return calculateAge(birthDate, today);
    } catch {
      return null;
    }
  }, [birthDate, today]);

  const calc = useMemo(() => {
    if (!age || !heightCm || !weightKg) return null;
    try {
      return calculateCalories(
        { ageYears: age, sex, heightCm, weightKg, activityLevel: activity },
        { type: goalType, pace: goalType === "maintain" ? null : pace, targetWeightKg: targetKg },
      );
    } catch {
      return null;
    }
  }, [age, sex, heightCm, weightKg, activity, goalType, pace, targetKg]);

  const kcal = manualKcal ?? (calc ? Math.round(calc.target) : 2000);
  const macros = useMemo(() => {
    try {
      if (macroMode === "percent") return computeMacroTargets({ mode: "percent", kcal, percents });
      if (macroMode === "grams")
        return computeMacroTargets({ mode: "grams", kcal, proteinG: grams.proteinG ?? 0, fatG: grams.fatG ?? 0 });
      return computeMacroTargets({ mode: "auto", kcal, weightKg: weightKg ?? 70, targetWeightKg: targetKg, heightCm, goal: goalType, activityLevel: activity });
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [macroMode, kcal, percents, grams, weightKg, targetKg, heightCm, goalType, activity]);

  const finish = useAction(completeOnboardingAction, {
    onSuccess: () => {
      router.replace("/today");
      router.refresh();
    },
  });

  // Maintaining has no target weight to ask for.
  const steps = STEPS.filter((s) => s !== "weightGoal" || goalType !== "maintain");
  const i = steps.indexOf(step);
  const next = () => setStep(steps[i + 1]!);
  const back = () => setStep(steps[i - 1]!);

  // A new step starts at its heading, for screen readers and keyboard users alike.
  const content = useRef<HTMLDivElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (step !== "welcome") moved.current = true;
    if (!moved.current) return;
    window.scrollTo(0, 0);
    content.current?.querySelector("h1")?.focus({ preventScroll: true });
  }, [step]);

  const paceLabel =
    goalType === "maintain" ? null : (GOAL_PACES.find((p) => p.goal === goalType && p.pace === pace)?.label ?? null);
  const canNext =
    (step !== "body" || (age != null && age >= 14 && !!heightCm && !!weightKg)) &&
    (step !== "macros" || !("error" in macros)) &&
    (step !== "weightGoal" || !!targetKg);

  const submit = () => {
    if ("error" in macros || !weightKg || !heightCm) return;
    void finish.execute({
      sex,
      birthDate,
      heightCm,
      weightKg,
      targetWeightKg: goalType === "maintain" ? null : targetKg,
      activityLevel: activity,
      goalType,
      goalPace: goalType === "maintain" ? null : pace,
      calorieTarget: kcal,
      calorieSource: manualKcal != null ? "manual" : "calculated",
      macroMode,
      percents: macroMode === "percent" ? percents : undefined,
      grams: macroMode === "grams" ? { proteinG: grams.proteinG ?? 0, fatG: grams.fatG ?? 0 } : undefined,
    });
  };

  const m = "error" in macros ? null : macros.macros;
  const belowFloor = manualKcal != null && calc != null && goalType === "lose" && manualKcal < calc.floorKcal;

  return (
    <div className="flex flex-1 flex-col lg:flex-none">
      <div className="mb-6 flex h-11 items-center gap-3">
        {i > 0 && (
          <Button variant="ghost" size="icon" aria-label="Zurück" onClick={back} className="-ml-3">
            <ArrowLeft />
          </Button>
        )}
        {i > 0 && (
          <div
            role="progressbar"
            aria-label="Fortschritt"
            aria-valuenow={i}
            aria-valuemin={0}
            aria-valuemax={steps.length - 1}
            aria-valuetext={`Schritt ${i} von ${steps.length - 1}`}
            className="flex flex-1 gap-0.5 overflow-hidden rounded-full"
          >
            {steps.slice(1).map((s, index) => (
              <span key={s} className={index < i ? "h-1.5 flex-1 bg-primary" : "h-1.5 flex-1 bg-band-free"} />
            ))}
          </div>
        )}
      </div>

      <div ref={content} className="flex flex-1 flex-col gap-6 lg:flex-none [&_h1]:outline-none">
        {step === "welcome" && (
          <>
            <MiloBuddy mood={MOOD.welcome} size={112} className="self-start" />
            <div>
              <h1 tabIndex={-1} className="text-display text-balance">
                Willkommen bei Menta
              </h1>
              <p className="mt-3 text-body text-pretty text-muted-foreground">
                Ich bin Milo. In ein paar Schritten rechnen wir dein Tagesziel aus, und du siehst, wie. Alles bleibt
                änderbar.
              </p>
            </div>
            <figure className="border-t border-border pt-5">
              <figcaption className="mb-3 text-body-sm text-pretty text-muted-foreground">
                Dein Tag wird ein Band, so breit wie dein Ziel. Jede Mahlzeit füllt ein Stück. Ein Beispiel:
              </figcaption>
              <Tagesband geometry={computeDayBand(EXAMPLE_DAY)} size="md" />
            </figure>
          </>
        )}

        {step !== "welcome" && step !== "review" && (
          <Question key={step} mood={MOOD[step]} title={QUESTIONS[step].title} why={QUESTIONS[step].why} />
        )}

        {step === "goal" && (
          <ChoiceList
            label="Ziel"
            name="goal"
            value={goalType}
            onChange={setGoalType}
            options={GOAL_TYPES.map((g) => ({ value: g.id, title: g.label, description: g.description }))}
          />
        )}

        {step === "body" && (
          <div className="space-y-5">
            <div>
              <p className="mb-1.5 text-body-sm font-medium">Geschlecht</p>
              <SegmentedControl<Sex>
                block
                value={sex}
                onValueChange={setSex}
                aria-label="Geschlecht"
                options={[
                  { value: "female", label: "Weiblich" },
                  { value: "male", label: "Männlich" },
                  { value: "unspecified", label: "Keine Angabe" },
                ]}
              />
              <p className="mt-1.5 text-caption text-muted-foreground">
                Optional. Mit Angabe wird die Schätzung etwas genauer.
              </p>
            </div>
            <Field label="Geburtsdatum">
              <input
                type="date"
                value={birthDate}
                max={today}
                onChange={(e) => setBirthDate(e.target.value)}
                className="focus-ring h-11 w-full rounded-control border border-input bg-card px-3.5 text-body"
              />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Größe">
                <NumberInput value={heightCm} onValueChange={setHeight} min={100} max={250} unit="cm" aria-label="Größe" />
              </Field>
              <Field label="Aktuelles Gewicht">
                <NumberInput value={weightKg} onValueChange={setWeight} min={30} max={300} decimals={1} step={0.1} unit="kg" aria-label="Gewicht" />
              </Field>
            </div>
          </div>
        )}

        {step === "activity" && (
          <ChoiceList
            label="Aktivität"
            name="activity"
            value={activity}
            onChange={setActivity}
            options={ACTIVITY_LEVELS.map((a) => ({ value: a.id, title: a.label, description: a.description }))}
          />
        )}

        {step === "weightGoal" && (
          <div className="space-y-5">
            <Field label="Zielgewicht">
              <NumberInput value={targetKg} onValueChange={setTarget} min={30} max={300} decimals={1} step={0.5} unit="kg" aria-label="Zielgewicht" />
            </Field>
            <ChoiceList
              label="Tempo"
              name="pace"
              value={pace}
              onChange={setPace}
              options={GOAL_PACES.filter((p) => p.goal === goalType).map((p) => ({
                value: p.pace,
                title: p.label,
                description: p.description,
              }))}
            />
          </div>
        )}

        {step === "calories" && (
          <div className="space-y-6">
            {calc && <Calculation calc={calc} activity={activity} pace={paceLabel} />}
            <Field label="Eigenes Ziel (optional)" hint="Leer lassen, um das berechnete Ziel zu nehmen.">
              <NumberInput value={manualKcal} onValueChange={setManualKcal} min={800} max={10000} step={50} unit="kcal" aria-label="Eigenes Kalorienziel" placeholder={calc ? String(Math.round(calc.target)) : "2000"} />
            </Field>
            {belowFloor && (
              <p role="status" className="text-body-sm text-over-strong">
                Unter {formatKcal(calc.floorKcal)} empfehlen wir kein Ziel ohne ärztliche Begleitung.
              </p>
            )}
          </div>
        )}

        {step === "macros" && (
          <div className="space-y-5">
            <SegmentedControl<"auto" | "percent" | "grams">
              block
              value={macroMode}
              onValueChange={setMacroMode}
              aria-label="Makro-Modus"
              options={[
                { value: "auto", label: "Empfehlung" },
                { value: "percent", label: "Prozent" },
                { value: "grams", label: "Gramm" },
              ]}
            />
            {macroMode === "percent" && (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  {MACRO_PRESETS.map((p) => (
                    <Button key={p.id} size="sm" variant="secondary" onClick={() => setPercents(p.percents)}>
                      {p.label}
                    </Button>
                  ))}
                </div>
                <div className="grid grid-cols-3 gap-3">
                  {(["protein", "carbs", "fat"] as const).map((k) => (
                    <Field key={k} label={{ protein: "Protein", carbs: "KH", fat: "Fett" }[k]}>
                      <NumberInput value={percents[k]} onValueChange={(v) => setPercents((p) => ({ ...p, [k]: v ?? 0 }))} min={0} max={100} unit="%" aria-label={k} />
                    </Field>
                  ))}
                </div>
                <p className="tabular text-body-sm text-muted-foreground">
                  Summe: {percents.protein + percents.carbs + percents.fat} %
                </p>
              </div>
            )}
            {macroMode === "grams" && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Protein">
                    <NumberInput value={grams.proteinG} onValueChange={(v) => setGrams((g) => ({ ...g, proteinG: v }))} min={0} max={500} unit="g" aria-label="Protein in Gramm" />
                  </Field>
                  <Field label="Fett">
                    <NumberInput value={grams.fatG} onValueChange={(v) => setGrams((g) => ({ ...g, fatG: v }))} min={0} max={300} unit="g" aria-label="Fett in Gramm" />
                  </Field>
                </div>
                <p className="text-body-sm text-muted-foreground">Kohlenhydrate ergeben sich aus den restlichen Kalorien.</p>
              </div>
            )}
            {"error" in macros ? (
              <p role="alert" className="text-body-sm text-destructive">
                {macros.error}
              </p>
            ) : (
              <div className="border-t border-border pt-5">
                <MacroSplit {...macros.macros} />
                <p className="tabular mt-3 text-caption text-muted-foreground">
                  Zusammen {formatNumber(macros.macroKcal)} kcal bei 4 kcal je g Protein und Kohlenhydrate, 9 je g Fett.
                </p>
              </div>
            )}
          </div>
        )}

        {step === "review" && m && (
          <>
            <MiloBuddy mood={MOOD.review} size={72} className="self-start" />
            <div>
              <h1 tabIndex={-1} className="text-title text-balance">
                Dein Tag ist bereit
              </h1>
              <p className="mt-2 text-body text-pretty text-muted-foreground">
                Noch ist er leer. Mit deiner ersten Mahlzeit füllt sich das Band.
              </p>
            </div>
            <div>
              <BandBalance geometry={computeDayBand({ meals: [], targetKcal: kcal })} />
              <Tagesband geometry={computeDayBand({ meals: [], targetKcal: kcal })} className="mt-3" />
              <MacroMeters values={{ proteinG: 0, carbsG: 0, fatG: 0 }} targets={m} className="mt-6" />
            </div>
            <p className="border-t border-border pt-4 text-caption text-muted-foreground">
              {manualKcal != null
                ? "Du hast dein Ziel selbst festgelegt. "
                : calc && `Geschätzter Erhaltungsbedarf: ${formatKcal(calc.tdee)}. `}
              Alle Werte änderst du unter Profil, Ziele.
            </p>
          </>
        )}
      </div>

      <div className="sticky bottom-0 mt-8 bg-background pt-3 pb-safe lg:static">
        {finish.error && (
          <p role="alert" className="mb-2 text-body-sm text-destructive">
            {finish.error.message}
          </p>
        )}
        {step === "review" ? (
          <Button block size="lg" onClick={submit} loading={finish.isPending}>
            Los geht&apos;s
          </Button>
        ) : (
          <Button block size="lg" onClick={next} disabled={!canNext}>
            {step === "welcome" ? "Starten" : "Weiter"}
          </Button>
        )}
      </div>
    </div>
  );
}

function Question({ mood, title, why }: { mood: MiloMood; title: string; why: string }) {
  return (
    <div>
      <h1 tabIndex={-1} className="text-title text-balance">
        {title}
      </h1>
      <div className="mt-3 flex items-center gap-3">
        <MiloBuddy mood={mood} size={48} />
        <p className="min-w-0 text-body-sm text-pretty text-muted-foreground">{why}</p>
      </div>
    </div>
  );
}
