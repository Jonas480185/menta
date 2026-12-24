"use client";

import Link from "next/link";
import { useState } from "react";
import { acceptSuggestedTargetAction, undoSuggestedTargetAction } from "@/app/(app)/progress/expenditure-actions";
import { Button } from "@/components/ui/button";
import type { TargetSuggestion } from "@/domain/energy-balance";
import { formatKcal, formatNumber } from "@/lib/format";
import { useAction } from "@/lib/use-action";
import type { AcceptedTarget } from "@/server/services/energy-balance";

const quietLink =
  "focus-ring flex min-h-11 w-fit items-center rounded-sm text-body-sm font-medium text-primary-strong hover:underline";

const BLOCKERS: Record<Exclude<TargetSuggestion, { status: "available" }>["reason"], { text: string; link?: [string, string] }> = {
  no_estimate: { text: "Sobald es eine Schätzung gibt, prüft Menta, ob dein Tagesziel dazu passt." },
  profile_incomplete: {
    text: "Für einen Vorschlag fehlen Angaben zu deinem Körper.",
    link: ["/settings/profile", "Profil ergänzen"],
  },
  no_current_target: { text: "Du hast noch kein Tagesziel.", link: ["/settings/goals", "Ziel festlegen"] },
  range_too_wide: {
    text: "Die Spanne ist noch zu groß für einen Vorschlag. Mit mehr Messungen und Einträgen wird sie enger.",
  },
  difference_too_small: {
    text: "Ein neues Ziel läge weniger als 100 kcal von deinem jetzigen entfernt. Dein Tagesziel bleibt, wie es ist.",
  },
};

export interface TargetSuggestionPanelProps {
  suggestion: TargetSuggestion;
  /** Explanations that apply to this person (safety floor, activity, day profiles). */
  notes: string[];
}

/**
 * The offer to adopt a new daily target. It stays mounted across the refresh that follows, so the
 * way back is still there after accepting.
 */
export function TargetSuggestionPanel({ suggestion, notes }: TargetSuggestionPanelProps) {
  const [accepted, setAccepted] = useState<AcceptedTarget | null>(null);
  const accept = useAction(acceptSuggestedTargetAction, { onSuccess: setAccepted });
  const undo = useAction(undoSuggestedTargetAction, {
    successMessage: "Dein vorheriges Ziel gilt wieder.",
    onSuccess: () => setAccepted(null),
  });

  const noteList = notes.length > 0 && (
    <ul className="flex flex-col gap-2 text-body-sm text-pretty text-muted-foreground">
      {notes.map((note) => (
        <li key={note}>{note}</li>
      ))}
    </ul>
  );

  if (accepted) {
    return (
      <div role="status" className="flex flex-col gap-3">
        <p className="text-body">
          Dein Tagesziel ist jetzt <span className="tabular font-semibold">{formatKcal(accepted.targetKcal)}</span>. Vorher
          waren es {formatKcal(accepted.previous.targetKcal)}. Vergangene Tage bleiben unverändert.
        </p>
        <Button variant="secondary" className="self-start" loading={undo.isPending} onClick={() => void undo.execute(accepted)}>
          Rückgängig
        </Button>
        <Link href="/settings/goals" className={quietLink}>
          Ziele in den Einstellungen
        </Link>
        {noteList}
      </div>
    );
  }

  if (suggestion.status === "none") {
    const { text, link } = BLOCKERS[suggestion.reason];
    return (
      <div className="flex flex-col gap-3">
        <p className="text-body text-pretty">{text}</p>
        {link && (
          <Link href={link[0]} className={quietLink}>
            {link[1]}
          </Link>
        )}
        {noteList}
      </div>
    );
  }

  const difference = suggestion.differenceKcal;
  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className="numeric text-stat text-foreground">{formatNumber(suggestion.targetKcal)}</span>
          <span className="text-body-sm text-muted-foreground">kcal am Tag</span>
        </p>
        <p className="mt-1 text-body-sm text-muted-foreground">
          {formatNumber(Math.abs(difference))} kcal {difference > 0 ? "mehr" : "weniger"} als deine jetzigen{" "}
          {formatNumber(suggestion.currentTargetKcal)}. Berechnet aus deinem Verbrauch und deinem Ziel.
        </p>
      </div>
      <Button
        block
        loading={accept.isPending}
        onClick={() => void accept.execute({ targetKcal: suggestion.targetKcal })}
      >
        Als Tagesziel übernehmen
      </Button>
      {noteList}
    </div>
  );
}
