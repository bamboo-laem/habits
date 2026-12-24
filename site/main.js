import { $, mountPhone } from './phone.js';
import { spectrum } from './spectrum.js';

const switcher = $(document, '.samples');

function mount(count) {
  const root = document.createElement('div');
  $(document, '.device').replaceChildren(root);
  mountPhone(root, spectrum, count);
  for (const b of switcher.querySelectorAll('button')) b.setAttribute('aria-pressed', b.value === String(count));
}

switcher.onclick = (e) => { if (e.target.value) mount(Number(e.target.value)); };
mount(8);

// iOS Safari ignores the viewport's zoom limit, so the pinch gesture is stopped here.
document.addEventListener('gesturestart', (e) => e.preventDefault());
