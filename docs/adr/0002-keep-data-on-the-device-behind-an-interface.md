# 0002. Keep data on the device, behind an interface

Status: accepted

There is one user and no server. Sync may come later.

## Decision
Store data in IndexedDB through Dexie. Screens and use cases see only `HabitRepository`. Its watches are
narrow: a card loads about 24 weeks of one habit, and older days only when a streak runs that far back.

## Consequences
The app works offline, and logging one habit does not reload the others. `e2e/speed.spec.ts` checks this with
20 habits over 10 years. Deleting the app deletes the data, so backups are part of the product. Sync would be a new
repository, and would also need a rule for conflicting edits and a record of deletions.

## Considered options
- **localStorage**: rejected because it blocks the page and rewrites everything on each change.
- **A server from the start**: rejected because it adds accounts, hosting and cost before there is a need.
