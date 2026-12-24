import type { Metadata } from "next";
import Link from "next/link";

import { FallbackScreen } from "@/components/shell/fallback-screen";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Seite nicht gefunden" };

export default function NotFound() {
  return (
    <FallbackScreen
      className="min-h-dvh flex-1 lg:min-h-dvh"
      title="Diese Seite gibt es nicht"
      description="Vielleicht ist der Link alt oder hat einen Tippfehler."
    >
      <Button asChild>
        <Link href="/today">Zu Heute</Link>
      </Button>
    </FallbackScreen>
  );
}
