# 0006. Save a skipped day as an entry that counts for nothing

Status: accepted

Illness and holidays break streaks that people have worked for, and then they give up.

## Decision
A skip is an entry with `skipped: true` and the value 0. The key of an entry is its habit and day, so a day cannot
hold both a skip and an amount: each replaces the other, and `undoDay` brings back what was there.

- A skipped day is left out of the streak, the missed days, the success rate and the weekday counts. It neither
  breaks nor extends anything.
- It is not due. A day can be fully done with skipped habits in it.
- The last 30 days get one shorter for each skip, so 10 done and 5 skipped is "10 of 25".
- For "N times a week", the goal shrinks by the share of the week that was skipped, to the nearest whole number.
  With 3 times a week, one skipped day changes nothing, two or three make it 2, and four or five make it 1. At zero
  the week is left out, unless the habit was done anyway.

## Consequences
Code that only looks at the value sees a day that is not done, so an older version of the app cannot take a skip for
a completion. A skip does not start a habit's history. Skipping most days keeps a streak alive, which is up to the user.

## Considered options
- **Lower a weekly goal by one for each skip**: rejected because one bad day would excuse a whole once-a-week habit.
- **Lower it only when too few days are left**: rejected because being ill from Thursday would still break a week that
  was going well.
- **A table of its own**: rejected because a day could then be both skipped and done.
