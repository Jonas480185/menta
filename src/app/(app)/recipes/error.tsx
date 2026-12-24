"use client";

import Link from "next/link";

import { FallbackScreen } from "@/components/shell/fallback-screen";
import { Button } from "@/components/ui/button";

export default function RecipesError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <FallbackScreen
      title="Rezepte konnten nicht geladen werden"
      description="Das lag nicht an dir. Versuch es bitte gleich noch einmal."
    >
      <Button onClick={() => retry()}>Erneut versuchen</Button>
      <Button asChild variant="ghost">
        <Link href="/recipes">Zur Rezeptliste</Link>
      </Button>
    </FallbackScreen>
  );
}
