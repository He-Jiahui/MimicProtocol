import test from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { GOVERNED, HUD_MODES } from '../src/ui/hud-modes.js';
import { operationFixture } from './operation-fixture.js';
import { CutsceneView } from '../src/ui/cutscene-view.js';
import { FIELD_SLOTS } from '../src/ui/field-layout.js';

// The selectors for a populated search, wager, driving and short phone viewport
// used to send a live operation to different edges. Resolve the real cascade;
// reading one CSS declaration cannot establish where the final button lands.
function inspect(hudHTML, css, modes, governed, slots, scanHTML, skipHTML) {
  const rows = [];
  function luminance(rgb) {
    const v = rgb.match(/[\d.]+/g).slice(0,3).map(c=>Number(c)/255).map(c=>c<=.04045 ? c/12.92 : ((c+.055)/1.055)**2.4);
    return .2126*v[0]+.7152*v[1]+.0722*v[2];
  }
  function contrast(style) {
    const l=[luminance(style.color),luminance(style.backgroundColor)].sort((a,b)=>b-a);
    return (l[0]+.05)/(l[1]+.05);
  }
  for (const [w,h,input,scale] of [[1280,720,'keyboard',1], [1024,650,'pad',1.5], [320,640,'touch',1.5], [600,320,'touch',.75]]) {
    const f = document.createElement('iframe');
    f.style.cssText = `position:fixed;inset:0;border:none;width:${w}px;height:${h}px`;
    document.body.append(f);
    const d = f.contentDocument;
    d.open(); d.write('<!doctype html><style>' + css + '</style><body>' + hudHTML); d.close();
    const $ = id => d.getElementById(id), root = $('hud'), plate = $('prompt');
    const rect = el => el.getBoundingClientRect();
    const visible = el => el.checkVisibility({ opacityProperty:true, visibilityProperty:true }) && rect(el).width > 0;
    root.classList.remove('hidden');
    d.documentElement.classList.toggle('touchUI', input === 'touch');
    d.documentElement.classList.toggle('padNav', input === 'pad');
    d.documentElement.style.setProperty('--ui-scale', scale);
    $('skillBar').innerHTML = '<div class="skill" data-slot="m1">M1</div>';
    for (const [slot, groups] of Object.entries(slots)) for (const ids of Object.values(groups))
      for (const id of ids) if ($(id)) $(id).dataset.fieldSlot = slot;
    const cases = [['hub','Station'], ['mainline','Terminal'], ['explore','Search'], ['explore','Wager'], ['explore','Confirm spill · Leave here: 14'], ['explore','Exit vehicle'],
      ['explore','Margin Clerk'], ['range','Pickup'], ['annex','Locker'], ['prologue','Signal tree'], ['explore','Scan']];
    for (const [mode,kind] of cases) {
      root.dataset.mode = d.documentElement.dataset.hudMode = mode;
      for (const id of governed) $(id)?.toggleAttribute('data-mode-off', !modes[mode].show.includes(id));
      const scan = kind === 'Scan', active = scan ? $('scanMarkHint') : plate;
      plate.classList.toggle('hidden', scan);
      const hint = $('scanMarkHint');
      hint.innerHTML = scan ? scanHTML : '';
      root.classList.toggle('driving', kind === 'Exit vehicle');
      $('promptText').textContent = kind;
      $('searchList').innerHTML = kind === 'Search' ? '<strong>Contents</strong><ul><li>Sample</li></ul><small>Tab: choose pieces</small>' : '';
      $('fieldPrice').hidden = kind !== 'Wager'; $('fieldCost').textContent = '45';
      // Probe both shoulder-center and an off-center tactical projection. The
      // conversion into safe-box coordinates is separately tested with a camera.
      const px = kind === 'Search' ? 43 : 50, py = kind === 'Search' ? 46 : 50;
      active.style.setProperty('--operation-x', px + '%'); active.style.setProperty('--operation-y', py + '%');
      const safe = rect(root), r = rect(active), x = safe.left + safe.width * px / 100, y = safe.top + safe.height * py / 100;
      const button = active.querySelector('[data-action]'), b = rect(button);
      const key = active.querySelector('.key'), badge = key.innerText.trim().replace(/\s+/g,' ');
      const cssKey = d.defaultView.getComputedStyle(key);
      const left = r.left, top = r.top, right = r.right, bottom = r.bottom;
      const inMiddle = el => { const p = rect(el); return visible(el) && p.left < 2*w/3 && p.right > w/3 && p.top < 2*h/3 && p.bottom > h/3; };
      rows.push({ view:`${w}x${h}@${scale}/${input}/${mode}/${kind}`, input, scan, dx:(left+right)/2-x, dy:input==='touch' && h<=350 ? y-bottom : top-y,
        compactSpill:!kind.startsWith('Confirm spill') || (r.height<h*.2 && r.width*r.height/(w*h)<.12), shown:visible(active), bounds:left>=0 && right<=w+1 && top>=0 && bottom<=h+1,
        centerChrome:['hpOrb','ultOrb','skillBar','mapWrap','lessonCard','rangeTargets','hubBar','questPanel','deployStrip'].filter(id=>inMiddle($(id))),
        contrast:Math.min(contrast(d.defaultView.getComputedStyle(active)),contrast(cssKey)),
        minLabel:parseFloat(d.defaultView.getComputedStyle(active).fontSize)*scale, minKey:parseFloat(cssKey.fontSize)*scale,
        badge, inkVisible:visible(key) && cssKey.clipPath === 'none',
        hit:button.contains(d.elementFromPoint(b.x+b.width/2,b.y+b.height/2)), target:[b.width,b.height],
        idle:active.getAnimations({subtree:true}).every(a=>a.effect.getTiming().iterations!==Infinity) });
    }
    $('scanMarkHint').textContent = '';
    for (const status of ['bad','waiting','reverse']) {
      plate.className=status;
      rows.push({status,input,view:`${w}x${h}@${scale}/${input}/${status}`, label:visible($('promptText')),
        action:visible(plate.querySelector('.key')) || visible(plate.querySelector('[data-action="interact"]'))});
    }
    const skip = d.createElement('div'); skip.id = 'skipPlate'; skip.innerHTML = skipHTML; d.body.append(skip);
    const sr=rect(skip); rows.push({skip:true, input, view:`${w}x${h}@${scale}/${input}/cinema`, x:(sr.left+sr.right)/2/w, y:sr.top/h,
      target:[sr.width,sr.height], hit:skip.contains(d.elementFromPoint(sr.x+sr.width/2,sr.y+sr.height/2))});
    f.remove();
  }
  return rows;
}

const chrome = [process.env.CHROME, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find(p=>p && existsSync(p));
test('rendered field modes keep one operation beside focus, with visible input and the settled instruments at the edges',
  { skip: !chrome && 'Chrome unavailable; run with CHROME pointing to a Chromium browser' }, async () => {
    const root = fileURLToPath(new URL('../', import.meta.url)), dir = await mkdtemp(join(root,'.prompt-layout-'));
    try {
      const [page,css] = await Promise.all([readFile(join(root,'index.html'),'utf8'), readFile(join(root,'src/ui/style.css'),'utf8')]);
      const hud = page.slice(page.indexOf('<canvas id="gpu"'), page.indexOf('<div id="tooltip"'));
      const scan = operationFixture().paint().scanMarkHint.html;
      const view = new CutsceneView({createElement:()=>({setAttribute(){},addEventListener(){},querySelector(){}}),body:{append(){}}});
      const args = [hud,css,HUD_MODES,GOVERNED,FIELD_SLOTS,scan,view.ensurePlate().innerHTML].map(v=>JSON.stringify(v).replaceAll('<','\\u003c'));
      const filename = join(dir,'layout.html');
      await writeFile(filename, `<!doctype html><body><script>try { document.body.textContent=JSON.stringify((${inspect})(${args})); } catch(e){ document.body.textContent=e.stack }</script>`);
      const { stdout } = await promisify(execFile)(chrome, ['--headless=new','--disable-gpu','--no-first-run','--disable-extensions',
        '--window-size=1340,900',`--user-data-dir=${join(dir,'profile')}`,'--dump-dom',pathToFileURL(filename).href], {timeout:35000});
      const result = stdout.match(/<body>([\s\S]*?)<\/body>/)?.[1];
      assert.ok(result?.startsWith('[{'), result);
      const rows = JSON.parse(result);
      assert.equal(rows.length,60);
      for (const r of rows) {
        const where = `${r.view} ${JSON.stringify(r)}`;
        if (r.status) { assert.ok(r.label && !r.action,where); continue; }
        if (r.skip) {
          assert.ok(Math.abs(r.x - .5) < .01 && Math.abs(r.y - .6) < .01 && r.hit,where);
          if (r.input==='touch') assert.ok(r.target.every(n=>n>=43.9),where);
          continue;
        }
        assert.ok(r.compactSpill && r.shown && r.bounds && Math.abs(r.dx)<=2 && Math.abs(r.dy-20)<=1, where);
        assert.deepEqual(r.centerChrome,[],where);
        assert.ok(r.idle && r.contrast>=4.5 && r.minLabel>=13.99 && r.minKey>=15.99,where);
        assert.ok(r.inkVisible,where);
        assert.equal(r.badge, (r.scan ? {keyboard:'C',pad:'LB',touch:'Scan'} : {keyboard:'E',pad:'A',touch:'Use'})[r.input],where);
        if (r.input==='touch') assert.ok(r.hit && r.target.every(n=>n>=43.9),where);
      }
    } finally { await rm(dir, { recursive:true, force:true, maxRetries:3, retryDelay:50 }); }
  });
