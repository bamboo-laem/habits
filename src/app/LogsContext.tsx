import { createContext, use, useMemo, type ReactNode } from 'react';
import { watchLogs } from '../application/watchLogs';
import type { Logs } from '../domain/habit';
import { startOfWeek, type LocalDate } from '../domain/localDate';
import { useApp } from './AppContext';
import { recentFrom, useLogs } from './useLogs';
import { useSettings } from './useSettings';
import { useToday } from './useToday';
import { useWatch } from './useWatch';

const LogsContext = createContext<Logs | undefined>(undefined);

/** Loads the recent weeks once for all screens, so that switching between them never waits for the database. */
export function LogsProvider({ children }: { children: ReactNode }) {
  const { weekStart } = useSettings();
  return <LogsContext value={useLogs(useToday(), weekStart)}>{children}</LogsContext>;
}

/** The last five to six weeks of every habit. Undefined while loading. */
export const useRecentLogs = () => use(LogsContext);

/** Logs that hold at least these days and the start of their first week. Only older ones need loading. */
export function useLogsBetween(from: LocalDate, to: LocalDate): Logs | undefined {
  const { repository } = useApp();
  const { weekStart } = useSettings();
  const recent = useRecentLogs();
  const start = startOfWeek(from, weekStart);
  const isRecent = start >= recentFrom(useToday(), weekStart);
  const older = useWatch(useMemo(() => (isRecent ? null : watchLogs(repository, start, to)), [repository, isRecent, start, to]));
  return isRecent ? recent : older;
}
