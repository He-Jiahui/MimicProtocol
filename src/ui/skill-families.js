// The compiled behavior, not the operator name or translated button label, owns the gesture.
const families = new Map(Object.entries({
  manual: ['seamThrust','tracerIndex','burstRifle','threeStrike','markerGrenade','toxicSpit'],
  direction: ['piercingLine','barrage','lunge'],
  pick: ['latchcut','plagueBurst'],
  ground: ['fuseTack','witherCloud','deploySentry','switchyardFlight'],
  self: ['offsetBreak','datumStake','patternDouble','shearwake','scan','quick1'],
  movement: ['slipStep','tacticalRoll','acidSlide','tacticalHop','chainStep'],
}).flatMap(([family,names]) => names.map(name => [name,family])));
export const skillFamily = behavior => families.get(behavior);
export const skillSlots = { m2:'m2', dodge:'s', ult:'r', scan:'scan', quick1:'quick1' };
