import { ChevronLeft } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useCategories, useHabits } from '../../app/AppContext';
import { useOnline } from '../../app/useOnline';
import { usePalette } from '../../app/usePalette';
import { usePlaces, type SettingsSheet } from '../../app/usePlaces';
import { saveSettings, useSettings } from '../../app/useSettings';
import { onlineSummary } from '../../components/online/onlineText';
import { byWave } from '../../components/light/lines';
import { playTick } from '../../components/sound/player';
import { ArchivedSheet } from './ArchivedSheet';
import { BackupSheet } from './BackupSheet';
import { CategoriesSheet } from './CategoriesSheet';
import { ColorsSheet } from './ColorsSheet';
import { CopiesSheet } from './CopiesSheet';
import { EmailBackupSheet } from './EmailBackupSheet';
import { PaletteStrip } from './PaletteStrip';
import { Row, SwitchRow } from './Row';
import styles from './SettingsPage.module.css';
import { SkipDaysSheet } from './SkipDaysSheet';
import { TEXT_SIZES, TextSizeSheet } from './TextSizeSheet';
import { useCopies } from './useCopies';
import { WEEK_STARTS, WeekStartSheet } from './WeekStartSheet';

const labelOf = <T,>(options: { value: T; label: string }[], value: T) => options.find((option) => option.value === value)?.label ?? '';

/** Everything that can be set, on one screen. A tap on a row opens it. */
export function SettingsPage() {
  const { weekStart, textSize, sound, lastBackup } = useSettings();
  const { leaveSettings, settingsCameFrom, settingsSheet } = usePlaces();
  const palette = usePalette();
  const categories = useCategories() ?? [];
  const habits = useHabits() ?? [];
  const { online, status } = useOnline();
  const { copies, load } = useCopies();
  const [open, setOpen] = useState<SettingsSheet | null>(settingsSheet);
  const active = habits.filter(({ archived }) => !archived);
  const archived = habits.filter((habit) => habit.archived);
  const opens = (sheet: SettingsSheet) => () => setOpen(sheet);
  const close = () => setOpen(null);
  function changeSound(isOn: boolean) {
    saveSettings({ sound: isOn });
    // Lets the user hear what was switched on.
    if (isOn) playTick(3);
  }

  return (
    <main className={`page ${styles.page}`}>
      <header className={styles.header}>
        <Link to="/" aria-label={`Back to ${settingsCameFrom()}`} onClick={(e) => { e.preventDefault(); leaveSettings(); }}>
          <ChevronLeft size={22} aria-hidden />
        </Link>
        <h1>Settings</h1>
      </header>

      <Group title="Look and sound">
        <Row name="Colors" value={<><PaletteStrip palette={palette} />{palette.name}</>} onOpen={opens('colors')} />
        <Row name="Text size" value={labelOf(TEXT_SIZES, textSize)} onOpen={opens('text')} />
        <SwitchRow name="Sounds" isOn={sound} onChange={changeSound} />
      </Group>
      <Group title="Habits">
        <Row name="Categories" value={categories.length || 'None yet'} onOpen={opens('categories')} />
        {active.length > 0 && <Row name="Skip several days" onOpen={opens('skip')} />}
        {archived.length > 0 && <Row name="Archived habits" value={archived.length} onOpen={opens('archived')} />}
        <Row name="Week starts on" value={labelOf(WEEK_STARTS, weekStart)} onOpen={opens('week')} />
      </Group>
      <Group title="Keep your habits safe">
        {online && status.is === 'off' && <Row name="Email backup" value="Off" onOpen={opens('email')} />}
        {online && status.is === 'on' && <Row name="Email backup" note={onlineSummary(status)} onOpen={opens('email')} />}
        <Row name="Backup file" value={lastBackup ? new Date(lastBackup).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : 'None yet'} onOpen={opens('backup')} />
        {copies.length > 0 && <Row name="Safety copies" value={copies.length} onOpen={opens('copies')} />}
      </Group>

      {open === 'colors' && <ColorsSheet onClose={close} />}
      {open === 'text' && <TextSizeSheet onClose={close} />}
      {open === 'categories' && <CategoriesSheet onClose={close} />}
      {open === 'skip' && <SkipDaysSheet habits={byWave(active)} onClose={close} />}
      {open === 'archived' && <ArchivedSheet habits={archived} onClose={close} />}
      {open === 'week' && <WeekStartSheet onClose={close} />}
      {open === 'email' && <EmailBackupSheet onClose={close} />}
      {open === 'backup' && <BackupSheet onClose={close} />}
      {open === 'copies' && <CopiesSheet copies={copies} onRestored={load} onClose={close} />}
    </main>
  );
}

const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className={styles.group}>
    <h2>{title}</h2>
    <ul>{children}</ul>
  </section>
);
