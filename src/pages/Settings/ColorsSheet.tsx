import { Check, Palette as PaletteIcon } from 'lucide-react';
import { useState } from 'react';
import { usePalette } from '../../app/usePalette';
import { saveSettings, useSettings } from '../../app/useSettings';
import { Sheet } from '../../components/Sheet';
import { ownPalette, PALETTES } from '../../theme/palettes';
import styles from './ColorsSheet.module.css';
import { OwnColorsSheet } from './OwnColorsSheet';
import { PaletteStrip } from './PaletteStrip';

/** The palettes, each with its real colors, and the way to mix one. */
export function ColorsSheet({ onClose }: { onClose: () => void }) {
  const chosen = usePalette();
  const own = ownPalette(useSettings().ownColors);
  const [mixing, setMixing] = useState(false);
  return (
    <Sheet title="Colors" onClose={onClose} short>
      <div className={styles.palettes} role="group" aria-label="Palettes">
        {[...PALETTES, ...(own ? [own] : [])].map((palette) => (
          <button key={palette.id} type="button" aria-pressed={palette.id === chosen.id} onClick={() => saveSettings({ palette: palette.id })}>
            <PaletteStrip palette={palette} />
            <span className={styles.name}>{palette.name}</span>
            {palette.id === chosen.id && <Check size={16} strokeWidth={2.6} aria-hidden />}
          </button>
        ))}
      </div>
      <button type="button" className={`button ${styles.mix}`} onClick={() => setMixing(true)}>
        <PaletteIcon size={16} aria-hidden />{own ? 'Edit my colors' : 'Make my own colors'}
      </button>
      {mixing && <OwnColorsSheet start={own ?? chosen} onClose={() => setMixing(false)} />}
    </Sheet>
  );
}
