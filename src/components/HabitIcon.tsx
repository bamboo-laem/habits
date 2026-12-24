import { Circle } from 'lucide-react';
import { HABIT_ICONS } from './habitIcons';

export function HabitIcon({ name, size = 22 }: { name: string; size?: number }) {
  const Icon = HABIT_ICONS[name] ?? Circle;
  return <Icon size={size} aria-hidden />;
}
