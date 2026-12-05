import assert from 'node:assert/strict';
import test from 'node:test';
import { setLanguage, t } from '../src/i18n/index.js';
import { makeSignAtlas } from '../src/render/assets.js';

test('the disabled lift notice matches its prompt after a language switch on the same texture', () => {
  const previous = globalThis.OffscreenCanvas, boards = new Map(), uploads = [];
  const texture = { mipLevelCount: 1 };
  const device = { queue: { copyExternalImageToTexture: (_, dest) => uploads.push(dest.texture) } };
  globalThis.OffscreenCanvas = class {
    getContext() {
      return { measureText: text => ({ width: text.length * 30 }),
        fillText: (text, x, y) => boards.set(`${x},${y}`, text),
        drawImage() {}, fillRect() {}, strokeRect() {}, beginPath() {}, roundRect() {}, fill() {}, stroke() {} };
    }
  };
  try {
    for (const [locale, notice] of [['en', 'OUT OF SERVICE'], ['zh-CN', '暂停服务'], ['en', 'OUT OF SERVICE']]) {
      setLanguage(locale);
      boards.clear();
      assert.equal(makeSignAtlas(device, texture), texture);
      assert.equal(boards.get('1792,994'), notice, 'the cell used by the disabled lift');
      assert.ok(t('Dead lift. Notice: OUT OF SERVICE, use the stairs').includes(notice));
    }
    assert.deepEqual(uploads, [texture, texture, texture]);
  } finally {
    setLanguage('en');
    if (previous === undefined) delete globalThis.OffscreenCanvas;
    else globalThis.OffscreenCanvas = previous;
  }
});
