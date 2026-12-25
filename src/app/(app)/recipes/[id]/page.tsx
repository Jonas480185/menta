import { ChevronLeft, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { RecipeDetailActions } from "@/components/recipes/recipe-detail-actions";
import { RecipeNutritionSummary } from "@/components/recipes/recipe-nutrition-summary";
import { Page } from "@/components/shell/page";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { Section } from "@/components/ui/section";
import { ruledList } from "@/components/ui/tokens";
import { formatPortions, type OptionalRecipeNutrient, type RecipeNutrients } from "@/domain/recipes";
import { todayInTimezone } from "@/lib/dates";
import { formatGrams, formatKcal, formatMg, formatNumber, NBSP } from "@/lib/format";

import { getServiceContext } from "@/server/auth/context";
import { getDaySummary } from "@/server/services/nutrition";
import { previewDay } from "@/server/services/nutrition/preview";

import { loadRecipe } from "../load";

export async function generateMetadata({ params }: PageProps<"/recipes/[id]">): Promise<Metadata> {
  const { id } = await params;
  const recipe = await loadRecipe(id);
  return { title: recipe.name };
}

export default async function RecipeDetailPage({ params }: PageProps<"/recipes/[id]">) {
  const { id } = await params;
  const recipe = await loadRecipe(id);
  const { nutrition } = recipe;
  // The "1 Portion" serving is the linked food's default, so the log screen preselects it.
  const logHref = recipe.foodId ? `/log/food/${recipe.foodId}` : null;
  const ctx = await getServiceContext();
  const day = await getDaySummary(ctx, todayInTimezone(ctx.timezone));
  const totalKcal = nutrition.totals.kcal;

  return (
    <Page>
      {/* Actions share the back row, so a long recipe name gets the full width. */}
      <div className="flex items-center justify-between gap-4">
        <Link
          href="/recipes"
          className="-ml-2 inline-flex h-11 items-center gap-0.5 rounded-control pr-3 pl-1 text-body-sm font-medium text-muted-foreground focus-ring hover:text-foreground"
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
          Rezepte
        </Link>
        <div className="flex shrink-0 items-center gap-2">
          <RecipeDetailActions recipeId={recipe.id} recipeName={recipe.name} />
        </div>
      </div>
      <PageHeader
        eyebrow={formatPortions(recipe.servings)}
        title={recipe.name}
        subtitle={recipe.description ?? undefined}
      />

      <div className="grid gap-section lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start lg:gap-16">
        <div className="flex flex-col gap-6 lg:sticky lg:top-6">
          <RecipeNutritionSummary
            nutrition={nutrition}
            variant="detail"
            today={
              day.targets && {
                day: previewDay(day, true),
                targets: {
                  proteinG: day.targets.proteinG,
                  carbsG: day.targets.carbsG,
                  fatG: day.targets.fatG,
                },
              }
            }
          />
          {logHref ? (
            <Button asChild size="lg" block>
              <Link href={logHref}>
                <Plus aria-hidden="true" />
                Portion loggen
              </Link>
            </Button>
          ) : (
            <p className="text-body-sm text-muted-foreground">
              Speichere das Rezept erneut, um Portionen eintragen zu können.
            </p>
          )}
        </div>

        <div className="flex flex-col gap-section">
          <Section title="Zutaten" description={`Für ${formatPortions(recipe.servings)}`}>
            <ul className={ruledList}>
              {recipe.ingredients.map((ing) => (
                <li key={ing.id} className="flex min-h-14 items-center gap-4 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-body font-medium break-words">{ing.food.name}</p>
                    <p className="text-body-sm text-muted-foreground tabular">{ing.amountLabel}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-body-sm font-semibold tabular">{formatKcal(ing.kcal)}</p>
                    {totalKcal > 0 && (
                      <p className="text-caption text-muted-foreground tabular">
                        {formatNumber((ing.kcal / totalKcal) * 100)}
                        {NBSP}%
                      </p>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </Section>

          <Section title="Nährwerte pro 100 g">
            <NutrientTable n={nutrition.per100g} incomplete={nutrition.incomplete} />
            {nutrition.incomplete.length > 0 && (
              <p className="text-caption text-muted-foreground">
                „mind.“ bedeutet: Nicht für alle Zutaten sind diese Werte bekannt.
              </p>
            )}
          </Section>
        </div>
      </div>
    </Page>
  );
}

const ROWS: { key: keyof RecipeNutrients; label: string; unit: "kcal" | "g" | "mg"; indent?: boolean }[] = [
  { key: "kcal", label: "Energie", unit: "kcal" },
  { key: "proteinG", label: "Protein", unit: "g" },
  { key: "carbsG", label: "Kohlenhydrate", unit: "g" },
  { key: "sugarG", label: "davon Zucker", unit: "g", indent: true },
  { key: "fatG", label: "Fett", unit: "g" },
  { key: "saturatedFatG", label: "davon gesättigte Fettsäuren", unit: "g", indent: true },
  { key: "fiberG", label: "Ballaststoffe", unit: "g" },
  { key: "saltG", label: "Salz", unit: "g" },
  { key: "sodiumMg", label: "Natrium", unit: "mg" },
  { key: "potassiumMg", label: "Kalium", unit: "mg" },
  { key: "calciumMg", label: "Calcium", unit: "mg" },
  { key: "ironMg", label: "Eisen", unit: "mg" },
];

function NutrientTable({ n, incomplete }: { n: RecipeNutrients; incomplete: OptionalRecipeNutrient[] }) {
  const fmt = { kcal: formatKcal, g: formatGrams, mg: formatMg };
  return (
    <dl className={ruledList}>
      {ROWS.filter((r) => n[r.key] != null).map((r) => (
        <div key={r.key} className="flex items-baseline justify-between gap-4 py-2">
          <dt
            className={r.indent ? "pl-4 text-body-sm text-muted-foreground" : "text-body-sm text-foreground"}
          >
            {r.label}
          </dt>
          <dd className="text-body-sm font-medium text-foreground tabular">
            {incomplete.includes(r.key as OptionalRecipeNutrient) ? "mind. " : ""}
            {fmt[r.unit](n[r.key])}
          </dd>
        </div>
      ))}
    </dl>
  );
}
