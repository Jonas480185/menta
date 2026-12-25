import { bandLabels, computeDayBand } from "@/domain/day-band";
import { EXAMPLE_DAY } from "@/domain/day-band/example";
import { formatNumber } from "@/lib/format";
import { DEMO_LOGIN_PATH } from "./redirects";

/** Plain HTML for visitors without an automatic sign-in: no database, no scripts, no assets. */
export function demoStartPage(next: string, { cookiesMissing = false } = {}): Response {
  const action = `${DEMO_LOGIN_PATH}?next=${encodeURIComponent(next)}`;
  const note = cookiesMissing
    ? `<p class="note" role="status">Die Demo braucht Cookies, damit du angemeldet bleibst.</p>`
    : "";
  const html = `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="robots" content="noindex">
<meta name="description" content="Demo von Menta, einem Ernährungstagebuch mit Beispieldaten.">
<title>Menta Demo</title>
<style>${STYLES}</style>
</head>
<body>
<main>
<h1>Menta Demo</h1>
<p>Menta ist ein Ernährungstagebuch: Kalorien und Makros pro Tag, nach Mahlzeiten. Die Demo ist ein gemeinsames Konto mit Beispieldaten.</p>
${exampleDay()}
${note}
<form method="post" action="${action}"><button type="submit">Demo starten</button></form>
</main>
</body>
</html>`;
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Security-Policy":
        "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'",
    },
  });
}

/** Width tier of the band on a small phone, see BAND_WIDTH_TIERS. */
const NARROWEST_TIER = 1;

/** The Tagesband in static HTML: the app's stylesheet and components are not available here. */
function exampleDay(): string {
  const geometry = computeDayBand({ meals: EXAMPLE_DAY.meals, targetKcal: EXAMPLE_DAY.targetKcal });
  // As in the app: names in every segment, or calories and a legend that names all meals.
  const labels = bandLabels(
    geometry.segments.map((s) => ({ share: s.width, name: s.label, value: formatNumber(s.kcal) })),
  );
  const fits = (tier: number | null) => tier !== null && tier <= NARROWEST_TIER;
  const named = fits(labels.names);
  const parts = geometry.segments.map((s, i) => ({ ...s, shade: `s${(i % 2) + 1}` }));
  const segments = parts
    .map((s) => {
      const kcal = formatNumber(s.kcal);
      const text = named
        ? `<span><b>${s.label}</b>${kcal}</span>`
        : fits(labels.values)
          ? `<b>${kcal}</b>`
          : "";
      return `<div class="${s.shade}" style="width:${(s.width * 100).toFixed(2)}%">${text}</div>`;
    })
    .join("");
  const legend = named
    ? ""
    : parts
        .map((s) => `<li><span class="key ${s.shade}"></span>${s.label} <b>${formatNumber(s.kcal)}</b></li>`)
        .join("");
  return `<figure>
<figcaption>Ein Beispieltag</figcaption>
<p class="balance"><strong>${formatNumber(geometry.freeKcal)}</strong> kcal übrig</p>
<div class="band" aria-hidden="true">${segments}</div>
${legend ? `<ul>${legend}</ul>` : ""}
<p class="axis"><span>${formatNumber(geometry.eatenKcal)} gegessen</span><span>Ziel ${formatNumber(geometry.budgetKcal)}</span></p>
</figure>`;
}

/* Colour values mirror the tokens in globals.css. */
const STYLES = `
:root{--bg:#f6f8f7;--fg:#0b0f0e;--muted:#59635f;--line:#e1e6e4;--free:#e5e9e7;--b1:#1fc98e;--b2:#6fdeb7}
@media (prefers-color-scheme:dark){:root{--bg:#0b0f0e;--fg:#f6f8f7;--muted:#9aa3a0;--line:#242a28;--free:#1e2422;--b2:#159a6e}}
*{box-sizing:border-box;margin:0;padding:0}
body{font-family:system-ui,-apple-system,"Segoe UI",sans-serif;background:var(--bg);color:var(--fg);line-height:1.5;font-variant-numeric:tabular-nums}
main{max-width:34rem;margin:0 auto;padding:2.5rem 1.25rem}
h1{font-size:1.75rem;line-height:1.2;margin-bottom:.5rem}
p{color:var(--muted)}
figure{margin:2rem 0;padding:1.5rem 0;border-block:1px solid var(--line)}
figcaption{font-size:.875rem;color:var(--muted)}
.balance{font-weight:500;margin:.25rem 0 .75rem}
.balance strong{font-size:3.75rem;line-height:1;letter-spacing:-.03em;color:var(--fg);margin-right:.4rem}
.band{display:flex;height:4.5rem;border-radius:1rem;overflow:hidden;background:var(--free)}
.band div{display:flex;align-items:center;justify-content:center;border-right:2px solid var(--bg);font-size:.75rem;color:#0b0f0e;overflow:hidden}
.band div>span{width:100%;padding:0 .375rem;line-height:1.3;white-space:nowrap}
.band div>span b{display:block}
.s1{background:var(--b1)}.s2{background:var(--b2)}
ul{display:flex;flex-wrap:wrap;gap:.25rem 1rem;list-style:none;margin-top:.625rem;font-size:.75rem;color:var(--muted)}
li{display:flex;align-items:center;gap:.375rem}
li b{color:var(--fg)}
.key{width:.75rem;height:.75rem;border-radius:.25rem}
.axis{display:flex;justify-content:space-between;margin-top:.625rem;font-size:.75rem}
.note{margin-bottom:1rem}
button{font:inherit;font-weight:600;width:100%;min-height:52px;border:0;border-radius:.75rem;background:var(--b1);color:#0b0f0e;cursor:pointer}
button:focus-visible{outline:3px solid var(--fg);outline-offset:3px}
`;
