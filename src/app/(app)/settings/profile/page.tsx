import type { Metadata } from "next";
import Link from "next/link";
import { Page } from "@/components/shell/page";
import { PageHeader } from "@/components/ui/page-header";
import { ProfileForm } from "@/components/settings/profile-form";
import { getServiceContext } from "@/server/auth/context";
import { todayInTimezone } from "@/lib/dates";
import { getCurrentWeightKg, getProfile } from "@/server/services/profile";

export const metadata: Metadata = { title: "Körperdaten" };

export default async function ProfilePage() {
  const ctx = await getServiceContext();
  const [p, weightKg] = await Promise.all([getProfile(ctx), getCurrentWeightKg(ctx)]);
  return (
    <Page>
      {/* Same left edge as the other settings pages, the form itself stays narrow. */}
      <div className="lg:max-w-xl">
        <PageHeader title="Körperdaten und Aktivität" back={{ href: "/settings", label: "Profil" }} />
        <ProfileForm
          today={todayInTimezone(ctx.timezone)}
          weightKg={weightKg}
          initial={{
            sex: p.sex,
            birthDate: p.birthDate,
            heightCm: p.heightCm,
            targetWeightKg: p.targetWeightKg,
            activityLevel: p.activityLevel,
            goalType: p.goalType,
            goalPace: p.goalPace,
            waterGoalMl: p.waterGoalMl,
            stepGoal: p.stepGoal,
          }}
        />
        <p className="mt-4 text-body-sm text-muted-foreground">
          Dein aktuelles Gewicht trägst du unter{" "}
          <Link
            href="/progress/weight"
            className="rounded-xs font-semibold text-primary-strong focus-ring hover:underline"
          >
            Gewicht
          </Link>{" "}
          ein.
        </p>
      </div>
    </Page>
  );
}
