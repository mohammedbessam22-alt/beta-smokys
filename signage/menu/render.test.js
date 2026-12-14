// node --test /var/www/website/signage/menu/render.test.js
const test = require('node:test');
const assert = require('node:assert');
const R = require('./render.js');

const theme = { bg: 'wood-l', card: 'br-o', hc: '#FFFFFF', ec: '#2F302A', pb: '#2F302A', lc: '#F3C9A6', rows: 7 };
const card = (o) => Object.assign({ kind: 'ITEM', image: '/signage/menu/assets/a.png', nameAr: 'سماش', nameEn: 'Smash', available: true,
  prices: [{ label: 'دبل', price: '7,750', available: true }, { label: 'تربل', price: '10,750', available: true }] }, o);
const feed = (cards, extra) => Object.assign({ boards: [{ theme, cards }], swapSeconds: 30, rotate: null, christmas: false, reloadToken: 't', version: 'v1' }, extra);

test('renders all card names and prices', () => {
  const html = R.renderScreen(feed([card(), card({ nameAr: '<bdi>90’s</bdi> برجر', nameEn: 'Nineties', prices: [{ label: '', price: '11,000', available: true }] })]));
  for (const s of ['سماش', 'Smash', '<bdi>90’s</bdi> برجر', 'Nineties', '7,750', '10,750', '11,000', 'دبل']) assert.ok(html.includes(s), s);
  assert.ok(!html.includes('class="stamp"'));
});

test('sold-out card has class sold and the نفذ stamp', () => {
  const html = R.renderBoard({ theme, cards: [card({ available: false, prices: [{ label: '', price: '5,000', available: false }] })] }, true);
  assert.match(html, /class="[^"]*\bsold\b/);
  assert.ok(html.includes('نفذ'));
});

test('sold-out pill has class sold, available pill does not', () => {
  const html = R.renderBoard({ theme, cards: [card({ prices: [{ label: 'دبل', price: '7,750', available: true }, { label: 'تربل', price: '10,750', available: false }] })] }, true);
  assert.equal((html.match(/class="pill sold"/g) || []).length, 1);
  assert.equal((html.match(/class="pill"/g) || []).length, 1);
  assert.ok(!html.includes('نفذ'));
});

test('sauce cards render in the sauces strip with their short label', () => {
  const html = R.renderBoard({ theme, cards: [card(), card({ kind: 'SAUCE', nameAr: 'صوص باربيكيو', nameEn: 'باربيكيو', prices: [{ label: '', price: '1,000', available: true }] })] }, true);
  assert.ok(html.includes('الصوصات'));
  assert.ok(html.includes('باربيكيو'));
  assert.ok(html.includes('1,000'));
});

test('first board visible, others hidden', () => {
  const html = R.renderScreen(feed([card()], { boards: [{ theme, cards: [card()] }, { theme, cards: [card()] }] }));
  assert.equal((html.match(/class="layer[^"]*"[^>]*opacity: 1/g) || []).length, 1);
  assert.equal((html.match(/class="layer[^"]*"[^>]*opacity: 0/g) || []).length, 1);
});

test('christmas overlay only when christmas is on', () => {
  assert.ok(!R.renderScreen(feed([card()])).includes('xmas'));
  assert.ok(R.renderScreen(feed([card()], { christmas: true })).includes('xmas'));
});

test('empty boards renders placeholder', () => {
  const html = R.renderScreen(feed([], { boards: [] }));
  assert.ok(html.includes('/signage/app/icon.png'));
});

test('keeps last payload on failure', () => {
  const st = { feed: feed([card()]), version: 'v1' };
  let r = R.applyResult(st, { ok: false });
  assert.equal(r.rerender, false); assert.equal(st.feed.version, 'v1');
  r = R.applyResult(st, { ok: true, feed: feed([card()]) });
  assert.equal(r.rerender, false);
  r = R.applyResult(st, { ok: true, feed: feed([card()], { version: 'v2' }) });
  assert.equal(r.rerender, true); assert.equal(st.version, 'v2');
  r = R.applyResult(st, { ok: true, feed: { nonsense: 1 } });
  assert.equal(r.rerender, false); assert.equal(st.version, 'v2');
});

test('reload token change asks for a reload', () => {
  const st = { feed: feed([card()]), version: 'v1', reloadToken: 't' };
  assert.equal(R.applyResult(st, { ok: true, feed: feed([card()], { reloadToken: 't' }) }).reload, false);
  assert.equal(R.applyResult(st, { ok: true, feed: feed([card()], { reloadToken: 't2', version: 'v3' }) }).reload, true);
});

test('escapes text that is not allowed HTML', () => {
  const html = R.renderBoard({ theme, cards: [card({ nameEn: '<script>x</script>' })] }, true);
  assert.ok(!html.includes('<script>x'));
});

test('cached feed never triggers a reload (reload token only trusted from the network)', () => {
  const st = {};
  R.applyResult(st, { ok: true, feed: feed([card()], { reloadToken: 'A', version: 'v1' }) }, true);
  // first network answer has a different token: adopt it, no reload
  let r = R.applyResult(st, { ok: true, feed: feed([card()], { reloadToken: 'B', version: 'v1' }) });
  assert.equal(r.reload, false);
  assert.equal(st.reloadToken, 'B');
  // a later change from the network does reload
  r = R.applyResult(st, { ok: true, feed: feed([card()], { reloadToken: 'C', version: 'v1' }) });
  assert.equal(r.reload, true);
});

test('periodic reload only when the server answered recently', () => {
  assert.equal(R.canReload({ lastOkAt: 1000000 }, 1000000 + 30000), true);
  assert.equal(R.canReload({ lastOkAt: 1000000 }, 1000000 + 70000), false);
  assert.equal(R.canReload({}, 1000000), false);
});

test('successful network result records lastOkAt, failures do not', () => {
  const st = {};
  R.applyResult(st, { ok: true, feed: feed([card()]) }, false, 5000);
  assert.equal(st.lastOkAt, 5000);
  R.applyResult(st, { ok: false }, false, 9000);
  assert.equal(st.lastOkAt, 5000);
  R.applyResult(st, { ok: true, feed: feed([card()]) }, true, 9000);
  assert.equal(st.lastOkAt, 5000);
});
