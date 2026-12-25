import Link from "next/link";
import { addButtonClass } from "@/components/ui/tokens";
import { cn } from "@/lib/utils";

/**
 * One food in a list: name and facts as the link, at most one action on the right. Names wrap,
 * because a cut off name is often the only difference between two products.
 */
export function FoodRow({
  href,
  name,
  brand,
  meta,
  action,
}: {
  href: string;
  name: string;
  /** Beside the name: for products that share a name it is what tells them apart. */
  brand?: string | null;
  meta: string;
  action?: React.ReactNode;
}) {
  return (
    <li className="flex items-center gap-2">
      <Link
        href={href}
        className="group flex min-h-16 min-w-0 flex-1 flex-col justify-center gap-0.5 rounded-sm py-2.5 focus-ring"
      >
        <span
          className={cn(
            "text-headline wrap-anywhere hyphens-auto group-hover:underline",
            // A long name must not push the brand out of sight.
            brand ? "line-clamp-3" : "line-clamp-2",
          )}
        >
          {name}
          {brand && <span className="font-normal text-muted-foreground"> · {brand}</span>}
        </span>
        <span className="text-body-sm wrap-anywhere text-muted-foreground">{meta}</span>
      </Link>
      {action}
    </li>
  );
}

/** The mint plus of every one tap add. */
export function AddButton(props: React.ComponentProps<"button">) {
  return <button type="button" {...props} className={addButtonClass} />;
}
