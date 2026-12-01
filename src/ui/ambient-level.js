// The level of the ambient sound bed for the world a raid is on. A scripted outdoor world that
// carries a look profile (contract H2, `w.look`, written by PR-F2) sets its own ambient; until
// then, and on every district, the hub and the Annex, the old rule holds: the Annex is silent
// and a district's bed rises with nightfall.
export function ambientLevel(world, nl) {
  const look = world?.look, a = look?.ambient;
  if (typeof a === 'number') return a;
  if (a === true) return 0.6 + 0.4 * (look.nl ?? nl);
  if (a === false) return 0;
  return world?.annex ? 0 : 0.6 + 0.4 * nl;
}
