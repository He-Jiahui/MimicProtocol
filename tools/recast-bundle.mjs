import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

// Embed a classic worker so it also runs from a single local HTML file.
const root = fileURLToPath(new URL('../', import.meta.url));
export async function recastDefine() {
  const result = await build({ absWorkingDir: root, entryPoints: ['src/sim/recast-worker.js'],
    format: 'iife', define: { 'import.meta.url': 'self.location.href' }, bundle: true, minify: true, write: false });
  return { RECAST_WORKER_SOURCE: JSON.stringify(result.outputFiles[0].text) };
}
