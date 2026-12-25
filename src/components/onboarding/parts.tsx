import { ruledList } from "@/components/ui/tokens";
import { cn } from "@/lib/utils";

export interface ChoiceOption<T extends string> {
  value: T;
  title: string;
  description?: string;
}

/** One-of-many as a grouped list with native radios, so arrow keys work as expected. */
export function ChoiceList<T extends string>({
  label,
  name,
  options,
  value,
  onChange,
}: {
  label: string;
  name: string;
  options: readonly ChoiceOption<T>[];
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={ruledList}>
      {options.map((option) => (
        <label
          key={option.value}
          className="relative flex min-h-14 cursor-pointer items-center gap-4 py-3 has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring"
        >
          <span className="min-w-0 flex-1">
            <span className={cn("block text-body", value === option.value ? "font-semibold" : "font-medium")}>
              {option.title}
            </span>
            {option.description && (
              <span className="block text-body-sm text-pretty text-muted-foreground">
                {option.description}
              </span>
            )}
          </span>
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
            className="peer absolute inset-0 cursor-pointer opacity-0"
          />
          <span
            aria-hidden
            className="size-5 shrink-0 rounded-full border-2 border-input peer-checked:border-[6px] peer-checked:border-primary"
          />
        </label>
      ))}
    </div>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-body-sm font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-caption text-muted-foreground">{hint}</span>}
    </label>
  );
}
