import { ChartNoAxesColumn, CircleCheckBig, Plus } from 'lucide-react';
import { NavLink } from 'react-router';
import styles from './TabBar.module.css';

const TABS = [
  { to: '/', label: 'Today', Icon: CircleCheckBig },
  { to: '/progress', label: 'Progress', Icon: ChartNoAxesColumn },
];

export function TabBar({ onAdd }: { onAdd: () => void }) {
  return (
    <div className={styles.bar}>
      <nav className={styles.tabs} aria-label="Screens">
        {TABS.map(({ to, label, Icon }) => (
          <NavLink key={to} to={to} end className={styles.tab}><Icon size={18} aria-hidden />{label}</NavLink>
        ))}
      </nav>
      <button type="button" className={styles.add} aria-label="Add a habit" onClick={onAdd}><Plus size={22} aria-hidden /></button>
    </div>
  );
}
