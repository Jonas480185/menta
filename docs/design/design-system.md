# Menta design system

Values live in `src/app/globals.css`, contrast is enforced by `src/components/theme/tokens.test.ts`.
Live styleguide in development: `/design` (tokens) and `/design/components` (primitives and every
Tagesband state). How screens are composed: [`visual-language.md`](./visual-language.md).

## Principles

1. **One surface.** The page is calm and continuous. Content sits directly on it, grouped by spacing
   and hairlines. A raised card needs a reason (a form, a settings group, something that floats).
   Never a card inside a card.
2. **Type carries hierarchy.** Few sizes, big tabular numbers, quiet labels in sentence case. No
   uppercase tracked overlines.
3. **Mint means action or progress.** Primary button, eaten part of the band, "add" glyphs, text
   links. Selection and navigation are neutral. Macro colours only on macro data.
4. **Data, not judgement.** Over target is `over` (orange), never `destructive`.
5. **Motion is feedback.** Under 300 ms; the band settles with a small spring. Reduced motion is
   respected globally.
6. **Accessible by construction.** WCAG AA in both themes, targets of 44 px, visible focus, colour
   never the only carrier of information.

## Tokens

Token names are a contract: add, do not rename. Components use semantic utilities only.

**Type** (Inter for everything; Nunito only for `h1` / `text-title`)

| Utility                        | Size                            | Use                               |
| ------------------------------ | ------------------------------- | --------------------------------- |
| `text-hero`, `lg:text-hero-lg` | 60 / 80                         | the one number of a screen        |
| `text-display`                 | 40 to 48                        | big number on a detail view       |
| `text-title`                   | 28 (36 on desktop page headers) | page title                        |
| `text-stat`, `text-stat-sm`    | 32 / 20                         | KPI numbers                       |
| `text-heading`                 | 18                              | section heading                   |
| `text-headline`                | 16 semibold                     | row title                         |
| `text-body`, `text-body-sm`    | 16 / 14                         | text                              |
| `text-caption`                 | 12                              | units, axis labels, field context |
| `text-overline`                | 13 semibold                     | quiet group label, sentence case  |

Numbers that change or are compared get `tabular` (or `numeric` for big ones). Custom sizes must be
registered in `src/lib/utils.ts`, otherwise `cn()` drops them next to a text colour.

**Space.** `gutter` 20 px (32 from `md`), `section` 32 px (40 from `md`), `card` 16 / 20 px. More
space above a heading than below it.

**Radius.** `control` 12, `card` 16, `sheet` 24; `xs` 4 and `sm` 8 for tags and segments.

**Elevation.** `shadow-xs` / `shadow-sm` are a hairline ring: resting surfaces do not cast shadows.
`md` and above are for things that float (menus, dialogs, toasts).

**Colour.** Neutrals are `background`, `card`, `surface-inset`, `secondary`, `accent`, `border`,
`muted-foreground`. Band tokens: `band-1` and `band-2` (eaten, alternating), `band-over-1` and
`band-over-2`, `band-ink` (labels on filled segments), `band-free` (empty track, also used for thin
meters), `band-mark` (target line), `protein-deep` / `carbs-deep` / `fat-deep` (past a macro target).

### Data colors

Every data colour is a graphic fill (`bg-x`), a tint (`bg-x-soft`) and a text colour (`text-x-strong`).
Text shades meet 4.5:1, fills meet 3:1 on cards, with one exception: the light fills of `carbs` (2.0:1),
`fiber` (2.5:1) and `water` (2.8:1) stay below 3:1, because amber, lime and sky blue would turn brown or
olive. Their dark variants are well above 3:1. The exception is acceptable because these fills never carry
information alone: they always come with a label or value, and bars sit on a visible track. The token test
keeps them at 2:1 or more.

## Primitives (`src/components/ui`)

| Component                        | Notes                                                                                       |
| -------------------------------- | ------------------------------------------------------------------------------------------- |
| `Button`                         | `primary` once per view. `soft` / `secondary` are neutral surfaces (soft has a mint label). |
| `PageHeader`                     | Title, then `eyebrow` as a context line below it, optional `back`, `actions`.               |
| `Section`                        | Heading row plus content on the page surface. Separate sections with `gap-section`.         |
| `ListGroup`                      | `variant="plain"` for content lists (between hairlines), `card` for settings groups.        |
| `ListItemIcon`                   | Bare icon, muted unless a data tone means something. No tinted wells.                       |
| `Stat`                           | Label and number without a box. Prefer it over `StatTile`.                                  |
| `SegmentedControl`               | Neutral; 2 to 5 short options.                                                              |
| `Input`, `Select`, `NumberInput` | 44 px, `rounded-control`; `inset` variant for search.                                       |
| `EmptyState`                     | Plain icon or Milo, one sentence, one action.                                               |

## Tagesband (`src/components/day-band`, `src/domain/day-band`)

The product's signature: the day's calorie budget as one band.

```tsx
const geometry = computeDayBand({
  meals: [{ id, label, kcal }],   // order of the day; entries without energy are skipped
  targetKcal,                     // null = no target
  activityKcal,                   // only if the user counts it
});
<BandBalance geometry={geometry} />                       // the big number
<Tagesband geometry={geometry} hrefFor={(id) => url} />   // size="lg" (default) | "md"
<BandTrack geometry={geometry} highlightId={id} className="h-1.5 w-24" />   // one meal in place
<BandTrack geometry={geometry} orientation="vertical" className="h-10 w-2.5" />  // one day
<MacroMeters values={consumed} targets={targets} />
```

Behaviour to rely on:

- The band spans the budget, or the eaten total if larger. Past the target mark segments turn orange.
- Activity extends the band: hatched zone, dashed base target, axis "Ziel 2.200 + 488 Aktivität".
- Every segment is at least 7 % wide (`minShare`, about 24 px on a phone) so it reads as a block,
  not a divider. On a full day (97 % or more) a leftover too small for that is not drawn.
- Labels are decided for the band as a whole: name and calories in every segment, or the meal number
  in every segment, never a mix. Names are never abbreviated. `bandNames` decides from the shares and
  estimated text widths; container queries apply it at the actual band width, in whole pixels (350 px
  is the band on a 390 px phone).
- When not every name fits, a legend directly under the band names all meals in the order of the day:
  the segment's number, then name and calories. There are no colour swatches: the band alternates two
  shades only to separate neighbours, so a colour cannot identify a meal. Entries link like their
  segment with a 44 px target that adds no space between wrapped rows.
- The bands of the weekly review share one numbering (`mealKey`), named once under the seven days.
- A pending amount (`pendingId`) is hatched with light stripes and has a dashed edge.
- The target mark appears only when something continues past it (over target, or activity budget).
  Otherwise the end of the band is the target.
- Over target the axis keeps "x gegessen" beside the target label, stacked when the mark is far left.
  Without a target there is no axis line.
- With `hrefFor`, segments are links with an accessible name; without it the screen reader summary
  lists the meals.
- `BandTrack` is decorative (`aria-hidden`): the numbers next to it must say the same. With
  `highlightId` it shows that one meal on a plain track. Do not stack tracks as a list legend.
- Upright tracks keep at least 15 % (6 px in the week strip) past the mark when over, so the mark
  always separates green from orange.
- `MacroMeters` use the same grammar: over the target the track spans the value, a tick marks the
  target, the rest is `protein-deep` / `carbs-deep` / `fat-deep`, and "+x g" says it without colour.
