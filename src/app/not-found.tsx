import type { Metadata } from "next";
import Link from "next/link";

import { Milo } from "@/components/mascot/milo";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "Seite nicht gefunden" };

export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-content flex-1 flex-col items-center justify-center gap-4 px-gutter py-16 text-center">
      <Milo mood="thinking" size={112} />
      <h1 className="text-title">Diese Seite gibt es nicht</h1>
      <p className="text-body text-muted-foreground">Vielleicht ist der Link alt oder hat einen Tippfehler.</p>
      <Button asChild>
        <Link href="/today">Zu Heute</Link>
      </Button>
    </main>
  );
}
