// Canonical raid accessory catalog. Percentages and geometry are implemented by accessory-effects.
const nameOf = id => id.split('_').map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
const sensor = (id, family, event, slot, scale, gain, cap, burst, desc, terms={}) => [id, {id, name:nameOf(id), category:'sensor', family, event, slot, scale, gain, cap, burst, desc, ...terms}];
export const SENSORS = Object.fromEntries([
  sensor("trigger_cam", "fire", "cast", "m1", "fixed", 18, 60, 60, "M1 press succeeds: 18.", {}),
  sensor("bore_tap", "fire", "skillDamage", "m1", "weight", 18, 60, 60, "M1 deals damage, derived included: 18 × weight.", {}),
  sensor("breech_relay", "tool", "cast", "m2", "elapsed", 30, 60, 240, "M2 press succeeds: 30/s elapsed, 40–240.", {"lo":40,"hi":240}),
  sensor("charge_tap", "tool", "skillDamage", "m2", "weight", 24, 60, 120, "M2 deals damage, derived included: 24 × weight.", {}),
  sensor("apex_switch", "apex", "cast", "r", "elapsed", 30, 60, 900, "R press succeeds: 30/s elapsed, 300–900.", {"lo":300,"hi":900}),
  sensor("apex_tap", "apex", "skillDamage", "r", "weight", 30, 70, 240, "R deals damage, derived included: 30 × weight.", {}),
  sensor("slip_coil", "motion", "cast", "s", "elapsed", 30, 60, 240, "S press succeeds, or S deals damage: 30/s elapsed, 60–240; damage 20 × weight.", {"lo":60,"hi":240,"dmg":20}),
  sensor("scan_comb", "sense", "scan", null, "targets", 350, 60, 600, "Scan completes: 350 + 30 per legal target, 8 at most.", {"per":30}),
  sensor("strike_plate", "guard", "hit", null, "hit", 40, 60, 200, "A hit lands on the player: 40 + 8 per 1% max HP, 20% at most.", {"per":8}),
  sensor("bleed_gauge", "guard", "hpLost", null, "hp", 14, 60, 200, "Lose health to damage or drain (voluntary costs excluded): 14 per 1% max HP.", {"per":14}),
  sensor("mend_gauge", "guard", "heal", null, "hp", 14, 60, 200, "HP is actually recovered: 14 per 1% max HP.", {"per":14}),
  sensor("ward_meter", "guard", "shield", null, "hp", 14, 60, 200, "Shield is gained: 14 per 1% max HP.", {"per":14}),
  sensor("dose_latch", "guard", "medkit", null, "fixed", 900, 60, 900, "Medkit used: 900.", {}),
  sensor("near_miss", "motion", "dodge", null, "fixed", 260, 60, 260, "Clean dodge: 260.", {}),
  sensor("stride_counter", "motion", "walk", null, "distance", 6.5, 45, 60, "Distance walked: 6.5 per m.", {"per":6.5}),
  sensor("surge_rail", "motion", "surge", null, "distance", 10, 60, 140, "Dash or sprint displacement: 40 + 10 per m.", {"per":10,"flat":40}),
  sensor("still_anchor", "sense", "still", null, "time", 45, 45, 45, "Still for at least 0.5 s: 45 per s.", {}),
  sensor("quiet_ear", "sense", "quiet", null, "time", 30, 30, 30, "Unhurt for at least 3 s: 30 per s.", {}),
  sensor("kill_tally", "sense", "kill", null, "tier", 18, 60, 150, "Skill kill: 18 points, quadrupled for elites. An effector kill can link 20% of its spent points.", {}),
  sensor("salvage_loop", "sense", "salvage", null, "fixed", 24, 60, 120, "XP shard picked up: 24.", {}),
]);
const effector = (id,cost,kind,target,shape,split,desc) => [id,{id,name:nameOf(id),category:'effector',cost,kind,target,shape,split,desc}];
export const EFFECTORS = Object.fromEntries([
  effector("needle_driver", 10, "damage", "hit target", "needle", [1], "One fast needle"),
  effector("arc_splitter", 25, "damage", "hit target", "arc", [0.7,0.4,0.4,0.4], "Lightning: primary 70%, then up to 3 others within 7 m at 40% each (190% in all)"),
  effector("splash_jacket", 30, "damage", "hit point", "burst", [0.5,0.5,0.5,0.5], "Burst of 2.5 m: 50% to each body, up to 4"),
  effector("burn_thread", 40, "damage", "hit target", "burn", [1.3], "130% over about 4 s, held as a pool on the target"),
  effector("pellet_fan", 45, "damage", "toward target", "fan", [0.2,0.2,0.2,0.2,0.2,0.2,0.2], "7 pellets in a 40° cone, 20% each"),
  effector("frag_lobber", 60, "damage", "target position when thrown", "lob", [0.4,0.4,0.4,0.4,0.4], "Thrown grenade, 0.45 s flight, 2.5 m: 40% each, up to 5"),
  effector("pulse_ring", 70, "damage", "player", "ring", [0.33,0.33,0.33,0.33,0.33,0.33], "Ring from the player, 5 m: 33% each, up to 6"),
  effector("orbit_saws", 80, "damage", "player", "orbit", [1.6], "3 blades circle the player, paying a 160% pool over 5 s; each body is cut at most once per 0.5 s"),
  effector("seeker_rack", 90, "damage", "nearest three", "seeker", [0.4,0.4,0.4], "3 homing missiles, 40% each, different targets when possible"),
  effector("shock_lance", 120, "damage", "toward target", "lance", [1,0.5,0.5], "Piercing line of 14 m: 100% to the first body, 50% to each of the next two"),
  effector("plate_cutter", 50, "control", "hit target", "break", [], "Armor break: +6% damage taken, 3 stacks, 8 s; further fires only refresh"),
  effector("weak_signal", 60, "control", "hit target or attacker", "weaken", [], "Target deals 12% less damage for 4 s"),
  effector("frost_vent", 70, "control", "event point", "frost", [], "4.5 m, 35% slow for 2 s"),
  effector("stall_pin", 100, "control", "hit target", "pin", [], "0.6 s stun; the same body cannot be stunned again for 4 s; bosses take a 20% slow instead"),
  effector("drag_hook", 110, "control", "cluster near the event", "hook", [], "Pulls up to 3 bodies by up to 4 m; only movable bodies"),
  effector("mend_draw", 50, "support", "self", "mend", [], "Restores 1% of maximum health, scaled by piece level and enemy strength"),
  effector("ward_cell", 60, "support", "self", "ward", [], "Gain a 5 s shield worth 1.8% of maximum health, scaled by level and enemy strength. Stacks up to 40% of maximum health."),
  effector("thorn_shell", 70, "support", "attackers", "thorn", [], "A pool that lasts 6 s after the last fire. Each attacker takes 35% of what remains, 4 hits at most per fire. It does not pay out over time like the others"),
  effector("cloak_film", 100, "support", "self", "cloak", [], "25% damage reduction for 1.5 s; a refire refreshes it"),
  effector("cadence_spring", 40, "support", "self", "cadence", [], "+10% attack speed for 4 s; a refire refreshes it"),
  effector("crit_lattice", 40, "support", "self", "crit", [], "+8 crit chance for 4 s; a refire refreshes it"),
  effector("coolant_spine", 60, "support", "self", "coolant", [], "−0.4 s on the longest running skill cooldown, at most 1 s removed per real second"),
]);
export const STOCK={stock_needle:{...EFFECTORS.needle_driver,id:'stock_needle',name:'Stock Needle',desc:'A sensor without an effector fires a half-strength needle.'}, stock_trickle:{id:'stock_trickle',name:'Stock Trickle',desc:'An effector without a sensor receives 10 points per engaged second.'}};
export const PIECES = {...SENSORS,...EFFECTORS};
export const SYNTH_STEP = 1;
export const ADVANCED = Object.fromEntries([
  ["cage_current","Cage Current","strike_plate","arc_splitter","The arc starts at the attacker and returns to the player, with 4 m of knockback to movable bodies at the end"],
  ["cold_bus","Cold Bus","scan_comb","frost_vent","Every scanned body vents its own frost"],
  ["shatter_veil","Shatter Veil","quiet_ear","ward_cell","The raid tags the latest effector shield. If the shield breaks while that tag is live, it bursts for 5 m"],
  ["tow_line","Tow Line","stride_counter","drag_hook","The hook drags bodies along the player's walking direction"],
  ["residual_grid","Residual Grid","charge_tap","frag_lobber","Each grenade leaves a 2 s field at the M2 hit point"],
  ["banked_pulse","Banked Pulse","mend_gauge","pulse_ring","The ring widens with the amount healed, from 5 to 8 m"],
  ["open_interval","Open Interval","slip_coil","plate_cutter","Passing through bodies during S applies the break to each"],
  ["second_cycle","Second Cycle","apex_switch","coolant_spine","Pressing R also refunds 25% of every other skill's remaining cooldown, once per press. Points above that spend as ordinary fires, which the 1 s per second limit mostly wastes, so this pair is worth more to a class with short cooldowns than its points suggest"],
  ["kiln_shell","Kiln Shell","bore_tap","burn_thread","A burning body that dies passes its remaining burn to one neighbor"],
  ["clear_band","Clear Band","still_anchor","shock_lance","The lance grows by 4 m for each second spent still, up to 26 m. 3 s in total is enough, firing does not reset it, and the length is read when the lance fires. It resets after 2 s of movement, so it is never permanent"],
  ["orrery","Orrery","surge_rail","orbit_saws","Dashing throws the blades forward, then they return"],
  ["last_call","Last Call","bleed_gauge","mend_draw","Below 30% HP, the next fire is doubled; at most once per 8 s"],
].map(([id,name,sensor,effector,desc])=>[id,{id,name,sensor,effector,desc,costMul:0.8}]));
export const WEIGHTS = {"Burst Rifle":0.35,"Suppression burst":0.5,"Piercing Line":1.5,"Line Discharge":0.75,"Suppressive Barrage":0.35,"Three-Strike Combo":1,"Lunge Dash":1,"Latchcut":0.5,"Shearwake":0.5,"Red Fray":0.1,"Marker Grenade":0.8,"Deploy Sentry":0.2,"Switchyard Flight":1.5,"Toxic Spit":0.65,"Venom":0.08,"Wither Cloud":0.15,"Venom rupture":0.75,"Plague Burst":0.12,"Plague death cloud":0.1,"Seam Thrust":1,"Fuse Tack":0.75,"Fuse Tack link":0.25,"Pattern Double thrust":0.5,"Pattern Double trap":0.5,"Tracer Index":1.2,"Offset Break":1,"Stake pulse":0.75,"Datum Stake burn":0.06,"Hollow Heart":0.1,"Rending":0.1,"Melee strike":1,"melee":1};
const families = {"rifleman":{"fire":1.25,"sense":1.25,"guard":0.8},"blade":{"guard":1.25,"motion":1.25,"sense":0.8},"summoner":{"tool":1.25,"sense":1.25,"motion":0.8},"toxic":{"fire":1.25,"tool":1.25,"motion":0.8},"seamwright":{"tool":1.25,"motion":1.25,"fire":0.8},"surveyor":{"apex":1.25,"tool":1.25,"guard":0.8}};
export const affinity = (classId,family) => families[classId]?.[family] ?? 1;
export const curve = (n,steps) => n<=0 ? 0 : n<=4 ? steps[n-1] : steps[3]+(steps[3]-steps[2])*Math.log2(n-3);
export const sensorScale = n => curve(n,[1,11/9,13/9,5/3]);
export const effectorScale = n => curve(n,[1,1.35,1.70,2.10]);
export const pairCost = row => (EFFECTORS[row.e?.id]?.cost ?? 10) * (ADVANCED[row.adv]?.costMul ?? 1);
export const emptyPair = () => ({s:null,e:null,adv:null,meter:0,tokens:0,cost:10,percent:0,lastFires:0,lastFireAt:-Infinity,lockUntil:0,pointsPerSecond:0,firesPerMinute:0,saturated:false});
export const FIRST_SENSORS = {
  rifleman: ["trigger_cam","bore_tap","breech_relay","apex_switch","scan_comb","kill_tally"],
  blade: ["trigger_cam","bore_tap","breech_relay","charge_tap","apex_switch","slip_coil","strike_plate","surge_rail"],
  summoner: ["bore_tap","charge_tap","scan_comb","kill_tally"],
  toxic: ["trigger_cam","bore_tap","breech_relay","charge_tap","apex_switch","kill_tally"],
  seamwright: ["trigger_cam","bore_tap","breech_relay","charge_tap","apex_switch","apex_tap","slip_coil","surge_rail","kill_tally"],
  surveyor: ["trigger_cam","bore_tap","breech_relay","charge_tap","apex_switch","apex_tap","kill_tally"],
};
export const PIECE_IDS = Object.keys(PIECES);
