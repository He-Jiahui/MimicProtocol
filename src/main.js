import { weatherTier } from './render/weather.js';
import { threatSound } from './ui/threat-sound.js';
// Entry point: boot WebGPU, generate the worlds, run the fixed-step loop and
// switch between title, training annex, hub, raid and debrief.

import { installOrientation } from './ui/orientation.js';
import { bootProgress } from './ui/boot-progress.js';
import { Renderer } from './render/gpu.js';
import { Scene } from './render/scene.js';
import { Cutscene } from './render/cutscene.js';
import { PROLOGUE_SHOTS } from './render/prologue-shots.js';
import { CutsceneView, skipHeld } from './ui/cutscene-view.js';
import { generateWorld } from './sim/world.js';
import { cleanItinerary, districtPlan } from './sim/districts.js';
import { Raid, stepRaid } from './sim/raid.js';
import { jumpStorey } from './sim/stacks.js';
import { LiveScores } from './ui/live-scores.js';
import { openTimeline } from './ui/vfx-timeline.js';
import { PracticeSession } from './sim/practice.js';
import { watchEncounters, fileEncounters } from './sim/bestiary.js';
import { showPracticeSetup, showBestiary } from './ui/practice.js';
import { makeTutorial } from './sim/tutorial.js';
import { PROLOGUE_SEED } from './sim/prologue-world.js';
import { prologueRaidOptions } from './sim/prologue-mode.js';
import { makePrologue } from './sim/prologue.js';
import { prologueReplay, prologueCheckpoint, skipPrologue, restartPrologue, completePrologue } from './ui/prologue-flow.js';
import { toggleAutodrive } from './sim/vehicle-guide.js';
import { cycleRoute, setRoute } from './sim/route.js';
import { gearStats, starterItem } from './sim/loot.js';
import { SLOTS, CLASS_IDS } from './sim/data.js';
import { opsForRaid } from './sim/contracts.js';
import { newProfile, loadProfile, saveProfile, applyRaidResult, syncHubTutorial, activePack, deployedDrone, deployment, PROFILE_KEY, departureProfile, raidLoadout, commitDeparture, lenderFor, settleAbandoned } from './sim/profile.js';
import { deploymentField } from './sim/deployment-field.js';
import { chapterMode, chooseChapterMode, recordChapter } from './sim/chapter-track.js';
import { advanceMainline, teachStage, noteRecognized, noteMet, acknowledgeMainline } from './sim/mainline-track.js';
import { clampElevation } from './sim/gun.js';
import { closeStall } from './sim/clerk.js';
import { liftLabel } from './ui/loadout.js';
import { escapeAction } from './ui/escape.js';
import { isPlayState, leaveLabel, leaveAction, settleCoveredFeedback } from './ui/play-states.js';
import { ambientLevel } from './ui/ambient-level.js';
import { askOnce } from './ui/confirm.js';
import { closeLayoutDetail, installLayoutKeys, stepSurface } from './ui/layout-focus.js';
import { PAD, PAD_PLAY, PAD_STALL, padNavigate, padActivate, focusables, containModalTab } from './ui/pad.js';
import { padMapFor } from './ui/hud-modes.js';
import { pauseBriefHTML, deployStripHTML } from './ui/mode-panels.js';
import { LIFT_TABS } from './ui/elevator.js';
import { applyUiScale, clampUiScale } from './ui/ui-scale.js';
import { K } from './ui/pending-keys.js';
import { Input } from './ui/input.js';
import { MeterView } from './ui/combat-meter.js';
import { Hud } from './ui/hud.js';
import { showUiPanel } from './ui/panel-motion.js';
import { Minimap } from './ui/minimap.js';
import { AudioSys } from './ui/audio.js';
import { PrologueSound } from './ui/prologue-sound.js';
import { HitStop } from './ui/hitstop.js';
import { showTitle, focusTitleAction, showStation, closeStation, showBarracks, showDebrief, showLift, clearScreen, focusKey, hubBar, nextStation } from './ui/hub.js';
import { LANGUAGE_KEY, LANGUAGES, message, selectLanguage, setLanguage, t } from './i18n/index.js';

const STEP = 1 / 60;
const CITY_SEED = 20261125; // Stable title backdrop and training yard.
const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);

function updateLanguage(locale) {
  const language = setLanguage(locale);
  document.documentElement.lang = language;
  document.title = t('MIMIC PROTOCOL');
  for (const el of document.querySelectorAll('[data-i18n]')) el.textContent = t(el.dataset.i18n);
  for (const el of document.querySelectorAll('[data-i18n-aria]')) el.setAttribute('aria-label', t(el.dataset.i18nAria));
  for (const el of document.querySelectorAll('[data-i18n-title]')) el.title = t(el.dataset.i18nTitle);
  $('touchControlsHint').textContent = t(K.touchFieldHelp);
  $('orientationTitle').textContent = t(K.turnSideways);
  $('orientationHint').textContent = t(K.portraitLockHint);
  $('orientationRetry').textContent = t(K.playFullScreen);
  $('fullscreenLabel').textContent = t(K.fullScreen);
  $('language').value = language;
}

function initLanguage() {
  let stored;
  try { stored = localStorage.getItem(LANGUAGE_KEY); } catch { stored = null; }
  const select = $('language');
  for (const [locale, label] of Object.entries(LANGUAGES)) select.add(new Option(label, locale));
  updateLanguage(selectLanguage(stored, navigator.language));
  select.onchange = () => {
    updateLanguage(select.value);
    try { localStorage.setItem(LANGUAGE_KEY, select.value); } catch {}
    const keepFocus = document.activeElement === select;
    game.refreshLanguage();
    if (keepFocus) select.focus({ preventScroll: true });
  };
}

function fatal(msg) {
  const el = $('fatal');
  el.textContent = msg;
  el.classList.remove('hidden');
}

const audio = new AudioSys();
const game = {
  liveScores: new LiveScores(), state: 'boot', profile: null, renderer: null, scene: null, hud: null, input: null, audio, prologueSound: new PrologueSound(audio),
  raid: null, idle: null, city: null, annex: null, prologueWorld: null, minimap: null, paused: false, cutscene: null, cutsceneView: null, modeActs: [], acc: 0, overT: 0, last: 0, fps: 0, hitStop: new HitStop(),

  save() { try { saveProfile(localStorage, this.profile); return true; } catch (e) { console.warn('Profile save failed', e); return false; } },

  // ---- graphics settings: presets plus individual controls, kept across sessions ----
  PRESETS: {
    // ao, ssr, haze: screen-space occlusion, mirror reflections and lit haze round lamps (2 = more samples).
    low: { scale: 0.6, shadows: false, textures: false, bloom: 0.8, dof: false, rain: 0.3, reach: 0.6, shake: 1, ao: 0, ssr: 0, haze: 0 },
    medium: { scale: 0.8, shadows: true, textures: true, bloom: 1, dof: false, rain: 0.6, reach: 0.8, shake: 1, ao: 1, ssr: 0, haze: 1 },
    high: { scale: 1, shadows: true, textures: true, bloom: 1, dof: true, rain: 1, reach: 1, shake: 1, ao: 1, ssr: 1, haze: 1 },
    ultra: { scale: 1, shadows: true, textures: true, bloom: 1.1, dof: true, rain: 1.4, reach: 1.4, shake: 1, ao: 2, ssr: 2, haze: 1 },
  },
  settings: null,
  loadSettings() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem('mimicprotocol.settings.v1')); } catch { /* use defaults */ }
    // Combat comfort (doc 64, Package 3): warning length, a steady edge instead of the final
    // flash, and hit-stop on or off. Presets never touch these.
    this.settings = { preset: 'high', fps: params.has('debug'), volume: 0.6, warning: 1, steady: false, hitStop: true, procEffects: 1, signalEffects: true, threatCaptions: true, damageMeter: false, uiScale: 1, ...this.PRESETS.high, ...(s || {}) };
    this.applySettings();
  },
  applySettings() {
    const s = this.settings, r = this.renderer, sc = this.scene;
    s.tier = weatherTier(s, this.PRESETS);
    r.quality = s.scale; r.opts.shadows = s.shadows; r.opts.textures = s.textures; r.opts.reach = s.reach;
    // A compatibility device (most phones) keeps the screen-space passes off whatever the preset says.
    const fx = r.samples > 1 || params.has('fx');
    r.opts.ao = fx ? Number(s.ao) || 0 : 0; r.opts.ssr = fx ? Number(s.ssr) || 0 : 0; r.opts.haze = fx ? Number(s.haze) || 0 : 0;
    r.fxDebug = { ao: 1, ssr: 2, haze: 3 }[params.get('fx')] || 0;
    Object.assign(sc.opts, { shake: s.shake, dof: s.dof, tier: s.tier, rain: s.rain, bloom: s.bloom, steady: s.steady, procEffects: s.procEffects });
    this.meterView.bind(this.raid, s.damageMeter);
    this.hud.signalEffects = s.signalEffects !== false;
    this.hitStop.enabled = s.hitStop !== false;
    // A new warning length applies from the next attack an enemy commits to.
    if (this.raid) this.raid.warnScale = s.warning;
    r.resize();
    this.audio.setVolume(s.volume);
    s.uiScale = applyUiScale(document.documentElement, s.uiScale);
    $('fps').classList.toggle('hidden', !s.fps);
    try { localStorage.setItem('mimicprotocol.settings.v1', JSON.stringify(s)); } catch { /* private mode */ }
  },
  buildSettingsUI() {
    const s = this.settings, el = $('gfx');
    const slider = (k, label, min, max) => `<label>${t(label)}<span><input type="range" data-k="${k}" min="${min}" max="${max}" value="${Math.round(s[k] * 100)}"><output>${Math.round(s[k] * 100)}%</output></span></label>`;
    const check = (k, label) => `<label>${t(label)}<input type="checkbox" data-k="${k}" ${s[k] ? 'checked' : ''}></label>`;
    el.innerHTML = `<div class="presets">${Object.keys(this.PRESETS).map((p) => `<button data-preset="${p}" class="${s.preset === p ? 'on' : ''}">${t(p.toUpperCase())}</button>`).join('')}</div>`
      + slider('scale', 'Render scale', 40, 100) + slider('reach', 'Draw distance', 50, 150) + slider('bloom', 'Bloom', 0, 150) + slider('rain', 'Rain density', 0, 150) + slider('shake', 'Camera shake', 0, 150)
      + slider('procEffects', K.procEffects, 0, 100) + check('shadows', 'Shadows') + check('ao', 'Ambient occlusion') + check('ssr', 'Wet reflections') + check('haze', 'Lamp haze') + check('textures', 'Surface textures') + check('dof', 'Depth of field') + check('fps', 'FPS counter');
    el.onclick = (e) => { const p = e.target.dataset.preset; if (!p) return; Object.assign(s, this.PRESETS[p], { preset: p }); this.applySettings(); this.buildSettingsUI(); el.querySelector(`[data-preset="${p}"]`)?.focus({ preventScroll: true }); };
    el.oninput = (e) => {
      const k = e.target.dataset.k;
      if (!k) return;
      if (e.target.type === 'checkbox') s[k] = e.target.checked; else { s[k] = Number(e.target.value) / 100; e.target.nextElementSibling.textContent = `${e.target.value}%`; }
      s.preset = 'custom';
      this.applySettings();
    };
    const combat = $('combatOpts');
    combat.innerHTML = `<label>${t('Warning length')}<select data-k="warning">${[[1, 'Normal'], [1.35, 'Longer'], [1.8, 'Longest']].map(([v, l]) => `<option value="${v}"${s.warning === v ? ' selected' : ''}>${t(l)} ×${v}</option>`).join('')}</select></label>`
      + check('steady', 'Steady warning edge') + check('hitStop', 'Hit-stop') + check('signalEffects', 'HUD scan effects') + check('threatCaptions', 'Directional attack captions') + check('damageMeter', 'Operator damage meter');
    combat.oninput = (e) => {
      const k = e.target.dataset.k;
      if (!k) return;
      s[k] = e.target.type === 'checkbox' ? e.target.checked : Number(e.target.value);
      this.applySettings();
    };
    $('volume').value = Math.round(s.volume * 100);
    // One size for the HUD, the sheets and their text (G5; doc 12: 75 to 150 percent). Presets never touch it.
    const ui = $('uiOpts'), pct = Math.round(clampUiScale(s.uiScale) * 100);
    ui.innerHTML = `<label class="slider"><span>${t(K.uiScale)}</span><input type="range" data-k="uiScale" min="75" max="150" step="5" value="${pct}"><output>${pct}%</output></label>`;
    ui.oninput = (e) => {
      if (e.target.dataset.k !== 'uiScale') return;
      s.uiScale = clampUiScale(Number(e.target.value) / 100);
      e.target.nextElementSibling.textContent = `${Math.round(s.uiScale * 100)}%`;
      this.applySettings();
    };
  },
  openSettings() {
    // Focus goes to the sheet and comes back to the control that opened it (hud-layout).
    this.settingsFrom = document.activeElement;
    this.settingsReturnKey = focusKey(this.settingsFrom);
    this.settingsRestoreAim = this.state === 'hub' && this.input.lockWanted;
    this.input.releaseLock();
    for (const id of ['screen', 'hud']) $(id).inert = true;
    this.settingsOnly = true;
    this.buildSettingsUI();
    this.updatePauseLabels();
    $('touchNav').classList.add('hidden');
    showUiPanel($('pause'), true);
    $('resumeBtn').focus({ preventScroll: true });
  },
  closeSettings() {
    this.settingsOnly = false;
    showUiPanel($('pause'), false);
    for (const id of ['screen', 'hud']) $(id).inert = false;
    // A language redraw can replace the opener. Restore its new button, if it still exists.
    const back = this.settingsFrom?.isConnected ? this.settingsFrom
      : this.settingsReturnKey && $('screen').querySelector(this.settingsReturnKey);
    this.settingsFrom = this.settingsReturnKey = null;
    if (this.settingsRestoreAim) this.input.lockWanted = true;
    this.settingsRestoreAim = false;
    if (back?.isConnected && back !== document.body) back.focus({ preventScroll: true });
    else ($('screen').querySelector('[data-act="settings"]') || focusables($('screen'))[0])?.focus({ preventScroll: true });
  },
  // Pause contents run Resume first (focused), options, then the way out (mode-shell). The way
  // out asks once more: the first press relabels it, a second press commits, focus moving away
  // disarms it.
  // Each mode names its own way out (ui/hud-modes.js pause.quit).
  quitLabel() { return this.hud?.layout?.pause.quit || leaveLabel(this.state); },
  quit() {
    showUiPanel($('pause'), false);
    const how = leaveAction(this.state);   // ui/play-states.js (contract H9)
    if (how === 'leaveRange') { this.leaveRange(); return; }
    // The Annex and the prologue go back to the title; the prologue's checkpoint stays saved (DESIGN 2.6).
    if (how === 'toTitle') { this.toTitle(); return; }
    if (this.raid.chapter) this.raid.finish('extracted');
    else this.raid.finish('dead', 'abandon');
    this.paused = false;
  },
  // The pause sheet is composed per mode (ui/hud-modes.js pause): Resume first, then the mode's
  // brief (the lesson, the run, the range setup or the training step), the range's own controls,
  // the Relay log, options, and last the way out with what leaving costs.
  updatePauseLabels() {
    const P = !this.settingsOnly && this.hud?.layout?.pause;
    $('rangeControls').hidden = !P?.range;
    $('touchSkills').hidden = !P || this.state === 'hub';
    for (const id of ['touchMap','touchInv']) $(id).disabled = !!this.raid?.choice;
    $('rangeAgain').textContent = t(K.rangeAgain);
    $('rangeConfig').textContent = t(K.rangeSetup);
    $('modeBrief').innerHTML = P ? pauseBriefHTML(this.hud.layout, this.raid, this.input?.touchMode) : '';
    if (P && this.raid?.prompt) {
      const terms = document.createElement('p');
      terms.textContent = t(this.raid.prompt.label);
      $('modeBrief').append(terms);
    }
    $('quitNote').textContent = P ? P.notes.map((n) => t(n)).join(' ') : '';
    if (this.settingsOnly) $('radioReader').hidden = true;
    $('pauseTitle').textContent = t(this.settingsOnly ? 'SETTINGS' : 'PAUSED');
    $('resumeBtn').textContent = t(this.settingsOnly ? 'Close' : 'Resume');
    this.abandonAsk?.reset();
    this.abandonAsk?.paint();
    $('abandonBtn').classList.toggle('hidden', this.settingsOnly);
  },
  refreshLanguage() {
    this.renderer?.refreshSignAtlas();
    this.updatePauseLabels();
    this.buildSettingsUI();
    $('tooltip').classList.add('hidden');
    if (this.state === 'title') showTitle(this);
    if (this.state === 'hub') {
      // Restoring a different kit rebuilds the hall and clears the screen; reopen its panel afterward.
      this.refreshHub();
      if (this.profile.pendingLift) showLift(this);
      else if (this.hubView === 'barracks' && this.hubPanel) showBarracks(this);
      else if (this.hubPanel && this.hubPanel !== 'lift') showStation(this, this.hubPanel);
    }
    this.meterView?.draw(true);
    if (this.raid) this.hud.refreshLanguage();
  },
  resetProfile() {
    localStorage.removeItem(PROFILE_KEY);
    this.profile = newProfile();
    this.save();
    this.toTitle();
  },

  useWorld(world) {
    if (this.renderer.world !== world) this.renderer.setWorld(world);
  },
  // Backdrop behind menus: a slow turn at street level in the Neon Strip.
  backdrop() {
    this.useWorld(this.city);
    this.raid = null;
    this.meterView.bind(null, false);
    this.hud.hide();
    this.input.usePending = false;
    this.input.touch.reset();
    this.input.releaseLock();
    const c = this.scene.cam;
    c.mode = 'shoulder'; c.blend = 1; c.pitch = -0.2;
  },
  toTitle() { this.state = 'title'; this.backdrop(); showTitle(this); },
  // The Command Hub is a hall the operator walks (sim/hubworld.js). It runs as a raid in
  // 'hub' mode: the same movement, views and interaction prompt, no weapons and no clock.
  openHub() {
    const p = this.profile;
    if (syncHubTutorial(p)) this.save();
    this.state = 'hub';
    this.hubPanel = null;
    this.liftTab = null;   // a new hub visit starts the lift at ROUTE; within a visit it keeps its step
    this.enterHub();
    // A death's drone lift left unfinished (a closed tab) is offered again before anything else.
    if (p.pendingLift) { this.hubPanel = 'lift'; showLift(this); }
  },
  enterHub(at = null) {
    const p = this.profile;
    const raid = new Raid({ world: this.hubWorld, seed: 1, classId: p.classId, tier: 1, gear: gearStats(p.equipped), mode: 'hub', warning: this.settings.warning });
    if (at) { raid.player.x = at.x; raid.player.z = at.z; raid.player.face = at.face; }
    const cam = this.scene.cam, mode = at ? cam.mode : 'top';
    this.begin(raid, this.hubWorld, !!at);
    cam.mode = mode; cam.dist = 33;
    this.refreshHub();
  },
  // After a panel closes: the figure in the hall wears what the profile now says, the strip
  // shows current stock and points to the next station only during optional training.
  refreshHub() {
    const p = this.profile, raid = this.raid;
    if (this.state !== 'hub' || !raid || raid.mode !== 'hub') return;
    if (raid.player.classId !== p.classId) { const q = raid.player; this.enterHub({ x: q.x, z: q.z, face: q.face }); return; }
    raid.deployLabel = liftLabel(p);
    raid.hubNext = nextStation(p);
    $('hubBar').innerHTML = hubBar(this);
    $('deployStrip').innerHTML = deployStripHTML(p);
  },
  onHubChange() { this.refreshHub(); },
  // The title's SKIP PROLOGUE and RESTART PROLOGUE, and the end card after a completed prologue
  // (ui/prologue-flow.js, PR-O5). A skip writes the completion's end state and never
  // p.tutorial.done; the optional hub checklist has its own state.
  skipPrologue() { skipPrologue(this); },
  restartPrologue() { restartPrologue(this); },
  completePrologue() { completePrologue(this); },

  begin(raid, world, keepView = false, nextBanner = null) {
    clearScreen();
    this.input.usePending = false;
    this.input.touch.reset();
    this.input.planCursor = { x: 0, y: 0.22 };
    this.useWorld(world);
    this.raid = raid;
    watchEncounters(raid, this.profile, this.replaying);
    this.meterView.bind(raid, this.settings.damageMeter);
    this.scene.bindRaid(raid);
    this.liveScores.bind(raid);
    this.minimap = new Minimap(world);
    this.hud.setRaid(raid, this.minimap, nextBanner);
    const c = this.scene.cam;
    if (!keepView) { c.mode = 'top'; c.blend = 0; c.pitch = 0.18; this.scene.px = raid.player.x; this.scene.pz = raid.player.z; }
    c.dist = world.annex ? 30 : 36;
    for (const id of ['mapModal','invModal','choice','hud']) $(id).inert = false;
    this.paused = false; this.acc = 0; this.overT = 0;
    this.hitStop.reset();
    showUiPanel($('pause'), false);
    this.audio.start();
    if (this.orientation?.visible) this.orientation.sync();
  },
  openBestiary() { showBestiary(this.profile.bestiary); },
  configureRange() {
    const session = this.range || new PracticeSession(this.profile.bestiary);
    if (!this.range) { this.rangeFrom = this.state; session.setup.classId = this.profile.classId; }
    // Native dialog.close() returns to its invoker synchronously, including the Pause control.
    showPracticeSetup(session, settings => {
      this.range = session; this.state = 'range';
      this.begin(session.build(this.annex, settings, this.settings.warning), this.annex);
      document.activeElement?.blur?.();
    });
  },
  // Retry: the same setup again, a fresh group, chest picks kept (practice-range). The range
  // keeps the camera where it was; a short banner says what carried over.
  refreshRange(banner = K.rangeRefreshed, keepView = true) {
    if (this.state !== 'range' || !this.range) return;
    const nextBanner = { t: 'banner', title: banner, sub: K.rangeKept, col: '#9fe8ff' };
    this.begin(this.range.build(this.annex, this.range.setup, this.settings.warning), this.annex, keepView, nextBanner);
  },
  leaveRange() {
    this.range = null; this.hud.raid = null;
    if (this.rangeFrom === 'hub') { this.state = 'hub'; this.hubPanel = null; this.enterHub(); showStation(this, 'barracks'); }
    else this.toTitle();
  },
  startTutorial(restart = false) {
    const t = this.profile.tutorial;
    this.replaying = t.annex || t.done;
    const checkpoint = stage => { if (!this.replaying && t.stage !== stage) { t.stage = stage; this.save(); } };
    if (restart) checkpoint(0);
    const eq = {};
    for (const s of SLOTS) eq[s] = starterItem(s);
    const raid = new Raid({ world: this.annex, seed: 1, classId: 'rifleman', tier: 1, gear: gearStats(eq), mode: 'tutorial', script: makeTutorial({ stage: this.replaying ? 0 : t.stage, checkpoint }), warning: this.settings.warning });
    this.state = 'tutorial';
    this.begin(raid, this.annex);
  },
  // The prologue (t390u PR-O1; DESIGN 2.2): its own raid mode on the fixed crash-site sheet, the
  // Rifleman in starter gear at 15% health with empty pockets (sim/prologue-mode.js). The sheet is
  // generated on first use, not at boot (risk R16). A replay, or a developer jump to a stage, writes
  // nothing to the profile; otherwise the script saves its checkpoint in p.tutorial.prologue (2.6).
  // The script is makePrologue (PR-O4); its cameras play on the cutscene runner (PR-O3).
  startPrologue({ stage = null, replay = false } = {}) {
    const t = this.profile.tutorial;
    // A replay, or any run on a finished profile, writes nothing (DESIGN 2.2; PR-O5).
    this.replaying = prologueReplay(this.profile, replay);
    const checkpoint = prologueCheckpoint(this);
    this.prologueWorld ||= generateWorld(PROLOGUE_SEED, { prologue: true });
    const script = makePrologue({ stage: stage ?? (this.replaying ? 0 : t.prologue ?? 0), checkpoint, onComplete: () => this.modeActs.push('completePrologue'), play: (r, shot) => this.cutscene.play(r, shot), shots: PROLOGUE_SHOTS });
    const raid = new Raid(prologueRaidOptions({ world: this.prologueWorld, script, warning: this.settings.warning }));
    this.state = 'prologue';
    this.begin(raid, this.prologueWorld);
  },
  startRaid({ explore = false } = {}) {
    const p = this.profile;
    if (p.pendingLift) { this.openHub(); return; }
    const next = departureProfile(p);
    if (explore && chapterMode(next) !== 'explore') chooseChapterMode(next, 'explore');
    const serial = next.seq++;
    const seed = (params.has('seed') ? Number(params.get('seed')) : Date.now() ^ (serial * 7919)) >>> 0;
    // The districts named on the Deployment Lift; ?map= and ?far= name them for a test raid.
    const itinerary = cleanItinerary({ first: params.get('map') ?? next.itinerary.first, far: params.get('far') ?? next.itinerary.far });
    // A resumed crate can initialize its clock during Raid construction. Until launch
    // succeeds, checkpoint only the draft that commitDeparture will write atomically.
    let launched = false;
    const field = deploymentField(next, seed, { itinerary, heightTest: params.has('heighttest'),
      legacyLesson: params.has('mainline'), checkpoint: (step, facts) => {
        recordChapter(launched ? p : next, step, facts);
        if (launched) this.save();
      } });
    const { world } = field;
    const deployId = `d${seed.toString(36)}-${next.seq}`;
    const classId = CLASS_IDS.includes(params.get('class')) ? params.get('class') : next.classId;
    // The class tree leaves as a snapshot of the validated allocation (doc 64, Package 7).
    const dep = deployment(next, classId);
    // Deploying answers an older save's one-time mainline notice (commitDeparture saves it).
    acknowledgeMainline(next);
    const raid = new Raid({
      ...field, seed, classId, gear: gearStats(next.equipped), tree: dep.tree, training: dep.training, ...raidLoadout(next, field.tier),
      clockScale: Number(params.get('clock')) || 1, firstBossKill: p.stats.bossKills === 0, signature: dep.signature, warning: this.settings.warning,
      // Sector Intel, the lair's gate and the contracts held, as committed at the hub (doc 21). ?lair supplies Command power for testing.
      firstDeployment: false, ...opsForRaid(next),
      // The retired event lessons remain individually accessible as test raids.
      mainline: params.get('mainline'), ...(params.has('lair') ? { lair: true } : {}),
      // How far the lesson's teaching has thickened (?stage=0-2 for a test raid), and the event kinds Relay has noted.
      mainlineStage: params.has('stage') ? Number(params.get('stage')) : teachStage(next), met: next.mainline.met,
      deployId, lender: lenderFor(p, localStorage, deployId), ...(params.has('clerk') ? { clerk: true } : {}),
    });
    if (params.has('tp')) { const [x, z] = params.get('tp').split(',').map(Number); raid.player.x = x; raid.player.z = z; raid.world.resolveCircle(raid.player, 1); }
    // ?storey=N (with ?tp= inside a mall tower): start on that storey, for looking at one.
    if (params.has('storey')) jumpStorey(raid, Number(params.get('storey')));
    if (params.has('god')) raid.noLethal = true;
    // Both legs as drawn, for the Threat Console's record.
    raid.itineraryRecord = field.mode === 'chapter' ? ['city'] : districtPlan(seed, itinerary).map((leg) => leg.preset);
    try { commitDeparture(next, localStorage, { deployId, classId, tier: raid.tier, route: raid.itineraryRecord, at: Date.now() }); } catch {
      this.openHub();
      this.liftTab = 'summary';
      showStation(this, 'elevator', 'Could not save departure. Your loadout is still at the hub.');
      return;
    }
    Object.assign(p, next); launched = true;
    this.barracksTab = {};
    this.state = 'raid';
    this.begin(raid, raid.world);
  },
  endRaid() {
    if (this.state === 'tutorial' && this.replaying) { this.toTitle(); return; }
    // The prologue writes no raid result (DESIGN 2.8). A finished one hands off through the end card
    // (PR-O5); any other end goes back to the title and keeps the checkpoint.
    if (this.state === 'prologue') { if (this.raid.script?.ended) this.completePrologue(); else this.toTitle(); return; }
    // The loss is saved at once; the drone lift, if any, is chosen next and saved on confirm.
    const d = applyRaidResult(this.profile, { ...this.raid.result, route: this.raid.itineraryRecord || null, at: Date.now() }, { choose: true });
    this.save();
    this.state = 'debrief';
    this.backdrop();
    if (this.profile.pendingLift) showLift(this); else showDebrief(this, d);
  },

  setPaused(on) {
    if (!isPlayState(this.state) || on === this.paused) return;
    // A paused screen dismisses the Margin Clerk's counter; it cannot commit a trade.
    if (on && this.raid) closeStall(this.raid, 'paused');
    if (on && this.hud.mapOpen) this.hud.cancelMapNavigation();
    this.paused = on;
    this.settingsOnly = false;
    this.abandonAsk?.reset();
    if (on) { this.pauseFrom = document.activeElement; this.input.touch.reset(); this.hitStop.reset(); this.buildSettingsUI(); this.meterView.draw(true); }
    $('touchNav').classList.remove('hidden');
    this.updatePauseLabels();
    showUiPanel($('pause'), on);
    for (const id of ['mapModal','invModal','choice','hud']) $(id).inert = on;
    if (on) {
      this.input.releaseLock(); $('resumeBtn').focus({preventScroll:true});
      this.hud.readRadio();
    } else {
      $('resumeBtn').blur();
      const owner = this.topSurface(), back = this.pauseFrom;
      this.pauseFrom = null;
      if (owner?.contains(back) && back.isConnected && !back.disabled && back.getClientRects().length) back.focus();
      else if (this.hud.invOpen) this.hud.bag.restoreFocus();
      else if (this.hud.mapOpen) $('closeMap').focus();
      else if (this.raid.choice) this.hud.focusChoice(0);
      else if (!this.raid.choice && this.scene.cam.mode === 'shoulder') this.input.requestLock();
    }
  },
  // The full map and the bag are layers over the raid. Each needs the pointer free while it is
  // up (markers are hovered and clicked), and gives the shoulder view its lock back when it
  // goes. Escape is not a gesture a browser will lock the pointer on, so after an Escape
  // close the lock is taken again by the next click on the scene.
  overlayLock(open, byEscape) {
    const input = this.input;
    if (open) input.releaseLock();
    else if (this.scene.cam.mode === 'shoulder' && !this.paused && !this.hud.mapOpen && !this.hud.invOpen && !this.raid?.choice && !this.raid?.over) {
      if (byEscape) input.lockWanted = true; else input.requestLock();
    }
  },
  toggleMap(byEscape = false) {
    if (!this.raid || !this.hud.layout?.map) return;
    if (this.raid.choice) return;
    closeStall(this.raid, 'paused');
    if (this.hud.invOpen) this.hud.toggleInv();
    this.hud.toggleMap();
    this.overlayLock(this.hud.mapOpen, byEscape);
  },
  toggleBag(byEscape = false, stripRow = null) {
    if (!this.raid || !this.hud.layout?.bag) return;
    if (this.raid.choice) return;
    closeStall(this.raid, 'paused');
    if (this.hud.mapOpen) this.hud.toggleMap();
    this.hud.toggleInv(stripRow);
    this.overlayLock(this.hud.invOpen, byEscape);
  },
  // Into the shoulder view, keep the opening the operator meant to shoot through (doc 33): the
  // pitch that lays the crosshair on the current aim, at the height it holds.
  aimPitch() {
    const p = this.raid.player, s = this.input.sim, d = Math.hypot(s.aimX - p.x, s.aimZ - p.z), py = p.fy || 0;
    if (!Number.isFinite(s.aimY) || !(d > 1.5)) return 0.16;
    let a = 0.16;
    for (let k = 0; k < 4; k++) a = Math.atan2(py + 2.45 + Math.sin(a) * 6.8 - s.aimY, Math.cos(a) * 6.8 + d);
    return -clampElevation(-a);
  },
  toggleCamera() {
    if (this.raid.driving) return;
    const c = this.scene.cam, p = this.raid.player;
    if (c.mode === 'top') {
      c.mode = 'shoulder';
      c.yaw = Math.atan2(Math.cos(p.face), -Math.sin(p.face));
      c.pitch = this.aimPitch();
      this.overlayLock(false, false);
    } else { c.mode = 'top'; this.input.releaseLock(); }
    if (this.raid.script && this.raid.script.note) this.raid.script.note('camera');
  },

  menuBack() {
    const input = this.input, settings = !$('pause').classList.contains('hidden');
    if (input.take('Escape')) switch (escapeAction({ state: this.state, settings, panel: this.hubPanel, view: this.hubView, liftTab: this.liftTab })) {
      case 'closeSettings': this.closeSettings(); break;
      case 'liftBack': this.liftStepBack(); break;
      case 'barracksTree': $('screen').querySelector('.barracks [data-act="back"]')?.click(); break;
      case 'closeStation': closeStation(this); break;
      case 'openSettings': this.openSettings(); break;
      default: break;   // the drone lift must be answered
    }
  },
  // A frame in the Command Hub: walk, look, talk. Nothing is fired and nothing is timed; a
  // station panel or the settings sheet holds the hall still while it is open.
  tickHub(dt, aspect) {
    const raid = this.raid, scene = this.scene, input = this.input, r = this.renderer;
    const settings = !$('pause').classList.contains('hidden');
    const frozen = !!this.hubPanel || settings;
    if (!frozen && input.take('KeyV')) this.toggleCamera();
    if (frozen) input.touch.reset();
    input.touch.blocked = frozen;
    this.hud.root.classList.toggle('controlsBlocked', frozen);
    const sim = input.build(scene, raid, dt);
    sim.m1 = sim.m2 = sim.ult = sim.scan = sim.quick1 = false;
    if (input.take('ShiftLeft') || input.take('ShiftRight')) sim.dodge = true;
    if (!frozen) {
      this.acc = Math.min(this.acc + dt, 0.25);
      while (this.acc >= STEP) { stepRaid(raid, STEP, sim); input.consumedStep(); sim.dodge = false; this.acc -= STEP; }
    }
    const ev = raid.events;
    let go = null;
    if (ev.length) {
      scene.handleEvents(ev);
      this.hud.handleEvents(ev);
      for (const e of ev) {
        if (e.t === 'sfx') this.audio.play(e.name, 0);
        else if (e.t === 'station' || e.t === 'deploy') go = e;
      }
      ev.length = 0;
    }
    if (frozen) scene.cam.shake=0;
    settleCoveredFeedback(frozen, scene, this.hud);
    r.render(scene.build(raid, sim, frozen ? 0 : dt, aspect));
    this.hud.update(raid, scene, frozen ? 0 : dt, input);
    this.audio.setAmbient(0, scene.frame.shelter, scene.frame.indoors);
    if (go && go.t === 'station') { scene.cam.mode = 'top'; input.releaseLock(); this.audio.play('item'); showStation(this, go.id); }
    // The lift opens preparation; any tab can start the selected deployment.
    else if (go) { scene.cam.mode = 'top'; input.releaseLock(); this.audio.play('item'); this.liftTab ||= 'route'; showStation(this, 'elevator'); }
  },
  // Back on the Deployment Lift unwinds one step (mode-shell; GAP m2): SUMMARY to MISSIONS to
  // LOADOUT to ROUTE; Escape on ROUTE leaves the lift.
  liftStepBack() {
    const ids = Object.keys(LIFT_TABS), i = ids.indexOf(this.liftTab);
    this.liftTab = ids[Math.max(0, i - 1)];
    showStation(this, 'elevator');
    document.querySelector('#screen .liftNav .primary, #screen .shortLift .liftStep[aria-selected="true"]')?.focus({ preventScroll: true });
  },

  // A quote can open above an item card, and a card can open above range setup.
  openDialog() {
    const outer = document.querySelector('dialog[open]');
    return outer?.querySelector('dialog.sheetCard[open]') || outer;
  },
  // The sheet or panel that owns input now, top first; null while playing or walking the hall.
  topSurface() {
    const open = (id) => { const el = $(id); return el && !el.classList.contains('hidden') ? el : null; };
    return this.openDialog() || open('pause') || open('choice') || open('mapModal') || open('invModal')
      || $('screen').firstElementChild;
  },
  // A standard pad (ui/pad.js): Start pauses, B backs out one layer, and on any sheet the d-pad
  // or left stick moves the focus and A activates it. In play its buttons stand for keys.
  padInput(f) {
    const input = this.input;
    if (!f) { input.setPadKeys(null); return; }
    // The prologue's end card: any fresh pad press leaves it; the held button waits for release.
    if (this.endCard) { input.blockPad(f); if (f.edges.size) this.endCard.press(); return; }
    if (f.edges.size || f.nav || f.stickStarted) document.documentElement.classList.add('padNav');
    const playing = isPlayState(this.state);
    const dialog = this.openDialog();
    // A native dialog owns Start, too. Do not resume the raid or open another sheet behind it.
    if (dialog && f.edges.has(PAD.START)) { input.blockPad(f); return; }
    if (f.edges.has(PAD.START)) {
      if (playing && this.raid && !this.raid.over) this.setPaused(!this.paused);
      else if (this.state === 'hub' || this.state === 'title') {
        if (!$('pause').classList.contains('hidden')) this.closeSettings();
        else if (this.state === 'title' || !this.hubPanel) this.openSettings();
      }
      input.blockPad(f); return;  // No A/B or direction from this frame can act on the next owner.
    }
    const surface = this.topSurface();
    if (!surface) { input.setPadKeys(f, this.raid?.stall ? PAD_STALL : padMapFor(this.hud.layout, PAD_PLAY)); return; }
    input.blockPad(f);
    if (f.edges.has(PAD.B)) {
      if (dialog) dialog.close();
      else if (closeLayoutDetail(surface)) return;
      else if (this.settingsOnly) this.closeSettings();
      else if (playing || this.state === 'hub') input.pressed.add('Escape');
      return;
    }
    if (f.edges.has(PAD.RB) || f.edges.has(PAD.LB)) stepSurface(surface, f.edges.has(PAD.RB) ? 1 : -1);
    else if (f.nav) padNavigate(surface, f.nav);
    if (f.edges.has(PAD.A)) padActivate(surface);
  },
  frame(now) {
    this.tick(now);
    requestAnimationFrame((t) => this.frame(t));
  },
  // One frame of work. Split from the rAF loop so tools can drive time directly.
  tick(now) {
    const dt = Math.max(0, Math.min(0.1, (now - this.last) / 1000));
    this.last = now;
    this.fps += (1 / Math.max(dt, 1e-4) - this.fps) * 0.05;
    const r = this.renderer, scene = this.scene, input = this.input;
    if (this.orientation?.visible) {
      input.blockPad(input.pollPad(dt)); input.endFrame();
      return; // The plate owns input and the clock, including cutscene time.
    }
    this.padInput(input.pollPad(dt));
    const aspect = r.canvas.clientWidth / Math.max(1, r.canvas.clientHeight);
    // A camera belongs to the raid it started on: leaving play or that raid drops it (H4).
    if (this.cutscene?.active && (!isPlayState(this.state) || this.cutscene.raid !== this.raid)) {
      this.cutscene.stop();
      this.cutsceneView.update(this.cutscene.view(), this.hud.root, null);   // the HUD back, no lock glyphs
    }
    if (!isPlayState(this.state)) this.liveScores.clear(scene,this.audio);
    if (!isPlayState(this.state)) this.prologueSound.frame(null);   // off play: the prologue's beds go quiet

    if (this.state === 'title' || this.state === 'hub') this.menuBack();
    if (this.state === 'hub' && this.raid) this.tickHub(dt, aspect);
    else if (isPlayState(this.state)) {
      const raid = this.raid;
      // UI keys. Escape takes away the layer on top: the pause sheet, the Margin Clerk's
      // counter, the full map or the bag; with none of them open it pauses (ui/escape.js).
      if (input.take('Escape') && (this.paused || !this.hud.cancelAccessoryAction())) switch (escapeAction({ state: this.state, paused: this.paused, stall: !!raid.stall, map: this.hud.mapOpen, bag: this.hud.invOpen, selected: !!this.hud.bag.sel })) {
        case 'resume': this.setPaused(false); break;
        case 'closeStall': closeStall(raid, 'closed'); break;
        case 'closeMap': this.toggleMap(true); break;
        case 'cancelBag': this.hud.bag.cancel(); break;
        case 'closeBag': this.toggleBag(true); break;
        default: this.setPaused(true); break;
      }
      // P toggles the pause sheet as Start does (mode-shell; GAP m4).
      if (input.take('KeyP') && !raid.over) this.setPaused(!this.paused);
      if (raid.stall && !this.paused) this.hud.stallKeys(input);
      // Level-up and cache choices: a number key only moves to a card; Enter, a click or a tap
      // takes it (ui/choice-input.js). Digit1 is also the medkit, so it can never take card 1.
      const choosing = !!raid.choice;
      if (choosing && !this.paused) for (let k = 0; k < raid.choice.ids.length; k++) if (input.take(`Digit${k + 1}`)) { this.hud.focusChoice(k); break; }
      // While a cutscene holds the camera the view, map, bag and route keys wait (H4).
      if (!this.paused && !raid.over && !this.cutscene.active) {
        if (input.take('KeyV')) this.toggleCamera();
        // Left Alt (hold) is the temporary Aim view: start it looking where the operator faces.
        if (input.take('AltLeft') && !raid.driving && scene.cam.mode === 'top') { const f = raid.player.face; scene.cam.yaw = Math.atan2(Math.cos(f), -Math.sin(f)); scene.cam.pitch = this.aimPitch(); }
        if (input.take('KeyM')) this.toggleMap();
        if (!choosing && !this.hud.mapOpen && input.take('Tab')) this.toggleBag(false, this.hud.inspect.stripRow);
        if (raid.driving && !choosing && !this.hud.mapOpen && !this.hud.invOpen && input.take('KeyR')) toggleAutodrive(raid);
        if (this.hud.invOpen && input.take('KeyR')) this.hud.bag.action('rotate');
        // Route guidance: G follows the next known activity, X puts the route away.
        if (input.take('KeyG')) cycleRoute(raid, this.hud.mapOpen ? this.hud.routeList : undefined);
        if (input.take('KeyX') && raid.route && raid.route.target) setRoute(raid, null);
        // A mode's own keys (hud-modes.js actions): the range's F repeats the same setup.
        // Run after this frame, so the frame finishes on the raid it started with.
        if (!choosing && !this.hud.mapOpen && !this.hud.invOpen) for (const [code, act] of Object.entries(this.hud.layout?.actions || {})) if (input.take(code)) this.modeActs.push(act);
      }
      const blocked = this.paused || this.hud.mapOpen || this.hud.invOpen || raid.choice || raid.over;
      if (blocked) input.touch.reset();
      input.touch.blocked = !!blocked;
      this.hud.root.classList.toggle('controlsBlocked', !!blocked);
      const sim = input.build(scene, raid, dt);
      const frozen = this.paused || this.hud.mapOpen || this.hud.invOpen;
      // A Shift press is kept until the next simulation step, so a brief roll is not lost in a hold.
      if (input.take('ShiftLeft') || input.take('ShiftRight')) {
        // The hold may expire before the queued press reaches a step.
        this.dodgeFromHold = this.hitStop.holding;
        this.hitStop.pressDodge();
      }
      if (!frozen) {
        // Hit-stop scales time entering the fixed-step accumulator; input and drawing carry on.
        this.acc = Math.min(this.acc + this.hitStop.advance(dt), 0.25);
        while (this.acc >= STEP) {
          if (this.hitStop.takeDodge()) {
            sim.dodge = true;
            sim.dodgePressed = !this.dodgeFromHold;
          }
          stepRaid(raid, STEP, sim);
          sim.dodgePressed = undefined;
          input.consumedStep();
          this.acc -= STEP;
        }
      }
      if (raid.over) this.hitStop.reset();
      if (raid.mode === 'raid' && r.world !== raid.world) {
        this.useWorld(raid.world);
        this.minimap = new Minimap(raid.world);
        this.hud.setRaid(raid, this.minimap);
        scene.px = raid.player.x; scene.pz = raid.player.z;
        this.liveScores.transport.clear();
        scene.clearDistrictEffects();
      }
      const ev = raid.events;
      if (ev.length) {
        fileEncounters(raid, ev, this.profile, () => this.save());
        scene.handleEvents(ev,this.liveScores.claimed);
        this.hud.handleEvents(ev);
        this.hitStop.fromEvents(ev);
        if (ev.some(e => e.t === 'districtBriefed')) { this.profile.tutorial.districtBriefed = true; this.save(); }
        // A mainline lesson that paid is recorded at once, once (mainline-track.js).
        for (const e of ev) if (e.t === 'mainlineTaught' && advanceMainline(this.profile, e.beat)) this.save();
        // Recognising a lesson thickens the next one; a field note is read once per profile.
        for (const e of ev) if ((e.t === 'mainlineRecognized' && noteRecognized(this.profile, e.beat)) || (e.t === 'eventMet' && noteMet(this.profile, e.kind))) this.save();
        const p = raid.player;
        for (const e of ev) if (e.t === 'itemFire') this.audio.playProc(e, Math.hypot(e.x-p.x,e.z-p.z));
        for (const e of ev) if (e.t === 'sfx') {
          const d=e.x === undefined ? 0 : Math.hypot(e.x-p.x,e.z-p.z), cue=threatSound(e,p,scene.cam);
          if (!this.liveScores.claimed.has(e)) this.audio.play(e.name,d,cue?.pan);
          if (cue && d < 110 && this.settings.threatCaptions) this.hud.threatCaption(cue);
        }
        this.prologueSound.events(raid, ev, scene.time);   // the prologue's cue table (PR-F6); other worlds pass through
        ev.length = 0;
      }
      // A cutscene runs on the frame's clock and stands still while paused or covered; Esc pauses
      // it and never skips (render/cutscene.js, DESIGN 2.2 and 2.6). Control comes back in the
      // shoulder view, whose pointer lock the next click takes.
      if (this.cutscene.update(dt, { frozen, skip: skipHeld(input) || this.cutsceneView.pressed }) === 'control') {
        this.overlayLock(false, true);
        if (scene.cam.mode === 'shoulder') input.lockWanted = true;
      }
      // Cover clears the live score and its camera offset before the next draw.
      settleCoveredFeedback(frozen || !!raid.choice, scene, this.hud);
      if (this.cutscene.active || frozen) {
        if (frozen) scene.cam.shake=0;
        this.liveScores.clear(scene,this.audio);
        r.render(scene.build(raid, sim, frozen ? 0 : dt, aspect));
      } else this.liveScores.draw(scene,r,raid,sim,dt,aspect,this.audio);
      this.hud.update(raid, scene, frozen ? 0 : dt, input);
      this.cutsceneView.update(this.cutscene.view(), this.hud.root, raid);
      this.meterView.draw();
      if (!frozen) this.audio.stormFrame(raid, scene.frame.storm, scene.frame.shelter);
      this.audio.setAmbient(ambientLevel(raid.world, raid.nl), scene.frame.shelter, scene.frame.indoors);
      this.prologueSound.frame(raid, this.cutscene, scene);   // its beds, P-C1's times and silence, the static
      // A mode action may have started a fresh session; the old raid's end is then moot.
      for (const act of this.modeActs.splice(0)) this[act]();
      if (this.raid !== raid) this.overT = 0;
      else if (raid.over && this.state === 'range') {
        this.refreshRange(K.rangeRespawned, false);
      } else if (raid.over) {
        this.overT += dt;
        if (this.overT > 2.2) this.endRaid();
      }
    } else if (this.idle) {
      if (this.state === 'title' && input.take('Escape')) switch (escapeAction({ state: 'title', settings: this.settingsOnly })) {
        case 'closeSettings': this.closeSettings(); break;
      }
      // Menu backdrop.
      const c = scene.cam;
      c.yaw += dt * 0.045;
      const idle = this.idle;
      idle.nl = 0.55 + 0.25 * Math.sin(now / 40000);
      r.render(scene.build(idle, { aimX: idle.player.x, aimZ: idle.player.z - 10, aimHeld: false }, dt, aspect));
    }
    // Frame counter: refreshed twice a second so it is readable.
    this.fpsT = (this.fpsT || 0) + dt;
    if (this.settings && this.settings.fps && this.fpsT > 0.5) {
      this.fpsT = 0;
      $('fps').dataset.fieldRate = `${this.fps.toFixed(0)} FPS`;
      $('fps').textContent = t('{fps} FPS · {ms} ms · {instances} instances · {width}x{height}', {
        fps: this.fps.toFixed(0), ms: (1000 / Math.max(1, this.fps)).toFixed(1), instances: r.stats.inst, width: r.width, height: r.height,
      });
    }
    if (this.debugEl) this.debugEl.textContent = t('{fps} fps · {draws} draws · {instances} instances · {sprites} sprites', { fps: this.fps.toFixed(0), draws: r.stats.draws, instances: r.stats.inst, sprites: r.stats.sprites });
    input.endFrame();
  },
};

async function start(progress) {
  initLanguage();
  const canvas = $('gpu');
  try {
    game.renderer = await Renderer.create(canvas, progress);
  } catch (e) {
    const help = {
      insecure: 'Open the demo over trusted HTTPS. For local Wi-Fi, run npm run dev:lan on the host and open its HTTPS address on the phone. Plain HTTP on a LAN address cannot enable WebGPU.',
      unsupported: 'Open the HTTPS page directly in an updated browser. This browser or embedded viewer does not provide the WebGPU API.',
      adapter: 'The browser could not supply a core or compatibility adapter. Check for OS and browser updates, or try a device with WebGPU support.',
      device: 'The browser found a GPU but could not start it. Reload the page or try another WebGPU device.',
    }[e.code] || 'The WebGPU renderer could not start on this device.';
    fatal(`${t('This demo needs WebGPU.')}\n\n${t(e.message)}\n\n${t(help)}`);
    return;
  }
  game.renderer.device.addEventListener('uncapturederror', (e) => console.error('WebGPU error:', e.error.message));
  if (params.has('timeline')) {
    const world=generateWorld(CITY_SEED,{annex:true});
    game.state = 'timeline';
    openTimeline(game.renderer,new Scene(game.renderer),new Raid({world,mode:'range',classId:'rifleman'}),audio);
    return;
  }
  const worldReady = progress.stage('Preparing districts', 3);
  // Let the new stage paint before world generation occupies the main thread.
  await new Promise(resolve => requestAnimationFrame(() => setTimeout(resolve, 0)));
  game.scene = new Scene(game.renderer);
  game.cutscene = new Cutscene(game.scene); game.cutsceneView = new CutsceneView();
  game.hud = new Hud();
  game.input = new Input(canvas, () => game.topSurface());
  // A reward releases shoulder aim immediately; only the next scene click may reacquire it.
  game.hud.onChoicePointer = open => game.overlayLock(open, true);
  installLayoutKeys(document, () => game.topSurface(), () => game.hud);
  game.input.onInterrupt = game.input.onLockLost = () => game.setPaused(true);

  // Only yield between worlds if generation used a frame's worth of time.
  // Cached/fast loads can skip intermediate counts without an artificial pause.
  let sliceStart = performance.now();
  const yieldToUI = () => new Promise(resolve => setTimeout(resolve, 0));
  // ?heighttest lays a yard of terraces, stairs, drops and a pit beside the Shelter (doc 64 Package 8).
  game.city = generateWorld(CITY_SEED, { heightTest: params.has('heighttest') });
  worldReady();
  if (performance.now() - sliceStart >= 16) { await yieldToUI(); sliceStart = performance.now(); }
  game.annex = generateWorld(CITY_SEED, { annex: true });
  worldReady();
  if (performance.now() - sliceStart >= 16) await yieldToUI();
  game.hubWorld = generateWorld(CITY_SEED, { hub: true });
  worldReady();
  progress.stage('Preparing session');
  game.idle = new Raid({ world: game.city, seed: 1, mode: 'idle' });
  game.idle.player.hidden = true;
  // The menu backdrop looks down an avenue in the middle of the district.
  const mid = { x: game.city.net.xs[Math.floor(game.city.net.xs.length / 2)], z: game.city.size * 0.52 };
  game.idle.player.x = mid.x; game.idle.player.z = mid.z;
  game.scene.px = mid.x; game.scene.pz = mid.z;

  game.profile = loadProfile(localStorage) || newProfile();
  // A Margin Clerk draw whose raid never reported (the tab closed) is settled now, once.
  if (settleAbandoned(game.profile).length) game.save();

  // The range's own controls: on the pause sheet, and on the range bar in play (hud-modes.js).
  $('rangeAgain').onclick = () => { game.setPaused(false); game.refreshRange(); };
  $('rangeConfig').onclick = () => game.configureRange();
  $('rangeBar').onclick = (e) => {
    const b = e.target.closest('button[data-range]');
    if (!b || game.state !== 'range') return;
    b.blur();   // a focused button would swallow the next gameplay key
    if (b.dataset.range === 'again') game.refreshRange();
    else { game.setPaused(true); game.configureRange(); }
  };
  $('hudBag').onclick = () => {
    if (game.hud.fieldBagAvailable && !game.paused && !game.cutscene.active && !game.raid.over && !game.topSurface()) game.toggleBag();
  };
  $('touchMenu').onclick = () => game.state === 'hub' ? game.openSettings() : game.setPaused(true);
  $('touchView').onclick = () => { game.setPaused(false); game.toggleCamera(); };
  $('touchMap').onclick = () => { game.setPaused(false); game.toggleMap(); };
  $('touchInv').onclick = () => { game.setPaused(false); game.toggleBag(); };
  $('openMap').onclick = () => game.toggleMap();
  $('closeMap').onclick = () => game.toggleMap();
  // A click on blank chrome or a redraw can leave focus on body. The active sheet
  // still owns the next Tab, even when the key did not originate in its subtree.
  document.addEventListener('keydown', event => {
    if (event.code !== 'Tab') return;
    const sheet = game.topSurface();
    if (sheet?.classList.contains('modal')) containModalTab(event, sheet);
  });
  $('closeInv').onclick = () => game.hud.bag.cancelBinding() || (game.hud.bag.sel ? game.hud.bag.cancel() : game.toggleBag());
  $('resumeBtn').onclick = () => { if (game.settingsOnly) game.closeSettings(); else game.setPaused(false); };
  game.meterView = new MeterView(document);
  game.loadSettings();
  game.abandonAsk = askOnce($('abandonBtn'), {
    label: () => t(game.quitLabel()),
    armed: () => t('Press again to confirm: {action}', { action: message(game.quitLabel()) }),
    fire: () => game.quit(),
  });
  // A held Enter or Space never activates a control that took the focus under it (mode-shell:
  // a screen waits for a fresh press), on the debrief, the drone lift, the cards or any sheet.
  addEventListener('keydown', (e) => {
    if (e.repeat && (e.key === 'Enter' || e.key === ' ') && e.target?.closest?.('button, summary, [role="button"]')) e.preventDefault();
  }, true);
  // The pad focus ring is shown until the pointer is used again.
  addEventListener('pointerdown', () => document.documentElement.classList.remove('padNav'), true);
  $('volume').oninput = (e) => { game.settings.volume = Number(e.target.value) / 100; game.applySettings(); };
  addEventListener('resize', () => game.renderer.resize());
  if (params.has('debug')) {
    game.debugEl = document.createElement('div');
    game.debugEl.id = 'frameDiagnostics';
    document.body.append(game.debugEl);
  }
  window.__game = game; // handy for debugging from the console

  if (params.has('raid')) game.startRaid();
  else if (params.has('tutorial')) game.startTutorial();
  // ?prologue plays from the saved checkpoint; ?prologue=<stage> jumps to a stage and saves nothing.
  else if (params.has('prologue')) { const s = params.get('prologue'); game.startPrologue(s ? { stage: /^\d+$/.test(s) ? Number(s) : s, replay: true } : {}); }
  else if (params.has('hub')) game.openHub();
  else game.toTitle();
  game.last = performance.now();
  requestAnimationFrame((t) => game.frame(t));
}

export async function boot() {
  const progress = bootProgress(document, t);
  try { await start(progress); }
  catch (e) { fatal(`${t('Failed to start.')}\n\n${e.stack || e.message}`); }
  finally { progress.finish(); }
  // The title drew while the loader still hid the page, where nothing can take focus; focus it now.
  if (game.state === 'title' && !document.activeElement?.closest?.('#screen')) focusTitleAction();
  game.orientation = installOrientation(game);
}
