/* Smoky's VIDAA diagnostic - ES5 only, no dependencies.
 * Read-only: Hisense_installApp / Hisense_uninstallApp are ONLY checked for
 * existence (typeof). They are never called. Nothing leaves the TV. */
(function () {
  'use strict';

  var rows = [];      // {section, name, status, detail}
  var pending = 0;
  var finished = false;
  var runId = 0;

  function esc(v) {
    var s = String(v);
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function show(v) {
    if (v === undefined) { return '(undefined)'; }
    if (v === null) { return '(null)'; }
    if (typeof v === 'object') {
      try { return JSON.stringify(v); } catch (e) { return String(v); }
    }
    return String(v);
  }
  function add(section, name, status, detail) {
    rows.push({ section: section, name: name, status: status, detail: detail === undefined ? '' : detail });
  }
  function errText(e) {
    try { return (e && e.name ? e.name + ': ' : '') + (e && e.message ? e.message : String(e)); }
    catch (x) { return 'unknown error'; }
  }

  /* ---------- 1. Page location ---------- */
  function checkLocation() {
    var sec = 'Page location';
    try {
      add(sec, 'Current URL', 'info', location.href);
      add(sec, 'Hostname', 'info', location.hostname);
      add(sec, 'Protocol', location.protocol === 'https:' ? 'ok' : 'warn', location.protocol);
      var secure = (typeof window.isSecureContext === 'boolean') ? window.isSecureContext : 'not reported';
      add(sec, 'Secure context', secure === true ? 'ok' : 'warn', show(secure));
    } catch (e) { add(sec, 'Location', 'no', errText(e)); }
  }

  /* ---------- 2. Hisense / VIDAA API ---------- */
  // Getters: called with no arguments, wrapped individually.
  var GETTERS = ['Hisense_GetCountryCode', 'Hisense_GetModelName', 'Hisense_GetFirmWareVersion', 'Hisense_GetBrand'];
  // Install/uninstall: existence check ONLY. Never invoked.
  var NEVER_CALL = ['Hisense_installApp', 'Hisense_uninstallApp'];

  function checkHisense() {
    var sec = 'Hisense / VIDAA API';
    var i, name, t;
    for (i = 0; i < NEVER_CALL.length; i++) {
      name = NEVER_CALL[i];
      try {
        t = typeof window[name];
        if (t === 'function') {
          add(sec, name, 'ok', 'AVAILABLE (typeof function) - existence only, NOT called');
        } else {
          add(sec, name, 'no', 'UNAVAILABLE (typeof ' + t + ')');
        }
      } catch (e) { add(sec, name, 'no', 'Error while checking: ' + errText(e)); }
    }
    for (i = 0; i < GETTERS.length; i++) {
      name = GETTERS[i];
      try {
        t = typeof window[name];
        if (t !== 'function') {
          add(sec, name, 'no', 'UNAVAILABLE (typeof ' + t + ')');
          continue;
        }
        try {
          var r = window[name]();
          add(sec, name, 'ok', 'AVAILABLE, returned: ' + show(r));
        } catch (e2) {
          add(sec, name, 'warn', 'Exists but threw when called: ' + errText(e2));
        }
      } catch (e) { add(sec, name, 'no', 'Error while checking: ' + errText(e)); }
    }
    // Discovery: list names only of other global Hisense/VIDAA-looking objects. Nothing is called.
    try {
      var found = [], k, known = GETTERS.concat(NEVER_CALL).join('|');
      for (k in window) {
        try {
          if (/^(hisense|vidaa|omi|tv_|jsbridge)/i.test(k) && ('|' + known + '|').indexOf('|' + k + '|') === -1) {
            found.push(k + ' (' + typeof window[k] + ')');
          }
        } catch (e3) { /* ignore single property */ }
      }
      add(sec, 'Other Hisense/VIDAA globals', found.length ? 'info' : 'info', found.length ? found.join(', ') : 'none found');
    } catch (e) { add(sec, 'Other Hisense/VIDAA globals', 'warn', errText(e)); }
  }

  /* ---------- 3. Browser & display ---------- */
  function checkBrowser() {
    var sec = 'Browser & display';
    add(sec, 'JavaScript execution', 'ok', 'Running (this table was built by JavaScript)');
    try { add(sec, 'User agent', 'info', navigator.userAgent); } catch (e) { add(sec, 'User agent', 'no', errText(e)); }
    try {
      var vw = window.innerWidth || document.documentElement.clientWidth;
      var vh = window.innerHeight || document.documentElement.clientHeight;
      add(sec, 'Viewport', 'info', vw + ' x ' + vh + (vh > vw ? ' (portrait)' : ' (landscape)'));
    } catch (e) { add(sec, 'Viewport', 'no', errText(e)); }
    try { add(sec, 'Screen', 'info', screen.width + ' x ' + screen.height + ' (available ' + screen.availWidth + ' x ' + screen.availHeight + ')'); }
    catch (e) { add(sec, 'Screen', 'no', errText(e)); }
    try { add(sec, 'Device pixel ratio', 'info', show(window.devicePixelRatio)); }
    catch (e) { add(sec, 'Device pixel ratio', 'no', errText(e)); }
  }

  /* ---------- 4. Web platform features ---------- */
  function checkLocalStorage() {
    var name = 'LocalStorage';
    try {
      if (!window.localStorage) { add('Web features', name, 'no', 'window.localStorage missing'); return; }
      var key = '__smokys_diag__';
      localStorage.setItem(key, '1');
      var back = localStorage.getItem(key);
      localStorage.removeItem(key);
      add('Web features', name, back === '1' ? 'ok' : 'warn', back === '1' ? 'write/read/delete OK' : 'read-back mismatch');
    } catch (e) { add('Web features', name, 'no', errText(e)); }
  }

  function checkIndexedDB() {
    var name = 'IndexedDB';
    try {
      var idb = window.indexedDB || window.webkitIndexedDB || window.mozIndexedDB;
      if (!idb) { add('Web features', name, 'no', 'not present'); return; }
      pending++;
      var done = false, myRun = runId;
      var finish = function (status, detail) {
        if (done || myRun !== runId) { return; }
        done = true;
        add('Web features', name, status, detail);
        pending--; maybeRender();
      };
      var req = idb.open('smokys_diag_test', 1);
      req.onsuccess = function () {
        try { req.result.close(); idb.deleteDatabase('smokys_diag_test'); } catch (e) { /* ignore */ }
        finish('ok', 'open OK (test database removed)');
      };
      req.onerror = function () { finish('no', 'open failed: ' + (req.error ? errText(req.error) : 'unknown')); };
      req.onblocked = function () { finish('warn', 'open blocked'); };
      setTimeout(function () { finish('warn', 'no answer within 4 s'); }, 4000);
    } catch (e) { add('Web features', name, 'no', errText(e)); }
  }

  function checkServiceWorker() {
    try {
      var has = ('serviceWorker' in navigator);
      add('Web features', 'Service workers', has ? 'ok' : 'no', has ? 'navigator.serviceWorker present (not registered by this page)' : 'not supported');
    } catch (e) { add('Web features', 'Service workers', 'no', errText(e)); }
  }

  function checkCache() {
    var name = 'Cache API';
    try {
      if (!window.caches || typeof window.caches.open !== 'function') { add('Web features', name, 'no', 'window.caches missing'); return; }
      pending++;
      var done = false, myRun = runId;
      var finish = function (status, detail) {
        if (done || myRun !== runId) { return; }
        done = true;
        add('Web features', name, status, detail);
        pending--; maybeRender();
      };
      window.caches.open('smokys-diag-test').then(function () {
        try { window.caches['delete']('smokys-diag-test'); } catch (e) { /* ignore */ }
        finish('ok', 'open OK (test cache removed)');
      }, function (err) { finish('no', 'open rejected: ' + errText(err)); });
      setTimeout(function () { finish('warn', 'no answer within 4 s'); }, 4000);
    } catch (e) { add('Web features', name, 'no', errText(e)); }
  }

  function checkFullscreen() {
    try {
      var d = document, el = d.documentElement;
      var req = el.requestFullscreen || el.webkitRequestFullscreen || el.webkitRequestFullScreen || el.mozRequestFullScreen || el.msRequestFullscreen;
      var enabled = d.fullscreenEnabled;
      if (enabled === undefined) { enabled = d.webkitFullscreenEnabled; }
      if (!req) { add('Web features', 'Fullscreen API', 'no', 'no requestFullscreen method'); return; }
      add('Web features', 'Fullscreen API', enabled === false ? 'warn' : 'ok',
        'request method present; fullscreenEnabled=' + show(enabled) + ' (not triggered automatically)');
    } catch (e) { add('Web features', 'Fullscreen API', 'no', errText(e)); }
  }

  function checkWebSocket() {
    try {
      var has = typeof window.WebSocket === 'function' || typeof window.WebSocket === 'object';
      add('Web features', 'WebSocket', has ? 'ok' : 'no', has ? 'constructor present (no connection opened)' : 'not supported');
    } catch (e) { add('Web features', 'WebSocket', 'no', errText(e)); }
  }

  function checkVideo() {
    try {
      var v = document.createElement('video');
      if (!v || typeof v.canPlayType !== 'function') { add('Web features', 'HTML5 video', 'no', 'no <video> support'); return; }
      var types = [
        ['MP4 H.264', 'video/mp4; codecs="avc1.42E01E, mp4a.40.2"'],
        ['MP4 H.265', 'video/mp4; codecs="hvc1"'],
        ['WebM VP9', 'video/webm; codecs="vp9"'],
        ['HLS', 'application/vnd.apple.mpegurl']
      ];
      var parts = [], any = false, i, r;
      for (i = 0; i < types.length; i++) {
        try { r = v.canPlayType(types[i][1]); } catch (e1) { r = 'error'; }
        if (r === 'probably' || r === 'maybe') { any = true; }
        parts.push(types[i][0] + ': ' + (r || 'no'));
      }
      var mse = !!(window.MediaSource || window.WebKitMediaSource);
      parts.push('MediaSource: ' + (mse ? 'yes' : 'no'));
      add('Web features', 'HTML5 video', any ? 'ok' : 'warn', parts.join(' | '));
    } catch (e) { add('Web features', 'HTML5 video', 'no', errText(e)); }
  }

  /* ---------- Render ---------- */
  function statusLabel(s) {
    return { ok: 'YES', no: 'NO', warn: 'CHECK', info: 'INFO' }[s] || s;
  }

  function find(name) {
    for (var i = 0; i < rows.length; i++) { if (rows[i].name === name) { return rows[i]; } }
    return null;
  }

  function summaryHtml() {
    var inst = find('Hisense_installApp');
    var instOk = inst && inst.status === 'ok';
    var getters = 0, i;
    for (i = 0; i < GETTERS.length; i++) { var g = find(GETTERS[i]); if (g && g.status === 'ok') { getters++; } }
    var bad = 0;
    for (i = 0; i < rows.length; i++) { if (rows[i].section === 'Web features' && rows[i].status === 'no') { bad++; } }
    var h = '<div class="summary">';
    h += '<p><span class="badge ok">JS</span> JavaScript runs in this browser.</p>';
    h += '<p><span class="badge ' + (instOk ? 'ok' : 'no') + '">' + (instOk ? 'INSTALL API PRESENT' : 'INSTALL API ABSENT') + '</span> ' +
      (instOk
        ? 'Hisense_installApp is exposed on <b>' + esc(location.hostname) + '</b>. It was NOT called. Presence alone does not prove an install will succeed.'
        : 'Hisense_installApp is not exposed on <b>' + esc(location.hostname) + '</b>. Native app install is not possible from this page.') + '</p>';
    h += '<p><span class="badge info">' + getters + ' / ' + GETTERS.length + '</span> Hisense info functions available.</p>';
    h += '<p><span class="badge ' + (bad ? 'warn' : 'ok') + '">' + (bad ? bad + ' MISSING' : 'ALL PRESENT') + '</span> Web features needed for a browser signage player (storage, cache, video, fullscreen, WebSocket).</p>';
    h += '<p class="note">' + (pending > 0 ? 'Still checking ' + pending + ' item(s)...' : 'Finished ' + esc(new Date().toString())) + '</p>';
    return h + '</div>';
  }

  function render() {
    var out = document.getElementById('out');
    var h = summaryHtml(), sec = null, i, r;
    for (i = 0; i < rows.length; i++) {
      r = rows[i];
      if (r.section !== sec) {
        if (sec !== null) { h += '</table>'; }
        sec = r.section;
        h += '<h2>' + esc(sec) + '</h2><table>';
      }
      h += '<tr><td class="k">' + esc(r.name) + '</td><td class="s"><span class="badge ' + r.status + '">' +
        statusLabel(r.status) + '</span></td><td>' + esc(r.detail) + '</td></tr>';
    }
    if (sec !== null) { h += '</table>'; }
    out.innerHTML = h;
  }

  function maybeRender() {
    if (pending <= 0 && !finished) { finished = true; render(); }
  }

  function run() {
    runId++; rows = []; pending = 0; finished = false;
    var steps = [checkLocation, checkHisense, checkBrowser, checkLocalStorage, checkIndexedDB,
      checkServiceWorker, checkCache, checkFullscreen, checkWebSocket, checkVideo];
    for (var i = 0; i < steps.length; i++) {
      try { steps[i](); } catch (e) { add('Internal', 'step ' + i, 'no', errText(e)); }
    }
    // Draw now with what we have, then again once async checks answer.
    render();
    maybeRender();
  }

  try {
    var wait = document.getElementById('jsfail');
    if (wait) { wait.style.display = 'none'; }
    var btn = document.getElementById('rerun');
    if (btn) { btn.onclick = run; try { btn.focus(); } catch (e) { /* ignore */ } }
    run();
  } catch (e) {
    try { document.getElementById('out').innerHTML = '<div class="summary"><p>Diagnostic crashed: ' + esc(errText(e)) + '</p></div>'; } catch (e2) { /* nothing */ }
  }
}());
