"use client";

import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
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
  DEFICIT_BLOCK_MESSAGES,
  GOAL_PACES,
  INPUT_LIMITS,
  GOAL_TYPES,
  calculateAge,
  calculateCalories,
  deficitBlock,
  lowestHealthyWeightKg,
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
import { clearDraft, readDraft, writeDraft } from "./draft";
import { ChoiceList, Field } from "./parts";

type Sex = "female" | "male" | "unspecified";
const STEPS = ["welcome", "goal", "body", "activity", "weightGoal", "calories", "macros", "review"] as const;
type Step = (typeof STEPS)[number];

const QUESTIONS: Record<Exclude<Step, "welcome" | "review">, { title: string; why: string }> = {
  goal: {
    title: "Was ist dein Ziel?",
    why: "Davon hängt ab, ob dein Tagesziel unter oder über deinem Verbrauch liegt.",
  },
  body: { title: "Ein paar Eckdaten", why: "Daraus schätze ich, was dein Körper in Ruhe verbraucht." },
  activity: {
    title: "Wie aktiv ist dein Alltag?",
    why: "Denk an einen normalen Tag. Sport kannst du später einzeln eintragen.",
  },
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

const within = (value: number | null, { min, max }: { min: number; max: number }) =>
  value !== null && value >= min && value <= max;

interface Draft {
  goalType: GoalType;
  pace: GoalPace;
  sex: Sex;
  birthDate: string;
  heightCm: number | null;
  weightKg: number | null;
  targetKg: number | null;
  activity: ActivityLevel;
  manualKcal: number | null;
  macroMode: "auto" | "percent" | "grams";
  percents: MacroPercents;
  grams: { proteinG: number | null; fatG: number | null };
}

export function OnboardingWizard({ today, userKey }: { today: string; userKey: string }) {
  const router = useRouter();
  const [step, setStep] = useState<Step>("welcome");
  const [goalType, setGoalType] = useState<GoalType>("lose");
  const [pace, setPace] = useState<GoalPace>("moderate");
  const [sex, setSex] = useState<Sex>("unspecified");
  // Nothing is prefilled: a target computed from invented body data would look like the user's own.
  const [birthDate, setBirthDate] = useState("");
  const [heightCm, setHeight] = useState<number | null>(null);
  const [weightKg, setWeight] = useState<number | null>(null);
  const [targetKg, setTarget] = useState<number | null>(null);
  const [activity, setActivity] = useState<ActivityLevel>("light");
  const [manualKcal, setManualKcal] = useState<number | null>(null);
  const [macroMode, setMacroMode] = useState<"auto" | "percent" | "grams">("auto");
  const [percents, setPercents] = useState<MacroPercents>({ protein: 30, carbs: 40, fat: 30 });
  const [grams, setGrams] = useState<{ proteinG: number | null; fatG: number | null }>({
    proteinG: 150,
    fatG: 70,
  });

  const age = useMemo(() => {
    try {
      return calculateAge(birthDate, today);
    } catch {
      return null;
    }
  }, [birthDate, today]);

  const bodyValid =
    within(age, INPUT_LIMITS.ageYears) &&
    within(heightCm, INPUT_LIMITS.heightCm) &&
    within(weightKg, INPUT_LIMITS.weightKg);

  // Under 18 or underweight today: losing weight is not on offer at all.
  const bodyBlock = bodyValid ? deficitBlock({ ageYears: age, heightCm, weightKg }) : null;
  const effectiveGoal: GoalType = goalType === "lose" && bodyBlock ? "maintain" : goalType;
  const targetBlock =
    effectiveGoal === "lose" && targetKg !== null
      ? deficitBlock({ ageYears: age, heightCm, targetWeightKg: targetKg })
      : null;

  const calc = useMemo(() => {
    if (!bodyValid || !age || !heightCm || !weightKg) return null;
    try {
      return calculateCalories(
        { ageYears: age, sex, heightCm, weightKg, activityLevel: activity },
        {
          type: effectiveGoal,
          pace: effectiveGoal === "maintain" ? null : pace,
          targetWeightKg: effectiveGoal === "maintain" ? null : targetKg,
        },
      );
    } catch {
      return null;
    }
  }, [bodyValid, age, sex, heightCm, weightKg, activity, effectiveGoal, pace, targetKg]);

  const kcal = manualKcal ?? (calc ? Math.round(calc.target) : 2000);
  const macros = useMemo(() => {
    try {
      if (macroMode === "percent") return computeMacroTargets({ mode: "percent", kcal, percents });
      if (macroMode === "grams")
        return computeMacroTargets({
          mode: "grams",
          kcal,
          proteinG: grams.proteinG ?? 0,
          fatG: grams.fatG ?? 0,
        });
      return computeMacroTargets({
        mode: "auto",
        kcal,
        weightKg: weightKg ?? 70,
        targetWeightKg: targetKg,
        heightCm,
        goal: effectiveGoal,
        activityLevel: activity,
      });
    } catch (e) {
      return { error: (e as Error).message };
    }
  }, [macroMode, kcal, percents, grams, weightKg, targetKg, heightCm, effectiveGoal, activity]);

  const finish = useAction(completeOnboardingAction, {
    toastOnError: "auto",
    onSuccess: () => {
      clearDraft(userKey);
      router.replace("/today");
      router.refresh();
    },
  });

  // Maintaining has no target weight to ask for.
  const steps = STEPS.filter((s) => s !== "weightGoal" || effectiveGoal !== "maintain");
  const i = steps.indexOf(step);

  const draft: Draft = {
    goalType,
    pace,
    sex,
    birthDate,
    heightCm,
    weightKg,
    targetKg,
    activity,
    manualKcal,
    macroMode,
    percents,
    grams,
  };
  const restored = useRef(false);
  const restore = useEffectEvent(() => {
    const saved = readDraft<Draft>(userKey);
    restored.current = true;
    if (!saved) return;
    if (saved.goalType) setGoalType(saved.goalType);
    if (saved.pace) setPace(saved.pace);
    if (saved.sex) setSex(saved.sex);
    if (saved.birthDate) setBirthDate(saved.birthDate);
    if (saved.heightCm !== undefined) setHeight(saved.heightCm);
    if (saved.weightKg !== undefined) setWeight(saved.weightKg);
    if (saved.targetKg !== undefined) setTarget(saved.targetKg);
    if (saved.activity) setActivity(saved.activity);
    if (saved.manualKcal !== undefined) setManualKcal(saved.manualKcal);
    if (saved.macroMode) setMacroMode(saved.macroMode);
    if (saved.percents) setPercents(saved.percents);
    if (saved.grams) setGrams(saved.grams);
    setStep(stepFromUrl());
  });
  useEffect(() => {
    queueMicrotask(restore);
    const onPop = () => setStep(stepFromUrl());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  useEffect(() => {
    // Not before the stored answers are back, or the empty form would overwrite them.
    if (restored.current && step !== "welcome") writeDraft(userKey, draft);
  });

  // Errors appear once somebody tries to go on, not while they are still typing.
  const [attempted, setAttempted] = useState<Step | null>(null);
  const tried = attempted === step;
  const belowMaintenance =
    bodyBlock && calc && manualKcal !== null && manualKcal < Math.round(calc.tdee / 10) * 10
      ? `Bitte mindestens ${formatKcal(Math.round(calc.tdee / 10) * 10)}. Ein Defizit planen wir hier nicht.`
      : null;
  const birthError = !birthDate
    ? tried
      ? "Bitte gib dein Geburtsdatum an."
      : null
    : within(age, INPUT_LIMITS.ageYears)
      ? null
      : `Menta ist für Menschen von ${INPUT_LIMITS.ageYears.min} bis ${INPUT_LIMITS.ageYears.max} Jahren. Bitte prüfe das Datum.`;

  const stepValid: Record<Step, boolean> = {
    welcome: true,
    goal: true,
    body: bodyValid,
    activity: true,
    weightGoal: within(targetKg, INPUT_LIMITS.weightKg) && !targetBlock,
    calories: (manualKcal === null || within(manualKcal, INPUT_LIMITS.kcal)) && !belowMaintenance,
    macros: !("error" in macros),
    review: true,
  };

  const next = () => {
    if (!stepValid[step]) return setAttempted(step);
    const target = steps[i + 1]!;
    window.history.pushState({ wizard: true }, "", `?schritt=${target}`);
    setAttempted(null);
    setStep(target);
  };
  // Without an own history entry (the address was opened directly) "Zurück" must not leave the app.
  const back = () => {
    if (window.history.state?.wizard) return window.history.back();
    const previous = steps[i - 1]!;
    window.history.replaceState(null, "", `?schritt=${previous}`);
    setStep(previous);
  };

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
    effectiveGoal === "maintain"
      ? null
      : (GOAL_PACES.find((p) => p.goal === effectiveGoal && p.pace === pace)?.label ?? null);

  const submit = () => {
    if ("error" in macros || !bodyValid || !weightKg || !heightCm) return;
    void finish.execute({
      sex,
      birthDate,
      heightCm,
      weightKg,
      targetWeightKg: effectiveGoal === "maintain" ? null : targetKg,
      activityLevel: activity,
      goalType: effectiveGoal,
      goalPace: effectiveGoal === "maintain" ? null : pace,
      calorieTarget: kcal,
      calorieSource: manualKcal != null ? "manual" : "calculated",
      macroMode,
      percents: macroMode === "percent" ? percents : undefined,
      grams: macroMode === "grams" ? { proteinG: grams.proteinG ?? 0, fatG: grams.fatG ?? 0 } : undefined,
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    });
  };

  const m = "error" in macros ? null : macros.macros;
  const belowFloor =
    manualKcal != null && calc != null && effectiveGoal === "lose" && manualKcal < calc.floorKcal;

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
                Ich bin Milo. In ein paar Schritten rechnen wir dein Tagesziel aus, und du siehst, wie. Alles
                bleibt änderbar.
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
          <div className="space-y-3">
            <ChoiceList
              label="Ziel"
              name="goal"
              value={effectiveGoal}
              onChange={setGoalType}
              options={GOAL_TYPES.filter((g) => g.id !== "lose" || !bodyBlock).map((g) => ({
                value: g.id,
                title: g.label,
                description: g.description,
              }))}
            />
            {bodyBlock && <Note>{DEFICIT_BLOCK_MESSAGES[bodyBlock]}</Note>}
          </div>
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
            <div>
              <Field label="Geburtsdatum" hint={birthError ? undefined : "Ab 14 Jahren."}>
                <input
                  type="date"
                  value={birthDate}
                  max={today}
                  required
                  aria-invalid={birthError ? true : undefined}
                  aria-describedby={birthError ? "birth-error" : undefined}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="h-11 w-full rounded-control border border-input bg-card px-3.5 text-body focus-ring aria-invalid:border-destructive"
                />
              </Field>
              {birthError && <FieldError id="birth-error">{birthError}</FieldError>}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Field label="Größe">
                  <NumberInput
                    value={heightCm}
                    onValueChange={setHeight}
                    {...INPUT_LIMITS.heightCm}
                    unit="cm"
                    placeholder="z. B. 172"
                    aria-label="Größe"
                  />
                </Field>
                {tried && heightCm === null && <FieldError>Bitte gib deine Größe an.</FieldError>}
              </div>
              <div>
                <Field label="Aktuelles Gewicht">
                  <NumberInput
                    value={weightKg}
                    onValueChange={setWeight}
                    {...INPUT_LIMITS.weightKg}
                    decimals={1}
                    step={0.1}
                    unit="kg"
                    placeholder="z. B. 70"
                    aria-label="Gewicht"
                  />
                </Field>
                {tried && weightKg === null && <FieldError>Bitte gib dein Gewicht an.</FieldError>}
              </div>
            </div>
            {bodyBlock && goalType === "lose" && <Note>{DEFICIT_BLOCK_MESSAGES[bodyBlock]}</Note>}
          </div>
        )}

        {step === "activity" && (
          <ChoiceList
            label="Aktivität"
            name="activity"
            value={activity}
            onChange={setActivity}
            options={ACTIVITY_LEVELS.map((a) => ({
              value: a.id,
              title: a.label,
              description: a.description,
            }))}
          />
        )}

        {step === "weightGoal" && (
          <div className="space-y-5">
            <div>
              <Field label="Zielgewicht">
                <NumberInput
                  value={targetKg}
                  onValueChange={setTarget}
                  {...INPUT_LIMITS.weightKg}
                  decimals={1}
                  step={0.5}
                  unit="kg"
                  placeholder={targetExample(effectiveGoal, weightKg, heightCm)}
                  aria-label="Zielgewicht"
                />
              </Field>
              {tried && targetKg === null && <FieldError>Bitte gib dein Zielgewicht an.</FieldError>}
              {targetBlock && within(targetKg, INPUT_LIMITS.weightKg) && heightCm && (
                <div className="mt-2 space-y-2">
                  <FieldError>
                    Dieses Zielgewicht läge unter dem Normalbereich (BMI unter 18,5). Für deine Größe sind es
                    mindestens {formatNumber(lowestHealthyWeightKg(heightCm), { maxFractionDigits: 1 })} kg.
                  </FieldError>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setGoalType("maintain");
                      window.history.replaceState(window.history.state, "", "?schritt=calories");
                      setStep("calories");
                    }}
                  >
                    Stattdessen Gewicht halten
                  </Button>
                </div>
              )}
            </div>
            <ChoiceList
              label="Tempo"
              name="pace"
              value={pace}
              onChange={setPace}
              options={GOAL_PACES.filter((p) => p.goal === effectiveGoal).map((p) => ({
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
            {bodyBlock && <Note>{DEFICIT_BLOCK_MESSAGES[bodyBlock]}</Note>}
            <Field label="Eigenes Ziel (optional)" hint="Leer lassen, um das berechnete Ziel zu nehmen.">
              <NumberInput
                value={manualKcal}
                onValueChange={setManualKcal}
                {...INPUT_LIMITS.kcal}
                step={50}
                unit="kcal"
                aria-label="Eigenes Kalorienziel"
                placeholder={calc ? String(Math.round(calc.target)) : "2000"}
              />
            </Field>
            {belowMaintenance && <FieldError>{belowMaintenance}</FieldError>}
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
                      <NumberInput
                        value={percents[k]}
                        onValueChange={(v) => setPercents((p) => ({ ...p, [k]: v ?? 0 }))}
                        min={0}
                        max={100}
                        unit="%"
                        aria-label={k}
                      />
                    </Field>
                  ))}
                </div>
                <p className="text-body-sm text-muted-foreground tabular">
                  Summe: {percents.protein + percents.carbs + percents.fat} %
                </p>
              </div>
            )}
            {macroMode === "grams" && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <Field label="Protein">
                    <NumberInput
                      value={grams.proteinG}
                      onValueChange={(v) => setGrams((g) => ({ ...g, proteinG: v }))}
                      min={0}
                      max={500}
                      unit="g"
                      aria-label="Protein in Gramm"
                    />
                  </Field>
                  <Field label="Fett">
                    <NumberInput
                      value={grams.fatG}
                      onValueChange={(v) => setGrams((g) => ({ ...g, fatG: v }))}
                      min={0}
                      max={300}
                      unit="g"
                      aria-label="Fett in Gramm"
                    />
                  </Field>
                </div>
                <p className="text-body-sm text-muted-foreground">
                  Kohlenhydrate ergeben sich aus den restlichen Kalorien.
                </p>
              </div>
            )}
            {"error" in macros ? (
              <p role="alert" className="text-body-sm text-destructive">
                {macros.error}
              </p>
            ) : (
              <div className="border-t border-border pt-5">
                <MacroSplit {...macros.macros} />
                <p className="mt-3 text-caption text-muted-foreground tabular">
                  Zusammen {formatNumber(macros.macroKcal)} kcal bei 4 kcal je g Protein und Kohlenhydrate, 9
                  je g Fett.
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
          <Button block size="lg" onClick={next}>
            {step === "welcome" ? "Starten" : "Weiter"}
          </Button>
        )}
      </div>
    </div>
  );
}

const stepFromUrl = (): Step => {
  const value = new URLSearchParams(window.location.search).get("schritt");
  return STEPS.find((s) => s === value) ?? "welcome";
};

/** An example derived from the person's own weight and direction, never a fixed figure. */
function targetExample(goal: GoalType, weightKg: number | null, heightCm: number | null): string | undefined {
  if (!weightKg) return undefined;
  const floor = heightCm ? lowestHealthyWeightKg(heightCm) : 0;
  const example = goal === "gain" ? weightKg + 3 : Math.max(weightKg - 5, floor);
  return `z. B. ${formatNumber(Math.round(example))}`;
}

function Note({ children }: { children: React.ReactNode }) {
  return (
    <p role="status" className="rounded-card bg-surface-inset p-3 text-body-sm text-pretty">
      {children}
    </p>
  );
}

function FieldError({ id, children }: { id?: string; children: React.ReactNode }) {
  return (
    <p id={id} role="alert" className="mt-1.5 text-body-sm text-destructive">
      {children}
    </p>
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
