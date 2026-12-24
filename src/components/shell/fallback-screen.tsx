import type { ReactNode } from "react";

import { Milo, type MiloMood } from "@/components/mascot/milo";
import { cn } from "@/lib/utils";

/**
 * The one layout for "this did not work": not found and error screens share it, centred in the
 * space they have, with Milo saying what happened.
 */
export function FallbackScreen({
  title,
  description,
  mood = "thinking",
  children,
  className,
}: {
  title: string;
  description: string;
  mood?: MiloMood;
  /** The way out: one primary action, optionally a quieter second one. */
  children: ReactNode;
  className?: string;
}) {
  return (
    <main
      className={cn(
        "mx-auto flex w-full max-w-content flex-col items-center justify-center gap-4 px-gutter py-16 text-center",
        // Full height of the page, minus what the app shell keeps free below the content.
        "min-h-[calc(100dvh-var(--bottom-nav-height)-env(safe-area-inset-bottom)-1rem)] lg:min-h-[calc(100dvh-2rem)]",
        className,
      )}
    >
      <Milo mood={mood} size={112} />
      <h1 className="text-title text-balance">{title}</h1>
      <p className="text-body text-pretty text-muted-foreground">{description}</p>
      <div className="flex flex-col items-center gap-2">{children}</div>
    </main>
  );
}
