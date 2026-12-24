/** The open sheets, with the one on top last. A sheet that is on its way out no longer counts. */
let open: readonly HTMLElement[] = [];
const listeners = new Set<() => void>();

function change(next: readonly HTMLElement[]) {
  open = next;
  listeners.forEach((listener) => listener());
}

export const openSheets = {
  get: () => open,
  add: (sheet: HTMLElement) => change([...open, sheet]),
  remove: (sheet: HTMLElement) => { if (open.includes(sheet)) change(open.filter((other) => other !== sheet)); },
  subscribe: (listener: () => void) => {
    listeners.add(listener);
    return () => void listeners.delete(listener);
  },
};
