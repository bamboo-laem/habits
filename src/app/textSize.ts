import { settingsStore } from '../data/settingsStore';

/** Keeps the page in the chosen text size. tokens.css says how large each one is. */
export function applyTextSize() {
  const apply = () => { document.documentElement.dataset.text = settingsStore.get().textSize; };
  apply();
  settingsStore.subscribe(apply);
}
