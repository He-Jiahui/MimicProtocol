import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';
import zhCN from '../src/i18n/zh-CN.js';
import { bootTemplate, withBootLocale } from '../tools/boot-template.mjs';
import { bootProgress } from '../src/ui/boot-progress.js';

const source = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const template = bootTemplate(source);
function documentStub() {
  const nodes = new Map();
  return { getElementById(id) {
    if (!nodes.has(id)) nodes.set(id, { dataset: {}, hidden: false, removeAttribute(key) { delete this[key]; } });
    return nodes.get(id);
  }, body: { classList: new Set(['booting']) } };
}

test('batch counts reflect completions; abandoned loads and background uploads cannot advance startup', () => {
  const doc = documentStub(), get = id => doc.getElementById(`boot-${id}`);
  doc.body.classList.remove = doc.body.classList.delete;
  const progress = bootProgress(doc, key => key);
  const first = progress.stage('People', 2);
  first();
  assert.equal(get('meter').value, 1);
  const second = progress.stage('Districts', 3), texture = progress.stream('Textures', 8);
  first(); texture(); second();
  assert.equal(get('count').textContent, '1 / 3');
  assert.equal(get('stream-count').textContent, '1 / 8');
  progress.stage('Session'); second();
  assert.equal(get('meter').value, undefined, 'unknown duration is indeterminate');
  assert.equal(get('loader').hidden, false);
  progress.finish(); texture(); progress.stream('Detail', 21);
  assert.equal(get('stream-count').textContent, '1 / 8');
  assert.equal(get('loader').hidden, true);
  assert.equal(doc.body.classList.has('booting'), false);
});

const pages = template.render({ style: '<link rel="stylesheet" href="style.123.css">',
  assets: '<script id="asset-paths" type="application/json">{}</script>', moduleUrl: './main.123.js' });
const offline = template.render({ style: '<style>/* bundled HUD */</style>',
  assets: '<script id="embedded-textures" type="application/json">{}</script>', bundle: '/* bundled game */' });
for (const [format, html, payload] of [['source', source, "import('./src/main.js')"], ['Pages', pages, 'import("./main.123.js")'], ['offline', offline, '/* bundled game */']]) {
  test(`${format} paints the static loader before activating the game module`, () => {
    // The only executable script in the initial document is the frame gate.
    const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];
    const active = scripts.filter(([, attrs]) => !/type="(?:application\/json|text\/plain)"/.test(attrs));
    assert.equal(active.length, 1);
    const entry = scripts.find(([, attrs]) => attrs.includes('id="boot-entry"'));
    assert.ok(entry[2].includes(payload));
    assert.match(html.split('<canvas')[0], /<style>[\s\S]*<body class="booting">\s*<div id="boot-loader"/);
    const withoutTemplate = html.replace(/<template id="boot-style">[\s\S]*?<\/template>/, '');
    assert.doesNotMatch(withoutTemplate, /<link rel="stylesheet"/);
    assert.ok(html.indexOf('id="boot-loader"') < scripts[0].index);
    const doc = documentStub(), frames = [], activated = [];
    Object.assign(doc.getElementById('boot-entry'), { textContent: entry[2], replaceWith: script => activated.push(script) });
    doc.createElement = () => ({});
    runInNewContext(active[0][2], { document: doc, requestAnimationFrame: fn => frames.push(fn) });
    frames.shift()();
    assert.deepEqual(activated, [], 'the first rendering opportunity does not run game code');
    frames.shift()();
    assert.deepEqual(activated, [{ type: 'module', textContent: entry[2] }]);
  });
}

test('paint timing gate ignores a blank first paint and starts on buffered text paint', () => {
  const doc = documentStub(), gate = source.match(/<script>\s*(function loadEngine[\s\S]*?)<\/script>/)[1];
  let observe, disconnected = false, started = false;
  class Paints {
    static supportedEntryTypes = ['paint'];
    constructor(callback) { observe = callback; }
    observe({ type, buffered }) { assert.equal(type, 'paint'); assert.equal(buffered, true); }
    disconnect() { disconnected = true; }
  }
  doc.createElement = () => ({});
  doc.getElementById('boot-entry').replaceWith = () => { started = true; };
  runInNewContext(gate, { document: doc, PerformanceObserver: Paints, setTimeout, clearTimeout });
  observe({ getEntriesByName: () => [] });
  assert.equal(started, false);
  observe({ getEntriesByName: name => name === 'first-contentful-paint' ? [{}] : [] });
  assert.ok(disconnected && started);
});

for (const [format, html] of [['dev', withBootLocale(source)], ['Pages', pages], ['offline', offline]]) {
  test(`${format} localizes the first paint and loader before the game can start`, () => {
    const gate = html.match(/<script>\s*(function loadEngine[\s\S]*?)<\/script>/)[1];
    for (const [stored, browser, chinese] of [[null, 'zh-SG', true], ['zh-CN', 'en', true], ['en', 'zh-CN', false]]) {
      const doc = documentStub(), get = id => doc.getElementById(id);
      doc.documentElement = { lang: 'en' };
      const stage = get('boot-stage'), title = get('boot-title');
      title.textContent = title.dataset.i18n = 'MIMIC PROTOCOL';
      stage.textContent = stage.dataset.i18n = 'Opening page';
      const context = { document: doc, navigator: { language: browser }, localStorage: { getItem: () => stored }, requestAnimationFrame() {} };
      runInNewContext(gate, context);
      assert.equal(doc.documentElement.lang, chinese ? 'zh-CN' : 'en');
      const check = (el, key) => {
        assert.ok(zhCN[key] && zhCN[key] !== key, key);
        assert.equal(el.textContent, chinese ? zhCN[key] : key);
      };
      check(title, 'MIMIC PROTOCOL');
      check(stage, 'Opening page');
      doc.createElement = () => ({});
      get('boot-entry').replaceWith = () => {};
      runInNewContext('loadEngine()', context);
      check(stage, 'Loading engine');
      context.setBootText(stage, 'Failed to start. Reload to try again.');
      check(stage, 'Failed to start. Reload to try again.');
    }
  });
}
