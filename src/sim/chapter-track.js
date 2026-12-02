// Chapter progress is independent of the retired lesson receipts. A pearl changes the
// evidence carried through these shared tasks, never the order of the investigation.
export const CHAPTER_SEED = 1;
export const CHAPTER_WARD = { chapter: true, itinerary: { first: 'city' } };
export const SEGMENTS = [
  { name: 'Who is in the ward?', beats: [
    ['Read the ward', 'survey', 'Choose which discrepancy to follow first. Pilot Well to the west means a shorter wiring run and a scattered crowd. Vane Arcade to the east means a longer run and a packed first scan.', 2],
    ['Wire the ward', 'deploy', 'Choose the supply carrier, then bring the other two beacons online to locate the crowded street.', 3],
    ['Test the returns', 'scan', 'Trace five disguised Mimics. If the scanner can tell people apart, we can get residents out safely.', 5],
  ] },
  { name: 'Can the squad hold a landing?', beats: [
    ['Give directions', 'direct', 'Send ten residents to Shelter. Scan first: a wrong direction costs 30 Cash. The tenth resident releases the crate and starts the intercept clock.', 4],
    ['Beat the intercept', 'race', 'Claim the handset spares before the intercept. With them the stronghold can talk a helicopter down.', 7],
    ['Clear the roof', 'defend', 'Climb Bobbin Court and clear the landing pad. The flight crew can spot the source from above.', 8],
  ] },
  { name: 'Where does the signal end?', beats: [
    ['Silence the street nest', 'destroy', 'Destroy the brood. If the signal survives its nest, the source is deeper in the ward.', 6],
    ['Break the shell', 'triangulate', 'Scan three Null Spindles, then focus them at the works. Breaking the shell will expose what is inside.', 4],
    ['Stop the unfinished Matron', 'fight', 'Kill the Matron before she finishes forming. Command will listen for the carrier to fall silent.', 10],
  ] },
];
export const BEATS = SEGMENTS.flatMap(({ name, beats }) => beats.map(([title, verb, order, pressure]) => ({ title, verb, order, pressure, segment: name })));
export function chapterRoofOrder(supply) {
  return supply === 'well' ? 'Pilot Well handset online. Use the floor 20 plate in the street lobby for a direct ride to the landing pad.'
    : 'Vane Arcade manifest: use the green stair doors. Clear the twentieth-floor pad for the helicopter.';
}
export const RETURN = 'Return to stronghold';
export const CLOSE = 'The ward is quiet. Return to the stronghold when you are ready.';
export function chapterStep(p) {
  const n = p.chapter?.step;
  return Number.isInteger(n) && n >= 1 && n <= BEATS.length + 1 ? n : 1;
}
export const chapterCanExplore = p => chapterStep(p) > 1 || !!(p.tutorial?.districtBriefed ?? (p.stats?.raids > 0));
export function chapterMode(p) {
  return chapterStep(p) > BEATS.length || (chapterCanExplore(p) && (p.chapter?.mode ?? p.mainline?.mode) === 'explore') ? 'explore' : 'mainline';
}
export function chooseChapterMode(p, mode) {
  if (mode !== 'mainline' && mode !== 'explore') return { ok: false, why: 'Unknown mode' };
  if (mode === 'explore' && !chapterCanExplore(p)) return { ok: false, why: 'Free exploration opens after the first Chapter 1 task.' };
  if (mode === 'mainline' && chapterStep(p) > BEATS.length) return { ok: false, why: 'Spindle Ward is secure.' };
  p.chapter = { ...p.chapter, step: chapterStep(p), mode };
  return { ok: true };
}
export function recordChapter(p, step, facts) {
  p.chapter = { ...p.chapter, step, facts: structuredClone(facts), mode: step > BEATS.length ? 'explore' : 'mainline' };
  if (step > 1) p.tutorial.districtBriefed = true;
}
