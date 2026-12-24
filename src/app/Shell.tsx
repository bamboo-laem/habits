import { useState, type ReactNode } from 'react';
import { Outlet, useLocation } from 'react-router';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { SheetsProvider, useSheets } from '../components/Sheets';
import { InstallStep } from '../components/start/InstallStep';
import { MissingData } from '../components/start/MissingData';
import { Opening } from '../components/start/Opening';
import { Welcome } from '../components/start/Welcome';
import { TabBar } from '../components/TabBar';
import { shouldInstallFirst } from './device';
import { useCategories } from './AppContext';
import { LogsProvider, useRecentLogs } from './LogsContext';
import styles from './Shell.module.css';
import { useDataState } from './useSafety';

interface Props {
  today: ReactNode;
  progress: ReactNode;
}

/** Around every screen: the tab bar, the sheets, the update prompt, and what stands in while there are no habits. */
export function Shell(tabs: Props) {
  return (
    <LogsProvider>
      <SheetsProvider>
        <Screens {...tabs} />
        <Start />
        <UpdatePrompt />
      </SheetsProvider>
    </LogsProvider>
  );
}

/** Over the first screen until there is something on it. */
function Start() {
  const data = useDataState();
  const logs = useRecentLogs();
  const categories = useCategories();
  return <Opening isReady={!!data && !!logs && !!categories} />;
}

function Screens({ today, progress }: Props) {
  const { pathname } = useLocation();
  const data = useDataState();
  const [installLater, setInstallLater] = useState(false);

  if (!data) return null;
  if (pathname !== '/' && pathname !== '/progress') return <Outlet />;
  if (data.state === 'missing') return <MissingData {...data} />;
  if (data.state === 'empty') {
    if (shouldInstallFirst && !installLater) return <InstallStep onSkip={() => setInstallLater(true)} />;
    return <><Welcome /><Bar /></>;
  }
  return (
    <>
      <Screen shown={pathname === '/'}>{today}</Screen>
      <Screen shown={pathname === '/progress'}>{progress}</Screen>
      <Bar />
    </>
  );
}

/** Hidden screens stay laid out, because working out sixty rows again would be felt on every switch. */
const Screen = ({ shown, children }: { shown: boolean; children: ReactNode }) =>
  <div className={styles.screen} inert={!shown}>{children}</div>;

function Bar() {
  const { openAdd } = useSheets();
  return <><div className={styles.fade} /><TabBar onAdd={openAdd} /></>;
}

function UpdatePrompt() {
  const { needRefresh: [ready], updateServiceWorker } = useRegisterSW();
  return ready && (
    <p className={styles.update} role="status">A new version is ready.<button type="button" onClick={() => void updateServiceWorker(true)}>Update</button></p>
  );
}
