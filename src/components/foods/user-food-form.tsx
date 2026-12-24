"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NumberInput } from "@/components/ui/number-input";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { useAction } from "@/lib/use-action";
import { archiveUserFoodAction, saveUserFoodAction } from "@/app/(app)/foods/actions";

export interface UserFoodFormValues {
  name: string;
  brandName: string | null;
  barcode: string | null;
  basis: "g" | "ml";
  servingLabel: string;
  servingGrams: number | null;
  kcal: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  fiberG: number | null;
  sugarG: number | null;
  saltG: number | null;
}

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="grid min-h-14 grid-cols-[minmax(0,1fr)_9rem] items-center gap-3 py-1.5">
      <span className="text-body-sm">
        {label}
        {hint && <span className="text-muted-foreground"> ({hint})</span>}
      </span>
      {children}
    </label>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-body-sm font-medium">
        {label}
        {hint && <span className="font-normal text-muted-foreground"> ({hint})</span>}
      </span>
      {children}
    </label>
  );
}

const rows = "divide-y divide-border border-y border-border";

export function UserFoodForm({
  id,
  initial,
  returnTo,
}: {
  id: string | null;
  initial: UserFoodFormValues;
  returnTo?: string;
}) {
  const router = useRouter();
  const [v, setV] = useState(initial);
  const set = <K extends keyof UserFoodFormValues>(k: K, val: UserFoodFormValues[K]) =>
    setV((s) => ({ ...s, [k]: val }));
  const save = useAction(saveUserFoodAction, {
    onSuccess: (r) => {
      toast.success("Lebensmittel gespeichert");
      router.push(returnTo === "log" ? `/log/food/${r.id}` : "/foods");
      router.refresh();
    },
  });
  const archive = useAction(archiveUserFoodAction, {
    onSuccess: () => {
      router.push("/foods");
      router.refresh();
    },
  });
  const num = (
    k: "kcal" | "proteinG" | "carbsG" | "fatG" | "fiberG" | "sugarG" | "saltG",
    label: string,
    unit: string,
    required = false,
  ) => (
    <Row label={label} hint={required ? undefined : "optional"}>
      <NumberInput
        aria-label={label}
        value={v[k]}
        onValueChange={(x) => set(k, x)}
        min={0}
        decimals={1}
        unit={unit}
      />
    </Row>
  );
  const valid =
    v.name.trim() &&
    v.servingGrams &&
    v.kcal != null &&
    v.proteinG != null &&
    v.carbsG != null &&
    v.fatG != null;

  return (
    <form
      className="flex flex-col gap-section"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        void save.execute(id, {
          ...v,
          servingGrams: v.servingGrams!,
          kcal: v.kcal!,
          proteinG: v.proteinG!,
          carbsG: v.carbsG!,
          fatG: v.fatG!,
        });
      }}
    >
      <div className="grid gap-section lg:grid-cols-2 lg:items-start lg:gap-x-12">
        <div className="flex flex-col gap-section">
          <section aria-label="Produkt" className="flex flex-col gap-3">
            <Field label="Name">
              <Input
                aria-label="Name"
                placeholder="z. B. Omas Apfelkuchen"
                value={v.name}
                onChange={(e) => set("name", e.target.value)}
                required
              />
            </Field>
            <Field label="Marke" hint="optional">
              <Input
                aria-label="Marke"
                value={v.brandName ?? ""}
                onChange={(e) => set("brandName", e.target.value || null)}
              />
            </Field>
            <Field label="Barcode" hint="optional">
              <Input
                aria-label="Barcode"
                inputMode="numeric"
                value={v.barcode ?? ""}
                onChange={(e) => set("barcode", e.target.value || null)}
              />
            </Field>
          </section>
          <section aria-labelledby="serving-heading" className="flex flex-col gap-3">
            <h2 id="serving-heading" className="text-heading">
              Portion
            </h2>
            <SegmentedControl<"g" | "ml">
              block
              value={v.basis}
              onValueChange={(b) => set("basis", b)}
              aria-label="Einheit"
              options={[
                { value: "g", label: "Gramm" },
                { value: "ml", label: "Milliliter" },
              ]}
            />
            <Field label="Portionsname">
              <Input
                aria-label="Portionsname"
                value={v.servingLabel}
                onChange={(e) => set("servingLabel", e.target.value)}
              />
            </Field>
            <Row label="Portionsgröße">
              <NumberInput
                aria-label="Portionsgröße"
                value={v.servingGrams}
                onValueChange={(x) => set("servingGrams", x)}
                min={0.1}
                decimals={1}
                unit={v.basis}
              />
            </Row>
          </section>
        </div>
        <section aria-labelledby="nutrients-heading" className="flex flex-col gap-3">
          <h2 id="nutrients-heading" className="text-heading">
            Nährwerte pro Portion
          </h2>
          <div className={rows}>
            {num("kcal", "Kalorien", "kcal", true)}
            {num("proteinG", "Protein", "g", true)}
            {num("carbsG", "Kohlenhydrate", "g", true)}
            {num("fatG", "Fett", "g", true)}
            {num("fiberG", "Ballaststoffe", "g")}
            {num("sugarG", "Zucker", "g")}
            {num("saltG", "Salz", "g")}
          </div>
        </section>
      </div>
      <div className="flex flex-col gap-2 lg:ml-auto lg:w-[calc(50%-1.5rem)]">
        <Button type="submit" block size="lg" disabled={!valid} loading={save.isPending}>
          Speichern
        </Button>
        {id && (
          <Button
            type="button"
            variant="ghost"
            block
            onClick={() => archive.execute(id)}
            loading={archive.isPending}
          >
            Löschen
          </Button>
        )}
      </div>
    </form>
  );
}
