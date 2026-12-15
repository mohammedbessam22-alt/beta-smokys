(function () {
  'use strict';

  function param(name) {
    var match = new RegExp('[?&]' + name + '=([^&]*)').exec(location.search);
    if (!match) return '';
    try { return decodeURIComponent(match[1].replace(/\+/g, ' ')); }
    catch (err) { return ''; }
  }

  var screen = param('screen');
  if (!/^\d+$/.test(screen)) screen = '1';
  var branch = param('branch') || 'kirkuk';
  var override = Number(param('rotate'));
  var key = 'signage.feed.' + branch + '.' + screen;
  var url = '/api/v1/signage/screen/' + encodeURIComponent(branch) + '/' + screen;
  var stage = document.getElementById('stage');
  var renderer = window.SignageRender;
  var state = {};
  var current = 0;
  var cycleTimer;

  function fit() {
    var vw = window.innerWidth, vh = window.innerHeight;
    var angle = override;
    if (angle !== 90 && angle !== 270) angle = state.feed && state.feed.rotate;
    if (angle !== 90 && angle !== 270) angle = vw > vh ? 90 : 0;
    var side = angle % 180 !== 0;
    var scale = Math.min(vw / (side ? 1920 : 1080), vh / (side ? 1080 : 1920));
    var transform = 'translate(-50%,-50%) rotate(' + angle + 'deg) scale(' + scale + ')';
    stage.style.webkitTransform = transform;
    stage.style.transform = transform;
  }

  function display(feed) {
    stage.innerHTML = renderer.renderScreen(feed);
    clearInterval(cycleTimer);
    var layers = stage.getElementsByClassName('layer');
    if (current >= feed.boards.length) current = 0;
    if (current) {
      layers[0].style.opacity = 0;
      layers[current].style.opacity = 1;
    }
    if (layers.length > 1) {
      cycleTimer = setInterval(function () {
        layers[current].style.opacity = 0;
        current = (current + 1) % layers.length;
        layers[current].style.opacity = 1;
      }, (feed.swapSeconds > 0 ? feed.swapSeconds : 30) * 1000);
    }
  }

  function receive(result, cached) {
    var next = { feed: state.feed, version: state.version, reloadToken: state.reloadToken, lastOkAt: state.lastOkAt };
    var action = renderer.applyResult(next, result, cached, new Date().getTime());
    if (action.rerender) display(next.feed);
    state = next;
    window.SignageFeed = state.feed; // read by clips.js for promo flash clips
    if (action.rerender) fit();
    if (!cached && (action.rerender || action.reload)) {
      try { window.localStorage.setItem(key, JSON.stringify(result.feed)); }
      catch (err) { /* Storage is optional on the TV. */ }
    }
    if (action.reload) location.reload();
  }

  function failed() { receive({ ok: false }, false); }

  function poll() {
    try {
      var xhr = new XMLHttpRequest();
      xhr.open('GET', url + '?t=' + Date.now(), true);
      xhr.timeout = 10000;
      xhr.onload = function () {
        if (xhr.status < 200 || xhr.status >= 300) { failed(); return; }
        try {
          var body = JSON.parse(xhr.responseText);
          receive({ ok: body.success === true, feed: body.data }, false);
        } catch (err) { failed(); }
      };
      xhr.onerror = xhr.ontimeout = xhr.onabort = failed;
      xhr.send();
    } catch (err) { failed(); }
  }

  try {
    receive({ ok: true, feed: JSON.parse(window.localStorage.getItem(key)) }, true);
  } catch (err) { /* Poll normally when the cache is unreadable. */ }
  if (!state.feed) display({ boards: [] });
  fit();
  window.addEventListener('resize', fit);
  poll();
  setInterval(poll, 30000);
  // Memory hygiene: reload every 10 minutes, but only when the server answered in the last
  // minute and the page itself can be fetched, so a dead internet never leaves the TV on an
  // error page. Otherwise try again in a minute.
  function periodicReload() {
    if (!renderer.canReload(state, new Date().getTime())) { setTimeout(periodicReload, 60000); return; }
    try {
      var xhr = new XMLHttpRequest();
      xhr.open('GET', location.pathname + '?probe=' + Date.now(), true);
      xhr.timeout = 10000;
      xhr.onload = function () {
        if (xhr.status === 200) location.reload();
        else setTimeout(periodicReload, 60000);
      };
      xhr.onerror = xhr.ontimeout = function () { setTimeout(periodicReload, 60000); };
      xhr.send();
    } catch (err) { setTimeout(periodicReload, 60000); }
  }
  setTimeout(periodicReload, 600000);
}());
