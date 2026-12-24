import { ruledList } from "@/components/ui/tokens";
import { getActivityLevel, getCalculator, type ActivityLevel, type CalorieCalculation } from "@/domain/calories";
import { formatKcal, formatNumber, formatSignedKcal, NBSP } from "@/lib/format";

/** The calorie target as a sum the person can follow line by line. */
export function Calculation({
  calc,
  activity,
  pace,
}: {
  calc: CalorieCalculation;
  activity: ActivityLevel;
  /** The chosen pace label, when the goal has one. */
  pace: string | null;
}) {
  return (
    <div>
      <dl className={ruledList}>
        <Line
          term="Grundumsatz"
          detail={`Verbrauch in Ruhe, geschätzt nach ${getCalculator(calc.calculatorId).name}`}
          value={formatKcal(calc.bmr)}
        />
        <Line
          term="Geschätzter Erhaltungsbedarf"
          detail={`Grundumsatz × ${formatNumber(calc.activityMultiplier, { maxFractionDigits: 3 })} für „${getActivityLevel(activity).label}“`}
          value={formatKcal(calc.tdee)}
        />
        {pace !== null && (
          <Line
            term={calc.adjustment < 0 ? "Gewähltes Defizit" : "Überschuss"}
            detail={pace}
            value={formatSignedKcal(calc.adjustment)}
          />
        )}
      </dl>
      <p className="flex flex-wrap items-baseline justify-between gap-x-4 pt-4">
        <span className="text-headline">Berechnetes Tagesziel</span>
        <span className="tabular text-stat">
          {formatNumber(calc.target)}
          <span className="text-body text-muted-foreground">
            {NBSP}kcal
          </span>
        </span>
      </p>
      {calc.warnings.map((warning) => (
        <p key={warning} className="mt-2 text-body-sm text-over-strong">
          {warning}
        </p>
      ))}
    </div>
  );
}

function Line({ term, detail, value }: { term: string; detail: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <dt className="min-w-0">
        <span className="block text-body-sm font-medium">{term}</span>
        <span className="block text-caption text-muted-foreground">{detail}</span>
      </dt>
      <dd className="tabular shrink-0 text-body font-semibold">{value}</dd>
    </div>
  );
}
