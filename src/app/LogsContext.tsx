import { createContext, use, type ReactNode } from 'react';
import type { Logs } from '../domain/habit';
import { addDays, startOfWeek, type LocalDate } from '../domain/localDate';
import { recentFrom, useLogs, useLogsOf } from './useLogs';
import { useSettings } from './useSettings';
import { useToday } from './useToday';

const LogsContext = createContext<Logs | undefined>(undefined);

/** Loads the recent weeks once for all screens, so that switching between them never waits for the database. */
export function LogsProvider({ children }: { children: ReactNode }) {
  const { weekStart } = useSettings();
  return <LogsContext value={useLogs(useToday(), weekStart)}>{children}</LogsContext>;
}

/** The last five to six weeks of every habit. Undefined while loading. */
export const useRecentLogs = () => use(LogsContext);

/** Logs that hold at least these days and the whole weeks they are in, up to today. Only older ones need loading. */
export function useLogsBetween(from: LocalDate, to: LocalDate): Logs | undefined {
  const today = useToday();
  const { weekStart } = useSettings();
  const recent = useRecentLogs();
  const start = startOfWeek(from, weekStart);
  const end = addDays(startOfWeek(to, weekStart), 6);
  const isRecent = start >= recentFrom(today, weekStart);
  // Up to today, so that a check-in reads one day of a long stretch and not all of it.
  const older = useLogsOf(isRecent ? null : start, end < today ? end : today);
  return isRecent ? recent : older;
}
