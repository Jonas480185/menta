# Visual language: how screens are built

## Shell

- **Mobile:** flat bottom bar, four tabs and a mint "log" button in the middle. The active tab is
  darker and bolder, not mint. Hidden on `/log` and `/scan`.
- **Desktop:** 240 px sidebar on the page colour: logo, "Essen loggen", main and secondary links,
  shortcut help, account. No mascot or filler in the chrome.
- **Page frame:** `mx-auto w-full px-gutter`, `max-w-content` for single-column tasks,
  `max-w-wide lg:px-10` for overviews. Desktop uses a second column instead of a stretched phone.

## Today (the reference screen)

1. Header: "Heute" (desktop: greeting) with the date below, streak (desktop: in the date line),
   scan button (mobile).
2. Week strip: seven small upright bands (desktop: right of the header). Days still to come have no track; an empty track means nothing was logged.
3. Balance, band (with its legend), macro meters. On desktop the meters sit beside the number and
   the band spans the full width.
4. Left column: meals as a plain list, named as in the band. The free text entry belongs directly
   above this list.
5. Right column: suggestions for the remaining budget, then water, activity and weight as one list
   with one action per row, then Milo. Both column headings share a baseline whether or not he has
   something to say.
6. On phones the order is meals, Milo, the rest. Only the first-run greeting sits above the meals.

## Patterns

- **Rows, not tiles.** Label and value left, one action right, hairlines between. A borderless
  44 px button with a mint plus is the standard "add"; a filled one only when it carries text.
- **One big number per screen**, with its unit and meaning beside it ("1.021 kcal übrig").
- **Empty states** keep the structure (empty band, meal names with add buttons) and add at most one
  sentence.
- **Long text wraps** (`min-w-0`, `break-words`); previews may clamp to two lines, labels and values
  are never cut off.
- **Week, review, food detail** reuse the band grammar: track, fill, target mark, orange past it.
- **Milo** speaks in one line with at most one link; he is not decoration.
- **Not found and error** screens use `FallbackScreen`: centred, Milo, one sentence, the way out.

## Logging

- **Food lists** are plain rows between hairlines: the name wraps, one line of facts below, a mint
  plus only where one tap logs the usual portion, always with an undo toast.
- **Preview before logging:** food detail and the text entry review show the day band with the new
  amount as a last, dashed segment (`pendingId`).
- **Meal choice** wraps; it never scrolls sideways.
- **One primary action** sticks to the bottom on phones.

## Do not

Pastel icon circles, two-column tile grids, mint panels, rings for calorie budgets, side-stripe
borders, gradients, glows, emoji as labels, eyebrow labels.

## Checking a change

`pnpm screens --only <area>` renders every state in light and dark at phone and desktop size; look at
the contact sheets in `.shots/_sheets`.
