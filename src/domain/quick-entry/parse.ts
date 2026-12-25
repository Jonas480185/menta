/**
 * Free German text → food items ("2 Eier, 80 g Haferflocken und eine Banane"). Pure and deterministic.
 *
 * Separator rule:
 * - Newline, ";", "+", "•", "plus", "sowie", "dazu" and commas always separate. A comma between two
 *   digits is a decimal comma and does not.
 * - "und", "mit" and "&" separate too, but they can also be part of one dish ("Spaghetti mit
 *   Tomatensauce"). The parser therefore keeps the unsplit phrase in `combined`; the resolver uses it
 *   only when a food with exactly that name exists, and the parts otherwise. Nothing is lost either way.
 * - "halb und halb" and "mit 1,5 %" describe one food and never separate.
 */

export const QUICK_UNITS = [
  "g",
  "ml",
  "piece",
  "slice",
  "portion",
  "tbsp",
  "tsp",
  "cup",
  "glass",
  "tub",
  "can",
  "bottle",
  "package",
  "handful",
  "splash",
] as const;
export type QuickUnit = (typeof QUICK_UNITS)[number];

export type ItemSize = "small" | "medium" | "large";

export interface ParsedItem {
  /** The part of the input this item came from, as typed. */
  raw: string;
  /** Food name without amount, common plurals reduced to the singular. May be empty. */
  name: string;
  /** Null when no number was given. Ranges are averaged. Mass and volume are in g or ml. */
  quantity: number | null;
  unit: QuickUnit | null;
  /** The unit word when it narrows the unit down ("Riegel", "Tafel", "Teller"). */
  unitWord?: string;
  range?: { min: number; max: number };
  size?: ItemSize;
  /** "etwas", "ein paar": an amount was meant but not stated. */
  vague?: boolean;
  /** A zero was typed, which is not the same as leaving the amount out. */
  zero?: boolean;
  /** The typed number was larger than the limit and got cut. */
  cut?: boolean;
}

export interface ParsedPhrase {
  raw: string;
  items: ParsedItem[];
  /** The whole phrase as one food; only set when "und"/"mit"/"&" split it. */
  combined: ParsedItem | null;
}

export interface ParseResult {
  phrases: ParsedPhrase[];
  /** Parts beyond MAX_ITEMS, so they can be shown instead of vanishing. */
  omitted: string[];
  /** True when the input was longer than MAX_TEXT_LENGTH and got cut. */
  truncated: boolean;
}

export const MAX_TEXT_LENGTH = 1000;
export const MAX_ITEMS = 25;
export const MAX_NAME_LENGTH = 80;
const MAX_QUANTITY = 10_000;

const UNIT_WORDS: Record<string, { unit: QuickUnit; factor?: number; word?: string }> = {};
function unit(words: string, u: QuickUnit, extra: { factor?: number; word?: string } = {}) {
  for (const w of words.split(" ")) UNIT_WORDS[w] = { unit: u, ...extra };
}
unit("g gr gramm", "g");
unit("kg kilo kilogramm", "g", { factor: 1000 });
unit("mg", "g", { factor: 0.001 });
unit("ml milliliter", "ml");
unit("cl", "ml", { factor: 10 });
unit("dl", "ml", { factor: 100 });
unit("l liter ltr", "ml", { factor: 1000 });
unit("el esslöffel essl", "tbsp");
unit("tl teelöffel", "tsp");
unit("tasse tassen", "cup");
unit("glas gläser gläschen", "glass");
unit("scheibe scheiben", "slice");
unit("stück stücke stk st stueck", "piece");
unit("riegel", "piece", { word: "Riegel" });
unit("tafel tafeln", "piece", { word: "Tafel" });
unit("kugel kugeln", "piece", { word: "Kugel" });
unit("rippe rippen", "piece", { word: "Rippe" });
unit("zehe zehen", "piece", { word: "Zehe" });
unit("portion portionen", "portion");
unit("teller", "portion", { word: "Teller" });
unit("schüssel schüsseln schale schalen bowl", "portion");
unit("becher", "tub", { word: "Becher" });
unit("dose dosen", "can");
unit("flasche flaschen", "bottle");
unit("packung packungen pck pack päckchen", "package");
unit("handvoll", "handful");
unit("schuss", "splash", { word: "Schuss" });

const NUMBER_WORDS: Record<string, number> = {
  ein: 1,
  eine: 1,
  einen: 1,
  einem: 1,
  einer: 1,
  eins: 1,
  zwei: 2,
  zwo: 2,
  drei: 3,
  vier: 4,
  fünf: 5,
  sechs: 6,
  sieben: 7,
  acht: 8,
  neun: 9,
  zehn: 10,
  elf: 11,
  zwölf: 12,
  halb: 0.5,
  halbe: 0.5,
  halber: 0.5,
  halbes: 0.5,
  halben: 0.5,
  viertel: 0.25,
  dreiviertel: 0.75,
  anderthalb: 1.5,
  eineinhalb: 1.5,
  zweieinhalb: 2.5,
  dreieinhalb: 3.5,
};

const VAGUE = new Set(["etwas", "bisschen", "wenig", "paar", "einige", "ordentlich"]);
/** Words that open a sentence without saying anything about the food. */
const FILLERS = new Set(
  "ich habe hab hatte heute gestern noch dann dazu auch ca circa etwa ungefähr es gab und mit".split(" "),
);
const TRAILING_FILLERS = new Set(["gegessen", "getrunken", "dazu"]);

const SIZE_RE = /^(klein|mittel|mittelgroß|groß|gross)(e|er|es|en|em)?$/;

/** Plurals of everyday foods; anything else is left as typed (the search matches word stems). */
const SINGULAR: Record<string, string> = {
  eier: "Ei",
  bananen: "Banane",
  äpfel: "Apfel",
  birnen: "Birne",
  orangen: "Orange",
  mandarinen: "Mandarine",
  kiwis: "Kiwi",
  pfirsiche: "Pfirsich",
  pflaumen: "Pflaume",
  tomaten: "Tomate",
  kartoffeln: "Kartoffel",
  möhren: "Möhre",
  karotten: "Karotte",
  zwiebeln: "Zwiebel",
  gurken: "Gurke",
  nüsse: "Nuss",
  mandeln: "Mandel",
  datteln: "Dattel",
  oliven: "Olive",
  kekse: "Keks",
  pfannkuchen: "Pfannkuchen",
  joghurts: "Joghurt",
  semmeln: "Semmel",
  croissants: "Croissant",
  muffins: "Muffin",
  eiweiße: "Eiweiß",
};

const UNICODE_FRACTIONS: Record<string, string> = {
  "½": "1/2",
  "¼": "1/4",
  "¾": "3/4",
  "⅓": "1/3",
  "⅔": "2/3",
};

/** German grouping ("1.500", "1.000,5"). A leading zero means the dot is a decimal point. */
const GROUPED = String.raw`[1-9]\d{0,2}(?:\.\d{3})+(?:,\d+)?`;
const DECIMAL = String.raw`${GROUPED}|\d+(?:[.,]\d+)?`;
const GROUPED_RE = new RegExp(`^${GROUPED}$`);
const DIGITS_RE = new RegExp(`^(${DECIMAL}|\\d+/\\d+)$`);
const RANGE_RE = new RegExp(`^(${DECIMAL})-(${DECIMAL})$`);

function digitValue(token: string): number | null {
  if (!DIGITS_RE.test(token)) return null;
  if (token.includes("/")) {
    const [a, b] = token.split("/").map(Number);
    return b === 0 ? null : a / b;
  }
  const plain = GROUPED_RE.test(token) ? token.replaceAll(".", "") : token;
  return Number(plain.replace(",", "."));
}

interface NumberRead {
  value: number;
  next: number;
  range?: { min: number; max: number };
}

/** A single number (digits or words) starting at `i`. */
function readSimpleNumber(tokens: string[], i: number): NumberRead | null {
  const t = tokens[i]?.toLowerCase();
  if (t === undefined) return null;
  const digits = digitValue(t);
  if (digits !== null) {
    // "1 1/2"
    const frac = tokens[i + 1]?.includes("/") ? digitValue(tokens[i + 1]) : null;
    if (Number.isInteger(digits) && frac !== null && frac < 1) return { value: digits + frac, next: i + 2 };
    return { value: digits, next: i + 1 };
  }
  const word = NUMBER_WORDS[t];
  if (word === undefined) return null;
  // "ein halbes", "eine viertel"
  const after = NUMBER_WORDS[tokens[i + 1]?.toLowerCase() ?? ""];
  if (word === 1 && after !== undefined && after < 1) return { value: after, next: i + 2 };
  return { value: word, next: i + 1 };
}

/** Number or range: "2-3", "2 bis 3". */
function readNumber(tokens: string[], i: number): NumberRead | null {
  const dashed = RANGE_RE.exec(tokens[i] ?? "");
  const ranged = (min: number, max: number, next: number): NumberRead => ({
    value: (min + max) / 2,
    next,
    range: { min: Math.min(min, max), max: Math.max(min, max) },
  });
  if (dashed) return ranged(digitValue(dashed[1])!, digitValue(dashed[2])!, i + 1);
  const first = readSimpleNumber(tokens, i);
  if (!first) return null;
  const link = tokens[first.next]?.toLowerCase();
  if (link === "bis" || link === "-") {
    const second = readSimpleNumber(tokens, first.next + 1);
    if (second) return ranged(first.value, second.value, second.next);
  }
  return first;
}

function prepare(part: string): string[] {
  return part
    .replace(/[½¼¾⅓⅔]/g, (f) => ` ${UNICODE_FRACTIONS[f]} `)
    .replace(/[–—]/g, "-")
    .replace(/(\d)\s+%/g, "$1%")
    .replace(/[()[\]"„“”!?:=~]+/g, " ")
    .replace(
      /(\d)(?=(?:kg|kilo|gramm|gr|g|mg|ml|cl|dl|l|liter|el|tl|x|stk|stück|scheiben?)(?![\p{L}\p{N}]))/giu,
      "$1 ",
    )
    .replace(/(^|\s)x(?=\d)/gi, "$1x ")
    .replace(/(\p{L})\.(?=\s|$)/gu, "$1")
    .replace(/\bhand\s+voll\b/gi, "handvoll")
    .split(/\s+/)
    .filter((t) => t !== "");
}

const sizeOf = (token: string): ItemSize | null => {
  const m = SIZE_RE.exec(token.toLowerCase());
  if (!m) return null;
  return m[1].startsWith("klein") ? "small" : m[1].startsWith("gro") ? "large" : "medium";
};

interface Amount {
  quantity: number | null;
  unit: QuickUnit | null;
  unitWord?: string;
  range?: { min: number; max: number };
  size?: ItemSize;
  vague?: boolean;
}

function withUnit(amount: Amount, token: string): boolean {
  const def = UNIT_WORDS[token.toLowerCase()];
  if (!def) return false;
  const f = def.factor ?? 1;
  amount.unit = def.unit;
  amount.unitWord = def.word;
  if (amount.quantity !== null) amount.quantity *= f;
  else if (f !== 1) amount.quantity = f;
  if (amount.range) amount.range = { min: amount.range.min * f, max: amount.range.max * f };
  return true;
}

/** Reads "2 große Tassen (von) …" from the start; returns the index where the name begins. */
function readLeading(tokens: string[], amount: Amount): number {
  let i = 0;
  const skip = () => {
    while (i < tokens.length - 1 && FILLERS.has(tokens[i].toLowerCase())) i++;
  };
  skip();
  if (VAGUE.has(tokens[i]?.toLowerCase())) {
    amount.vague = true;
    i++;
  } else if (/^ein(e|en)?$/i.test(tokens[i] ?? "") && VAGUE.has(tokens[i + 1]?.toLowerCase() ?? "")) {
    amount.vague = true;
    i += 2;
  }
  skip();
  const num = readNumber(tokens, i);
  if (num) {
    amount.quantity = num.value;
    amount.range = num.range;
    i = num.next;
    if (/^(x|mal)$/i.test(tokens[i] ?? "")) i++;
  }
  const readSize = () => {
    const size = sizeOf(tokens[i] ?? "");
    // Without a number or unit the adjective belongs to the name ("Große Bohnen").
    if (size && (num || amount.unit) && i < tokens.length - 1) {
      amount.size = size;
      i++;
    }
  };
  readSize();
  if (tokens[i] !== undefined && withUnit(amount, tokens[i])) {
    i++;
    if (tokens[i]?.toLowerCase() === "von") i++;
    readSize();
  }
  return i;
}

/** "Haferflocken 80 g", "Banane x2": the amount behind the name. */
function readTrailing(tokens: string[], amount: Amount): string[] {
  const n = tokens.length;
  if (n >= 3 && UNIT_WORDS[tokens[n - 1].toLowerCase()]) {
    const range = n >= 5 && tokens[n - 3].toLowerCase() === "bis" ? readNumber(tokens, n - 4) : null;
    const num = range ?? readNumber(tokens, n - 2);
    if (num && num.next === n - 1) {
      amount.quantity = num.value;
      amount.range = num.range;
      withUnit(amount, tokens[n - 1]);
      return tokens.slice(0, range ? n - 4 : n - 2);
    }
  }
  if (n >= 3 && /^x$/i.test(tokens[n - 2])) {
    const v = digitValue(tokens[n - 1]);
    if (v !== null) {
      amount.quantity = v;
      return tokens.slice(0, n - 2);
    }
  }
  if (n >= 3 && /^x$/i.test(tokens[n - 1])) {
    const v = digitValue(tokens[n - 2]);
    if (v !== null) {
      amount.quantity = v;
      return tokens.slice(0, n - 2);
    }
  }
  return tokens;
}

function singularize(name: string): string {
  return name
    .split(" ")
    .map((w) => SINGULAR[w.toLowerCase()] ?? w)
    .join(" ");
}

/** One item without separators. Returns null for pure punctuation. */
export function parseItem(raw: string): ParsedItem | null {
  const text = raw.trim();
  if (!/[\p{L}\p{N}]/u.test(text)) return null;
  const tokens = prepare(text);
  while (tokens.length > 1 && TRAILING_FILLERS.has(tokens.at(-1)!.toLowerCase())) tokens.pop();
  const amount: Amount = { quantity: null, unit: null };
  const start = readLeading(tokens, amount);
  let rest = tokens.slice(start);
  if (amount.quantity === null && amount.unit === null) rest = readTrailing(rest, amount);

  const name = singularize(rest.join(" ").replace(/^[-–.\s]+|[-–.\s]+$/g, "")).slice(0, MAX_NAME_LENGTH);
  const quantity =
    amount.quantity !== null && amount.quantity > 0 ? Math.min(amount.quantity, MAX_QUANTITY) : null;
  return {
    raw: text,
    name: /\p{L}/u.test(name) ? name : "",
    quantity,
    unit: amount.unit,
    ...(amount.unitWord && { unitWord: amount.unitWord }),
    ...(amount.range && { range: amount.range }),
    ...(amount.size && { size: amount.size }),
    ...(amount.vague && { vague: true }),
    ...(amount.quantity === 0 && { zero: true }),
    ...(amount.quantity !== null && amount.quantity > MAX_QUANTITY && { cut: true }),
  };
}

const HOT_DRINK = /(kaffee|tee|espresso)$/i;
const DRINK_ADDITION = /(milch|sahne|drink)$/i;

/** "Kaffee mit Milch" means a splash in the cup, not a glass of milk next to it. */
function asAddition(item: ParsedItem, first: ParsedItem): ParsedItem {
  const bare = item.quantity === null && item.unit === null;
  if (!bare || !HOT_DRINK.test(first.name) || !DRINK_ADDITION.test(item.name)) return item;
  return { ...item, unit: "splash", unitWord: "Schuss" };
}

/**
 * A full stop between two items. Not after a list number ("1. Banane"), a single letter ("i. Tr.")
 * or a common abbreviation; the next part has to start like a new item.
 */
const SENTENCE_END =
  /(?<!(?:^|\s)\d{1,2})(?<!(?<!\p{L})(?:\p{L}|[Ss]tk|[Ss]t|[Cc]a|[Gg]r|EL|el|TL|tl|[Pp]ck|[Mm]in|bzw|inkl|evtl|ggf|[Ee]ssl|[Nn]r|[Tt]r))\.\s+(?=[\p{Lu}\d])/gu;
const HARD_SPLIT = /[\n\r;+•]|(?<!\d),|,(?!\d)|\s(?:plus|sowie|dazu)\s(?!$)/i;
const SOFT_SPLIT = /\s+(?:und|mit(?!\s+\d+(?:[.,]\d+)?\s*%)|&)\s+/i;

function cleanSegment(segment: string): string {
  return segment
    .replace(/^\s*(?:[-*]\s+|\d{1,2}\.\s+)/, "")
    .replace(/^\s*(?:zum\s+)?(?:frühstück|mittag(?:essen)?|abend(?:essen|brot)?|snacks?)\s*:/i, "")
    .replace(/^\s*(?:zum|beim)\s+(?:frühstück|mittag(?:essen)?|abend(?:essen|brot)?)\s+/i, "")
    .replace(/^\s*(?:und|mit)\s+/i, "")
    .replace(/[.\s]+$/g, "")
    .trim();
}

export function parseQuickEntry(input: string): ParseResult {
  const truncated = input.length > MAX_TEXT_LENGTH;
  const text = input
    .slice(0, MAX_TEXT_LENGTH)
    .replace(/\bhalb\s+und\s+halb\b/gi, "halb-und-halb")
    .replace(SENTENCE_END, "\n");
  const restore = (s: string) => s.replace(/halb-und-halb/g, "halb und halb");

  const phrases: ParsedPhrase[] = [];
  const omitted: string[] = [];
  let count = 0;
  for (const segment of text.split(HARD_SPLIT).map(cleanSegment)) {
    const items = segment
      .split(SOFT_SPLIT)
      .map((p) => parseItem(restore(p)))
      .filter((p): p is ParsedItem => p !== null);
    if (!items.length) continue;
    if (count + items.length > MAX_ITEMS) {
      omitted.push(restore(segment));
      continue;
    }
    count += items.length;
    // A joined dish can only be meant when the later parts carry no amount of their own.
    const joinable = items.length > 1 && items.slice(1).every((p) => p.quantity === null && p.unit === null);
    phrases.push({
      raw: restore(segment),
      items: items.map((item, i) => (i ? asAddition(item, items[0]) : item)),
      combined: joinable ? parseItem(restore(segment)) : null,
    });
  }
  return { phrases, omitted, truncated };
}
