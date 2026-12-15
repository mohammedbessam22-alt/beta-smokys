// node --test /var/www/website/signage/menu/promos.test.js
const test = require('node:test');
const assert = require('node:assert');
const P = require('./promos.js');

const promo = (o) => Object.assign({
  id: 'p1', headlineAr: 'تكساس', headlineEn: 'TEXAS CHICKEN', taglineAr: 'دجاج', bgColor: '#D24E1A',
  hero: '/h.png', crumbs: ['/c1.png', '/c2.png'], prices: [{ label: 'سنگل', price: '7,750' }, { label: 'دبل', price: '10,000' }],
  intervalSeconds: 150, wall: false, sortOrder: 0,
}, o);
const ready = (...ids) => ids.reduce((m, id) => { m[id] = true; return m; }, {});
const count = (html, re) => (html.match(re) || []).length;

test('no promos in the feed: logo as before', () => {
  assert.strictEqual(P.pick(undefined, 3, 670000, 35000, {}), null);
  assert.strictEqual(P.pick([], 3, 670000, 35000, {}), null);
});

test('due only in the slot that follows the staggered boundary', () => {
  // screen 3 offset = 60 s; boundary 4*150 s + 60 s = 660 s
  assert.strictEqual(P.pick([promo()], 3, 670000, 35000, ready('p1')).id, 'p1');
  assert.strictEqual(P.pick([promo()], 3, 700000, 35000, ready('p1')), null);
  // screen 1 (offset 0) is not due at the same slot
  assert.strictEqual(P.pick([promo()], 1, 670000, 35000, ready('p1')), null);
});

test('wall promos play on every screen in the same slot', () => {
  const w = [promo({ wall: true })];
  assert.strictEqual(P.pick(w, 1, 4 * 150000 + 5000, 35000, ready('p1')).id, 'p1');
  assert.strictEqual(P.pick(w, 5, 4 * 150000 + 5000, 35000, ready('p1')).id, 'p1');
});

test('a promo whose images are not loaded never plays', () => {
  assert.strictEqual(P.pick([promo()], 3, 670000, 35000, {}), null);
});

test('several due promos rotate by boundary number', () => {
  const two = [promo({ id: 'a' }), promo({ id: 'b' })];
  assert.strictEqual(P.pick(two, 1, 4 * 150000 + 1000, 35000, ready('a', 'b')).id, 'a');
  assert.strictEqual(P.pick(two, 1, 5 * 150000 + 1000, 35000, ready('a', 'b')).id, 'b');
});

test('renderPromo builds every layer and escapes text', () => {
  const html = P.renderPromo(promo({ headlineAr: '<b>&' }), () => 0.5);
  assert.ok(html.indexOf('&lt;b&gt;&amp;') >= 0);
  assert.ok(html.indexOf('<b>&') < 0);
  assert.strictEqual(count(html, /class="pcrumb"/g), 18);
  assert.strictEqual(count(html, /class="pspark"/g), 5);
  assert.strictEqual(count(html, /class="pbadge/g), 2);
  assert.strictEqual(count(html, /class="plabel"/g), 2);
  assert.ok(html.indexOf('background-color:#D24E1A') >= 0);
  assert.ok(html.indexOf('dir="ltr"') >= 0);
});

test('one price shows one badge without a label', () => {
  const html = P.renderPromo(promo({ prices: [{ label: '', price: '7,750' }] }), () => 0.5);
  assert.strictEqual(count(html, /class="pbadge/g), 1);
  assert.strictEqual(count(html, /class="plabel"/g), 0);
});

test('a bad colour falls back to the default', () => {
  const html = P.renderPromo(promo({ bgColor: 'red;background:url(x)' }), () => 0.5);
  assert.ok(html.indexOf('background-color:#D24E1A') >= 0);
});

test('the clip lasts 8 s', () => {
  assert.strictEqual(P.CLIP_MS, 8000);
});

test('price tags use the menu paint-brush swatches, not circles', () => {
  const html = P.renderPromo(promo(), () => 0.5);
  assert.strictEqual(count(html, /class="pbadge pbrush-d"/g), 1);
  assert.strictEqual(count(html, /class="pbadge pbrush-l"/g), 1);
  const one = P.renderPromo(promo({ prices: [{ label: '', price: '6,500' }] }), () => 0.5);
  assert.strictEqual(count(one, /class="pbadge pbrush-d solo"/g), 1);
});

test('long Arabic headlines shrink so they fit the 1080 px screen', () => {
  const size = (ar) => { const m = /class="par" style="font-size:(\d+)px"/.exec(P.renderPromo(promo({ headlineAr: ar }), () => 0.5)); return m ? Number(m[1]) : 300; };
  assert.strictEqual(size('تكساس'), 300);
  assert.ok(size('دوريتوس') < 300);
  assert.ok(size('هني ماسترد') < size('دوريتوس'));
  assert.ok(size('هني ماسترد') >= 150);
});

test('wall: four promo breaks, then the logo, the same slots on every screen', () => {
  const w = [promo({ id: 'a', wall: true, intervalSeconds: 70 }), promo({ id: 'b', wall: true, intervalSeconds: 70 }), promo({ id: 'c', wall: true, intervalSeconds: 70 })];
  const r = ready('a', 'b', 'c'), seq = (screen) => { const out = []; for (let s = 100; s < 110; s++) { const p = P.pick(w, screen, s * 35000, 35000, r); out.push(p ? p.id : 'logo'); } return out.join(' '); };
  // slots 100..109: 104 and 109 are logo slots; items keep rotating across the logo
  assert.strictEqual(seq(1), 'c a b c logo a b c a logo');
  assert.strictEqual(seq(5), seq(1));
});
