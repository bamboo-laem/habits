import { Check } from 'lucide-react';
import { usePalette } from '../../app/usePalette';
import { saveSettings } from '../../app/useSettings';
import { PALETTES } from '../../theme/palettes';
import styles from './Colors.module.css';

/** The palettes, each with its real colors. */
export function Colors() {
  const chosen = usePalette();
  return (
    <section className={styles.section}>
      <h2>Colors</h2>
      <div className={styles.palettes} role="group" aria-label="Colors">
        {PALETTES.map((palette) => (
          <button key={palette.id} type="button" aria-pressed={palette === chosen} onClick={() => saveSettings({ palette: palette.id })}>
            <span className={styles.strip} aria-hidden>{palette.stops.map((stop) => <i key={stop} style={{ background: stop }} />)}</span>
            <span className={styles.name}>{palette.name}</span>
            {palette === chosen && <Check size={16} strokeWidth={2.6} aria-hidden />}
          </button>
        ))}
      </div>
    </section>
  );
}
