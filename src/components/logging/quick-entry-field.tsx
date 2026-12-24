"use client";

import { ArrowRight, PenLine } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState } from "react";

import { MAX_TEXT_LENGTH } from "@/domain/quick-entry/parse";
import { cn } from "@/lib/utils";

import { stashQuickEntry } from "./quick-entry-stash";

/** Type a whole meal in one line; the review page does the rest. */
export function QuickEntryField({ date, className }: { date: string; className?: string }) {
  const router = useRouter();
  const hintId = useId();
  const [text, setText] = useState("");

  return (
    <form
      className={cn("flex flex-col gap-1.5", className)}
      onSubmit={(event) => {
        event.preventDefault();
        if (text.trim()) stashQuickEntry(text);
        router.push(`/log/text?date=${date}`);
      }}
    >
      <div className="flex h-14 items-center gap-3 rounded-card border border-input bg-card pr-1.5 pl-4 transition-[border-color,box-shadow] focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/25">
        <PenLine aria-hidden className="size-5 shrink-0 text-muted-foreground" />
        <input
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={MAX_TEXT_LENGTH}
          aria-label="Was hast du gegessen?"
          aria-describedby={hintId}
          placeholder="Was hast du gegessen?"
          autoComplete="off"
          enterKeyHint="go"
          className="h-full min-w-0 flex-1 bg-transparent text-body outline-none placeholder:text-muted-foreground focus-visible:outline-none"
        />
        <button
          type="submit"
          aria-label="Text erkennen"
          className={cn(
            "flex size-11 shrink-0 cursor-pointer items-center justify-center rounded-control focus-ring transition-colors",
            text.trim() ? "bg-primary text-primary-foreground" : "text-primary-strong hover:bg-accent",
          )}
        >
          <ArrowRight aria-hidden className="size-5" />
        </button>
      </div>
      <p id={hintId} className="px-1 text-caption text-muted-foreground">
        z. B. 2 Eier, 80 g Haferflocken und eine Banane
      </p>
    </form>
  );
}
