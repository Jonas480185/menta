"use client";

import { useRouter } from "next/navigation";
import { SegmentedControl } from "@/components/ui/segmented-control";

export type RangeKey = "7d" | "30d" | "3m" | "6m" | "1y";

export function RangeSwitch({ value }: { value: RangeKey }) {
  const router = useRouter();
  return (
    <SegmentedControl<RangeKey>
      block
      value={value}
      onValueChange={(v) => router.replace(`/progress?range=${v}`, { scroll: false })}
      aria-label="Zeitraum"
      options={[
        { value: "7d", label: "7T", ariaLabel: "7 Tage" },
        { value: "30d", label: "30T", ariaLabel: "30 Tage" },
        { value: "3m", label: "3M", ariaLabel: "3 Monate" },
        { value: "6m", label: "6M", ariaLabel: "6 Monate" },
        { value: "1y", label: "1J", ariaLabel: "1 Jahr" },
      ]}
    />
  );
}
