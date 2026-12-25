"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dismissMascotAction } from "@/app/(app)/today/actions";
import type { MascotMessage } from "@/domain/engagement";
import { cn } from "@/lib/utils";
import { MiloBuddy } from "./milo-buddy";

/**
 * Milo on Today. He only shows up when he has something to say; touching him swaps in a short
 * reaction line and returns to the nudge afterwards.
 */
export function MascotCoach({ message, className }: { message: MascotMessage; className?: string }) {
  const [hidden, setHidden] = useState(false);
  const [reaction, setReaction] = useState<string | null>(null);
  const reactionTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(reactionTimer.current), []);

  const onReact = useCallback((line: string) => {
    clearTimeout(reactionTimer.current);
    setReaction(line);
    reactionTimer.current = setTimeout(() => setReaction(null), 2400);
  }, []);

  // The default line is filler, not news.
  if (hidden || message.key === "default") return null;

  return (
    <section aria-label="Milo, dein Coach" className={cn("flex items-start gap-3", className)}>
      <MiloBuddy mood={message.mood} size={44} onReact={onReact} className="shrink-0" />

      <div className="flex min-h-11 min-w-0 flex-1 flex-col items-start justify-center">
        <p aria-live="polite" className="text-body-sm text-pretty wrap-anywhere text-foreground">
          {reaction ?? message.text}
        </p>
        {message.action && (
          <Button asChild variant="link" size="sm" className="px-0">
            <Link href={message.action.href} className="inline-flex min-h-11 items-center">
              {message.action.label}
            </Link>
          </Button>
        )}
      </div>

      <button
        type="button"
        aria-label="Hinweis ausblenden"
        // The negative margin puts the glyph, not the 44 px target, on the column edge.
        className="-mr-3.5 flex size-11 shrink-0 items-center justify-center rounded-full text-muted-foreground focus-ring hover:bg-accent"
        onClick={() => {
          setHidden(true);
          void dismissMascotAction(message.key);
        }}
      >
        <X className="size-4" />
      </button>
    </section>
  );
}
