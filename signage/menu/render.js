(function () {
  'use strict';

  var IMG_V = '3';
  var stamp = '<div class="stamp">نفذ</div>';
  var escapes = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

  function escapeChar(c) { return escapes[c]; }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, escapeChar);
  }

  function nameHtml(value, plain) {
    return String(value).replace(/<\/?bdi>|&(?:#[0-9]+|#[xX][0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]*);|[&<>"']/g, function (token) {
      if (token.length === 1) return escapeChar(token);
      if (plain && token.charAt(0) === '<') return '';
      return token;
    });
  }

  function image(card) {
    return '<img src="' + escapeHtml(card.image) + '?v=' + IMG_V + '" alt="' + nameHtml(card.nameAr, true) + '">';
  }

  function color(value) {
    return /^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(value) ? value : 'inherit';
  }

  function pricesHtml(card, theme) {
    var prices = card.prices;
    var single = prices.length === 1 && prices[0].label === '';
    var pills = prices.map(function (p) {
      var sold = card.available !== false && p.available === false;
      var label = single ? '' : '<span class="label" style="color:' + color(theme.lc) + '">' + escapeHtml(p.label) + '</span>';
      return '<div class="pill' + (sold ? ' sold' : '') + '" style="background:' + color(theme.pb) + '">' +
        label + '<span class="amount">' + escapeHtml(p.price) + '</span></div>';
    }).join('');
    return single ? pills : '<div class="prices">' + pills + '</div>';
  }

  function itemHtml(card, index, centered, theme) {
    var reverse = index % 2 === 1;
    var sold = card.available === false;
    var photo = '<div class="photo">' + image(card) + '</div>';
    var details = '<div class="details ' + escapeHtml(theme.card) + '">' +
      '<h3 style="color:' + color(theme.hc) + '">' + nameHtml(card.nameAr) + '</h3>' +
      '<span dir="ltr" class="english" style="color:' + color(theme.ec) + '">' + nameHtml(card.nameEn) + '</span>' +
      pricesHtml(card, theme) + '</div>';
    return '<div class="item' + (centered ? ' centered' : '') + (reverse ? ' reverse' : '') + (sold ? ' sold' : '') + '">' +
      (reverse ? details + photo : photo + details) + (sold ? stamp : '') + '</div>';
  }

  function saucesHtml(sauces) {
    if (!sauces.length) return '';
    var selected = sauces[0];
    var i;
    for (i = 0; i < sauces.length; i++) {
      if (sauces[i].available !== false) {
        selected = sauces[i];
        break;
      }
    }
    var cells = sauces.map(function (card) {
      var sold = card.available === false;
      return '<div class="sauce' + (sold ? ' sold' : '') + '">' + image(card) +
        '<span>' + nameHtml(card.nameEn) + '</span>' + (sold ? stamp : '') + '</div>';
    });
    return '<div class="br-c sauces"><div class="sauce-header"><h2>الصوصات</h2><span class="sauce-title">SAUCES</span>' +
      '<span class="sauce-price">' + (selected.prices.length ? escapeHtml(selected.prices[0].price) : '') +
      '</span></div><div class="sauce-grid">' + cells.join('') + '</div></div>';
  }

  function renderBoard(board, visible) {
    var theme = board.theme;
    var items = board.cards.filter(function (c) { return c.kind === 'ITEM'; });
    var sauces = board.cards.filter(function (c) { return c.kind === 'SAUCE'; });
    return '<div dir="rtl" class="layer ' + escapeHtml(theme.bg) + '" style="opacity: ' + (visible ? 1 : 0) + ';">' +
      '<div class="items" style="grid-template-rows:repeat(' + Number(theme.rows) + ', minmax(0, 1fr))">' +
      items.map(function (card, i) {
        return itemHtml(card, i, items.length % 2 === 1 && i === items.length - 1, theme);
      }).join('') + '</div>' + saucesHtml(sauces) + '</div>';
  }

  function christmasHtml() {
    var html = '<div id="xmas"><svg class="wire" viewBox="0 0 1080 34" preserveAspectRatio="none">' +
      '<path d="M0 6 Q 45 26 90 6 T 180 6 T 270 6 T 360 6 T 450 6 T 540 6 T 630 6 T 720 6 T 810 6 T 900 6 T 990 6 T 1080 6" fill="none" stroke="#1f3a1a" stroke-width="3"/></svg>';
    var colors = ['#ff3b3b', '#ffd23f', '#3bd16f', '#3fa9ff', '#ff8a1f'];
    var i, x, top, bulb, duration, delay;
    for (i = 0; i < 24; i++) {
      x = 22 + i * 45;
      top = 8 + 10 * Math.abs(Math.sin(x / 90 * Math.PI));
      bulb = colors[i % colors.length];
      delay = i % 3 * 0.5 + 's';
      html += '<div class="b" style="left:' + (x - 8) + 'px;top:' + top + 'px;background:' + bulb +
        ';box-shadow:0 0 12px 3px ' + bulb + ';-webkit-animation-delay:' + delay + ';animation-delay:' + delay + '"></div>';
    }
    for (i = 0; i < 38; i++) {
      duration = 14 + Math.random() * 16;
      delay = -Math.random() * duration + 's';
      html += '<div class="f' + (i % 2 ? ' r' : '') + '" style="left:' + Math.floor(Math.random() * 1080) + 'px;font-size:' + (14 + Math.random() * 22) +
        'px;-webkit-animation-duration:' + duration + 's;animation-duration:' + duration + 's;-webkit-animation-delay:' +
        delay + ';animation-delay:' + delay + '">&#10052;</div>';
    }
    return html + '</div>';
  }

  function renderScreen(feed) {
    var layers = feed.boards.map(function (board, i) { return renderBoard(board, i === 0); }).join('');
    return (layers || '<div dir="rtl" class="layer wood-l placeholder" style="opacity: 1"><img src="/signage/app/icon.png" alt=""></div>') +
      (feed.christmas ? christmasHtml() : '');
  }

  // fromCache: the feed came from localStorage. Its reloadToken is never trusted (a stale cached
  // token would reload the page in a loop when storage writes fail); only network answers count.
  function applyResult(state, result, fromCache, now) {
    var feed = result.ok === true && result.feed;
    var action = { rerender: false, reload: false };
    if (!feed || typeof feed !== 'object' || !Array.isArray(feed.boards) || typeof feed.version !== 'string') return action;
    if (!fromCache) {
      state.lastOkAt = now == null ? new Date().getTime() : now;
      if (state.reloadToken == null) state.reloadToken = feed.reloadToken;
      else if (state.reloadToken !== feed.reloadToken) action.reload = true;
    }
    if (feed.version !== state.version) {
      state.feed = feed;
      state.version = feed.version;
      action.rerender = true;
    }
    return action;
  }

  // Periodic memory-hygiene reload is only safe while the server is reachable.
  function canReload(state, now) {
    return state.lastOkAt != null && now - state.lastOkAt < 60000;
  }

  var api = { renderBoard: renderBoard, renderScreen: renderScreen, applyResult: applyResult, canReload: canReload };
  if (typeof window !== 'undefined') window.SignageRender = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
}());
