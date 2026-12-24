# 0004. Give every habit a fixed place in the spectrum

Status: accepted. [0008](0008-choose-a-palette-per-device.md) replaces how a place gets its color.

Ten named colors run out with many habits, and then two habits look the same.

## Decision
A habit has a `wave` from 0 to 1 instead of a color name. A new habit takes the middle of the widest
gap between the places in use. Nothing moves a habit except the user. An archived habit keeps its place, because it
may come back; a deleted one gives it up. Its color is mixed from the two
nearest stops, which now come from the chosen palette.

Version 1 colors each become a stretch of the spectrum, shared evenly by the habits that had that color. The database
upgrade and old backup files use the same function, `habitsFromVersion1`.

## Consequences
People learn a habit by its color, and adding or removing others does not change it. With 60 habits, neighbors differ
only slightly, so a name or icon always goes with the color. Many archived habits leave less room for active ones.
Undoing a delete after adding a habit can put two habits in one place, which does no harm.

## Considered options
- **Spread all habits evenly whenever one is added**: rejected because every habit would change color each time.
- **More named colors**: rejected because any list runs out, and names would have to be kept forever.
