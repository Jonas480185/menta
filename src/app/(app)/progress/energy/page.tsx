import { Check, ChevronDown, Circle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { ExpenditureRange, roundKcal } from "@/components/analytics/expenditure-range";
import { TargetSuggestionPanel } from "@/components/analytics/target-suggestion";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/section";
import { ruledList, textLink } from "@/components/ui/tokens";
import { LogWeightSheet } from "@/components/weight/log-weight-sheet";
import { KCAL_PER_KG_BODY_WEIGHT } from "@/domain/calories/constants";
import { ENERGY_BALANCE, requirementChecklist, type Requirement } from "@/domain/energy-balance";
import { formatDateShort, formatNumber, formatPercent, formatWeightKg } from "@/lib/format";
import { requireOnboardedContext } from "@/server/auth/context";
import { getEnergyBalance, type EnergyBalanceReport } from "@/server/services/energy-balance";
import { noDeficitFor } from "@/server/services/calories";
import { listGoalProfiles } from "@/server/services/goals";
import { listWeights } from "@/server/services/weight";

export const metadata: Metadata = { title: "Verbrauch" };

export default async function EnergyPage() {
  const ctx = await requireOnboardedContext();
  const [report, profiles, noDeficit] = await Promise.all([
    getEnergyBalance(ctx),
    listGoalProfiles(ctx),
    noDeficitFor(ctx),
  ]);
  const weights = await listWeights(ctx, { to: report.today });
  const { estimate } = report;

  return (
    <Page>
      <PageHeader
        title="Verbrauch"
        back={{ href: "/progress", label: "Fortschritt" }}
        eyebrow="Geschätzt aus deinem Tagebuch und deinem Gewicht"
      />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-y-section lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start lg:gap-x-12">
        <div className="flex min-w-0 flex-col gap-section">
          {estimate.status === "ok" ? (
            <div className="flex flex-col gap-6">
              <p className="flex flex-wrap items-baseline gap-x-2.5">
                <span className="numeric text-hero text-foreground lg:text-hero-lg">
                  {formatNumber(roundKcal(estimate.expenditureKcal))}
                </span>
                <span className="text-body font-medium text-muted-foreground">kcal am Tag, ungefähr</span>
              </p>
              <ExpenditureRange
                lowKcal={estimate.lowKcal}
                highKcal={estimate.highKcal}
                estimateKcal={estimate.expenditureKcal}
                targetKcal={report.currentTargetKcal}
                formulaKcal={report.formula?.expenditureKcal ?? null}
              />
            </div>
          ) : estimate.status === "insufficient" ? (
            <Missing
              requirements={requirementChecklist(estimate)}
              today={report.today}
              lastWeightKg={weights.at(-1)?.weightKg ?? null}
              existing={Object.fromEntries(weights.map((w) => [w.date, w.weightKg]))}
            />
          ) : (
            <div className="flex flex-col gap-2">
              <p className="text-heading">Noch kein glaubhafter Wert</p>
              <p className="text-body text-pretty text-muted-foreground">
                Aus den letzten Wochen ergäben sich {formatNumber(roundKcal(estimate.expenditureKcal))} kcal
                am Tag. Das passt zu keinem Körper. Meistens fehlen dann Einträge, oder eine Messung ist
                vertippt.
              </p>
              <Link href="/progress/weight" className={textLink}>
                Messungen prüfen
              </Link>
            </div>
          )}

          <div className="flex flex-col gap-3">
            <p className="max-w-[65ch] text-body text-pretty text-muted-foreground">
              Menta vergleicht, was du im Schnitt eingetragen hast, mit der Veränderung deines Gewichts.
              Nimmst du dabei ab, verbrauchst du mehr, als du isst. Nimmst du zu, verbrauchst du weniger.
            </p>
            {estimate.status === "ok" && <Derivation estimate={estimate} />}
          </div>
        </div>

        <Section title="Vorschlag für dein Tagesziel">
          <div className="border-t border-border pt-4">
            <TargetSuggestionPanel
              suggestion={report.suggestion}
              notes={[...(noDeficit ? [noDeficit.message] : []), ...notesFor(report, profiles)]}
            />
          </div>
        </Section>
      </div>
    </Page>
  );
}

function notesFor(report: EnergyBalanceReport, profiles: { isDefault: boolean }[]): string[] {
  const notes: string[] = [];
  const { suggestion } = report;
  if (suggestion.status === "available") {
    if (suggestion.floorApplied) {
      notes.push(
        "Der Vorschlag liegt auf der Untergrenze für ein sicheres Tagesziel. Darunter geht Menta nicht.",
      );
    }
    if (suggestion.addedActivityKcal >= 1) {
      notes.push(
        `Deine erfasste Aktivität kommt jeden Tag zum Ziel dazu, im Schnitt ${formatNumber(roundKcal(suggestion.addedActivityKcal))} kcal. Deshalb ist sie hier schon abgezogen.`,
      );
    }
    notes.push(...suggestion.warnings.map((w) => w.message));
  }
  if (profiles.some((p) => !p.isDefault)) {
    notes.push(
      "Deine Trainings- und Ruhetage behalten ihre eigenen Ziele. Ein neues Ziel gilt für alle anderen Tage.",
    );
  }
  return notes;
}

type OkEstimate = Extract<EnergyBalanceReport["estimate"], { status: "ok" }>;

/** The same calculation with the person's own numbers, for whoever wants to check it. */
function Derivation({ estimate }: { estimate: OkEstimate }) {
  const storedKcal = (estimate.weeklyChangeKg / 7) * KCAL_PER_KG_BODY_WEIGHT;
  const intake = formatNumber(roundKcal(estimate.meanIntakeKcal));
  const stored = formatNumber(roundKcal(Math.abs(storedKcal)));
  const skipped = estimate.incompleteDates.length;
  const rows: [string, string, string?][] = [
    ["Zeitraum", `${formatDateShort(estimate.from)} bis ${formatDateShort(estimate.to)}`],
    [
      "Tage, die zählen",
      formatNumber(estimate.usableDays),
      skipped === 0
        ? undefined
        : `${formatNumber(skipped)} ${skipped === 1 ? "Tag wirkt" : "Tage wirken"} unvollständig und ${skipped === 1 ? "zählt" : "zählen"} nicht: ${estimate.incompleteDates.map((d) => formatDateShort(d)).join(", ")}`,
    ],
    ["Im Schnitt eingetragen", `${intake} kcal am Tag`],
    [
      "Gewichtstrend",
      `${formatWeightKg(estimate.weeklyChangeKg, { signed: true })} pro Woche`,
      `${formatNumber(estimate.weighIns)} Messungen`,
    ],
    [
      storedKcal <= 0 ? "Aus Reserven dazu" : "In Reserven gewandert",
      `${stored} kcal am Tag`,
      `1 kg Körpergewicht zählt als ${formatNumber(KCAL_PER_KG_BODY_WEIGHT)} kcal`,
    ],
  ];

  return (
    <details className="group border-y border-border">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-sm font-medium focus-ring hover:bg-accent [&::-webkit-details-marker]:hidden">
        So rechnet Menta mit deinen Zahlen
        <ChevronDown
          aria-hidden
          className="size-4 text-muted-foreground transition-transform duration-200 group-open:rotate-180"
        />
      </summary>
      <dl className="divide-y divide-border border-t border-border text-body-sm">
        {rows.map(([label, value, hint]) => (
          <div key={label} className="flex flex-wrap items-baseline justify-between gap-x-4 py-2.5">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="ml-auto text-right font-semibold tabular">{value}</dd>
            {hint && <dd className="w-full text-caption text-muted-foreground tabular">{hint}</dd>}
          </div>
        ))}
      </dl>
      <p className="border-t border-border py-3 font-semibold tabular">
        {intake} {storedKcal <= 0 ? "+" : "−"} {stored} ≈ {formatNumber(roundKcal(estimate.expenditureKcal))}{" "}
        kcal am Tag
      </p>
      <p className="pb-4 text-body-sm text-pretty text-muted-foreground">
        Die Spanne von {formatNumber(roundKcal(estimate.lowKcal))} bis{" "}
        {formatNumber(roundKcal(estimate.highKcal))} berücksichtigt, wie stark deine Messungen schwanken,
        welche Tage fehlen und dass die 7.700 kcal ein Näherungswert sind. Sie deckt nicht ab, wenn regelmäßig
        weniger eingetragen als gegessen wird. Dann liegt die Schätzung zu niedrig.
      </p>
    </details>
  );
}

function requirementText(r: Requirement): { title: string; detail: string } {
  switch (r.kind) {
    case "usable_days":
      return {
        title: "Tage mit vollständigen Einträgen",
        detail: `${formatNumber(r.have)} von ${formatNumber(r.need)}`,
      };
    case "coverage":
      return {
        title: "Wenige Lücken im Tagebuch",
        detail: r.done
          ? "erfüllt"
          : r.have === null
            ? `mindestens ${formatPercent(r.need)} der Tage`
            : `${formatPercent(r.have)} der Tage, nötig sind ${formatPercent(r.need)}`,
      };
    case "weigh_ins":
      return { title: "Gewichtsmessungen", detail: `${formatNumber(r.have)} von ${formatNumber(r.need)}` };
    case "weigh_in_span":
      return {
        title: `Messungen über ${formatNumber(r.need)} Tage verteilt`,
        detail: r.done ? "erfüllt" : `bisher ${formatNumber(r.have)} ${r.have === 1 ? "Tag" : "Tage"}`,
      };
    case "recent_weigh_in":
      return {
        title: "Eine aktuelle Messung",
        detail: r.done ? "erfüllt" : `höchstens ${formatNumber(r.need)} Tage alt`,
      };
  }
}

function Missing({
  requirements,
  today,
  lastWeightKg,
  existing,
}: {
  requirements: Requirement[];
  today: string;
  lastWeightKg: number | null;
  existing: Record<string, number>;
}) {
  const done = requirements.filter((r) => r.done).length;
  return (
    <div className="flex flex-col gap-4">
      <div>
        <h2 className="text-heading">Noch keine Schätzung</h2>
        <p className="mt-1 max-w-[65ch] text-body text-pretty text-muted-foreground">
          {done} von {requirements.length} Voraussetzungen sind erfüllt. Gezählt werden die letzten{" "}
          {formatNumber(ENERGY_BALANCE.maxWindowDays / 7)} Wochen.
        </p>
      </div>
      <ul aria-label="Voraussetzungen" className={ruledList}>
        {requirements.map((r) => {
          const { title, detail } = requirementText(r);
          return (
            <li key={r.kind} className="flex items-start gap-3 py-3">
              {r.done ? (
                <Check aria-hidden className="mt-0.5 size-5 shrink-0 text-primary-strong" />
              ) : (
                <Circle aria-hidden className="mt-0.5 size-5 shrink-0 text-muted-foreground" />
              )}
              <div className="min-w-0 flex-1">
                <div>
                  <p className="font-medium">
                    {title}
                    <span className="sr-only">{r.done ? ", erfüllt" : ", offen"}</span>
                  </p>
                  <p className="text-body-sm text-muted-foreground tabular">{detail}</p>
                </div>
                {!r.done && (
                  <span aria-hidden className="mt-2 block h-1.5 overflow-hidden rounded-full bg-band-free">
                    <span
                      className="block h-full rounded-full bg-band-1"
                      style={{ width: `${r.progress * 100}%` }}
                    />
                  </span>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap gap-3">
        <Button asChild>
          <Link href="/log">Essen loggen</Link>
        </Button>
        <LogWeightSheet
          today={today}
          lastWeightKg={lastWeightKg}
          existing={existing}
          trigger={<Button variant="secondary">Gewicht eintragen</Button>}
        />
      </div>
    </div>
  );
}
