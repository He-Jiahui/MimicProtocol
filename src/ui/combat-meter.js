import { enableCombatMeter, METER_IDLE } from '../sim/combat-meter.js';

const categories = {
  dealt: ['Damage dealt', 'DPS'], healing: ['Healing done', 'HPS'], taken: ['Damage taken', 'DTPS'],
};
const fmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const number = n => n > 0 && n < 0.05 ? '<0.1' : fmt.format(n);

// The live panel previews the largest contributors. Pause has the full ledger, also
// accessible with a locked camera or on a phone without covering the movement sticks.
export class MeterView {
  constructor(doc) {
    this.doc = doc;
    this.live = doc.getElementById('meterLive');
    this.sheet = doc.getElementById('meterSheet');
    this.category = 'dealt';
    this.select = doc.getElementById('meterCategory');
    this.select.onchange = () => this.choose(this.select.value);
    const cycle = doc.getElementById('meterCycle');
    cycle.onclick = e => {
      const keys = Object.keys(categories);
      this.choose(keys[(keys.indexOf(this.category) + 1) % keys.length]);
      if (e.detail) cycle.blur();
    };
  }
  choose(category) {
    this.category = this.select.value = category;
    this.draw(true);
  }
  bind(raid, enabled) {
    this.raid = raid;
    enableCombatMeter(raid, enabled);
    this.live.hidden = this.sheet.hidden = !raid?.meter;
    this.draw(true);
  }
  rows(parent, rows) {
    parent.replaceChildren(...rows.map(([source, amount]) => {
      const row = this.doc.createElement('li'), label = this.doc.createElement('span'), value = this.doc.createElement('b');
      label.textContent = source; value.textContent = number(amount); row.append(label, value); return row;
    }));
  }
  draw(force = false) {
    const r = this.raid;
    if (!r?.meter) return;
    // Four updates per simulated second. Neither paused frames nor a finished fight churn the DOM.
    const step = r.meter.last === null ? 'idle' : r.time - r.meter.last >= METER_IDLE ? 'ended' : Math.floor(r.time * 4);
    if (!force && this.step === step) return;
    this.step = step;
    const v = r.meter.read(r.time, this.category), [label, unit] = categories[this.category];
    const period = r.meter.start === null ? 'Waiting for activity' : `${v.ended ? 'Last segment' : 'Current segment'} · ${number(v.elapsed)} s`;
    const find = id => this.doc.getElementById(id);
    find('meterLabel').textContent = label;
    find('meterCycle').setAttribute('aria-label', `${label}. Switch category`);
    find('meterTotal').textContent = `${number(v.total)} total`;
    find('meterRate').textContent = `${number(v.rate)} ${unit}`;
    this.rows(find('meterTop'), v.rows.slice(0, 3));
    find('meterHint').textContent = v.rows.length > 3 ? `+${v.rows.length - 3} more in Pause` : period;
    if (!force && !this.sheet.offsetParent) return;
    find('meterPeriod').textContent = period;
    find('meterSummary').textContent = `${number(v.total)} total · ${number(v.rate)} ${unit}`;
    this.rows(find('meterRows'), v.rows);
  }
}
