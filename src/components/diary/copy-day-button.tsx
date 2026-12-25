"use client";

import { CopyPlus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { addDays, type IsoDate } from "@/lib/dates";

import { entryCount, useDiaryOperations } from "./operations";

/** Shortcut on an empty day: take over everything from the day before. */
export function CopyDayButton({ date, today }: { date: IsoDate; today: IsoDate }) {
  const ops = useDiaryOperations();
  const source = date === today ? "von gestern" : "vom Vortag";
  return (
    <Button
      size="sm"
      variant="soft"
      loading={ops.isPending}
      onClick={() =>
        ops.copy({ date: addDays(date, -1) }, { date }, (n) => `${entryCount(n)} ${source} übernommen`)
      }
    >
      <CopyPlus /> {date === today ? "Gestern kopieren" : "Vortag kopieren"}
    </Button>
  );
}
