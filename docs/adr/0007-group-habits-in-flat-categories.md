# 0007. Group habits in flat categories

Status: accepted

## Decision
A category has a name and a place in the order. A habit points to one category or to none, and categories do not
nest. An id that no category has means none. Deleting a category therefore changes only that category: its habits
become uncategorized by themselves, and undoing the delete brings all of them back.

Which sections are folded is a preference of the device, kept with the settings and not with the habits.

Version 3 of the saved data adds categories, `categoryId`, `cue` and skipped days in one step. `habitsFromVersion2`
serves both the database upgrade and old backup files, as in [0004](0004-give-every-habit-a-place-in-the-spectrum.md).

## Consequences
A habit can hold the id of a category that is gone, also in a backup, so code must look the category up and not only
compare with null. `groupByCategory` does. Deleting a category makes no safety copy, because no history is deleted.

## Considered options
- **Clearing the category of every habit on delete**: rejected because it writes many rows and makes undo a second,
  larger change that can go wrong.
- **Tags**: rejected because a habit with two tags would show twice on Today.
