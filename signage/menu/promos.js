// Promo flash: 8 s animated clip of one menu item, played by clips.js in place of the logo interlude.
// Spec: /var/www/pos/docs/superpowers/specs/2026-12-15-promo-flash-spec.md. Promos + live prices come in feed.promos.
// ES5 only (VIDAA browser). Tests: node --test /var/www/website/signage/menu/promos.test.js
(function () {
  'use strict';

  var CLIP_MS = 8000;
  var WALL_LOGO_EVERY = 5; // wall: 4 promo breaks, then 1 logo break
  var STAGGER_MS = 30000; // screen N waits (N-1) x 30 s so screens never all flash at once
  var LOGO = '/signage/menu/clips/smokys-logo.png?v=2';
  var DEFAULT_BG = '#D24E1A';
  // Sparkle spots around the headline: [left, top, size]
  var SPARKS = [[120, 250, 40], [930, 300, 30], [200, 560, 22], [860, 600, 36], [540, 190, 18]];

  function esc(text) {
    return String(text == null ? '' : text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function color(value) {
    return /^#[0-9a-fA-F]{3,8}$/.test(value || '') ? value : DEFAULT_BG;
  }

  function delay(seconds) {
    var s = seconds.toFixed(2) + 's';
    return '-webkit-animation-delay:' + s + ';animation-delay:' + s + ';';
  }

  // Lalezar at 300 px fits about 5 Arabic letters across 1080 px; longer headlines step down.
  function headlineSize(text) {
    var n = String(text || '').length;
    if (n <= 5) return '';
    return ' style="font-size:' + (n <= 7 ? 240 : n <= 10 ? 180 : 150) + 'px"';
  }

  function renderPromo(promo, rand) {
    rand = rand || Math.random;
    var html = '<div id="promoscene" dir="rtl">';
    html += '<div class="pbg" style="background-color:' + color(promo.bgColor) + '"></div><div class="pglow"></div>';
    for (var s = 0; s < SPARKS.length; s++) {
      var sp = SPARKS[s];
      html += '<i class="pspark" style="left:' + sp[0] + 'px;top:' + sp[1] + 'px;width:' + sp[2] + 'px;height:' + sp[2] + 'px;' + delay(s * 0.3) + '"></i>';
    }
    html += '<img class="plogo" src="' + LOGO + '" alt="">';
    html += '<div class="phead"><div class="par"' + headlineSize(promo.headlineAr) + '>' + esc(promo.headlineAr) + '</div>' +
      '<div class="pen" dir="ltr">' + esc(promo.headlineEn) + '</div>' +
      (promo.taglineAr ? '<div class="ptag">' + esc(promo.taglineAr) + '</div>' : '') + '</div>';
    html += '<div class="pshadow"></div>';
    var crumbs = promo.crumbs || [];
    for (var i = 0; crumbs.length && i < 18; i++) {
      var size = 26 + Math.floor(rand() * 39);
      var dx = Math.round((200 + rand() * 240) * (i % 2 ? -1 : 1));
      var dy = -Math.round(40 + rand() * 260);
      var r = Math.round(-260 + rand() * 520);
      html += '<img class="pcrumb" src="' + esc(crumbs[i % crumbs.length]) + '" alt="" style="width:' + size + 'px;height:' + size +
        'px;margin-left:' + (-size / 2) + 'px;--dx:' + dx + 'px;--dy:' + dy + 'px;--r:' + r + 'deg;' + delay(rand() * 0.25) + '">';
    }
    html += '<div class="phero"><img src="' + esc(promo.hero) + '" alt=""></div>';
    html += '<div class="pbrow">';
    var prices = promo.prices || [];
    for (var b = 0; b < prices.length && b < 3; b++) {
      // Same paint-brush swatches as the menu cards: charcoal first, cream second.
      html += '<div class="pbadge ' + (b % 2 ? 'pbrush-l' : 'pbrush-d') + (prices.length === 1 ? ' solo' : '') + '" style="' + delay(b * 0.2) + '">' +
        (prices[b].label ? '<div class="plabel">' + esc(prices[b].label) + '</div>' : '') +
        '<div class="pprice">' + esc(prices[b].price) + '</div></div>';
    }
    return html + '</div></div>';
  }

  // Which promo (if any) replaces the logo in the slot starting at slotStartMs (server time).
  // A promo is due when one of its boundaries k*interval + offset fell inside this slot's period.
  function pick(promos, screen, slotStartMs, periodMs, readyIds) {
    if (!promos || !promos.length) return null;
    // Wall promos: every break plays one, except every WALL_LOGO_EVERY-th break, which is the logo.
    // The slot number comes from server time, so every screen shows the same rank at once.
    var wall = [];
    for (var j = 0; j < promos.length; j++) if (promos[j].wall && readyIds && readyIds[promos[j].id]) wall.push(promos[j]);
    if (wall.length) {
      var slot = Math.floor(slotStartMs / periodMs);
      if (slot % WALL_LOGO_EVERY === WALL_LOGO_EVERY - 1) return null;
      var promoSlots = slot - Math.floor(slot / WALL_LOGO_EVERY); // promo breaks before this one
      return wall[promoSlots % wall.length];
    }
    var due = [], k = 0;
    for (var i = 0; i < promos.length; i++) {
      var p = promos[i];
      if (!readyIds || !readyIds[p.id] || !(p.intervalSeconds > 0)) continue;
      var interval = p.intervalSeconds * 1000;
      var offset = p.wall ? 0 : (Number(screen) - 1) * STAGGER_MS;
      var n = Math.floor((slotStartMs - offset) / interval);
      if (n * interval + offset > slotStartMs - periodMs) {
        if (!due.length) k = n;
        due.push(p);
      }
    }
    return due.length ? due[((k % due.length) + due.length) % due.length] : null;
  }

  // Load every promo's images (and the web fonts) before it may play; done(readyIds) after each attempt.
  function preload(promos, done) {
    var ready = {}, pending = 0;
    function finish() {
      if (typeof document !== 'undefined' && document.fonts && document.fonts.ready && document.fonts.ready.then) {
        document.fonts.ready.then(function () { done(ready); }, function () { done(ready); });
      } else done(ready);
    }
    (promos || []).forEach(function (p) {
      var urls = [p.hero, LOGO].concat(p.crumbs || []), left = urls.length, failed = false;
      pending++;
      urls.forEach(function (url) {
        var img = new Image();
        img.onload = img.onerror = function (ev) {
          if (ev && ev.type === 'error') failed = true;
          if (--left) return;
          if (!failed) ready[p.id] = true;
          if (!--pending) finish();
        };
        img.src = url;
      });
    });
    if (!pending) finish();
  }

  var api = { renderPromo: renderPromo, pick: pick, preload: preload, CLIP_MS: CLIP_MS };
  if (typeof window !== 'undefined') window.SignagePromo = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
}());
