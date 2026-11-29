import { randomUUID } from 'node:crypto';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { bootTemplate } from './boot-template.mjs';
import { build } from 'esbuild';
import { FURNITURE_PATH } from '../src/render/packed-mesh.js';
import { recastDefine } from './recast-bundle.mjs';
import { VEHICLE_PATH } from '../src/render/vehicles.js';
import { TEXTURE_PATHS } from '../src/render/assets.js';

import { PEOPLE_ASSETS } from '../src/render/people.js';
import { CUE_FILES } from '../src/ui/sound-assets.js';
import { HUD_ATLASES, RELAY_AVATAR, FIELD_CARGO } from '../src/ui/icons.js';

const root = new URL('../', import.meta.url);
const stylesheet = 'src/ui/style.css';
const template = bootTemplate(await readFile(new URL('index.html', root), 'utf8'));
const [css, credits, textures, bundle] = await Promise.all([
  readFile(new URL(stylesheet, root), 'utf8'),
  readFile(new URL('assets/CREDITS.md', root), 'utf8'),
  Promise.all([VEHICLE_PATH, FURNITURE_PATH, ...PEOPLE_ASSETS, ...CUE_FILES, ...TEXTURE_PATHS, ...Object.values(HUD_ATLASES), RELAY_AVATAR, FIELD_CARGO].map(async (path) => [path, (await readFile(new URL(path, root))).toString('base64')])),
  build({
    define: await recastDefine(),
    absWorkingDir: fileURLToPath(root),
    stdin: { contents: template.entry, resolveDir: fileURLToPath(root), sourcefile: 'boot-entry.js' },
    bundle: true,
    format: 'esm',
    write: false,
    metafile: true,
  }),
]);

if (bundle.outputFiles.length !== 1 || Object.values(bundle.metafile.outputs).some((output) => output.imports.length)) {
  throw new Error('The browser bundle must be one script without external imports.');
}
const javascript = bundle.outputFiles[0].text;
if (/<\/style/i.test(css) || /<\/script/i.test(javascript) || credits.includes('-->')) {
  throw new Error('An embedded resource would prematurely close its HTML container.');
}

const html = template.render({ style: `<style>\n${css}\n</style>`, bundle: javascript,
  assets: `<!--\n${credits}\n-->\n<script type="application/json" id="embedded-textures">\n${JSON.stringify(Object.fromEntries(textures), null, 2)}\n</script>` });

const name = 'DarkSignal.html';
const output = new URL(name, root);
const temporary = new URL(`.DarkSignal-${randomUUID()}.tmp`, root);
try {
  await writeFile(temporary, html, { flag: 'wx' });
  try {
    await rename(temporary, output);
  } catch (error) {
    if (process.platform !== 'win32' || !['EPERM', 'EACCES'].includes(error.code)) throw error;
    await writeFile(output, html);
  }
} finally {
  await rm(temporary, { force: true });
}
console.log(`Built ${name} (${(Buffer.byteLength(html) / 1e6).toFixed(1)} MB, ${textures.length} embedded assets).`);
