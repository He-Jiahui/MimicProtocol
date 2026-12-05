// Canonical raid accessory catalog. Percentages and geometry are implemented by accessory-effects.
const nameOf = id => id.split('_').map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
const sensor = (id, family, event, slot, scale, gain, cap, burst, desc, terms={}) => [id, {id, name:nameOf(id), category:'sensor', family, event, slot, scale, gain, cap, burst, desc, ...terms, ...(scale === 'weight' || terms.dmg ? { weightBase: terms.dmg ?? gain } : {})}];
export const SENSORS = Object.fromEntries([
  sensor("trigger_cam", "fire", "cast", "m1", "fixed", 18, 60, 60, "M1 cast → +18 points", {}),
  sensor("bore_tap", "fire", "skillDamage", "m1", "weight", 18, 60, 60, "M1 hit → +{n} points", {}),
  sensor("breech_relay", "tool", "cast", "m2", "elapsed", 30, 60, 240, "M2 cast → +30 points per second since the last (40–240)", {"lo":40,"hi":240}),
  sensor("charge_tap", "tool", "skillDamage", "m2", "weight", 24, 60, 120, "M2 hit → +{n} points", {}),
  sensor("apex_switch", "apex", "cast", "r", "elapsed", 30, 60, 900, "R cast → +30 points per second since the last (300–900)", {"lo":300,"hi":900}),
  sensor("apex_tap", "apex", "skillDamage", "r", "weight", 30, 70, 240, "R hit → +{n} points", {}),
  sensor("slip_coil", "motion", "cast", "s", "elapsed", 30, 60, 240, "S cast → +30 points per second since the last (60–240); S hit → +{n}", {"lo":60,"hi":240,"dmg":20, castOnly:"S cast → +30 points per second since the last (60–240)"}),
  sensor("scan_comb", "sense", "scan", null, "targets", 350, 60, 600, "Scan → +350 points, +30 per target (8 max)", {"per":30, also:"Also: Hits each scanned target."}),
  sensor("strike_plate", "guard", "hit", null, "hit", 40, 60, 200, "Take a hit → +40 points, +8 per 1% max HP (20% max)", {"per":8}),
  sensor("bleed_gauge", "guard", "hpLost", null, "hp", 14, 60, 200, "Lose HP → +14 points per 1% max HP", {"per":14}),
  sensor("mend_gauge", "guard", "heal", null, "hp", 14, 60, 200, "Heal → +14 points per 1% max HP", {"per":14}),
  sensor("ward_meter", "guard", "shield", null, "hp", 14, 60, 200, "Gain shield → +14 points per 1% max HP", {"per":14}),
  sensor("dose_latch", "guard", "medkit", null, "fixed", 900, 60, 900, "Use a medkit → +900 points", {}),
  sensor("near_miss", "motion", "dodge", null, "fixed", 260, 60, 260, "Clean dodge → +260 points", {}),
  sensor("stride_counter", "motion", "walk", null, "distance", 6.5, 45, 60, "Walk → +6.5 points per m", {"per":6.5}),
  sensor("surge_rail", "motion", "surge", null, "distance", 10, 60, 140, "Dash or sprint → +40 points, +10 per m", {"per":10,"flat":40}),
  sensor("still_anchor", "sense", "still", null, "time", 45, 45, 45, "Stand still 0.5 s → +45 points per second", {}),
  sensor("quiet_ear", "sense", "quiet", null, "time", 30, 30, 30, "Unhurt for 3 s → +30 points per second", {}),
  sensor("kill_tally", "sense", "kill", null, "tier", 18, 60, 150, "Skill kill → +18 points (elite ×4)", {also:"Also: An effector kill in another binding can link 20% of its spent points."}),
  sensor("salvage_loop", "sense", "salvage", null, "fixed", 24, 60, 120, "XP shard picked up → +24 points", {}),
]);
const effector = (id,cost,kind,target,shape,split,desc) => [id,{id,name:nameOf(id),category:'effector',cost,kind,target,shape,split,desc}];
export const EFFECTORS = Object.fromEntries([
  effector("needle_driver", 10, "damage", "hit target", "needle", [1], "10 points → one fast needle"),
  effector("arc_splitter", 25, "damage", "hit target", "arc", [0.7,0.4,0.4,0.4], "25 points → lightning that jumps to up to 3 more within 7 m"),
  effector("splash_jacket", 30, "damage", "hit point", "burst", [0.5,0.5,0.5,0.5], "30 points → 2.5 m burst at the hit, up to 4 bodies"),
  effector("burn_thread", 40, "damage", "hit target", "burn", [1.3], "40 points → burns the target for 4 s"),
  effector("pellet_fan", 45, "damage", "toward target", "fan", [0.2,0.2,0.2,0.2,0.2,0.2,0.2], "45 points → 7-pellet cone"),
  effector("frag_lobber", 60, "damage", "target position when thrown", "lob", [0.4,0.4,0.4,0.4,0.4], "60 points → grenade with a 2.5 m blast, up to 5 bodies"),
  effector("pulse_ring", 70, "damage", "player", "ring", [0.33,0.33,0.33,0.33,0.33,0.33], "70 points → 5 m ring around you, up to 6 bodies"),
  effector("orbit_saws", 80, "damage", "player", "orbit", [1.6], "80 points → 3 saws circle you for 5 s"),
  effector("seeker_rack", 90, "damage", "nearest three", "seeker", [0.4,0.4,0.4], "90 points → 3 homing missiles"),
  effector("shock_lance", 120, "damage", "toward target", "lance", [1,0.5,0.5], "120 points → 14 m piercing lance"),
  effector("plate_cutter", 50, "control", "hit target", "break", [], "50 points → armor break: +6% damage taken for 8 s (3 stacks)"),
  effector("weak_signal", 60, "control", "hit target or attacker", "weaken", [], "60 points → target deals 12% less damage for 4 s"),
  effector("frost_vent", 70, "control", "event point", "frost", [], "70 points → 4.5 m frost: 35% slow for 2 s"),
  effector("stall_pin", 100, "control", "hit target", "pin", [], "100 points → 0.6 s stun (bosses: 20% slow)"),
  effector("drag_hook", 110, "control", "cluster near the event", "hook", [], "110 points → pulls up to 3 bodies up to 4 m"),
  effector("mend_draw", 50, "support", "self", "mend", [], "50 points → heals 1% max HP"),
  effector("ward_cell", 60, "support", "self", "ward", [], "60 points → 5 s shield of 1.8% max HP"),
  effector("thorn_shell", 70, "support", "attackers", "thorn", [], "70 points → attackers take thorn damage for 6 s"),
  effector("cloak_film", 100, "support", "self", "cloak", [], "100 points → 25% less damage taken for 1.5 s"),
  effector("cadence_spring", 40, "support", "self", "cadence", [], "40 points → +10% attack speed for 4 s"),
  effector("crit_lattice", 40, "support", "self", "crit", [], "40 points → +8 crit chance for 4 s"),
  effector("coolant_spine", 60, "support", "self", "coolant", [], "60 points → −0.4 s on your longest cooldown"),
]);
export const STOCK={stock_needle:{...EFFECTORS.needle_driver,id:'stock_needle',name:'Stock Needle',desc:'10 points → half-strength needle (no effector)'}, stock_trickle:{id:'stock_trickle',name:'Stock Trickle',desc:'No sensor → +10 points per second in combat'}};
export const PIECES = {...SENSORS,...EFFECTORS};
export const SYNTH_STEP = 1;
export const ADVANCED = Object.fromEntries([
  ["cage_current","Cage Current","strike_plate","arc_splitter","Arc starts at the attacker, returns to you, knocks back 4 m"],
  ["cold_bus","Cold Bus","scan_comb","frost_vent","Every scanned body vents its own frost"],
  ["shatter_veil","Shatter Veil","quiet_ear","ward_cell","A breaking shield bursts for 5 m"],
  ["tow_line","Tow Line","stride_counter","drag_hook","The hook drags bodies along your walk"],
  ["residual_grid","Residual Grid","charge_tap","frag_lobber","Each grenade leaves a 2 s field at the M2 hit"],
  ["banked_pulse","Banked Pulse","mend_gauge","pulse_ring","The ring grows with healing, 5–8 m"],
  ["open_interval","Open Interval","slip_coil","plate_cutter","Bodies you pass through during S get armor break"],
  ["second_cycle","Second Cycle","apex_switch","coolant_spine","R press: refunds 25% of other cooldowns, once"],
  ["kiln_shell","Kiln Shell","bore_tap","burn_thread","A burning body that dies passes its burn on"],
  ["clear_band","Clear Band","still_anchor","shock_lance","Lance +4 m per second standing still (26 m max)"],
  ["orrery","Orrery","surge_rail","orbit_saws","Dashing throws the saws forward and back"],
  ["last_call","Last Call","bleed_gauge","mend_draw","Below 30% HP the next fire is doubled (once per 8 s)"],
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
