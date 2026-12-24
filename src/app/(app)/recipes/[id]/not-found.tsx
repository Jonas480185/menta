import Link from "next/link";

import { FallbackScreen } from "@/components/shell/fallback-screen";
import { Button } from "@/components/ui/button";

export default function RecipeNotFound() {
  return (
    <FallbackScreen
      title="Rezept nicht gefunden"
      description="Vielleicht wurde es gelöscht oder der Link ist nicht mehr aktuell."
    >
      <Button asChild>
        <Link href="/recipes">Zu deinen Rezepten</Link>
      </Button>
    </FallbackScreen>
  );
}
