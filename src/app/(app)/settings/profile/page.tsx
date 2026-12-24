import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { ProfileForm } from "@/components/settings/profile-form";
import { getServiceContext } from "@/server/auth/context";
import { getProfile } from "@/server/services/profile";

export const metadata: Metadata = { title: "Körperdaten" };

export default async function ProfilePage() {
  const p = await getProfile(await getServiceContext());
  return (
    <div className="mx-auto w-full max-w-content px-gutter py-6 lg:max-w-wide lg:px-10">
      {/* Same left edge as the other settings pages, the form itself stays narrow. */}
      <div className="lg:max-w-xl">
        <PageHeader title="Körperdaten und Aktivität" back={{ href: "/settings", label: "Profil" }} />
        <ProfileForm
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
          <Link href="/progress/weight" className="focus-ring rounded-xs font-semibold text-primary-strong hover:underline">
            Gewicht
          </Link>{" "}
          ein.
        </p>
      </div>
    </div>
  );
}
