import { Check } from "lucide-react";
import type { Metadata } from "next";
import { MiloBuddy } from "@/components/mascot/milo-buddy";
import { Page } from "@/components/shell/page";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/section";
import { Stat } from "@/components/ui/stat-tile";
import { ruledList } from "@/components/ui/tokens";
import { todayInTimezone } from "@/lib/dates";
import { formatDateShort, formatNumber } from "@/lib/format";
import { getServiceContext } from "@/server/auth/context";
import { evaluateAchievementsSafe, getStreak, listAchievements } from "@/server/services/engagement";

export const metadata: Metadata = { title: "Erfolge" };

/** Open goals shown before the rest is asked for: the next steps, not a wall of them. */
const NEAREST = 3;

type Achievement = Awaited<ReturnType<typeof listAchievements>>[number];

export default async function AchievementsPage() {
  const ctx = await getServiceContext();
  // Earned but not yet recorded would otherwise show as a full, still open goal.
  await evaluateAchievementsSafe(ctx);
  const [streak, achievements] = await Promise.all([getStreak(ctx), listAchievements(ctx)]);
  const reached = achievements.filter((a) => a.unlockedAt);
  // Closest first, so the next step is at the top.
  const open = achievements
    .filter((a) => !a.unlockedAt)
    .sort((a, b) => b.value / b.target - a.value / a.target);
  const thisYear = todayInTimezone(ctx.timezone).slice(0, 4);

  return (
    <Page>
      <PageHeader
        title="Erfolge"
        back={{ href: "/settings", label: "Profil" }}
        eyebrow={`${reached.length} von ${achievements.length} erreicht`}
      />

      {/* Beside Milo the three labels wrap on a phone, so the figures take the full width under it. */}
      <div className="flex flex-col items-start gap-3 border-y border-border py-4 sm:flex-row sm:items-center sm:gap-4">
        <MiloBuddy mood={streak.current >= 3 ? "streak" : "happy"} size={64} />
        <div className="grid w-full min-w-0 grid-cols-3 gap-3 sm:max-w-lg sm:flex-1">
          <Stat label="Serie" value={streak.current} unit={streak.current === 1 ? "Tag" : "Tage"} />
          <Stat label="Längste Serie" value={streak.longest} unit={streak.longest === 1 ? "Tag" : "Tage"} />
          <Stat label="Letzte 4 Wochen" value={streak.consistency} unit="%" />
        </div>
      </div>

      <div className="mt-section grid grid-cols-[minmax(0,1fr)] gap-y-section lg:grid-cols-2 lg:items-start lg:gap-x-12">
        {open.length > 0 && (
          <Section title="Offen">
            <ul className={ruledList}>
              {open.slice(0, NEAREST).map((a) => (
                <OpenRow key={a.key} achievement={a} />
              ))}
            </ul>
            {open.length > NEAREST && (
              <details className="group">
                <summary className="inline-flex min-h-11 cursor-pointer list-none items-center rounded-xs text-body-sm font-semibold text-primary-strong focus-ring [&::-webkit-details-marker]:hidden">
                  <span className="group-open:hidden">Alle anzeigen</span>
                  <span className="hidden group-open:inline">Weniger anzeigen</span>
                </summary>
                <ul className={ruledList}>
                  {open.slice(NEAREST).map((a) => (
                    <OpenRow key={a.key} achievement={a} />
                  ))}
                </ul>
              </details>
            )}
          </Section>
        )}
        {reached.length > 0 && (
          <Section title="Erreicht">
            <ul className={ruledList}>
              {reached.map((a) => {
                const date = a.unlockedAt!.toISOString().slice(0, 10);
                return (
                  <li key={a.key} className="flex items-start gap-3 py-3">
                    <Check aria-hidden className="mt-0.5 size-5 shrink-0 text-primary-strong" />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium">{a.title}</p>
                      <p className="text-body-sm text-muted-foreground">{a.description}</p>
                    </div>
                    <p className="shrink-0 pt-0.5 text-caption text-muted-foreground tabular">
                      {formatDateShort(date, { withYear: !date.startsWith(thisYear) })}
                    </p>
                  </li>
                );
              })}
            </ul>
          </Section>
        )}
      </div>
    </Page>
  );
}

function OpenRow({ achievement: a }: { achievement: Achievement }) {
  const text = a.unit ? `${formatNumber(a.value)} von ${formatNumber(a.target)} ${a.unit}` : null;
  return (
    <li className="py-3">
      <p className="font-medium">{a.title}</p>
      <p className="text-body-sm text-muted-foreground">{a.description}</p>
      {text && (
        <div className="mt-2 flex items-center gap-3">
          {/* A bar only once there is something in it. */}
          {a.value > 0 && (
            <span aria-hidden className="h-1.5 flex-1 overflow-hidden rounded-full bg-band-free">
              <span
                className="block h-full rounded-full bg-band-1"
                style={{ width: `${(a.value / a.target) * 100}%` }}
              />
            </span>
          )}
          <span className="shrink-0 text-caption text-muted-foreground tabular">{text}</span>
        </div>
      )}
    </li>
  );
}
