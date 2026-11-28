// Only entries with a body can be awakened. Future entries describe encounter roles, not spawnable enemies.
export const ENCOUNTERS = {
  works: { name: 'Matron of Hollows', body: 'matron', opening: 'Flank the shell. Scan for silk; break Bridle Eggs to cut their links.' },
  // The roost on the roof of a core tower (towers.js): fought in the open, woken at the roof beacon.
  finial: { name: 'Finial Regent', body: 'regent', roof: true, title: 'It roosts on the crown of the exchange', opening: 'It fights in the open. Step out of the downdraft rings; break its guard between slams.' },
  runner: { name: 'Morrow Reservist', sequence: ['human magazines and field dressings', 'graft tendons for vaults between firing positions'] },
  prelate: { name: 'Votive Auditor', sequence: ['planted officiant lays ritual signs', 'sweeping rays herd followers and disguised listeners', 'Bearing slips when a lit sign is crossed'] },
  cluster: { name: 'Splice Census', sequence: ['one shared life across separated bodies', 'surviving pairs recombine and bud replacements'] },
  anomaly: { name: 'Lease of Distance', sequence: ['space folds toward a moving boundary', 'one announced action is impounded', 'a marked plane returns incoming hits'] },
};
