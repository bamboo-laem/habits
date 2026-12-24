import { CalendarOff, ChevronLeft, Download } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router';
import { useApp, useHabits } from '../../app/AppContext';
import { shouldInstallFirst } from '../../app/device';
import { usePlaces } from '../../app/usePlaces';
import { useOnline } from '../../app/useOnline';
import { saveSettings, useSettings } from '../../app/useSettings';
import type { CopyInfo } from '../../application/ports';
import { RestoreFile } from '../../components/backup/RestoreFile';
import { SafetyCopyList } from '../../components/backup/SafetyCopyList';
import { useSaveBackup } from '../../components/backup/useSaveBackup';
import { HabitIcon } from '../../components/HabitIcon';
import { HabitName } from '../../components/HabitName';
import { Segmented } from '../../components/Segmented';
import { useSheets } from '../../components/Sheets';
import { Categories } from './Categories';
import { Colors } from './Colors';
import { EmailBackup } from './EmailBackup';
import styles from './SettingsPage.module.css';
import { SkipDaysSheet } from './SkipDaysSheet';

export function SettingsPage() {
  const { weekStart } = useSettings();
  const { leaveSettings, settingsCameFrom } = usePlaces();
  return (
    <main className={`page ${styles.page}`}>
      <header className={styles.header}>
        <Link to="/" aria-label={`Back to ${settingsCameFrom()}`} onClick={(e) => { e.preventDefault(); leaveSettings(); }}>
          <ChevronLeft size={22} aria-hidden />
        </Link>
        <h1>Settings</h1>
      </header>
      <Colors />
      <Categories />
      <TimeOff />
      <EmailBackup />
      <Backup />
      <Copies />
      <Archived />
      <section className={styles.section}>
        <h2>Week starts on</h2>
        <Segmented label="Week starts on" value={weekStart} onChange={(value) => saveSettings({ weekStart: value })}
          options={[{ value: 1, label: 'Monday' }, { value: 0, label: 'Sunday' }]} />
      </section>
    </main>
  );
}

function TimeOff() {
  const habits = useHabits()?.filter((habit) => !habit.archived) ?? [];
  const [open, setOpen] = useState(false);
  return habits.length > 0 && (
    <section className={styles.section}>
      <h2>Time off</h2>
      <p className="muted">Away or ill? Skip several days at once, and your streaks go on afterwards.</p>
      <div className={styles.actions}>
        <button type="button" className="button" onClick={() => setOpen(true)}><CalendarOff size={16} aria-hidden />Skip several days</button>
      </div>
      {open && <SkipDaysSheet habits={habits} onClose={() => setOpen(false)} />}
    </section>
  );
}

function Backup() {
  const { lastBackup } = useSettings();
  const saveBackup = useSaveBackup();
  const isOnline = useOnline().status.is === 'on';
  const last = lastBackup && new Date(lastBackup).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <section className={styles.section}>
      <h2>{isOnline ? 'Backup file' : 'Backup'}</h2>
      <p className="muted">
        {last ? `Last one made on ${last}.` : 'None made yet.'} {isOnline
          ? 'A file that you keep yourself, in case you ever want one.'
          : 'Your habits are only on this phone, so keep a file somewhere else, such as iCloud Drive.'}
        {shouldInstallFirst && ' The Home Screen app keeps its own habits. To move these there, make a backup here and restore it in the app.'}
      </p>
      <div className={styles.actions}>
        <button type="button" className={`button ${isOnline ? '' : 'primary'}`} onClick={() => void saveBackup()}><Download size={16} aria-hidden />Make a backup</button>
        <RestoreFile />
      </div>
    </section>
  );
}

function Copies() {
  const { safety } = useApp();
  // A restore or a deletion makes another copy.
  const habits = useHabits();
  const [copies, setCopies] = useState<CopyInfo[]>([]);
  const load = useCallback(() => void safety.listCopies().then(setCopies, console.error), [safety]);
  useEffect(load, [load, habits]);

  return copies.length > 0 && (
    <section className={styles.section}>
      <h2>Safety copies</h2>
      <p className="muted">Made by the app every day and before anything is deleted or replaced. They do not help if the phone is lost.</p>
      <SafetyCopyList copies={copies} onRestored={load} />
    </section>
  );
}

function Archived() {
  const archived = useHabits()?.filter((habit) => habit.archived) ?? [];
  const { openHabit } = useSheets();
  return archived.length > 0 && (
    <section className={styles.section}>
      <h2>Archived habits</h2>
      {archived.map((habit) => (
        <button key={habit.id} type="button" className={styles.archived} onClick={() => openHabit(habit)}>
          <HabitIcon name={habit.icon} size={18} /><HabitName>{habit.name}</HabitName>
        </button>
      ))}
    </section>
  );
}
