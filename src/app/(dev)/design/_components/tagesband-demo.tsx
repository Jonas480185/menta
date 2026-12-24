import { BandBalance, BandTrack, MacroMeters, Tagesband } from "@/components/day-band";
import { Section } from "@/components/ui/section";
import { computeDayBand, type DayBandInput } from "@/domain/day-band";

const meals = (...kcal: number[]) =>
  ["Frühstück", "Mittagessen", "Abendessen", "Snacks", "Zweites Frühstück", "Nach dem Sport"]
    .slice(0, kcal.length)
    .map((label, i) => ({ id: `m${i}`, label, kcal: kcal[i]! }));

const STATES: [name: string, input: DayBandInput][] = [
  ["Leer", { meals: [], targetKcal: 2200 }],
  ["Eine Mahlzeit", { meals: meals(490), targetKcal: 2200 }],
  ["Teilweise", { meals: meals(490, 689, 0, 120), targetKcal: 2200 }],
  ["Voll", { meals: meals(490, 689, 614, 379), targetKcal: 2200 }],
  ["Über dem Ziel", { meals: meals(490, 689, 1162, 747), targetKcal: 2200 }],
  ["Knapp über dem Ziel", { meals: meals(700, 800, 730), targetKcal: 2200 }],
  ["Weit über dem Ziel", { meals: meals(1800, 2100, 1900), targetKcal: 1800 }],
  ["Mit Aktivität, noch nicht genutzt", { meals: meals(490, 689), targetKcal: 2200, activityKcal: 488 }],
  ["Mit Aktivität, genutzt", { meals: meals(490, 689, 950, 300), targetKcal: 2200, activityKcal: 488 }],
  ["Sechs Mahlzeiten", { meals: meals(490, 689, 401, 209, 217, 220), targetKcal: 2450 }],
  ["Winziges Segment", { meals: meals(490, 2, 700), targetKcal: 2200 }],
  ["Ohne Ziel", { meals: meals(490, 689), targetKcal: null }],
  [
    "Eigene, lange Namen",
    {
      meals: [
        { id: "m0", label: "Zwischenmahlzeit am Schreibtisch", kcal: 260 },
        { id: "m1", label: "Mittagessen", kcal: 689 },
        { id: "m2", label: "Nachtschichtverpflegung", kcal: 90 },
      ],
      targetKcal: 2200,
    },
  ],
];

/** Every state of the Tagesband, large, medium and as tracks. All numbers are sample values. */
export function TagesbandDemo() {
  return (
    <Section title="Tagesband" description="Kalorienbudget eines Tages in allen Zuständen (Beispielwerte).">
      <div className="grid gap-10 lg:grid-cols-2">
        {STATES.map(([name, input]) => {
          const geometry = computeDayBand(input);
          return (
            <section key={name} aria-label={name} className="flex min-w-0 flex-col gap-3">
              <h3 className="text-headline">{name}</h3>
              <BandBalance geometry={geometry} />
              <Tagesband geometry={geometry} hrefFor={(id) => `#${id}`} />
              <Tagesband geometry={geometry} size="md" />
              <div className="flex items-end gap-4">
                <BandTrack geometry={geometry} className="h-1.5 flex-1" />
                <BandTrack geometry={geometry} highlightId="m1" className="h-1.5 flex-1" />
                <BandTrack geometry={geometry} orientation="vertical" className="h-10 w-2.5 shrink-0" />
              </div>
            </section>
          );
        })}
      </div>
      <MacroMeters
        values={{ proteinG: 91, carbsG: 290, fatG: 23 }}
        targets={{ proteinG: 140, carbsG: 253, fatG: 70 }}
        className="max-w-content"
      />
    </Section>
  );
}
