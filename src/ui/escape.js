// What Escape does, most specific first. One order for the hall and for a raid, so the key
// always takes away the layer on top and nothing under it.
//
// In the Command Hub: the settings sheet, then a station panel (the Barracks tree steps back
// to the Barracks first, and the Deployment Lift steps back one step before it is left); the
// drone-recovery lift is never dismissed, it must be answered.
// In a raid or the training annex: the pause sheet, then the Margin Clerk's counter, then the
// full map, then the bag; with nothing open, Escape pauses.
export function escapeAction(s) {
  if (s.state === 'title') return s.settings ? 'closeSettings' : 'none';
  if (s.state === 'hub') {
    if (s.settings) return 'closeSettings';
    if (s.panel === 'lift') return 'none';
    if (s.panel === 'elevator' && s.liftTab && s.liftTab !== 'route' && s.view !== 'barracks') return 'liftBack';
    if (s.panel) return s.view === 'barracks' ? 'barracksTree' : 'closeStation';
    return 'openSettings';
  }
  if (s.paused) return 'resume';
  if (s.stall) return 'closeStall';
  if (s.map) return 'closeMap';
  if (s.bag) return s.selected ? 'cancelBag' : 'closeBag';
  return 'pause';
}
