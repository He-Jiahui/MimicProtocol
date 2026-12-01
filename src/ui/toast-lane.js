// The toast lane (comms-delivery: urgent information takes precedence; hud-layout: critical
// status stays legible). Warnings, such as an incoming wave, sit above pickups, last longer, are
// never pushed off by pickups, and age only while they are actually on screen (a phone shows
// one or two toasts, and a banner or a Relay line can cover the lane). Ordinary toasts keep
// the old 4.2 s life.
export const TOAST_CAP = 7, URGENT_CAP = 3, TOAST_SECONDS = 4.2, URGENT_SECONDS = 8;

// lane: newest first, every urgent toast ahead of every ordinary one. Returns what was pushed off.
export function laneAdd(lane, toast) {
  toast.ttl ??= toast.urgent ? URGENT_SECONDS : TOAST_SECONDS;
  const urgent = lane.filter((x) => x.urgent), plain = lane.filter((x) => !x.urgent);
  (toast.urgent ? urgent : plain).unshift(toast);
  const gone = [...urgent.splice(URGENT_CAP), ...plain.splice(Math.max(0, TOAST_CAP - urgent.length))];
  lane.length = 0;
  lane.push(...urgent, ...plain);
  return gone;
}

// Age the lane by dt seconds. shown(toast) says whether an urgent toast can be seen now.
export function laneAge(lane, dt, shown = () => true) {
  const gone = [];
  for (let i = lane.length - 1; i >= 0; i--) {
    const x = lane[i];
    if (!x.urgent || shown(x)) x.ttl -= dt;
    if (x.ttl <= 0) gone.push(...lane.splice(i, 1));
  }
  return gone;
}

// Which raid toasts are urgent: wave warnings and the sim's own warnings.
export const urgentToast = (e) => e.t === 'wave' || (e.t === 'toast' && (e.urgent || e.icon === 'warning'));
