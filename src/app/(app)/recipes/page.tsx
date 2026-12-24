import { ChefHat, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { RecipeRow } from "@/components/recipes/recipe-row";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { requireOnboardedContext } from "@/server/auth/context";
import { listRecipes } from "@/server/services/recipes";

export const metadata: Metadata = { title: "Rezepte" };

export default async function RecipesPage() {
  const ctx = await requireOnboardedContext();
  const recipes = await listRecipes(ctx);

  return (
    <div className="mx-auto max-w-wide px-gutter py-6 lg:px-10">
      <PageHeader
        title="Rezepte"
        eyebrow={recipes.length > 0 ? "Nährwerte je Portion" : undefined}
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
        <ul className="divide-y divide-border border-y border-border">
          {recipes.map((r) => (
            <li key={r.id}>
              <RecipeRow recipe={r} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
