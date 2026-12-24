# 0003. Calculate streaks from local dates, never store them

Status: accepted

## Decision
An entry is keyed by habit and calendar day (`2026-12-24`), with no time or time zone. Streaks and statistics
are always calculated from entries. Each entry keeps the target it had that day.

## Consequences
A check-in at 23:59 stays on its day, and a streak cannot disagree with the calendar. Raising a target leaves past
days alone. Changing a schedule does recalculate past streaks, because old schedules are not kept.

## Considered options
- **UTC timestamps**: rejected because late check-ins can land on the wrong day.
- **A stored streak counter**: rejected because editing a past day would leave it wrong.
