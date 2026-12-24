import { useId, type ReactNode } from 'react';
import styles from './FieldGroup.module.css';

interface Props {
  title: string;
  /** How many fields stand side by side. */
  columns?: number;
  children: ReactNode;
}

/** Fields that belong together: one bold header, with quieter labels below it. */
export function FieldGroup({ title, columns = 1, children }: Props) {
  const titleId = useId();
  return (
    <div role="group" aria-labelledby={titleId}>
      <p id={titleId} className={styles.title}>{title}</p>
      <div className={styles.fields} style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>{children}</div>
    </div>
  );
}
