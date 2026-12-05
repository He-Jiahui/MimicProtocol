import { legal, offerable, ready, assembleCard, assemblePractice, linked, givePiece } from './accessory-draft.js';
import { PIECES as ITEMS, ADVANCED } from './accessory-data.js';
import { Raid } from './raid.js';
import { CLASS_IDS, ITEM_IDS } from './data.js';
import { knownMonsters } from './bestiary.js';
import { ENCOUNTERS } from './encounters.js';
import { equipBoss, updateBoss } from './boss.js';

// The open central bay between the Annex dividers; casts use its floor but never seal it.
const firingBay = { x: 100, z: 100, hx: 18, hz: 37 };
const encounterByBody = new Map(Object.values(ENCOUNTERS).filter(enc => enc.body).map(enc => [enc.body, enc]));

// Give duplicate encounters separate nest centers while keeping every scripted landing
// inside the open bay. Use the same six-metre spacing as the selected target roster.
function bossSite(slot, count) {
  const columns = Math.min(count, 4), rows = Math.ceil(count / 4);
  const dx = (slot % 4 - (columns - 1) / 2) * 6, dz = (Math.floor(slot / 4) - (rows - 1) / 2) * 6;
  return { x: firingBay.x + dx, z: firingBay.z + dz, hx: firingBay.hx - Math.abs(dx), hz: firingBay.hz - Math.abs(dz) };
}

export const RANGE_CAP = 8;
// A second dodge follows the first, then the operator has time to settle and aim.
// Two attacks per six seconds keeps the sustained load of the original drill.
const FIRST_CUE = 2, FOLLOW_UP_GAP = 2, RECOVERY_GAP = 4;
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
    this.loadout = {}; this.links=[]; this.savedPairs=null; this.chestPage = 0;
  }
  build(world, settings = this.setup, warning = 1) {
    if(this.current)this.save(this.current);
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
    restorePracticePairs(raid,this.savedPairs);
    this.current=raid;
    raid.player.hp = raid.player.maxHp;
    this.spawn(raid);
    return raid;
  }
  spawn(raid) {
    this.waveAt = raid.time; this.nextShot = FIRST_CUE; this.followUp = false;
    this.bosses = [];
    const roster = Array.from({ length: this.setup.count }, (_, i) => this.setup.kinds[i % this.setup.kinds.length]);
    const bossCount = roster.filter(kind => encounterByBody.has(kind)).length;
    this.targets = roster.map((kind, i) => {
      const x = 89 + (i % 4) * 6, z = 82 + Math.floor(i / 4) * 6;
      const encounter = encounterByBody.get(kind);
      const state = encounter ? 'boss' : kind === 'dummy' ? 'static' : 'hunt';
      const e = raid.spawnEnemy(kind, x, z, { state, flat: true });
      if (encounter) this.bosses.push(equipBoss(raid, e, encounter, bossSite(this.bosses.length, bossCount), `rangeBoss:${e.id}`));
      if (kind === 'dummy') e.homeX = x;
      e.practiceImmortal = !this.setup.mortal;
      if (kind === 'dummy') e.hp = e.maxHp = 80 * this.setup.level;
      return e;
    });
  }
  tick(raid, dt) {
    const age = raid.time - this.waveAt, alive = this.targets.filter(e => !e.dead);
    if (!alive.length && this.setup.refresh === 'auto') { this.spawn(raid); return; }
    for (const B of this.bosses) updateBoss(raid, dt, B);
    const drills = alive.filter(e => e.homeX !== undefined);
    if (this.setup.moving) {
      for (const e of drills) raid.moveEnemy(e, Math.sign(e.homeX + 2 * Math.sin(age) - e.x), 0, 2, dt);
    }
    if (this.setup.counter && drills.length && age >= this.nextShot) {
      const p = raid.player, source = drills.find(e => Math.hypot(e.x - p.x, e.z - p.z) < 40 && raid.world.hasLos(e.x, e.z, p.x, p.z));
      if (source) {
        this.nextShot = age + (this.followUp ? RECOVERY_GAP : FOLLOW_UP_GAP);
        this.followUp = !this.followUp;
        raid.sfx('warn', source.x, source.z);
        raid.enemyBlast(p.x, p.z, 2.4, raid.warn(1), this.setup.strength * 8, undefined, { src: source, source: 'Counterfire' });
      } else {
        // A missed sightline drops the phrase. Never stockpile shots behind cover.
        this.nextShot = age + FIRST_CUE; this.followUp = false;
      }
    }
  }
  save(raid){
    const p=raid.player; this.loadout=p.items; this.links=p.links;
    this.savedPairs={version:1,items:this.loadout,links:this.links,order:p.pairs.map(row=>[row.s?.id??null,row.e?.id??null])};
  }
  openChest(raid) {
    const p=raid.player, pool=ITEM_IDS.filter(id=>offerable(raid,id)), start=this.chestPage++*3;
    const cards=Object.fromEntries([0,1,2].map(i=>{const id=pool[(start+i)%pool.length];return [id,ITEMS[id]];}));
    for(const k of p.ready) cards[k]=assembleCard(p,k,'Assemble');
    const pairs = Object.fromEntries(Object.entries(ADVANCED).filter(([k, u]) => !ready(p, k, 0)
      && [u.sensor, u.effector].every(h => legal(p, h) && !linked(p, h))));
    if (Object.keys(pairs).length) cards.pair={name:'Prepare a pair',desc:'Raise both halves to at least level 4. Leaves them unlinked.'};
    cards.reset={name:'Reset practice accessories',desc:'Clear session accessories and links.'};
    const show=(options,pick)=>raid.offerChoice('Practice chest · session only',Object.keys(options),id=>{pick(id);this.save(raid);},options);
    show(cards,id=>{
      // The first card receives focus: an immediate second activation must preserve the loadout.
      if(id==='reset')return show({keep:{name:'Keep everything'},confirm:{name:'Confirm reset'}},key=>{if(key==='confirm')for(const slug of Object.keys(p.items))raid.removeItem(slug);});
      if(id==='pair'){
        pairs.keep={name:'Keep everything',desc:'Reset practice accessories in the chest to make room.'};
        return show(pairs,k=>{if(k==='keep')return;for(const h of [ADVANCED[k].sensor,ADVANCED[k].effector])if(!(p.items[h]>=4))raid.giveItem(h,true,4-(p.items[h]||0));});
      }
      if(ready(p,id))assemblePractice(raid,id);else raid.giveItem(id);
    });
  }
}

// This session has no profile write path. Reject the entire old or malformed layout before granting anything.
export function restorePracticePairs(raid,save) {
  if(raid.mode!=='range' || raid.player.itemCount || save?.version!==1 || !Array.isArray(save.order) || save.order.length!==6 ||
      !save.items || !Array.isArray(save.links)) return false;
  const seen=new Set();
  for(const row of save.order){
    if(!Array.isArray(row) || row.length!==2) return false;
    for(const [col,id] of row.entries()) if(id!==null){
      if(!Object.hasOwn(ITEMS,id) || ITEMS[id].category!==['sensor','effector'][col] || seen.has(id) ||
          !Number.isSafeInteger(save.items[id]) || save.items[id]<1) return false;
      seen.add(id);
    }
  }
  if(seen.size!==Object.keys(save.items).length || new Set(save.links).size!==save.links.length || save.links.some(k=>{
    const u=ADVANCED[k]; return !u || !save.order.some(([s,e])=>s===u.sensor && e===u.effector && save.items[s]>=4 && save.items[e]>=4);
  })) return false;
  for(const [i,row] of save.order.entries()) for(const id of row) if(id) givePiece(raid,id,true,save.items[id],i);
  // Saved levels already include any step earned at the chest.
  for(const k of save.links) assemblePractice(raid,k,0);
  return true;
}
