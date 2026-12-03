import { setRoute } from '../src/sim/route.js';
import { newProfile, profileStats } from '../src/sim/profile.js';
// Seeded street sample. A panel costs one pick and no simulated reading time.
import { Raid, stepRaid } from '../src/sim/raid.js';
import { generateWorld } from '../src/sim/world.js';
import { CLASS_IDS } from '../src/sim/data.js';
import { ADVANCED } from '../src/sim/accessory-data.js';
import { makeBot } from '../test/bot.js';
const world = generateWorld(1001),
  dt = 1 / 15;
for (const route of ['fight', 'invulnerable', 'objective'])
  for (const classId of CLASS_IDS) {
    if (process.argv[2] && !`${route}:${classId}`.includes(process.argv[2])) continue;
    const mortal = route !== 'invulnerable';
    const r = new Raid({ world, seed: 1001, classId, gear: profileStats(newProfile()) }),
      p = r.player,
      bot = makeBot();
    p.invuln = !mortal;
    const outside = r.world.resolveCircle({ x: p.x, z: p.z - 60 }, p.r);
    Object.assign(p, { x: outside.x, z: outside.z });
    let picks = 0,
      lastKill = 0,
      lastKillTime = 0,
      longestStall = 0;
    const links = [],
      sources = {};
    while (!r.over && r.time < 1800 && longestStall < 120) {
      if (r.choice) {
        const c = r.choice,
          d = c.draft;
        const score = (id) =>
          ADVANCED[id]
            ? 100
            : Math.max(
                0,
                ...Object.values(ADVANCED)
                  .filter((u) => [u.sensor, u.effector].includes(id))
                  .map((u) => {
                    const other = u.sensor === id ? u.effector : u.sensor;
                    return (p.items[id] || 0) >= 4 ||
                      p.links.some((k) => [u.sensor, u.effector].some((h) => [ADVANCED[k].sensor, ADVANCED[k].effector].includes(h)))
                      ? 0
                      : 2 * Math.min(4, p.items[other] || 0) + Math.min(3, p.items[id] || 0) + 1;
                  }),
              );
        const id = [...c.ids].sort((a, b) => score(b) - score(a))[0];
        if (d) {
          picks++;
          const k = d.level ? 'level' : d.title;
          sources[k] = (sources[k] || 0) + 1;
        }
        r.pickChoice(c.ids.indexOf(id));
        if (ADVANCED[id]) links.push([picks, Math.round(r.time)]);
      } else {
        if (route === 'objective' && Math.floor(r.time * 15) % 150 === 0) {
          const site = r.jobs.cleared
            ? world.extractions[0]
            : world.pois
                .filter((q) => q.type === 'terminal' && !r.poi[q.id].used)
                .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
          if (site) setRoute(r, { ...site, kind: site.type, key: site.type + ':' + site.id, reach: site.type === 'extract' ? 4 : 2 }, true);
        }
        stepRaid(r, dt, bot(r, dt));
        longestStall = Math.max(longestStall, r.time - lastKillTime);
        if (lastKill !== r.kills) {
          lastKill = r.kills;
          lastKillTime = r.time;
        }
      }
      r.events.length = 0;
    }
    console.log(
      JSON.stringify({
        classId,
        route,
        outcome: r.result?.outcome ?? (longestStall >= 120 ? 'no kills for 120 s' : 'timeout'),
        longestNoKill: Math.round(longestStall),
        seconds: Math.round(r.time),
        dead: p.dead,
        kills: r.kills,
        level: p.level,
        picks,
        links,
        sources,
      }),
    );
  }
