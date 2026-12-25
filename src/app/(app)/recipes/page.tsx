import { ChefHat, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { RecipeRow } from "@/components/recipes/recipe-row";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { ruledList } from "@/components/ui/tokens";
import { requireOnboardedContext } from "@/server/auth/context";
import { listRecipes } from "@/server/services/recipes";

export const metadata: Metadata = { title: "Rezepte" };

export default async function RecipesPage() {
  const ctx = await requireOnboardedContext();
  const recipes = await listRecipes(ctx);

  return (
    <Page>
      {/* Wider rows would push each name far from its calories. */}
      <div className="lg:max-w-3xl">
        <PageHeader
          title="Rezepte"
          eyebrow={recipes.length > 0 ? "Nährwerte pro Portion" : undefined}
          actions={
            recipes.length > 0 ? (
              <Button asChild size="sm">
                <Link href="/recipes/new">
                  <Plus aria-hidden="true" />
                  Neues Rezept
                </Link>
              </Button>
            ) : undefined
          }
        />

        {recipes.length === 0 ? (
          <EmptyState
            className="mt-6"
            icon={<ChefHat />}
            title="Noch keine Rezepte"
            description="Leg eines mit seinen Zutaten an. Menta rechnet die Nährwerte pro Portion aus."
            action={
              <Button asChild>
                <Link href="/recipes/new">
                  <Plus aria-hidden="true" />
                  Erstes Rezept anlegen
                </Link>
              </Button>
            }
          />
        ) : (
          <ul className={ruledList}>
            {recipes.map((r) => (
              <li key={r.id}>
                <RecipeRow recipe={r} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </Page>
  );
}
