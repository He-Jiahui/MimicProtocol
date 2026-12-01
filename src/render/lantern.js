// Direction to the key light, the Lantern: high in the north, about 46 degrees up. It never
// moves, whatever the hour (render/nightfall.js changes only its colour).
export const LANTERN = (() => { const v = [0.3, 0.72, -0.62], l = Math.hypot(...v); return v.map((x) => x / l); })();
