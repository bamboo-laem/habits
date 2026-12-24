import { Plus } from 'lucide-react';
import { useDeferredValue, useMemo, useState } from 'react';
import { useHabits } from '../../app/AppContext';
import { saveSettings } from '../../app/useSettings';
import { FieldGroup } from '../../components/FieldGroup';
import { Light } from '../../components/light/Light';
import { Sheet, useCloseSheet } from '../../components/Sheet';
import { brightEnough, FEWEST_STOPS, MOST_STOPS, OWN_ID, PALETTES, type Palette } from '../../theme/palettes';
import styles from './OwnColorsSheet.module.css';
import { PaletteStrip } from './PaletteStrip';

/** For someone without habits yet. */
const SAMPLE = Array.from({ length: 7 }, (_, i) => ({ id: `${i}`, wave: i / 6 }));

export const OwnColorsSheet = ({ start, onClose }: { start: Palette; onClose: () => void }) =>
  <Sheet title="My colors" onClose={onClose}><Mix start={start} /></Sheet>;

function Mix({ start }: { start: Palette }) {
  const close = useCloseSheet();
  // As they were picked. A phone's color picker would jump if the lighter color went back into it.
  const [picked, setPicked] = useState([...start.stops]);
  const [current, setCurrent] = useState(0);
  const stops = useMemo(() => picked.map(brightEnough), [picked]);
  // Each new color means new pictures, and the picker must not wait for them.
  const palette = useDeferredValue(useMemo(() => ({ id: OWN_ID, name: 'My colors', stops }), [stops]));
  const habits = useHabits()?.filter(({ archived }) => !archived) ?? [];
  const lines = (habits.length > 0 ? habits : SAMPLE).map(({ id, wave }) => ({ id, wave, share: 1, off: false }));
  const wasLightened = stops[current] !== picked[current];

  const change = (at: number, color: string) => setPicked((colors) => colors.map((old, i) => (i === at ? color : old)));
  function add() {
    // One that is not there yet, so that adding it shows.
    const fresh = PALETTES[0]!.stops.find((stop) => !picked.includes(stop)) ?? picked[0]!;
    setPicked([...picked, fresh]);
    setCurrent(picked.length);
  }
  function remove() {
    setPicked(picked.filter((_, i) => i !== current));
    setCurrent(Math.max(0, current - 1));
  }
  function startFrom({ stops: others }: Palette) {
    setPicked([...others]);
    setCurrent(0);
  }
  function save() {
    saveSettings({ palette: OWN_ID, ownColors: stops });
    close();
  }

  return (
    <form className={`pinned-form ${styles.form}`} onSubmit={(e) => { e.preventDefault(); save(); }}>
      <div className={styles.preview}><Light className={styles.light} palette={palette} lines={lines} full={false} /></div>
      <FieldGroup title="Colors">
        <p className={styles.text}>Tap a color to change it. Your habits spread out between them.</p>
        <div className={styles.colors}>
          {picked.map((color, i) => (
            <label key={i} className={styles.color} data-current={i === current || undefined} style={{ background: stops[i] }}>
              <input type="color" aria-label={`Color ${i + 1}`} value={color} onClick={() => setCurrent(i)} onChange={(e) => { setCurrent(i); change(i, e.target.value); }} />
            </label>
          ))}
          {picked.length < MOST_STOPS && <button type="button" className={styles.add} aria-label="Add a color" onClick={add}><Plus size={20} aria-hidden /></button>}
        </div>
        <div className={styles.under}>
          <button type="button" disabled={picked.length <= FEWEST_STOPS} onClick={remove}>Remove this color</button>
          {wasLightened && <span role="status">Made lighter, to show on black</span>}
        </div>
      </FieldGroup>
      <FieldGroup title="Start from">
        <div className={styles.starts}>
          {PALETTES.map((other) => <button key={other.id} type="button" onClick={() => startFrom(other)}><PaletteStrip palette={other} />{other.name}</button>)}
        </div>
      </FieldGroup>
      <div className="pinned"><button className="button primary">Use these colors</button></div>
    </form>
  );
}
