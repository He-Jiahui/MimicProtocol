import { t } from '../i18n/index.js';
import { enableCombatMeter, METER_IDLE } from '../sim/combat-meter.js';
import { meterArt } from './meter-art.js';
import { icon } from './icons.js';

const categories = {
  dealt: ['Damage dealt', 'DPS'], healing: ['Healing done', 'HPS'], taken: ['Damage taken', 'DTPS'],
};
const statusInk = { fray: '#ff859b', venom: '#8dff5a', venom_drain: '#8dff5a' };
const fmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const number = n => n > 0 && n < 0.05 ? '<0.1' : fmt.format(n);

// Incoming ledger IDs encode the attack and its origin. Translate only for display;
// the same IDs still select the art and group amounts in either language.
function takenSource(source) {
  const blast = /^Vehicle explosion \((.+)\)$/.exec(source);
  if (blast) return t('Vehicle explosion ({origin})', { origin: takenSource(blast[1]) });
  return source.split(' + ').map(origin => origin.split(' · ').map(part =>
    part.endsWith(' pool') ? t('{ability} pool', { ability: t(part.slice(0, -5)) }) : t(part)
  ).join(' · ')).reduce((first, next) => t('{first} + {next}', { first, next }));
}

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
      name.className = 'meterName'; name.textContent = this.category === 'taken' ? takenSource(source) : t(source);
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
        row.setAttribute('aria-label', t('{source}: {n} total, {share}, {rate} {unit}', {
          source: name.textContent, n: value.textContent, share: share.textContent, rate: rate.textContent, unit: categories[this.category][1],
        }));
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
    const v = r.meter.read(r.time, this.category), [category, unit] = categories[this.category];
    const label = t(category), total = t('{n} total', { n: number(v.total) }), rate = `${number(v.rate)} ${unit}`;
    const period = r.meter.start === null ? t('Waiting for activity')
      : t('{segment} · {time} s', { segment: t(v.ended ? 'Last segment' : 'Current segment'), time: number(v.elapsed) });
    const find = id => this.doc.getElementById(id);
    this.live.setAttribute('data-category', this.category);
    this.sheet.setAttribute('data-category', this.category);
    find('meterLabel').textContent = label;
    find('meterCycle').setAttribute('aria-label', t('{label}. Switch category', { label }));
    find('meterTotal').textContent = total;
    find('meterRate').textContent = rate;
    this.rows(find('meterTop'), v.rows.slice(0, 3), v.total);
    find('meterHint').textContent = v.rows.length > 3 ? t('+{n} more in Pause', { n: number(v.rows.length - 3) }) : period;
    if (!force && !this.sheet.offsetParent) return;
    find('meterPeriod').textContent = period;
    find('meterSummary').textContent = `${total} · ${rate}`;
    find('meterRateUnit').textContent = unit;
    find('meterColumns').hidden = !v.rows.length;
    this.rows(find('meterRows'), v.rows, v.total, v.elapsed);
  }
}
