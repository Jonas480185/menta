import { ruledList } from "@/components/ui/tokens";

/** A settings row: the label beside its control, stacked where the screen is narrow. */
export function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="grid gap-1.5 py-3 sm:grid-cols-[minmax(0,1fr)_18rem] sm:items-center sm:gap-4">
      <span className="text-body-sm font-medium">{label}</span>
      <div className="flex min-w-0 flex-col gap-1.5">{children}</div>
    </label>
  );
}

export function RowGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <fieldset>
      <legend className="mb-2 text-heading">{title}</legend>
      <div className={ruledList}>{children}</div>
    </fieldset>
  );
}
