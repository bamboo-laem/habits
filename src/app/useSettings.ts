import { useSyncExternalStore } from 'react';
import { settingsStore } from '../data/settingsStore';

export const useSettings = () => useSyncExternalStore(settingsStore.subscribe, settingsStore.get);
export const saveSettings = settingsStore.set;
