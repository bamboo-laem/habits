import { useSyncExternalStore } from 'react';
import { settingsStore } from '../data/settingsStore';
import { paletteOf } from '../theme/palettes';

/** The palette the user chose. Redraws only when it changes, not with every setting. */
export const usePalette = () => useSyncExternalStore(settingsStore.subscribe, () => paletteOf(settingsStore.get().palette));
