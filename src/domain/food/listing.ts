/** How foods read in a list: imported names are uneven and often repeat each other. */
import { normalizeFoodText } from "./normalize";

/**
 * Capitalises names that were typed all in lower or all in upper case. Mixed spellings ("iglo",
 * "dmBio Haferdrink") are somebody's intention and stay.
 */
export function displayName(name: string): string {
  const shouting = name.length > 3 && name === name.toLocaleUpperCase("de-DE") && /\p{Lu}{4}/u.test(name);
  const base = shouting ? name.toLocaleLowerCase("de-DE") : name;
  const first = base.split(/\s/, 1)[0];
  if (first !== first.toLocaleLowerCase("de-DE")) return base;
  return base.charAt(0).toLocaleUpperCase("de-DE") + base.slice(1);
}

interface Listed {
  name: string;
  brandName: string | null;
  per100: { kcal: number };
}

/** Rows with the same name, brand and energy cannot be told apart, so only the first one stays. */
export function mergeAlike<T extends Listed>(items: readonly T[]): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const key = [
      normalizeFoodText(item.name),
      normalizeFoodText(item.brandName ?? ""),
      Math.round(item.per100.kcal),
    ].join("|");
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
