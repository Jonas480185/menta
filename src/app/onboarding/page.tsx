import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { OnboardingWizard } from "@/components/onboarding/onboarding-wizard";
import { getOnboardingStatus, getServiceContext } from "@/server/auth/context";
import { todayInTimezone } from "@/lib/dates";

export const metadata: Metadata = { title: "Willkommen" };

export default async function OnboardingPage() {
  const ctx = await getServiceContext();
  if ((await getOnboardingStatus(ctx)).completed) redirect("/today");
  return (
    <main className="flex min-h-dvh flex-col px-gutter py-6 lg:px-10">
      <Logo size={28} className="hidden self-start lg:inline-flex" />
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col lg:pt-8 lg:pb-16">
        <OnboardingWizard today={todayInTimezone(ctx.timezone)} userKey={ctx.userId} />
      </div>
    </main>
  );
}
