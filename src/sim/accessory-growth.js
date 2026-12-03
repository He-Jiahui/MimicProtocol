// Full-pace raid supply measured on the ten design runs that reached minute 30.
export const KAPPA = 0.6, F_EXP = 0.80, CATCH_UP_LINE = 0.50;
const supply = [[0,0],[1,2],[2,4],[3,7],[5,13],[8,19],[10,22],[12,26],[15,29],[18,32],[20,33],[25,37],[30,41]];
export function referencePicks(seconds) {
  const minute = Math.max(0, seconds) / 60;
  for (let i = 1; i < supply.length; i++) {
    const [t, n] = supply[i], [prev, count] = supply[i - 1];
    if (minute <= t) return count + (minute - prev) * (n - count) / (t - prev);
  }
  return supply.at(-1)[1];
}
