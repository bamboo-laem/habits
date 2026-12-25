# 0011. Keep the schedules a habit had

Status: accepted

A habit had one schedule, and every day was judged by it. Going from "Mon, Wed, Fri" to "Every day" turned all the
days in between into misses, so a long streak was gone because of an edit.

## Decision
A change of schedule holds from the day it is made. The one before it goes into `past` on the habit, with its last day.
`scheduleOn` finds the schedule for a day, and streaks are still calculated and never stored.

- Several changes in one day count as one, and changing it back leaves nothing behind.
- What was done on the day of the change still counts if the old schedule asked for it.
- A streak is told in days or weeks, as the present schedule has it. Weeks from a daily schedule were kept if no day was
  missed. Days from a weekly one were kept if they were done, and a week that fell short is one miss.
- The 15 latest are kept, because the online backup allows 2,000 characters for a habit.
- A week in which the schedule changed goes by the new one.

## Consequences
Changes made before this are not known, so those habits are still judged by the schedule they had when this came.
The database and the backup file went to version 5, although no saved row changed.

## Considered options
- **Save the schedule with every entry**, as with the target: rejected because a missed day has no entry.
- **Store the streak at the change**: rejected because editing a day before it would leave it wrong.
