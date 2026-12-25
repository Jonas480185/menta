"use client";

import { FallbackScreen } from "@/components/shell/fallback-screen";
import { Button } from "@/components/ui/button";

export default function AppError({ reset }: { error: Error; reset: () => void }) {
  return (
    <FallbackScreen
      title="Da ist etwas schiefgelaufen"
      description="Das lag nicht an dir. Versuch es bitte gleich noch einmal."
    >
      <Button onClick={reset}>Erneut versuchen</Button>
    </FallbackScreen>
  );
}
