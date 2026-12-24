import type { Metadata } from "next";
import { Page } from "@/components/shell/page";
import { PageHeader } from "@/components/ui/page-header";
import { MealsEditor } from "@/components/settings/meals-editor";
import { getServiceContext } from "@/server/auth/context";
import { listMeals } from "@/server/services/logging";

export const metadata: Metadata = { title: "Mahlzeiten" };

export default async function MealsPage() {
  const meals = await listMeals(await getServiceContext());
  return (
    <Page>
      {/* Same left edge as the other settings pages, the form itself stays narrow. */}
      <div className="lg:max-w-xl">
        <PageHeader
          title="Mahlzeiten"
          eyebrow="Die Reihenfolge hier ist die Reihenfolge im Tagesband."
          back={{ href: "/settings", label: "Profil" }}
        />
        <MealsEditor meals={meals.map((m) => ({ id: m.id, name: m.name }))} />
      </div>
    </Page>
  );
}
