// H6: damage sources are actions, not damage pools. In particular, a Barrage
// burst and a Piercing Line burst both use the skill pool but only one passes.
export const PIERCING_LINE = 'piercingLine', LINE_BURST = 'piercingLineBurst';

export function floorDamage(e, amount, source, nonLethal = false) {
  const floor = Math.max(nonLethal ? 1 : 0, e.floorExcept?.has(source) ? 0 : e.hpFloor || 0);
  return floor > 0 ? Math.min(amount, Math.max(0, e.hp - floor)) : amount;
}
