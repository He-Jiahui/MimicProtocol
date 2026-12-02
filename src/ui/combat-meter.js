import { enableCombatMeter, METER_IDLE } from '../sim/combat-meter.js';
import { meterArt } from './meter-art.js';
import { icon } from './icons.js';

const categories = {
  dealt: ['Damage dealt', 'DPS'], healing: ['Healing done', 'HPS'], taken: ['Damage taken', 'DTPS'],
};
const statusInk = { fray: '#ff859b', venom: '#8dff5a', venom_drain: '#8dff5a' };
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
  rows(parent, rows, total, elapsed) {
    parent.replaceChildren(...rows.map(([source, amount]) => {
      // The preview uses the full category total, including sources only shown in Pause.
      const percent = amount / total * 100;
      const make = tag => this.doc.createElement(tag);
      const row = make('li'), label = make('span'), value = make('b'), share = make('span');
      const badge = make('span'), name = make('span');
      const key = meterArt(source, this.category);
      badge.className = 'meterBadge'; badge.innerHTML = icon(key, statusInk[key]);
      name.className = 'meterName'; name.textContent = source;
      label.className = 'meterSource'; label.append(badge, name);
      value.textContent = number(amount);
      share.className = 'meterShare'; share.textContent = `${number(percent)}%`;
      const track = make('span'), fill = make('i');
      track.className = 'meterTrack'; track.setAttribute('aria-hidden', 'true');
      fill.style.width = `${percent}%`;
      track.append(fill);
      row.append(track, label, share, value);
      if (elapsed !== undefined) {
        const rate = make('span');
        rate.className = 'meterSourceRate'; rate.textContent = number(amount / Math.max(1, elapsed));
        row.append(rate);
        row.setAttribute('aria-label', `${source}: ${value.textContent} total, ${share.textContent}, ${rate.textContent} ${categories[this.category][1]}`);
      }
      return row;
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
    this.live.setAttribute('data-category', this.category);
    this.sheet.setAttribute('data-category', this.category);
    find('meterLabel').textContent = label;
    find('meterCycle').setAttribute('aria-label', `${label}. Switch category`);
    find('meterTotal').textContent = `${number(v.total)} total`;
    find('meterRate').textContent = `${number(v.rate)} ${unit}`;
    this.rows(find('meterTop'), v.rows.slice(0, 3), v.total);
    find('meterHint').textContent = v.rows.length > 3 ? `+${v.rows.length - 3} more in Pause` : period;
    if (!force && !this.sheet.offsetParent) return;
    find('meterPeriod').textContent = period;
    find('meterSummary').textContent = `${number(v.total)} total · ${number(v.rate)} ${unit}`;
    find('meterRateUnit').textContent = unit;
    find('meterColumns').hidden = !v.rows.length;
    this.rows(find('meterRows'), v.rows, v.total, v.elapsed);
  }
}
