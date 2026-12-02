import { Raid } from './raid.js';
import { CLASS_IDS, ENEMIES, ITEM_IDS } from './data.js';
import { knownMonsters } from './bestiary.js';

export const RANGE_CAP = 8;
export const RANGE_DEFAULTS = Object.freeze({
  kinds: Object.freeze(['dummy']), classId: 'rifleman', moving: false, counter: false, mortal: true, refresh: 'manual', count: 3, level: 1, strength: 1,
});
const bounded = (v, lo, hi) => Math.min(hi, Math.max(lo, Math.trunc(Number(v)) || lo));

// No account, lender, save callback or settlement. Rebuilds start the same seed, class
// cooldowns, positions and target timers; only the session's chest loadout survives.
export class PracticeSession {
  constructor(encountered = []) {
    this.known = knownMonsters(encountered);
    this.setup = { ...RANGE_DEFAULTS };
    this.picks = []; this.chestPage = 0;
  }
  build(world, settings = this.setup, warning = 1) {
    const count = bounded(settings.count, 1, RANGE_CAP);
    const kinds = ['dummy', ...this.known].filter(id => Array.isArray(settings.kinds) && settings.kinds.includes(id));
    this.setup = {
      kinds: kinds.length ? kinds.slice(0, count) : ['dummy'],
      classId: CLASS_IDS.includes(settings.classId) ? settings.classId : 'rifleman',
      moving: !!settings.moving, counter: !!settings.counter, mortal: !!settings.mortal,
      refresh: settings.refresh === 'auto' ? 'auto' : 'manual',
      count, level: bounded(settings.level, 1, 10), strength: bounded(settings.strength, 1, 5),
    };
    const raid = new Raid({ world, seed: 1, classId: this.setup.classId, mode: 'range', warning });
    raid.practice = this;
    this.chest = world.annexData.containers[1];
    Object.assign(raid.player, { x: this.chest.x, z: this.chest.z + 2 });
    for (const id of this.picks) raid.giveItem(id, true);
    raid.player.hp = raid.player.maxHp;
    this.spawn(raid);
    return raid;
  }
  spawn(raid) {
    this.waveAt = raid.time; this.nextShot = 2;
    this.targets = Array.from({ length: this.setup.count }, (_, i) => {
      const x = 89 + (i % 4) * 6, z = 82 + Math.floor(i / 4) * 6;
      const kind = this.setup.kinds[i % this.setup.kinds.length];
      // Arena bosses share a single scripted site in the field. On a mixed firing line
      // their bodies use the existing target drill; ordinary monsters run their live AI.
      const drill = kind === 'dummy' || ENEMIES[kind].boss;
      const e = raid.spawnEnemy(kind, x, z, { state: drill ? 'static' : 'hunt', flat: true });
      if (drill) e.homeX = x;
      e.practiceImmortal = !this.setup.mortal;
      if (kind === 'dummy') e.hp = e.maxHp = 80 * this.setup.level;
      return e;
    });
  }
  tick(raid, dt) {
    const age = raid.time - this.waveAt, alive = this.targets.filter(e => !e.dead);
    if (!alive.length && this.setup.refresh === 'auto') { this.spawn(raid); return; }
    const drills = alive.filter(e => e.homeX !== undefined);
    if (this.setup.moving) {
      for (const e of drills) raid.moveEnemy(e, Math.sign(e.homeX + 2 * Math.sin(age) - e.x), 0, 2, dt);
    }
    if (this.setup.counter && drills.length && age >= this.nextShot) {
      this.nextShot = age + 3;
      const p = raid.player, source = drills.find(e => Math.hypot(e.x - p.x, e.z - p.z) < 40 && raid.world.hasLos(e.x, e.z, p.x, p.z));
      if (source) {
        raid.sfx('warn', source.x, source.z);
        raid.enemyBlast(p.x, p.z, 2.4, raid.warn(1), this.setup.strength * 8, undefined, { src: source, source: 'Counterfire' });
      }
    }
  }
  openChest(raid) {
    const start = this.chestPage++ * 3;
    raid.offerChoice('Practice chest · session only', [0, 1, 2].map(n => ITEM_IDS[(start + n) % ITEM_IDS.length]), id => {
      this.picks.push(id); raid.giveItem(id);
    });
  }
}
