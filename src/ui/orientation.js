// MC1: the viewport decides whether the gate is needed. A browser promise cannot dismiss it.
export function gateState({ coarse, portrait, state, platform }) {
  const visible = coarse && portrait && state !== 'boot' && state !== 'fatal';
  return { visible, pause: visible && (state === 'raid' || state === 'range'),
    retry: visible && platform === 'android', iphoneHint: visible && platform === 'iphone' };
}

export function orientationController({ read, doc, orientation, setPaused }) {
  let tried = false;
  function canFullscreen() {
    const { coarse, platform } = read();
    // No iPad switch until it is checked on hardware. iPhone uses the gate alone.
    return coarse && platform !== 'iphone' && platform !== 'ipad' && doc.fullscreenEnabled !== false &&
      typeof doc.documentElement.requestFullscreen === 'function';
  }
  async function enterFullscreen() {
    if (!canFullscreen()) return;
    tried = true;
    try {
      if (!doc.fullscreenElement) await doc.documentElement.requestFullscreen();
      await orientation?.lock?.('landscape');
    } catch { /* Refusal is normal: rotation and the portrait gate still work. */ }
  }
  return {
    sync() {
      const state = read(), gate = gateState(state);
      if (gate.pause && !state.paused) setPaused(true);
      return gate;
    },
    canFullscreen, enterFullscreen,
    onTap(e) {
      if (tried || !e.isTrusted || !e.detail) return;
      const touch = e.pointerType ? e.pointerType === 'touch' : e.sourceCapabilities?.firesTouchEvents;
      if (!touch || doc.defaultView?.navigator.userActivation?.isActive === false) return;
      const { state } = read();
      if (state === 'boot' || state === 'fatal' || e.target.closest?.('#orientationRetry, #fullscreenOption')) return;
      // Request on the tap stack, before title navigation or a modal can consume activation.
      return enterFullscreen();
    },
    async exitFullscreen() {
      tried = true;
      if (doc.fullscreenElement) try { await doc.exitFullscreen(); } catch { /* Reflect the actual browser state. */ }
    },
  };
}

export function installOrientation(game) {
  const doc = document, root = doc.documentElement, el = id => doc.getElementById(id);
  const plate = el('orientationGate'), retry = el('orientationRetry'), hint = el('orientationHint');
  const toggle = el('fullscreenSwitch'), portrait = matchMedia('(orientation: portrait)'), coarse = matchMedia('(pointer: coarse)');
  const ua = navigator.userAgent;
  const platform = /iPhone|iPod/.test(ua) ? 'iphone' : /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1) ? 'ipad'
    : /Android/i.test(ua) ? 'android' : 'other';
  const controller = orientationController({ doc, orientation: screen.orientation, setPaused: on => game.setPaused(on),
    read: () => ({ coarse: coarse.matches || root.classList.contains('touchUI'), portrait: portrait.matches, platform,
      state: !el('fatal').classList.contains('hidden') ? 'fatal' : game.state, paused: game.paused }) });
  function sync() {
    const gate = controller.sync();
    hint.hidden = !gate.iphoneHint;
    if (gate.iphoneHint) plate.setAttribute('aria-describedby', hint.id);
    else plate.removeAttribute('aria-describedby');
    retry.hidden = !gate.retry || !controller.canFullscreen();
    toggle.parentElement.hidden = !controller.canFullscreen();
    toggle.checked = !!doc.fullscreenElement;
    if (gate.visible && !plate.open) {
      const input = game.input;
      if (input) { input.keys.clear(); input.touch.reset(); input.endFrame(); input.usePending = false; }
      plate.showModal();
    } else if (!gate.visible && plate.open) plate.close();
  }
  plate.addEventListener('cancel', e => e.preventDefault());
  retry.onclick = () => controller.enterFullscreen();
  toggle.onchange = async () => { await (toggle.checked ? controller.enterFullscreen() : controller.exitFullscreen()); sync(); };
  // End cards listen on document in capture; the gate owns these presses and their releases.
  // Leave browser defaults intact so a tap or keyboard activation can still click Retry.
  for (const name of ['pointerdown', 'pointerup', 'keydown', 'keyup']) window.addEventListener(name, e => {
    if (plate.open) e.stopImmediatePropagation();
  }, true);
  doc.addEventListener('click', controller.onTap, true);
  window.addEventListener('resize', sync);
  screen.orientation?.addEventListener('change', sync);
  portrait.addEventListener('change', sync);
  coarse.addEventListener('change', sync);
  doc.addEventListener('fullscreenchange', sync);
  // On a hybrid device the game's first touch can enable touchUI even with a fine primary pointer.
  let touch = root.classList.contains('touchUI');
  new MutationObserver(() => {
    const next = root.classList.contains('touchUI');
    if (next !== touch) { touch = next; sync(); }
  }).observe(root, { attributes: true, attributeFilter: ['class'] });
  sync();
  return { sync, get visible() { return plate.open; } };
}
