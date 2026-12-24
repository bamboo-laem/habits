import type { LocalDate } from '../domain/localDate';

/** What Today finds in its history entry. Without a day it shows today, also after midnight. */
export interface TodayState {
  day?: LocalDate;
  /** The id of a habit that was just added, to scroll to. */
  added?: string;
}
