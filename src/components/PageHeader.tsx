import { Settings } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { usePlaces } from '../app/usePlaces';
import styles from './PageHeader.module.css';

/** A screen's title, what belongs beside it, and the way to Settings. */
export function PageHeader({ title, children }: { title: ReactNode; children: ReactNode }) {
  const { toSettings } = usePlaces();
  return (
    <header className={styles.header}>
      <h1>{title}</h1>
      {children}
      <Link to="/settings" className={styles.settings} aria-label="Settings" onClick={(e) => { e.preventDefault(); toSettings(); }}>
        <Settings size={18} aria-hidden />
      </Link>
    </header>
  );
}
