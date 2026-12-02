import { cancelUiMotion, playUiMotion } from './choreography.js';

// A sheet's visibility owns input. Only its plate moves; the scrim and hit targets stay put.
export function showUiPanel(host, open, recipe = 'panel', options) {
  if (host.classList.contains('hidden') === !open) return;
  host.classList.toggle('hidden', !open);
  const plate = host.firstElementChild;
  if (!plate) return;
  if (open) playUiMotion(plate, recipe, options);
  else cancelUiMotion(plate);
}
