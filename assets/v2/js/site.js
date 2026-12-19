/* Smokys Grill House — website v2. No framework, no build.
   Data: /assets/v2/data/menu.json, refreshed from the POS every 15 min (tools/menu-feed.sh). */
(() => {
  'use strict';

  // ── Branch facts (one place to edit) ───────────────────────────────────────
  // Hours in Baghdad time. 03:00 = after midnight (closing next day).
  const HOURS = { open: '10:00', close: '03:00' };
  const ORDER_URL = '/menu/kirkuk';
  const FEED_URL = '/assets/v2/data/menu.json';
  const VISIBLE_CARDS = 6;
  const MAX_CARDS = 12;
  // Sides are shown under the menu categories, not ranked as dishes.
  const NOT_RANKED = new Set(['fries']);

  const CAT_EN = {
    'اطباق الرز والريزو': 'Rice & rizo bowls',
    'بوكسات': 'Boxes',
    'برجر لحم سميك': 'Thick beef burgers',
    'رابس آند رولز': 'Wraps & rolls',
    'كرسبي تشكن برجر': 'Crispy chicken burgers',
    'سماش برجر': 'Smash burgers',
    'وجبات خفيفة واطباق جانبية': 'Sides & snacks',
    'صحي وسلطات': 'Salads',
    'برجر اللحم 300 غرام': '300 g beef burgers',
    'كرسبي تشكن برجر دبل': 'Double crispy chicken',
    'المشروبات': 'Drinks',
    'الصوصات': 'Sauces',
    'اضافات': 'Extras',
  };
  // Shown after the dishes, whatever they sell.
  const CAT_LAST = ['المشروبات', 'الصوصات'];
  // Add-ons, not something to browse by.
  const CAT_HIDE = new Set(['اضافات']);

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;
  let feed = null;

  // ── Language ───────────────────────────────────────────────────────────────
  const AR = {};
  function lang() { return root.lang === 'en' ? 'en' : 'ar'; }
  function snapshotArabic() {
    $$('[data-en]').forEach((el, i) => { el.dataset.i = i; AR[i] = el.innerHTML; });
    $$('[data-en-alt]').forEach((el) => { el.dataset.arAlt = el.alt; });
    $$('[data-en-aria]').forEach((el) => { el.dataset.arAria = el.getAttribute('aria-label') || ''; });
  }
  function applyLang(l) {
    root.lang = l;
    root.dir = l === 'en' ? 'ltr' : 'rtl';
    $$('[data-en]').forEach((el) => { el.innerHTML = l === 'en' ? el.dataset.en : AR[el.dataset.i]; });
    $$('[data-en-alt]').forEach((el) => { el.alt = l === 'en' ? el.dataset.enAlt : el.dataset.arAlt; });
    $$('[data-en-aria]').forEach((el) => { el.setAttribute('aria-label', l === 'en' ? el.dataset.enAria : el.dataset.arAria); });
    document.title = l === 'en'
      ? 'Smokys Grill House Kirkuk | Rizo, smash burgers, crispy chicken — order online'
      : 'سموكيز جريل هاوس كركوك | ريزو، سماش برجر، كرسبي تشكن — اطلب أونلاين';
    try { localStorage.setItem('smokys.lang', l); } catch { /* private mode */ }
    if (feed) render(feed);
    renderStatus();
  }

  // ── Formatting ─────────────────────────────────────────────────────────────
  const num = (n) => Math.round(Number(n)).toLocaleString('en-US');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const iqd = () => (lang() === 'en' ? 'IQD' : 'د.ع');

  /** Split item names into the shared product name and what differs (single / double…). */
  function split(items, key) {
    const words = items.map((i) => String(i[key] || '').replace(/[’']/g, "'").split(/\s+/).filter(Boolean));
    let common = 0;
    if (words.length > 1) {
      while (words.every((w) => w[common] !== undefined && w[common] === words[0][common])) common++;
    } else {
      common = words[0].length;
    }
    return {
      title: words[0].slice(0, common).join(' '),
      variants: items.length < 2 ? [] : items.map((it, k) => ({
        label: words[k].slice(common).join(' ') || (lang() === 'en' ? 'Regular' : 'عادي'),
        price: it.price,
      })),
    };
  }

  // ── Render: best sellers ───────────────────────────────────────────────────
  function card(p, rank, extra) {
    const en = lang() === 'en';
    const minPrice = Math.min(...p.items.map((i) => i.price));
    const parts = split(p.items, en ? 'name' : 'nameAr');
    const opts = parts.variants;
    // The POS item name ("ريزو مدخن"); the short TV headline only if names share no word.
    const title = parts.title || (en ? p.headlineEn : p.headlineAr);
    const sub = en ? '' : p.taglineAr;
    return `
      <li class="card${extra ? ' is-extra' : ''}">
        <span class="card__rank" aria-label="${en ? 'Rank' : 'الترتيب'} ${rank}">#${rank}</span>
        <div class="card__img">
          <img src="/assets/v2/img/${esc(p.key)}-400.webp" srcset="/assets/v2/img/${esc(p.key)}-400.webp 400w, /assets/v2/img/${esc(p.key)}-720.webp 720w"
               sizes="(min-width:1080px) 340px, (min-width:560px) 45vw, 90vw" width="400" height="290" loading="lazy" alt="${esc(title)}">
        </div>
        <h3 class="card__name">${esc(title)}</h3>
        ${en ? '' : `<span class="card__en" lang="en" dir="ltr">${esc(p.headlineEn)}</span>`}
        ${sub ? `<p class="card__tag">${esc(sub)}</p>` : ''}
        ${opts.length ? `<div class="card__opts">${opts.map((o) => `<span class="opt">${esc(o.label)} <b>${num(o.price)}</b></span>`).join('')}</div>` : ''}
        <div class="card__foot">
          <p class="price"><small>${en ? 'from' : 'من'}</small><b>${num(minPrice)}</b><small>${iqd()}</small></p>
          <a class="btn btn--ember btn--sm" href="${ORDER_URL}" data-order>${en ? 'Order' : 'اطلب'}</a>
        </div>
      </li>`;
  }

  function renderCards(d) {
    const list = $('[data-cards]');
    const ranked = d.featured.filter((p) => !NOT_RANKED.has(p.key) && p.items && p.items.length).slice(0, MAX_CARDS);
    list.innerHTML = ranked.map((p, i) => card(p, i + 1, i >= VISIBLE_CARDS)).join('');
    const more = $('[data-more]');
    more.hidden = ranked.length <= VISIBLE_CARDS || list.classList.contains('is-open');
  }

  // ── Render: categories ─────────────────────────────────────────────────────
  function renderCats(d) {
    const en = lang() === 'en';
    const cats = d.categories.filter((c) => !CAT_HIDE.has(c.nameAr)).sort((a, b) => {
      const la = CAT_LAST.indexOf(a.nameAr), lb = CAT_LAST.indexOf(b.nameAr);
      if (la !== lb) return (la === -1 ? -1 : la) - (lb === -1 ? -1 : lb) || 0;
      return b.sold60 - a.sold60;
    });
    $('[data-cats]').innerHTML = cats.map((c, i) => `
      <li class="cat${i < 2 ? ' cat--top' : ''}">
        <a href="${ORDER_URL}" data-order>
          <span class="cat__name">${esc(en ? (CAT_EN[c.nameAr] || c.name) : c.nameAr)}</span>
          <span class="cat__meta">${en ? `${c.items} items · from <b>${num(c.minPrice)}</b> IQD` : `${c.items} أصناف · من <b>${num(c.minPrice)}</b> د.ع`}</span>
        </a>
      </li>`).join('');
  }

  function renderHero(d) {
    const rizo = d.featured.find((p) => p.key === 'smoked-rizo') || d.featured[0];
    if (!rizo) return;
    $('[data-hero-price-value]').textContent = num(Math.min(...rizo.items.map((i) => i.price)));
    $('[data-hero-price]').hidden = false;
  }

  // Menu-TV demo: the top 3 dishes with today's prices, like the real screens.
  function renderTv(d) {
    const tv = $('[data-tv]');
    if (!tv) return;
    const en = lang() === 'en';
    const top = d.featured.filter((p) => !NOT_RANKED.has(p.key) && p.items && p.items.length).slice(0, 3);
    if (top.length < 3) return;
    tv.innerHTML = top.map((p) => `
      <div class="tv__s">
        <img src="/assets/v2/img/${esc(p.key)}-400.webp" alt="" width="400" height="290" loading="lazy">
        <p>${esc(en ? p.headlineEn : p.headlineAr)}<b>${num(Math.min(...p.items.map((i) => i.price)))}</b><small>${iqd()}</small></p>
      </div>`).join('');
  }

  function render(d) {
    renderCards(d);
    renderCats(d);
    renderHero(d);
    renderTv(d);
  }

  // ── Open now (Baghdad time) ────────────────────────────────────────────────
  function baghdadMinutes(date = new Date()) {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Baghdad', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(date);
    const h = Number(parts.find((p) => p.type === 'hour').value), m = Number(parts.find((p) => p.type === 'minute').value);
    return h * 60 + m;
  }
  const toMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
  function isOpenNow() {
    const now = baghdadMinutes(), o = toMin(HOURS.open), c = toMin(HOURS.close);
    return c > o ? now >= o && now < c : now >= o || now < c;
  }
  function fmtTime(hhmm) {
    const [h, m] = hhmm.split(':').map(Number);
    const en = lang() === 'en';
    const h12 = ((h + 11) % 12) + 1;
    const suffix = en ? (h < 12 ? 'AM' : 'PM') : (h < 5 ? 'فجراً' : h < 12 ? 'صباحاً' : h < 17 ? 'ظهراً' : 'مساءً');
    return `${h12}${m ? ':' + String(m).padStart(2, '0') : ''} ${suffix}`;
  }
  function renderStatus() {
    const en = lang() === 'en';
    $('[data-hours]').textContent = en
      ? `Every day, ${fmtTime(HOURS.open)} – ${fmtTime(HOURS.close)}`
      : `يومياً من ${fmtTime(HOURS.open)} حتى ${fmtTime(HOURS.close)}`;
    const el = $('[data-status]');
    const open = isOpenNow();
    const ordering = !feed || feed.branch?.orderingOpen !== false;
    el.classList.toggle('is-open', open && ordering);
    $('[data-status-text]').textContent = open
      ? (ordering ? (en ? 'Open now · taking online orders' : 'مفتوح الآن · نستقبل الطلبات أونلاين') : (en ? 'Open now' : 'مفتوح الآن'))
      : (en ? `Closed · opens ${fmtTime(HOURS.open)}` : `مغلق الآن · نفتح ${fmtTime(HOURS.open)}`);
    el.hidden = false;
  }

  // ── Loading the feed ───────────────────────────────────────────────────────
  function skeleton() {
    $('[data-cards]').innerHTML = Array.from({ length: 3 }, () => '<li class="card card--ghost" aria-hidden="true"></li>').join('');
  }
  async function load() {
    skeleton();
    try {
      const r = await fetch(FEED_URL, { cache: 'no-cache' });
      if (!r.ok) throw new Error(r.status);
      feed = await r.json();
      render(feed);
      renderStatus();
    } catch {
      $('[data-cards]').innerHTML = `<li class="card"><p class="card__tag">${lang() === 'en'
        ? 'Could not load the menu right now.' : 'تعذّر تحميل القائمة حالياً.'} <a href="${ORDER_URL}">${lang() === 'en' ? 'Open the full menu' : 'افتح القائمة الكاملة'}</a></p></li>`;
    }
  }

  // ── Chrome: header shadow, mobile order bar ────────────────────────────────
  function chrome() {
    const hdr = $('[data-header]'), bar = $('[data-bar]'), hero = $('.hero');
    const onScroll = () => hdr.classList.toggle('is-scrolled', window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    // Run the systems animations only while they are on screen.
    const sys = $('.systems');
    if (sys) {
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(([e]) => sys.classList.toggle('is-live', e.isIntersecting), { rootMargin: '80px' }).observe(sys);
      } else {
        sys.classList.add('is-live');
      }
    }
    if ('IntersectionObserver' in window && hero) {
      new IntersectionObserver(([e]) => bar.classList.toggle('is-on', !e.isIntersecting), { threshold: 0.15 }).observe(hero);
    } else {
      bar.classList.add('is-on');
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    snapshotArabic();
    const q = new URLSearchParams(location.search).get('lang');
    let saved = null;
    try { saved = localStorage.getItem('smokys.lang'); } catch { /* ignore */ }
    const start = q === 'en' || q === 'ar' ? q : saved === 'en' ? 'en' : 'ar';
    if (start === 'en') applyLang('en');

    $('[data-lang-toggle]').addEventListener('click', () => applyLang(lang() === 'en' ? 'ar' : 'en'));
    $('[data-more]').addEventListener('click', (e) => {
      $('[data-cards]').classList.add('is-open');
      e.currentTarget.hidden = true;
    });
    const y = $('[data-year]'); if (y) y.textContent = new Date().getFullYear();

    chrome();
    renderStatus();
    load();
    setInterval(renderStatus, 60_000);
  });
})();
