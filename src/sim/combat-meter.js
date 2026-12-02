// Aggregate effective health changes only. Time belongs to the simulation (pause costs nothing).
export const METER_IDLE = 8;
export class CombatMeter {
  constructor() { this.reset(); }
  reset() {
    this.start = this.last = null;
    this.sources = { dealt: new Map(), healing: new Map(), taken: new Map() };
  }
  record(time, category, source, amount) {
    if (!(amount > 0)) return;
    if (this.last !== null && time - this.last >= METER_IDLE) this.reset();
    this.start ??= time;
    this.last = time;
    const sources = this.sources[category];
    sources.set(source || 'Unknown', (sources.get(source || 'Unknown') || 0) + amount);
  }
  read(time, category) {
    const elapsed = this.start === null ? 0 : Math.min(time, this.last + METER_IDLE) - this.start;
    const rows = [...this.sources[category]].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    const total = rows.reduce((sum, [, amount]) => sum + amount, 0);
    return { elapsed, ended: this.last !== null && time - this.last >= METER_IDLE, rows, total, rate: total / Math.max(1, elapsed) };
  }
}

export function enableCombatMeter(raid, enabled) {
  if (!raid) return;
  if (enabled === true && raid.mode !== 'hub') raid.meter ??= new CombatMeter();
  else raid.meter = null;
}
