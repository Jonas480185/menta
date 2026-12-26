import { formatGrams, formatKcal, formatNumber, formatPercent, formatWeightKg } from "@/lib/format";
import type { Finding, WeeklyReview } from "./types";

/** Minimum data per rule. A single day or two says nothing about a week. */
export const MIN_DAYS = 3;
export const MIN_WEEKEND_DAYS = 2;
export const MAX_FINDINGS = 3;

const COVERAGE_MIN_ELAPSED = 4;
const NEAR_TARGET_RATIO = 0.05;
const OFF_TARGET_RATIO = 0.1;
const CHANGE_MIN_KCAL = 150;
const CHANGE_MIN_RATIO = 0.07;
const PROTEIN_CHANGE_MIN_G = 20;
const WEEKEND_MIN_KCAL = 200;
const WEEKEND_MIN_RATIO = 0.1;
const WEIGHT_MIN_CHANGE_KG = 0.2;
const SOURCE_MIN_SHARE = 0.25;
const SOURCE_MIN_COUNT = 3;

type Facts = Pick<
  WeeklyReview,
  | "elapsedDays"
  | "loggedDays"
  | "averages"
  | "target"
  | "protein"
  | "comparison"
  | "pattern"
  | "weight"
  | "topByProtein"
>;

const days = (n: number) => `${formatNumber(n)} ${n === 1 ? "Tag" : "Tagen"}`;

function coverage({ elapsedDays, loggedDays }: Facts): Finding[] {
  if (elapsedDays < COVERAGE_MIN_ELAPSED || loggedDays === 0 || loggedDays * 2 > elapsedDays) return [];
  return [
    {
      id: "coverage",
      topic: "coverage",
      title: "Nur ein Teil der Woche",
      text: `An ${formatNumber(loggedDays)} von ${days(elapsedDays)} ist etwas eingetragen. Die Durchschnitte gelten nur für diese Tage.`,
      data: { loggedDays, elapsedDays },
      // Qualifies every other number, so it leads.
      score: 100,
    },
  ];
}

/** Difference of the two figures as displayed, so a reader who subtracts them gets the same. */
const formatGap = (a: number, b: number): string => formatKcal(Math.abs(Math.round(a) - Math.round(b)));

function calories({ target }: Facts): Finding[] {
  if (!target || target.days < MIN_DAYS || target.budgetKcal <= 0) return [];
  const ratio = target.deltaKcal / target.budgetKcal;
  const data = {
    days: target.days,
    avgKcal: target.kcal,
    avgBudgetKcal: target.budgetKcal,
    deltaKcal: target.deltaKcal,
  };
  const basis = `Im Schnitt ${formatKcal(target.kcal)} bei einem Ziel von ${formatKcal(target.budgetKcal)}, an ${days(target.days)}.`;
  const delta = formatGap(target.kcal, target.budgetKcal);

  if (ratio > OFF_TARGET_RATIO) {
    return [
      {
        id: "calories-over",
        topic: "calories",
        title: `Im Schnitt ${delta} über dem Tagesziel`,
        text: basis,
        data,
        score: 70 + Math.min(ratio * 50, 20),
      },
    ];
  }
  if (ratio < -OFF_TARGET_RATIO) {
    return [
      {
        id: "calories-under",
        topic: "calories",
        title: `Im Schnitt ${delta} unter dem Tagesziel`,
        // Eating less is never framed as an achievement; gaps in the diary are the likelier story.
        text: `${basis} Falls Einträge fehlen, liegt der echte Schnitt höher.`,
        data,
        score: 70 + Math.min(-ratio * 50, 20),
      },
    ];
  }
  if (Math.abs(ratio) > NEAR_TARGET_RATIO) return [];
  return [
    { id: "calories-near", topic: "calories", title: "Nah am Tagesziel", text: basis, data, score: 40 },
  ];
}

function caloriesChange({ averages, comparison }: Facts): Finding[] {
  const previous = comparison?.previous;
  const delta = comparison?.delta;
  if (!averages || !previous || !delta) return [];
  if (averages.days < MIN_DAYS || previous.days < MIN_DAYS) return [];
  const threshold = Math.max(CHANGE_MIN_KCAL, previous.kcal * CHANGE_MIN_RATIO);
  if (Math.abs(delta.kcal) < threshold) return [];
  const direction = delta.kcal > 0 ? "mehr" : "weniger";
  return [
    {
      id: "calories-change",
      topic: "calories",
      title: `${formatGap(averages.kcal, previous.kcal)} ${direction} pro Tag`,
      text: `Im Schnitt ${formatKcal(averages.kcal)}, in der Vorwoche ${formatKcal(previous.kcal)}.`,
      data: {
        days: averages.days,
        previousDays: previous.days,
        avgKcal: averages.kcal,
        previousAvgKcal: previous.kcal,
        deltaKcal: delta.kcal,
      },
      score: 55 + Math.min(Math.abs(delta.kcal) / 40, 20),
    },
  ];
}

function protein({ protein: p }: Facts): Finding[] {
  if (!p || p.days < MIN_DAYS || p.avgTargetG <= 0) return [];
  const data = { hitDays: p.hitDays, days: p.days, avgG: p.avgG, avgTargetG: p.avgTargetG };
  const title = `Protein-Ziel an ${formatNumber(p.hitDays)} von ${days(p.days)}`;
  const text = `Im Schnitt ${formatGrams(p.avgG)} bei einem Ziel von ${formatGrams(p.avgTargetG)}.`;
  if (p.hitDays * 2 <= p.days) {
    const gap = Math.max(0, 1 - p.avgG / p.avgTargetG);
    return [{ id: "protein-low", topic: "protein", title, text, data, score: 60 + Math.min(gap * 100, 25) }];
  }
  if (p.hitDays / p.days < 0.8) return [];
  return [{ id: "protein-reached", topic: "protein", title, text, data, score: 45 }];
}

function proteinChange({ averages, comparison }: Facts): Finding[] {
  const previous = comparison?.previous;
  const delta = comparison?.delta;
  if (!averages || !previous || !delta) return [];
  if (averages.days < MIN_DAYS || previous.days < MIN_DAYS) return [];
  if (Math.abs(delta.proteinG) < PROTEIN_CHANGE_MIN_G) return [];
  const direction = delta.proteinG > 0 ? "mehr" : "weniger";
  return [
    {
      id: "protein-change",
      topic: "protein",
      title: `${formatGrams(Math.abs(delta.proteinG))} ${direction} Protein pro Tag`,
      text: `Im Schnitt ${formatGrams(averages.proteinG)}, in der Vorwoche ${formatGrams(previous.proteinG)}.`,
      data: {
        days: averages.days,
        previousDays: previous.days,
        avgG: averages.proteinG,
        previousAvgG: previous.proteinG,
        deltaG: delta.proteinG,
      },
      score: 50 + Math.min(Math.abs(delta.proteinG) / 4, 15),
    },
  ];
}

function weekend({ pattern }: Facts): Finding[] {
  if (!pattern || pattern.weekday.days < MIN_DAYS || pattern.weekend.days < MIN_WEEKEND_DAYS) return [];
  const threshold = Math.max(WEEKEND_MIN_KCAL, pattern.weekday.kcal * WEEKEND_MIN_RATIO);
  if (Math.abs(pattern.diffKcal) < threshold) return [];
  const direction = pattern.diffKcal > 0 ? "mehr" : "weniger";
  return [
    {
      id: "weekend",
      topic: "rhythm",
      title: `Am Wochenende ${formatGap(pattern.weekend.kcal, pattern.weekday.kcal)} ${direction}`,
      text: `Samstag und Sonntag im Schnitt ${formatKcal(pattern.weekend.kcal)}, Montag bis Freitag ${formatKcal(pattern.weekday.kcal)}.`,
      data: {
        weekdayDays: pattern.weekday.days,
        weekendDays: pattern.weekend.days,
        weekdayAvgKcal: pattern.weekday.kcal,
        weekendAvgKcal: pattern.weekend.kcal,
        diffKcal: pattern.diffKcal,
      },
      score: 58 + Math.min(Math.abs(pattern.diffKcal) / 40, 20),
    },
  ];
}

function weightTrend({ weight }: Facts): Finding[] {
  // Rounded as displayed, so a shown "0,2 kg" always counts.
  if (!weight || Math.round(Math.abs(weight.changeKg) * 10) / 10 < WEIGHT_MIN_CHANGE_KG) return [];
  return [
    {
      id: "weight-trend",
      topic: "weight",
      title: `Gewichtstrend ${formatWeightKg(weight.changeKg, { signed: true })}`,
      text: `Der geglättete Wert ging von ${formatWeightKg(weight.startKg)} auf ${formatWeightKg(weight.endKg)}. Er ist eine Schätzung aus deinen Messungen.`,
      data: {
        startKg: weight.startKg,
        endKg: weight.endKg,
        changeKg: weight.changeKg,
        weighIns: weight.weighIns,
      },
      score: 48,
    },
  ];
}

function proteinSource({ loggedDays, topByProtein }: Facts): Finding[] {
  const top = topByProtein[0];
  if (loggedDays < MIN_DAYS || !top) return [];
  if (top.count < SOURCE_MIN_COUNT || top.proteinShare < SOURCE_MIN_SHARE) return [];
  return [
    {
      id: "protein-source",
      topic: "foods",
      title: `Viel Protein aus ${top.name}`,
      text: `${formatPercent(top.proteinShare)} deines Proteins, ${formatGrams(top.proteinG)} aus ${formatNumber(top.count)} Einträgen.`,
      data: { share: top.proteinShare, proteinG: top.proteinG, count: top.count },
      score: 30,
    },
  ];
}

const RULES = [
  coverage,
  calories,
  caloriesChange,
  protein,
  proteinChange,
  weekend,
  weightTrend,
  proteinSource,
];

/** The most relevant findings, one per topic so three findings say three different things. */
export function rankFindings(facts: Facts): Finding[] {
  const candidates = RULES.flatMap((rule) => rule(facts)).sort(
    (a, b) => b.score - a.score || a.id.localeCompare(b.id),
  );
  const seen = new Set<string>();
  return candidates.filter((f) => !seen.has(f.topic) && seen.add(f.topic)).slice(0, MAX_FINDINGS);
}
