// Full-screen video interlude over the menu boards.
// Menu stays still for intervalSeconds, then one clip for this screen plays on top, then the menu returns.
// Config: clips.json  { "intervalSeconds": 30, "maxClipSeconds": 30, "screens": { "1": ["burger.mp4"], ... } }
// Clip files live in /signage/menu/clips/. An empty list for a screen = no interlude (menu only).
// ES5 only (VIDAA browser).
(function () {
  'use strict';

  var match = /[?&]screen=(\d+)/.exec(location.search);
  var screen = match ? match[1] : '1';
  var stage = document.getElementById('stage');
  var box, video, list = [], index = 0, interval = 30, maxClip = 30, guard;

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
    document.body.appendChild(box);
    video.addEventListener('playing', function () { box.className = 'on'; });
    video.addEventListener('ended', finish);
    video.addEventListener('error', finish);
  }

  function place() {
    // Same rotation/scale as the menu stage so the clip fills the portrait board.
    var t = stage.style.transform || stage.style.webkitTransform || '';
    box.style.webkitTransform = t;
    box.style.transform = t;
  }

  function start() {
    if (!list.length) return;
    place();
    var src = '/signage/menu/clips/' + list[index % list.length];
    index++;
    video.src = src;
    try {
      var p = video.play();
      if (p && p['catch']) p['catch'](finish);
    } catch (err) { finish(); return; }
    clearTimeout(guard);
    guard = setTimeout(finish, maxClip * 1000); // never let a stuck clip hide the menu
  }

  function finish() {
    clearTimeout(guard);
    box.className = '';
    setTimeout(function () {
      try { video.pause(); } catch (err) {}
      video.removeAttribute('src');
      try { video.load(); } catch (err) {} // release the decoder between clips
      setTimeout(start, interval * 1000);
    }, 900);
  }

  getJson('/signage/menu/clips.json?t=' + new Date().getTime(), function (cfg) {
    if (!cfg || !cfg.screens) return;
    list = cfg.screens[screen] || [];
    if (!list.length) return;
    if (cfg.intervalSeconds > 0) interval = cfg.intervalSeconds;
    if (cfg.maxClipSeconds > 0) maxClip = cfg.maxClipSeconds;
    build();
    setTimeout(start, interval * 1000);
  });
}());
