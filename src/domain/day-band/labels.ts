/**
 * Which segments of the Tagesband can carry their own label. A segment shows the full name and
 * calories, or only its position number; numbered segments are named in the legend under the band.
 * Names are never abbreviated: a clipped meal name reads as a different word. Both sides are decided
 * from the same numbers, so server and client agree without measuring text.
 */

/** Band widths (px) the label decision is made for; 350 is the band on a 390 px phone. */
export const BAND_WIDTH_TIERS = [280, 336, 350, 400, 520, 640, 768, 896, 1056] as const;

/** From this band width on, segment labels use the larger type size. */
const LARGE_TEXT_FROM = 640;
const LARGE_TEXT_SCALE = 14 / 12;
/** Inner padding of a label plus the divider to the next segment. */
const CHROME_PX = 14;

/** Generous width estimate at 12 px semibold: too wide only means a legend entry instead. */
function textWidth(text: string): number {
  let width = 0;
  for (const char of text) {
    if (/[iIjlft.,:'| 1]/.test(char)) width += 4.6;
    else if (char === "r") width += 5;
    else if (/[mwMW@%]/.test(char)) width += 11;
    else if (/[A-ZÄÖÜ]/.test(char)) width += 8.8;
    else width += 7;
  }
  return width;
}

/**
 * Index of the narrowest tier at which `name` over `value` fits into `share` of the band,
 * `null` = never.
 */
export function segmentLabel(share: number, name: string, value: string): number | null {
  const text = Math.max(textWidth(name), textWidth(value));
  const tier = BAND_WIDTH_TIERS.findIndex((band) => {
    const scale = band >= LARGE_TEXT_FROM ? LARGE_TEXT_SCALE : 1;
    return text * scale + CHROME_PX <= share * band;
  });
  return tier === -1 ? null : tier;
}
