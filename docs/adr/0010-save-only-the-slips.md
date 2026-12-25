# 0010. Of something to avoid, save only the slips

Status: accepted

"No junk food" is a habit too. Ticking it every evening is work, and a forgotten tick would break a streak that was kept.

## Decision
A habit with `avoid: true` counts as kept on every day since it was added. A tap on Today saves a slip: an ordinary
entry with the value 1, meaning that it happened. A second tap clears it.

- `daysOf` in `src/domain/avoid.ts` turns the slips into days: those with one become not done, all others done. It runs
  where logs enter the screens, so streaks, marks and the light need no rules of their own.
- A slip today counts as missed at once. For other habits, today stays open until it is over.
- It is avoided every day, and cannot be changed into an ordinary habit or back, as its entries mean the opposite.
- Days before it was added cannot be marked.

## Consequences
A slip that nobody logs counts as kept. An app from before this would show the slips as days done, so the database and
the backup file went to version 4, although no saved row changed. The online backup keeps fields it does not know,
so its server needed no change.

## Considered options
- **Save every kept day**: rejected because the app would have to be opened each day to save it.
- **Tick it each day**: rejected by the user as more work.
