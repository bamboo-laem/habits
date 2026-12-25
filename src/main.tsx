// First, so that the styles of each part can overrule them.
import './theme/tokens.css';
import './theme/base.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createHashRouter, Navigate } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { AppProvider } from './app/AppContext';
import { ErrorScreen, RouteError } from './app/ErrorScreen';
import { Shell } from './app/Shell';
import { applyTextSize } from './app/textSize';
import { CategoryService } from './application/categoryService';
import { HabitService } from './application/habitService';
import { OnlineBackup } from './application/online/onlineBackup';
import { SafetyService } from './application/safetyService';
import { prepareSound } from './components/sound/player';
import { ToastProvider } from './components/Toast';
import { DexieHabitRepository } from './data/dexieHabitRepository';
import { DexieOnlineStore } from './data/dexieOnlineStore';
import { DexieSafetyCopies } from './data/dexieSafetyCopies';
import { HttpBackupServer } from './data/httpBackupServer';
import { ProgressPage } from './pages/Progress/ProgressPage';
import { SettingsPage } from './pages/Settings/SettingsPage';
import { TodayPage } from './pages/Today/TodayPage';

// The composition root: the one place that picks concrete classes.
const copies = new DexieSafetyCopies();
const repository = new DexieHabitRepository(copies);
const safety = new SafetyService(repository, copies);
const newId = () => crypto.randomUUID();
const service = new HabitService(repository, safety, newId);
const categoryService = new CategoryService(repository, newId);

// Without an address in the build there is no online backup, and nothing in the app mentions one.
const address = import.meta.env.VITE_BACKUP_URL as string | undefined;
const online = address
  ? new OnlineBackup({
    repository, safety, store: new DexieOnlineStore(), server: new HttpBackupServer(address),
    alone: (work) => navigator.locks.request('habit-tracker.online', work),
  })
  : null;

applyTextSize();
prepareSound();

// Asks the browser not to clear habits when the device runs low on space.
void navigator.storage?.persist?.();

// iOS ignores user-scalable=no, and this is how it announces a pinch.
document.addEventListener('gesturestart', (e) => e.preventDefault());

// GitHub Pages serves only real files, so routes live after the # in the address.
const router = createHashRouter([
  {
    element: <Shell today={<TodayPage />} progress={<ProgressPage />} />,
    errorElement: <RouteError />,
    children: [
      // The shell shows these two itself, because it keeps both.
      { path: '/', element: null },
      { path: '/progress', element: null },
      { path: '/settings', element: <SettingsPage /> },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorScreen>
      <ToastProvider>
        <AppProvider repository={repository} service={service} categoryService={categoryService} safety={safety} online={online}>
          <RouterProvider router={router} />
        </AppProvider>
      </ToastProvider>
    </ErrorScreen>
  </StrictMode>,
);
