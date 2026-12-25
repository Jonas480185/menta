import { Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { FoodRow } from "@/components/foods/food-row";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/section";
import { ruledList } from "@/components/ui/tokens";
import { formatNumber } from "@/lib/format";
import { getServiceContext } from "@/server/auth/context";
import { listFavorites } from "@/server/services/foods";
import { listUserFoods } from "@/server/services/user-foods";

export const metadata: Metadata = { title: "Eigene Lebensmittel" };

const emptyClasses =
  "flex flex-col items-start gap-3 border-y border-border py-5 text-body text-muted-foreground";

export default async function FoodsPage() {
  const ctx = await getServiceContext();
  const [own, favorites] = await Promise.all([listUserFoods(ctx), listFavorites(ctx)]);
  return (
    <Page>
      <PageHeader
        title="Lebensmittel"
        back={{ href: "/settings", label: "Profil" }}
        actions={
          <Button asChild size="sm">
            <Link href="/foods/new">
              <Plus aria-hidden /> Neu
            </Link>
          </Button>
        }
      />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-section lg:grid-cols-2 lg:items-start lg:gap-x-12">
        <Section title="Eigene">
          {own.length === 0 ? (
            <div className={emptyClasses}>
              <p>Noch keine eigenen Lebensmittel. Leg Produkte an, die du nicht in der Datenbank findest.</p>
              <Button asChild variant="soft">
                <Link href="/foods/new">Lebensmittel anlegen</Link>
              </Button>
            </div>
          ) : (
            <ul className={ruledList}>
              {own.map((f) => (
                <FoodRow
                  key={f.id}
                  href={`/foods/${f.id}/edit`}
                  name={f.name}
                  meta={[`${formatNumber(f.kcal)} kcal je 100 ${f.nutrientBasis}`, f.brandName]
                    .filter(Boolean)
                    .join(" · ")}
                />
              ))}
            </ul>
          )}
        </Section>
        <Section title="Favoriten">
          {favorites.length === 0 ? (
            <p className={emptyClasses}>Noch keine Favoriten. Tippe beim Loggen auf den Stern.</p>
          ) : (
            <ul className={ruledList}>
              {favorites.map((f) => (
                <FoodRow
                  key={f.id}
                  href={`/log/food/${f.id}`}
                  name={f.name}
                  meta={[`${formatNumber(f.per100.kcal)} kcal je 100 ${f.basis}`, f.brandName]
                    .filter(Boolean)
                    .join(" · ")}
                />
              ))}
            </ul>
          )}
        </Section>
      </div>
    </Page>
  );
}
