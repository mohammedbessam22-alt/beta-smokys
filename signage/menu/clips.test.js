// node --test /var/www/website/signage/menu/clips.test.js
// Runs clips.js in a tiny fake browser with a controllable clock.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const vm = require('vm');

const SRC = fs.readFileSync(__dirname + '/clips.js', 'utf8');
const PERIOD = 35000;

function harness(startMs, search) {
  let now = startMs, seq = 0;
  const timers = new Map();
  function addTimer(fn, ms, every) { const id = ++seq; timers.set(id, { at: now + Math.max(0, ms || 0), fn, every }); return id; }
  function el(tag) {
    return {
      tag, children: [], style: {}, className: '', listeners: {},
      appendChild(c) { this.children.push(c); c.parent = this; return c; },
      removeChild(c) { const i = this.children.indexOf(c); if (i < 0) throw new Error('removeChild: not a child'); this.children.splice(i, 1); },
      setAttribute() {}, removeAttribute() {}, addEventListener(n, f) { this.listeners[n] = f; },
      pause() {}, load() {}, play() {},
      set innerHTML(html) { const c = el('div'); c.html = html; this.firstChild = c; },
    };
  }
  const body = el('body');
  const stage = el('div');
  class FakeDate extends Date { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } }
  function XMLHttpRequest() {}
  XMLHttpRequest.prototype.open = function (m, url) { this.url = url; };
  XMLHttpRequest.prototype.send = function () {
    addTimer(() => {
      this.status = 200;
      this.responseText = this.url.indexOf('/signage/time') === 0 ? String(now / 1000)
        : JSON.stringify({ intervalSeconds: 30, logoSeconds: 5, maxClipSeconds: 30, screens: { 3: ['logo'] } });
      this.onload();
    }, 5);
  };
  const promos = [{ id: 'p1', intervalSeconds: 150, wall: false }];
  const ctx = {
    location: { search },
    document: { getElementById: () => stage, createElement: el, body },
    XMLHttpRequest, Date: FakeDate, Math,
    setTimeout: (f, ms) => addTimer(f, ms), clearTimeout: (id) => timers.delete(id),
    setInterval: (f, ms) => addTimer(f, ms, ms), Image: function () {},
  };
  ctx.window = ctx;
  ctx.SignageFeed = { version: 'v1', promos };
  ctx.SignagePromo = { pick: () => null, renderPromo: () => '<div id="promoscene"></div>', preload: (p, done) => done({ p1: true }), CLIP_MS: 8000 };
  vm.runInNewContext(SRC, ctx);
  const box = () => body.children[0];
  let maxScenes = 0;
  return {
    box,
    runUntil(t) {
      for (;;) {
        let next = null;
        for (const [id, tm] of timers) if (!next || tm.at < next[1].at) next = [id, tm];
        if (!next || next[1].at > t) break;
        const [id, tm] = next;
        now = tm.at;
        if (tm.every) tm.at += tm.every; else timers.delete(id);
        tm.fn();
        if (box()) maxScenes = Math.max(maxScenes, box().children.filter((c) => c.tag !== 'video').length);
      }
      now = t;
    },
    maxScenes: () => maxScenes,
  };
}

test('a forced promo ending just before a slot never leaves two scenes or a stale one', () => {
  const slot = 1000 * PERIOD;
  // the forced promo starts ~at load and ends 8 s later; the next slot falls inside its 900 ms fade-out
  const h = harness(slot - 8400, '?screen=3&promo=p1');
  h.runUntil(slot + 20000);
  assert.ok(h.maxScenes() <= 1, 'two scenes were in the box at once: ' + h.maxScenes());
  h.runUntil(slot + 2 * PERIOD + 20000);
  assert.strictEqual(h.box().children.filter((c) => c.tag !== 'video').length, 0, 'stale scene left behind');
});

test('without promos the logo still plays at each slot', () => {
  const h = harness(1000 * PERIOD + 1000, '?screen=3');
  h.runUntil(1001 * PERIOD + 1000);
  assert.strictEqual(h.maxScenes(), 1);
});
