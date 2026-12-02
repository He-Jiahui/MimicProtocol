// Layer 1 extractors. Callers must identify the source of the tracks/bounds:
// evaluating a transfer fixture cannot certify the game's browser or a device.
const verdict = ok => ok ? 'PASS' : 'FAIL';

export function measureMotion(phase, tracks, { highFrequency = false } = {}) {
  if (!['enter', 'exit', 'standard', 'accents'].includes(phase) || !Array.isArray(tracks)) {
    throw new TypeError('Expected a phase and a list of observed [startMs, durationMs] tracks');
  }
  for (const t of tracks) {
    if (!Array.isArray(t) || t.length !== 2 || !t.every(n => Number.isFinite(n) && n >= 0)) {
      throw new TypeError('Invalid motion track');
    }
  }
  // Starts are measured from commit, not normalized to the first participant.
  const starts = tracks.map(t => t[0]).sort((a, b) => a - b);
  const stepsMs = starts.slice(1).map((s, i) => s - starts[i]);
  const lastStartMs = starts.at(-1) ?? 0;
  const finishMs = Math.max(0, ...tracks.map(([start, duration]) => start + duration));
  const limitMs = {enter: 200, exit: 150, standard: 300, accents: 300}[phase];
  const standard = phase === 'standard' || phase === 'accents';
  const legalStagger = phase !== 'accents' || (!starts[0] && (lastStartMs === 0 || stepsMs.every(s => s >= 20 && s <= 40)));
  // Empty list = observed static surface. Unknown/uncaptured is not [].
  const pass = finishMs <= limitMs && (!standard || tracks.every(([, d]) => d >= 200 && d <= 300)) &&
    legalStagger && (!highFrequency || lastStartMs === 0);
  return {phase, tracks, highFrequency, stepsMs, lastStartMs, finishMs, limitMs, status: verdict(pass)};
}

// Sweep the union of clipped footprints. Adjacent edges have no area.
function unionWithin(rectangles, [left, top, right, bottom]) {
  const clipped = rectangles.map(([l,t,r,b]) => [Math.max(left,l),Math.max(top,t),Math.min(right,r),Math.min(bottom,b)])
    .filter(([l,t,r,b]) => l < r && t < b);
  const xs = [...new Set(clipped.flatMap(([l,,r]) => [l,r]))].sort((a,b) => a-b);
  let area = 0;
  for (let i = 1; i < xs.length; i++) {
    const strips = clipped.filter(([l,,r]) => l < xs[i] && r > xs[i-1]).sort((a,b) => a[1]-b[1]);
    let end = -Infinity, height = 0;
    for (const [,t,,b] of strips) { height += Math.max(0, b-Math.max(end,t)); end = Math.max(end,b); }
    area += (xs[i]-xs[i-1])*height;
  }
  return area;
}

export function measureHud(width, height, footprints) {
  if (![width,height].every(n => Number.isFinite(n) && n > 0) || !Array.isArray(footprints) ||
      !footprints.every(r => Array.isArray(r) && r.length === 4 && r.every(Number.isFinite) && r[2] >= r[0] && r[3] >= r[1])) {
    throw new TypeError('Expected a positive viewport and observed CSS-pixel rectangles [left, top, right, bottom]');
  }
  const areaPx2 = unionWithin(footprints, [0,0,width,height]);
  const centerPx2 = unionWithin(footprints, [width/3,height/3,2*width/3,2*height/3]);
  const coveragePct = 100*areaPx2/(width*height);
  return {width, height, footprints, areaPx2, centerPx2, coveragePct, centerCoveragePct: 900*centerPx2/(width*height),
    budgetBand: coveragePct <= 20 ? 'target' : coveragePct <= 25 ? 'margin' : 'over',
    status: verdict(coveragePct <= 25 && centerPx2 === 0)};
}
