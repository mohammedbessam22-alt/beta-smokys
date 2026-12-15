// Full-screen interlude over the menu boards, IN SYNC on every TV.
// Timeline (same on all screens, tied to the SERVER clock, not the TV clock):
//   every (intervalSeconds + logoSeconds) seconds, at the same instant everywhere, the interlude starts;
//   the logo scene lasts logoSeconds, then the menu shows for intervalSeconds.
// Server clock: GET /signage/time (nginx $msec). Each TV measures its offset (best of 3, half round-trip
// corrected) at start and every 5 min, so TVs with wrong clocks still line up.
// Config: clips.json { "intervalSeconds": 30, "logoSeconds": 5, "maxClipSeconds": 30, "screens": { "1": ["logo"], ... } }
// Items: "logo" = animated Smoky's logo (CSS); "<file>.mp4" = video from /signage/menu/clips/. Empty list = menu only.
// With several items, all screens pick item number (slot % list length), so they rotate together.
// Promo flash (promos.js): when feed.promos has a promo due for this screen at a slot, it plays (8 s) instead of
// the logo. ?promo=<id> plays that promo once as soon as its images are loaded (testing aid).
// ES5 only (VIDAA browser).
(function () {
  'use strict';

  var match = /[?&]screen=(\d+)/.exec(location.search);
  var screen = match ? match[1] : '1';
  var stage = document.getElementById('stage');
  var box, video, scene, list = [], interval = 30, maxClip = 30, logoSeconds = 5, guard, busy = false, preload;
  var LOGO = '/signage/menu/clips/smokys-logo-glow.png?v=2', LOGO_BG = '/signage/menu/clips/logo-bg.jpg?v=2', hideTimer, nextTimer;
  var offset = 0; // server time minus TV time, ms
  var firstDelay = /[?&]clipdelay=(\d+)/.exec(location.search); // testing aid: seconds before the first clip (unsynced)
  var Promo = window.SignagePromo, promoReady = {}, promoVersion = null, isPromo = false, fading = false;
  var preloadRun = 0, preloadBusy = false, preloadAt = 0, RETRY_MS = 60000;
  var forcedPromo = /[?&]promo=([\w\-]+)/.exec(location.search);
  forcedPromo = forcedPromo ? forcedPromo[1] : null;

  function feedPromos() {
    var feed = window.SignageFeed;
    return feed && feed.promos && feed.promos.length ? feed.promos : null;
  }

  function missingPromo(promos) {
    for (var i = 0; promos && i < promos.length; i++) if (!promoReady[promos[i].id]) return true;
    return false;
  }

  // Preload each new feed's promo images; a promo may only play once everything it shows has loaded.
  // Images that failed (Wi-Fi blip after a power cut) are retried every minute, no page reload needed.
  function promoTick() {
    var feed = window.SignageFeed, promos = feedPromos(), t = new Date().getTime();
    var changed = feed && feed.version !== promoVersion;
    if (Promo && promos && (changed || (missingPromo(promos) && !preloadBusy && t - preloadAt >= RETRY_MS))) {
      var run = ++preloadRun;
      promoVersion = feed.version;
      preloadBusy = true;
      preloadAt = t;
      Promo.preload(promos, function (ready) {
        if (run !== preloadRun) return; // an older, slower load must not overwrite a newer one
        preloadBusy = false;
        promoReady = ready;
      });
    } else if (changed) promoVersion = feed.version;
    if (forcedPromo && promoReady[forcedPromo] && box && !busy && !fading) {
      for (var i = 0; promos && i < promos.length; i++) {
        if (promos[i].id === forcedPromo) { forcedPromo = null; clearTimeout(nextTimer); busy = true; place(); promoScene(promos[i]); return; }
      }
    }
  }

  function promoScene(promo) {
    var holder = document.createElement('div');
    holder.innerHTML = Promo.renderPromo(promo);
    scene = holder.firstChild;
    box.appendChild(scene);
    video.style.display = 'none';
    isPromo = true;
    box.className = 'on promo';
    hideMenu();
    clearTimeout(guard);
    guard = setTimeout(finish, Promo.CLIP_MS);
  }

  function now() { return new Date().getTime() + offset; }
  function period() { return (interval + logoSeconds) * 1000; }

  function getText(url, done) {
    try {
      var xhr = new XMLHttpRequest();
      xhr.open('GET', url, true);
      xhr.timeout = 10000;
      xhr.onload = function () { done(xhr.status === 200 ? xhr.responseText : null); };
      xhr.onerror = xhr.ontimeout = function () { done(null); };
      xhr.send();
    } catch (err) { done(null); }
  }

  // Measure the TV clock against the server: 3 samples, keep the one with the shortest round trip.
  function syncClock(done, tries) {
    var best = null, left = 3;
    tries = tries || 0;
    function sample() {
      var t0 = new Date().getTime();
      getText('/signage/time?t=' + t0, function (text) {
        var t1 = new Date().getTime(), server = parseFloat(text);
        if (text && server > 0) {
          var rtt = t1 - t0;
          if (!best || rtt < best.rtt) best = { rtt: rtt, offset: server * 1000 + rtt / 2 - t1 };
        }
        left--;
        if (left > 0) setTimeout(sample, 300);
        else if (best) { offset = best.offset; if (done) done(); }
        else if (tries < 20) setTimeout(function () { syncClock(done, tries + 1); }, 5000); // server unreachable: retry
        else if (done) done(); // give up: run on the TV clock rather than never
      });
    }
    sample();
  }

  function build() {
    box = document.createElement('div');
    box.id = 'clipbox';
    video = document.createElement('video');
    video.muted = true;
    video.setAttribute('muted', '');
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');
    video.preload = 'auto';
    box.appendChild(video);
    if (list.indexOf('logo') >= 0) { preload = [new Image(), new Image()]; preload[0].src = LOGO; preload[1].src = LOGO_BG; } // ready before its first entrance
    document.body.appendChild(box);
    video.addEventListener('playing', function () { box.className = 'on'; hideMenu(); });
    video.addEventListener('ended', finish);
    video.addEventListener('error', finish);
  }

  // While the interlude covers the screen, stop painting the menu (snow, lights) underneath it.
  function hideMenu() {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(function () { stage.style.visibility = 'hidden'; }, 900);
  }

  function place() {
    // Same rotation/scale as the menu stage so the clip fills the portrait board.
    var t = stage.style.transform || stage.style.webkitTransform || '';
    box.style.webkitTransform = t;
    box.style.transform = t;
  }

  function logoScene(endsAt) {
    // Kept light for the TV: baked glow/background images, few plain embers, transform/opacity only.
    var html = '', i, dur;
    for (i = 0; i < 16; i++) {
      dur = 4 + Math.random() * 4;
      html += '<i class="ember" style="left:' + Math.floor(Math.random() * 1080) + 'px;-webkit-animation-duration:' + dur +
        's;animation-duration:' + dur + 's;-webkit-animation-delay:' + (-Math.random() * dur) + 's;animation-delay:' +
        (-Math.random() * dur) + 's"></i>';
    }
    html += '<div class="ring"></div><div class="logo"><img src="' + LOGO + '" alt=""></div><div class="rule"></div>';
    scene = document.createElement('div');
    scene.id = 'logoscene';
    scene.innerHTML = html;
    box.appendChild(scene);
    video.style.display = 'none';
    box.className = 'on';
    hideMenu();
    clearTimeout(guard);
    guard = setTimeout(finish, Math.max(1000, endsAt - now()));
  }

  function start(slot, test) {
    if (busy || fading) return; // a forced promo is playing or fading out; finish() schedules the next slot
    var promo = !test && Promo ? Promo.pick(feedPromos(), screen, slot * period(), period(), promoReady) : null;
    if (!promo && !list.length) { setTimeout(scheduleNext, 1000); return; }
    busy = true;
    place();
    if (promo) { promoScene(promo); return; }
    var item = list[slot % list.length];
    if (item === 'logo') { logoScene((test ? now() : slot * period()) + logoSeconds * 1000); return; }
    video.style.display = '';
    video.src = '/signage/menu/clips/' + item;
    try {
      var p = video.play();
      if (p && p['catch']) p['catch'](finish);
    } catch (err) { finish(); return; }
    clearTimeout(guard);
    guard = setTimeout(finish, maxClip * 1000); // never let a stuck clip hide the menu
  }

  // Wait for the next shared slot boundary (server time divisible by the period) and start there.
  function scheduleNext() {
    clearTimeout(nextTimer);
    var p = period(), t = now();
    var slot = Math.floor(t / p) + 1;
    nextTimer = setTimeout(function () { start(slot); }, slot * p - t);
  }

  function finish() {
    if (!busy) return; // ignore late events (e.g. error after src is cleared)
    busy = false;
    clearTimeout(guard);
    clearTimeout(hideTimer);
    stage.style.visibility = '';
    box.className = isPromo ? 'promo' : ''; // promo fades out in 400 ms, the logo/video in 800 ms
    isPromo = false;
    fading = true;
    setTimeout(function () {
      fading = false;
      box.className = '';
      if (scene) { box.removeChild(scene); scene = null; }
      try { video.pause(); } catch (err) {}
      video.removeAttribute('src');
      try { video.load(); } catch (err) {} // release the decoder between clips
      scheduleNext();
    }, 900);
  }

  function loadConfig() {
  getText('/signage/menu/clips.json?t=' + new Date().getTime(), function (text) {
    var cfg = null;
    try { cfg = JSON.parse(text); } catch (err) { cfg = null; }
    if (!cfg || !cfg.screens) { setTimeout(loadConfig, 15000); return; } // network not ready yet (e.g. right after a TV restart)
    list = cfg.screens[screen] || [];
    var forced = /[?&]cliptest=([\w.\-]+)/.exec(location.search); // testing aid: force one clip on this browser only
    if (forced) list = [forced[1]];
    if (!list.length && !Promo) return;
    if (cfg.intervalSeconds > 0) interval = cfg.intervalSeconds;
    if (cfg.maxClipSeconds > 0) maxClip = cfg.maxClipSeconds;
    if (cfg.logoSeconds > 0) logoSeconds = cfg.logoSeconds;
    build();
    promoTick();
    setInterval(promoTick, 2000);
    if (firstDelay) { setTimeout(function () { start(0, true); }, Number(firstDelay[1]) * 1000); return; }
    syncClock(scheduleNext);
    setInterval(function () { syncClock(null); }, 300000); // keep the TV clock offset fresh
  });
  }
  loadConfig();
}());
