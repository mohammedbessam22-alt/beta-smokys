// Full-screen video interlude over the menu boards.
// Menu stays still for intervalSeconds, then one clip for this screen plays on top, then the menu returns.
// Config: clips.json  { "intervalSeconds": 30, "maxClipSeconds": 30, "screens": { "1": ["burger.mp4"], ... } }
// Clip files live in /signage/menu/clips/. An empty list for a screen = no interlude (menu only).
// The special entry "logo" plays the animated Smoky's logo scene (CSS, logoSeconds long) instead of a video.
// ES5 only (VIDAA browser).
(function () {
  'use strict';

  var match = /[?&]screen=(\d+)/.exec(location.search);
  var screen = match ? match[1] : '1';
  var stage = document.getElementById('stage');
  var box, video, scene, list = [], index = 0, interval = 30, maxClip = 30, logoSeconds = 8, guard, busy = false, preload;
  var LOGO = '/signage/menu/clips/smokys-logo-glow.png?v=2', LOGO_BG = '/signage/menu/clips/logo-bg.jpg?v=2', hideTimer;
  var firstDelay = /[?&]clipdelay=(\d+)/.exec(location.search); // testing aid: seconds before the first clip

  function getJson(url, done) {
    try {
      var xhr = new XMLHttpRequest();
      xhr.open('GET', url, true);
      xhr.timeout = 10000;
      xhr.onload = function () {
        if (xhr.status !== 200) return done(null);
        try { done(JSON.parse(xhr.responseText)); } catch (err) { done(null); }
      };
      xhr.onerror = xhr.ontimeout = function () { done(null); };
      xhr.send();
    } catch (err) { done(null); }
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

  function logoScene() {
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
    guard = setTimeout(finish, logoSeconds * 1000);
  }

  function start() {
    if (!list.length) return;
    busy = true;
    place();
    var item = list[index % list.length];
    index++;
    if (item === 'logo') { logoScene(); return; }
    video.style.display = '';
    var src = '/signage/menu/clips/' + item;
    video.src = src;
    try {
      var p = video.play();
      if (p && p['catch']) p['catch'](finish);
    } catch (err) { finish(); return; }
    clearTimeout(guard);
    guard = setTimeout(finish, maxClip * 1000); // never let a stuck clip hide the menu
  }

  function finish() {
    if (!busy) return; // ignore late events (e.g. error after src is cleared)
    busy = false;
    clearTimeout(guard);
    clearTimeout(hideTimer);
    stage.style.visibility = '';
    box.className = '';
    setTimeout(function () {
      if (scene) { box.removeChild(scene); scene = null; }
      try { video.pause(); } catch (err) {}
      video.removeAttribute('src');
      try { video.load(); } catch (err) {} // release the decoder between clips
      setTimeout(start, interval * 1000);
    }, 900);
  }

  getJson('/signage/menu/clips.json?t=' + new Date().getTime(), function (cfg) {
    if (!cfg || !cfg.screens) return;
    list = cfg.screens[screen] || [];
    var forced = /[?&]cliptest=([\w.\-]+)/.exec(location.search); // testing aid: force one clip on this browser only
    if (forced) list = [forced[1]];
    if (!list.length) return;
    if (cfg.intervalSeconds > 0) interval = cfg.intervalSeconds;
    if (cfg.maxClipSeconds > 0) maxClip = cfg.maxClipSeconds;
    if (cfg.logoSeconds > 0) logoSeconds = cfg.logoSeconds;
    build();
    setTimeout(start, (firstDelay ? Number(firstDelay[1]) : interval) * 1000);
  });
}());
