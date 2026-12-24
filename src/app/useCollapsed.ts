import { saveSettings, useSettings } from './useSettings';

/** The keys of the folded sections, and ways to change them. This device remembers them. */
export function useCollapsed() {
  const { collapsed } = useSettings();
  const toggle = (key: string) =>
    saveSettings({ collapsed: collapsed.includes(key) ? collapsed.filter((other) => other !== key) : [...collapsed, key] });
  const unfold = (key: string) => saveSettings({ collapsed: collapsed.filter((other) => other !== key) });
  return { collapsed, toggle, unfold };
}
