import type { ReactNode } from 'react';
import { Light } from '../light/Light';
import styles from './Start.module.css';

interface Props {
  title: string;
  text: string;
  /** Shown in place of the app, so there is no tab bar. */
  alone?: boolean;
  children: ReactNode;
}

/** A screen with nothing to list yet: the whole spectrum, a sentence, and what to do. */
export function StartPage({ title, text, alone, children }: Props) {
  return (
    <main className={`page ${alone ? styles.alone : ''}`}>
      <Light className={styles.light} lines={[]} full />
      <h1>{title}</h1>
      <p className={styles.text}>{text}</p>
      {children}
    </main>
  );
}
