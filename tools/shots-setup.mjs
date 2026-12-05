// Runs in the page once the raid is up: freeze the clock, hide the page chrome, set the camera.
export const setup = (job) => `(() => {
  const g = window.__game, raid = g.raid, s = g.scene, job = ${JSON.stringify(job)};
  if (job.preset) { Object.assign(g.settings, g.PRESETS[job.preset], { preset: job.preset }); g.applySettings(); }
  raid.clockScale = 0;
  if (job.nl != null) {
    // The simulation ends the raid at >= 1800 even with clockScale zero. For held
    // endpoint stills use the previous representable double (the same GPU float).
    raid.raidTime = job.holdOpen && job.nl === 1 ? 1800 - 2 ** -42 : job.nl * 1800;
    raid.nl = raid.raidTime / 1800;
  }
  // Preserve the entire canvas path. Hide sibling subtrees even inside a future wrapper.
  const gpu = document.getElementById('gpu');
  if (!gpu) throw new Error('Capture canvas #gpu is missing');
  for (let el = gpu; el; el = el.parentElement) {
    el.style.visibility = 'visible';
    if (el === document.body || !el.parentElement) continue;
    for (const sibling of el.parentElement.children) if (sibling !== el) sibling.style.visibility = 'hidden';
  }
  Object.assign(s.opts, { dof: false }, job.opts || {});
  const c = s.cam, v = job.view || 'top';
  c.free = null; c.shake = 0;
  if (v.shoulder) { c.mode = 'shoulder'; c.blend = 1; c.yaw = v.shoulder.yaw || 0; c.pitch = v.shoulder.pitch ?? 0.05; }
  else if (v.free) c.free = v.free;
  else { c.mode = 'top'; c.blend = 0; }
  return { nl: raid.nl, raidTime: raid.raidTime, x: raid.player.x, z: raid.player.z, preset: raid.world.preset };
})()`;
