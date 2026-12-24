/**
 * How well a food name answers what was typed: pure scoring on word level, so that "Ei" matches
 * "Ei, hart gekocht" but never "Eisbergsalat". The database search finds candidates, this decides
 * whether one is good enough to preselect.
 */
import { normalizeFoodText } from "@/domain/food/normalize";

export type MatchConfidence = "high" | "medium" | "low";

/** Below this a candidate is not preselected: better unmatched than wrong. */
export const MIN_MATCH_SCORE = 0.5;

export function confidenceFor(score: number): MatchConfidence {
  return score >= 0.9 ? "high" : score >= 0.7 ? "medium" : "low";
}

/** Folds spelling differences that carry no meaning ("1,5 %" and "1,5%", "Jogurt" and "Joghurt"). */
export function matchKey(text: string): string {
  return normalizeFoodText(text)
    .replace(/(\d) %/g, "$1%")
    .replace(/\bjogurt/g, "joghurt")
    .replace(/[.,](?!\d)/g, "");
}

/** Crude German stem: enough to equate singular, plural and adjective endings. */
function stem(word: string): string {
  if (word.length <= 3) return word;
  return word.replace(/(?:en|er|es|n|e|(?<!s)s)$/, "");
}

const sameWord = (a: string, b: string) => a === b || stem(a) === stem(b);

/** Preparation notes in parentheses describe a variant; every other parenthesis is a second name. */
const QUALIFIERS = new Set(["roh", "gekocht", "dose", "tk", "natur", "fertig", "pasta", "abgetropft"]);

/** The names a food can be called by: full, without suffix after ","/"(" and the parenthesis itself. */
function aliases(name: string): string[] {
  // "Gulasch/Rindereintopf" carries two names as well.
  const out = [name, name.replace(/\(.*?\)/g, ""), ...name.split(/[,(]/)[0].split("/")];
  const paren = /\(([^)]+)\)/.exec(name)?.[1];
  if (paren && !QUALIFIERS.has(matchKey(paren))) out.push(paren);
  return out.map(matchKey).filter(Boolean);
}

function dice(a: string, b: string): number {
  if (a.length < 2 || b.length < 2) return 0;
  const grams = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i++) {
    const g = a.slice(i, i + 2);
    grams.set(g, (grams.get(g) ?? 0) + 1);
  }
  let shared = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const g = b.slice(i, i + 2);
    const left = grams.get(g) ?? 0;
    if (left > 0) {
      shared++;
      grams.set(g, left - 1);
    }
  }
  return (2 * shared) / (a.length + b.length - 2);
}

export function scoreNameMatch(
  query: string,
  name: string,
  brand?: string | null,
  /** The user has eaten or saved this food, so a product name around the word is no objection. */
  known = false,
): number {
  const q = matchKey(query);
  if (!q) return 0;
  const full = matchKey(name);
  if (q === full) return 1;
  const qWords = q.split(" ");
  const names = aliases(name);
  if (
    names.some((alias) => {
      const words = alias.split(" ");
      return words.length === qWords.length && words.every((w, i) => sameWord(qWords[i], w));
    })
  ) {
    return 0.95;
  }

  const words = [...full.split(" "), ...(brand ? matchKey(brand).split(" ") : [])];
  const covers = (test: (query: string, word: string) => boolean) =>
    qWords.every((w) => words.some((word) => test(w, word)));
  // Fat contents and sizes ("3,5%") do not make a name a different food.
  const coverage = Math.min(1, qWords.length / full.split(" ").filter((w) => !/^\d/.test(w)).length);
  // A product that only mentions the word ("Funny frisch Currywurst" are crisps) is not an answer,
  // unless the brand was asked for too.
  const brandKey = brand ? matchKey(brand).split(" ") : [];
  if (
    !known &&
    brandKey.length &&
    coverage <= 0.5 &&
    !qWords.some((w) => brandKey.some((b) => sameWord(w, b)))
  ) {
    return covers(sameWord) ? 0.45 : 0.3;
  }

  if (covers(sameWord)) return 0.6 + 0.3 * coverage;
  // A nearly complete word is fine, but a short beginning is another food ("Reis" vs "Reiswaffeln").
  if (covers((a, b) => sameWord(a, b) || (a.length >= 4 && b.startsWith(a)))) {
    const complete = covers((a, b) => sameWord(a, b) || (b.startsWith(a) && a.length >= b.length * 0.75));
    return complete ? 0.55 + 0.15 * coverage : 0.45;
  }
  // German compounds name the kind last: "brot" is answered by "Roggenbrot".
  if (covers((a, b) => sameWord(a, b) || (a.length >= 4 && b.endsWith(a)))) return 0.5 + 0.1 * coverage;
  // Typos.
  const similarity = Math.max(...names.map((alias) => dice(q, alias)));
  // Same beginning required: "Linsensuppe" is no misspelling of "Erbsensuppe".
  if (similarity >= 0.7 && names.some((alias) => alias.slice(0, 2) === q.slice(0, 2)))
    return 0.5 + (similarity - 0.7);
  const hits = qWords.filter((w) => words.some((word) => sameWord(w, word))).length;
  return (hits / qWords.length) * 0.45;
}
