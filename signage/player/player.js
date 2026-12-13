/* Smoky's signage player - ES5, no dependencies.
 * URL options: ?screen=1..5  &rotate=0|90|270 (for portrait-mounted TVs that render landscape)
 * Content: /signage/player/playlist.json (re-checked every 5 min; last good copy kept in localStorage). */
(function () {
  'use strict';
  var PLAYLIST_URL = '/signage/player/playlist.json';
  var CACHE_KEY = 'smokys.signage.playlist';
  var REFRESH_MS = 5 * 60 * 1000;
  var FULL_RELOAD_MS = 6 * 60 * 60 * 1000;

  function param(name) {
    var m = new RegExp('[?&]' + name + '=([^&#]*)').exec(location.search);
    return m ? decodeURIComponent(m[1]) : '';
  }
  var screenId = param('screen') || '1';
  var rotate = parseInt(param('rotate'), 10) || 0;

  var stage = document.getElementById('stage');
  var statusEl = document.getElementById('status');
  var clockEl = document.getElementById('clock');
  var slides = [], els = [], idx = -1, timer = null, lastJson = '';

  function setStatus(t) {
    statusEl.style.display = t ? 'block' : 'none';
    statusEl.innerHTML = t ? String(t).replace(/</g, '&lt;') : '';
  }

  function applyRotation() {
    if (rotate !== 90 && rotate !== 270) { return; }
    var w = window.innerWidth, h = window.innerHeight;
    var s = stage.style;
    s.width = h + 'px'; s.height = w + 'px';
    s.left = ((w - h) / 2) + 'px'; s.top = ((h - w) / 2) + 'px';
    var t = 'rotate(' + rotate + 'deg)';
    s.webkitTransform = t; s.transform = t;
  }

  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function tick() {
    // Restaurant is in Baghdad (UTC+3, no DST); do not trust the TV's timezone setting.
    var d = new Date(new Date().getTime() + 3 * 3600 * 1000);
    clockEl.innerHTML = pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes());
  }

  function build(list) {
    var i, el, cap, s;
    for (i = 0; i < els.length; i++) { stage.removeChild(els[i]); }
    els = [];
    for (i = 0; i < list.length; i++) {
      s = list[i];
      el = document.createElement('div');
      el.className = 'slide' + (s.fit === 'contain' ? ' contain' : '');
      if (s.image) { el.style.backgroundImage = 'url("' + String(s.image).replace(/"/g, '') + '")'; }
      if (s.title || s.subtitle) {
        cap = document.createElement('div');
        cap.className = 'cap';
        cap.innerHTML = (s.title ? '<h1></h1>' : '') + (s.subtitle ? '<p></p>' : '');
        if (s.title) { cap.getElementsByTagName('h1')[0].appendChild(document.createTextNode(s.title)); }
        if (s.subtitle) { cap.getElementsByTagName('p')[0].appendChild(document.createTextNode(s.subtitle)); }
        el.appendChild(cap);
      }
      stage.insertBefore(el, clockEl);
      els.push(el);
    }
    var boot = document.getElementById('boot');
    if (boot && list.length) { boot.style.display = 'none'; }
  }

  function next() {
    if (timer) { clearTimeout(timer); timer = null; }
    if (!els.length) { return; }
    if (idx >= 0 && els[idx]) { els[idx].className = els[idx].className.replace(' on', ''); }
    idx = (idx + 1) % els.length;
    els[idx].className += ' on';
    var secs = (slides[idx] && slides[idx].seconds) || slides.defaultSeconds || 8;
    timer = setTimeout(next, secs * 1000);
  }

  function use(json, fromCache) {
    var data;
    try { data = JSON.parse(json); } catch (e) { setStatus('playlist unreadable'); return false; }
    var list = (data.screens && data.screens[screenId]) || data.slides || [];
    if (!list.length) { setStatus('playlist empty'); return false; }
    if (json === lastJson) { return true; }
    lastJson = json;
    slides = list;
    slides.defaultSeconds = data.defaultSeconds || 8;
    idx = -1;
    build(list);
    next();
    if (!fromCache) { try { localStorage.setItem(CACHE_KEY, json); } catch (e) { /* storage full or blocked */ } }
    return true;
  }

  function load() {
    var x;
    try { x = new XMLHttpRequest(); } catch (e) { setStatus('no XHR'); return; }
    x.onreadystatechange = function () {
      if (x.readyState !== 4) { return; }
      if (x.status === 200 && use(x.responseText, false)) { setStatus(''); }
      else { setStatus('offline - showing saved content'); }
    };
    x.open('GET', PLAYLIST_URL + '?t=' + new Date().getTime(), true);
    try { x.send(); } catch (e) { setStatus('offline - showing saved content'); }
  }

  applyRotation();
  window.onresize = applyRotation;
  tick(); setInterval(tick, 15000);
  try { var saved = localStorage.getItem(CACHE_KEY); if (saved) { use(saved, true); } } catch (e) { /* ignore */ }
  load();
  setInterval(load, REFRESH_MS);
  // Periodic full reload picks up code changes, but only when the server answers (never reload into an error page).
  setInterval(function () {
    var x = new XMLHttpRequest();
    x.onreadystatechange = function () {
      if (x.readyState === 4 && x.status === 200) { location.reload(); }
    };
    x.open('GET', '/signage/player/index.html?t=' + new Date().getTime(), true);
    try { x.send(); } catch (e) { /* offline: keep playing */ }
  }, FULL_RELOAD_MS);
}());
