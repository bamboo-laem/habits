# 0008. Choose a palette per device

Status: accepted

Not everyone wants a rainbow.

## Decision
A habit's `wave` is a place, and the palette decides which color is there. The palettes are in `src/theme/palettes.ts`,
with five to eight evenly spaced stops, mixed in OKLab. `stopsAround` finds the two stops for a place. Both
`waveColor`, for CSS, and `colorAt`, for the canvas, start from it. The choice is a setting that holds the palette's
id, and an id that is not known shows as the spectrum.

Users can also mix one palette of their own, with two to eight stops. It has the id `own`, and its stops are a setting
too. A color too dark to see on black is made lighter before it is saved. Damaged stops show as the spectrum.

## Consequences
Changing the palette changes no habit and can always be undone. A new palette is one line. Palettes with few hues make
neighbors harder to tell apart, and so can a palette of one's own, so a name or icon still goes with every color. A palette's id must never be renamed.
This replaces the stops that [0004](0004-give-every-habit-a-place-in-the-spectrum.md) kept in the theme's CSS.

## Considered options
- **Stops as CSS variables**: rejected because palettes differ in their number of stops, and the canvas would have to
  read them back from the page.
- **A color per habit**: rejected because new habits could no longer find a free place by themselves.
