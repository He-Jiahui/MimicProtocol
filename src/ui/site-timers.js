// A read-only view of the clocks the raid actually advances. In particular, hold time
// comes from progress (it pauses outside the ring), never from wall time or horde pressure.
import { COMM_COLOR } from '../sim/comms.js';
import { EVENT } from '../sim/events.js';
import { JOB, exitInfo } from '../sim/jobs.js';

export function countdown(label, left, total, deadline = false) {
  const fraction = Math.max(0, Math.min(1, left / total));
  return { label, seconds: Math.ceil(Math.max(0, left)), fraction, color: deadline ? '#ffb363' : '#a2f6fc' };
}

// Progress can pause or reverse when the operator leaves. It is useful at the
// interaction or on its route, but must not compete with independent deadlines.
const work = (label, left, total) => ({ ...countdown(label, left, total), localWork: true });

export function siteTimers(raid, kind, id) {
  const clocks = [];
  let interaction;
  if (kind === 'comm') {
    const m = raid.comms?.active;
    if (m && m.id === id) clocks.push({ ...countdown('Burst', m.left, m.duration), color: COMM_COLOR });
  } else if (kind === 'event') {
    const e = interaction = raid.evts.list[id];
    if (e.state === 'falling') {
      const drop = e.kind === 'drop', total = drop ? EVENT.DROP_FALL : EVENT.DEBRIS_FALL;
      clocks.push(countdown(drop ? 'Landing' : 'Impact', total - e.t, total, !drop));
    } else if (e.state === 'landed') {
      const total = e.kind === 'drop' ? EVENT.DROP_HOLD : EVENT.DEBRIS_HOLD;
      clocks.push(work('Hold', (1 - e.progress) * total, total));
      if (e.kind === 'drop') clocks.push(countdown('Recall', EVENT.DROP_LIFE - e.life, EVENT.DROP_LIFE, true));
    } else if (e.kind === 'siren' && e.state === 'active') {
      if (e.wave < EVENT.SIREN_WAVES.length) clocks.push(countdown('Wave within', e.nextT, EVENT.SIREN_GAP));
      if (e.away > 0) clocks.push(countdown('Return', EVENT.SIREN_AWAY - e.away, EVENT.SIREN_AWAY, true));
    }
  } else if (kind === 'job' || kind === 'jobshelter') {
    const j = raid.jobs.list[id];
    if (kind === 'job') interaction = j;
    if (j.kind === 'van' && j.ready && !j.gone) clocks.push(countdown('Board', j.waitT, j.boardWindow, true));
    else if (j.state === 'active') {
      if (j.kind === 'escort') clocks.push(countdown('Escort', JOB.ESCORT_TIME - j.t, JOB.ESCORT_TIME, true));
      if (j.kind === 'relay') clocks.push(work('Hold', (1 - j.meter) * JOB.RELAY_HOLD, JOB.RELAY_HOLD));
      if (j.kind === 'van' && j.t <= JOB.VAN_FAST) clocks.push(countdown('Fast clear', JOB.VAN_FAST - j.t, JOB.VAN_FAST, true));
    }
  } else if (kind === 'extract') {
    const ex = exitInfo(raid, raid.world.pois[id]);
    if (ex.timer) clocks.push(countdown(ex.timer.label, ex.timer.left, ex.timer.total, ex.open));
    interaction = raid.interactKey === 'flare' && raid.world.pois[id].idx === 3 ? raid.jobs : raid.poi[id];
  } else if (kind === 'order') interaction = raid.ops.marks.find((m) => m.id === id);
  else if (kind === 'cell' || kind === 'container') interaction = raid.cont[id];
  else if (kind === 'jobradio') interaction = raid.cont[raid.jobs.list[id].radio];
  else if (kind === 'door') interaction = raid.doors[id];
  else if (['terminal', 'boss', 'cache', 'shrine', 'broker'].includes(kind)) interaction = raid.poi[id];

  // A wait started with one press of E (interact.js); it counts back up while the operator is out of reach.
  const total = raid.interactNeed || raid.prompt?.need;
  if (interaction && interaction === raid.interactRef && raid.interactT > 0 && total > 0) {
    clocks.unshift(work('Wait', total - raid.interactT, total));
  }
  return clocks;
}
