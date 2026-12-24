/**
 * Which segments of the Tagesband can carry their own label. A segment shows name and calories or
 * nothing at all; whatever stays unlabelled is named in the legend under the band. Both sides are
 * decided from the same numbers, so server and client agree without measuring text.
 */

/** Band widths (px) the label decision is made for; the first is the narrowest phone. */
export const BAND_WIDTH_TIERS = [280, 336, 400, 520, 640, 768, 896, 1056] as const;

/** From this band width on, segment labels use the larger type size. */
const LARGE_TEXT_FROM = 640;
const LARGE_TEXT_SCALE = 14 / 12;
/** Inner padding of a label plus the divider to the next segment. */
const CHROME_PX = 14;

const SHORT_NAMES: Record<string, string> = {
  Frühstück: "Früh",
  Mittagessen: "Mittag",
  Abendessen: "Abend",
  Snacks: "Snack",
};

/** Generous width estimate at 12 px semibold: too wide only means a legend entry instead. */
function textWidth(text: string): number {
  let width = 0;
  for (const char of text) {
    if (/[iIjlft.,:'| 1]/.test(char)) width += 4.6;
    else if (/[mwMW@%]/.test(char)) width += 11;
    else if (/[A-ZÄÖÜ]/.test(char)) width += 8.8;
    else width += 7;
  }
  return width;
}

/** Index of the narrowest tier at which `name` over `value` fits into `share` of the band. */
function firstTier(share: number, name: string, value: string): number | null {
  const text = Math.max(textWidth(name), textWidth(value));
  const tier = BAND_WIDTH_TIERS.findIndex((band) => {
    const scale = band >= LARGE_TEXT_FROM ? LARGE_TEXT_SCALE : 1;
    return text * scale + CHROME_PX <= share * band;
  });
  return tier === -1 ? null : tier;
}

export interface SegmentLabel {
  /** Short form of a default meal name, if there is one. */
  short: string | null;
  /** First tier showing any label (short or full), `null` = never. */
  from: number | null;
  /** First tier showing the full name, `null` = never. */
  fullFrom: number | null;
}

export function segmentLabel(share: number, name: string, value: string): SegmentLabel {
  const short = SHORT_NAMES[name] ?? null;
  const fullFrom = firstTier(share, name, value);
  const shortFrom = short === null ? null : firstTier(share, short, value);
  return { short, from: shortFrom ?? fullFrom, fullFrom };
}
