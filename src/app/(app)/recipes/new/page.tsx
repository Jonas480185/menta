import type { Metadata } from "next";

import { RecipeBuilder } from "@/components/recipes/recipe-builder";
import { Page } from "@/components/shell/page";
import { PageHeader } from "@/components/ui/page-header";
import { requireOnboardedContext } from "@/server/auth/context";

export const metadata: Metadata = { title: "Neues Rezept" };

export default async function NewRecipePage() {
  await requireOnboardedContext();
  return (
    <Page>
      <PageHeader back={{ href: "/recipes", label: "Rezepte" }} title="Neues Rezept" />
      <RecipeBuilder />
    </Page>
  );
}
