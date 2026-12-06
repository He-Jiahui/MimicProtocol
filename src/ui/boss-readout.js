import { t } from '../i18n/index.js';
import { baitLive } from '../sim/boss.js';

// Only an actionable change displaces the phase in a narrow combat slot. The full
// current tactic, including the normal phase advice, is readable under Resume.
export function bossTactic(b) {
  if (b.e.staggerT > 0) return { short: t('STAGGERED'), full: t('STAGGERED') };
  if (b.swing) return { short: t('Yoke Sac'), full: t('Cut the Yoke Sac to drop her.') };
  if (b.rush) return { short: t('Dodge'), full: t('Reel Run: step out of the amber lane.') };
  if (baitLive(b)) return { short: t('Brood Sac'), full: t('Bait a slam toward a brood sac and step out of the cone. The burst staggers the Matron and gives you time to attack.') };
  if (b.e.burrowed) return { short: t('Brood Cyst'), full: t(b.hint) };
  return { short: '', full: t(b.hint) };
}
