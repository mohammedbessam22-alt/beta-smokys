/* Smokys Grill House — site v4 "Fire Blocks". No framework, no build.
   Data: /assets/v2/data/menu.json, refreshed from the POS every 15 min (tools/menu-feed.sh). */
(() => {
  'use strict';

  // ── Branch facts (one place to edit) ───────────────────────────────────────
  const HOURS = { open: '10:00', close: '03:00' }; // Baghdad time; close after midnight
  const ORDER_URL = '/menu/kirkuk';
  const FEED_URL = '/assets/v2/data/menu.json';
  const TILES = 8;
  const NOT_RANKED = new Set(['fries']);
  const SCENE_MS = 7000;

  const CAT_EN = {
    'اطباق الرز والريزو': 'Rice & rizo bowls', 'بوكسات': 'Boxes', 'برجر لحم سميك': 'Thick beef burgers',
    'رابس آند رولز': 'Wraps & rolls', 'كرسبي تشكن برجر': 'Crispy chicken burgers', 'سماش برجر': 'Smash burgers',
    'وجبات خفيفة واطباق جانبية': 'Sides & snacks', 'صحي وسلطات': 'Salads', 'برجر اللحم 300 غرام': '300 g beef burgers',
    'كرسبي تشكن برجر دبل': 'Double crispy chicken', 'المشروبات': 'Drinks', 'الصوصات': 'Sauces', 'اضافات': 'Extras',
  };
  const CAT_LAST = ['المشروبات', 'الصوصات'];
  const CAT_HIDE = new Set(['اضافات']);

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let feed = null;

  // ── Language ───────────────────────────────────────────────────────────────
  const AR = {};
  const lang = () => (root.lang === 'en' ? 'en' : 'ar');
  const en = () => lang() === 'en';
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
    os.restart();
  }

  // ── Formatting ─────────────────────────────────────────────────────────────
  const num = (n) => Math.round(Number(n)).toLocaleString('en-US');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const iqd = () => (en() ? 'IQD' : 'د.ع');
  const titleCase = (s) => String(s).toLowerCase().replace(/(^|\s|-)(\S)/g, (m, a, b) => a + b.toUpperCase());

  /** Shared product name of an item group ("ريزو مدخن" from "ريزو مدخن عادي/دبل"). */
  function productName(p, l = lang()) {
    if (l === 'en') return titleCase(p.headlineEn); // POS names are Arabic; the TV headline is the English name
    const key = 'nameAr';
    const words = p.items.map((i) => String(i[key] || '').split(/\s+/).filter(Boolean));
    let n = words[0].length;
    if (words.length > 1) {
      n = 0;
      while (words.every((w) => w[n] !== undefined && w[n] === words[0][n])) n++;
    }
    const name = words[0].slice(0, n).join(' ');
    return name || p.headlineAr;
  }
  const minPrice = (p) => Math.min(...p.items.map((i) => i.price));
  const ranked = (d) => d.featured.filter((p) => !NOT_RANKED.has(p.key) && p.items && p.items.length);

  // ── Menu ───────────────────────────────────────────────────────────────────
  const COLORS = ['red', 'wood', 'brown', 'white', 'wood', 'red', 'white', 'brown'];
  function renderTiles(d) {
    $('[data-tiles]').innerHTML = ranked(d).slice(0, TILES).map((p, i) => `
      <li class="tile tile--${i === 0 ? 'gold' : COLORS[i % COLORS.length]}${i === 0 ? ' tile--big' : ''} rv">
        <a href="${ORDER_URL}">
          ${i === 0 ? `<span class="tile__rank">${en() ? '#1 most ordered' : 'الأكثر طلباً #1'}</span>` : ''}
          <div class="tile__img">
            <img src="/assets/v2/img/${esc(p.key)}-${i === 0 ? 720 : 400}.webp" width="${i === 0 ? 720 : 400}" height="${i === 0 ? 459 : 290}" loading="lazy" alt="">
          </div>
          <span class="tile__name">${esc(productName(p))}</span>
          ${en() ? '' : `<span class="tile__en" lang="en">${esc(productName(p, 'en'))}</span>`}
          <span class="tile__price"><small>${en() ? 'from' : 'من'}</small>${num(minPrice(p))}<small>${iqd()}</small></span>
        </a>
      </li>`).join('');
    reveal($$('[data-tiles] .rv'));
  }
  function renderTicker(d) {
    const names = ranked(d).slice(0, 10).map((p) => `<span>${esc(productName(p))}</span>`).join('');
    $('[data-ticker]').innerHTML = names + names;
  }
  function renderCats(d) {
    const cats = d.categories.filter((c) => !CAT_HIDE.has(c.nameAr)).sort((a, b) => {
      const la = CAT_LAST.indexOf(a.nameAr), lb = CAT_LAST.indexOf(b.nameAr);
      if (la !== lb) return (la === -1 ? -1 : la) - (lb === -1 ? -1 : lb);
      return b.sold60 - a.sold60;
    });
    $('[data-cats]').innerHTML = cats.map((c) => `
      <li><a href="${ORDER_URL}"><b>${esc(en() ? (CAT_EN[c.nameAr] || c.name) : c.nameAr)}</b>
        <span>${en() ? `${c.items} items · from ${num(c.minPrice)} IQD` : `${c.items} أصناف · من ${num(c.minPrice)} د.ع`}</span></a></li>`).join('');
    const total = d.categories.reduce((s, c) => s + c.items, 0);
    const el = $('[data-count-items]');
    if (el && total >= 20) el.textContent = `+${Math.floor(total / 10) * 10}`;
  }
  // Hero = the signature dish (Crispy Roll Chicken), price live from the POS
  function renderHero(d) {
    const sig = d.signature;
    if (!sig || !sig.minPrice) return;
    $('[data-hero-name]').textContent = en() ? 'Signature' : 'طبقنا المميز';
    $('[data-hero-price]').textContent = `${en() ? 'from' : 'من'} ${num(sig.minPrice)}`;
    $('[data-hero-tag]').hidden = false;
  }
  // New category spotlight: smash burgers, live prices
  function renderSmash(d) {
    const list = d.featured.filter((p) => /smash/.test(p.key) && p.items && p.items.length).sort((a, b) => b.sold60 - a.sold60).slice(0, 3);
    $('[data-smash]').innerHTML = list.map((p) => `
      <li class="smash__item rv"><a href="${ORDER_URL}">
        <img src="/assets/v2/img/${esc(p.key)}-400.webp" width="400" height="290" alt="" loading="lazy">
        <span class="smash__name">${esc(productName(p))}</span>
        <span class="smash__price">${en() ? 'from' : 'من'} ${num(minPrice(p))} ${iqd()}</span>
      </a></li>`).join('');
    reveal($$('[data-smash] .rv'));
    const c = d.categories.find((x) => x.nameAr === 'سماش برجر');
    $('[data-smash-cat]').textContent = c ? (en() ? `${c.items} smash burgers · from ${num(c.minPrice)} IQD` : `${c.items} صنف سماش · من ${num(c.minPrice)} د.ع`) : '';
  }

  function render(d) { renderTiles(d); renderCats(d); renderHero(d); renderTicker(d); renderSmash(d); }

  function skeleton() {
    $('[data-tiles]').innerHTML = Array.from({ length: 4 }, () =>
      '<li class="tile tile--ghost" aria-hidden="true"><div></div></li>').join('');
  }
  async function load() {
    skeleton();
    try {
      const r = await fetch(FEED_URL, { cache: 'no-cache' });
      if (!r.ok) throw new Error(r.status);
      feed = await r.json();
      render(feed);
      renderStatus();
      os.restart();
    } catch {
      $('[data-tiles]').innerHTML = `<li><a class="link-arrow" href="${ORDER_URL}">${en() ? 'Open the full menu' : 'افتح القائمة الكاملة'}</a></li>`;
    }
  }

  // ── Open now (Baghdad time) ────────────────────────────────────────────────
  function baghdad(date = new Date()) {
    const p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Baghdad', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(date);
    return { h: +p.find((x) => x.type === 'hour').value, m: +p.find((x) => x.type === 'minute').value };
  }
  const toMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
  function isOpenNow() {
    const { h, m } = baghdad(); const now = h * 60 + m, o = toMin(HOURS.open), c = toMin(HOURS.close);
    return c > o ? now >= o && now < c : now >= o || now < c;
  }
  function fmtTime(hhmm) {
    const [h, m] = hhmm.split(':').map(Number);
    const h12 = ((h + 11) % 12) + 1;
    const suf = en() ? (h < 12 ? 'AM' : 'PM') : (h < 5 ? 'فجراً' : h < 12 ? 'صباحاً' : h < 17 ? 'ظهراً' : 'مساءً');
    return `${h12}${m ? ':' + String(m).padStart(2, '0') : ''} ${suf}`;
  }
  function renderStatus() {
    const open = isOpenNow();
    const ordering = !feed || feed.branch?.orderingOpen !== false;
    const hours = en() ? `Every day, ${fmtTime(HOURS.open)} – ${fmtTime(HOURS.close)}` : `يومياً من ${fmtTime(HOURS.open)} حتى ${fmtTime(HOURS.close)}`;
    $('[data-hours]').textContent = hours;
    const txt = open
      ? (en() ? `Kirkuk · Open now until ${fmtTime(HOURS.close)}${ordering ? ' · Online orders on' : ''}` : `فرع كركوك · مفتوح الآن حتى ${fmtTime(HOURS.close)}${ordering ? ' · نستقبل الطلبات أونلاين' : ''}`)
      : (en() ? `Kirkuk · Closed · Opens ${fmtTime(HOURS.open)}` : `فرع كركوك · مغلق · نفتح ${fmtTime(HOURS.open)}`);
    $('[data-status-text]').textContent = txt;
    $('[data-status]').classList.toggle('is-open', open);
    const s2 = $('[data-status-2]');
    if (s2) s2.textContent = open ? (en() ? 'Open now' : 'مفتوح الآن') : (en() ? 'Closed now' : 'مغلق الآن');
  }

  // ── Operating-system showcase ──────────────────────────────────────────────
  const FP = '<svg viewBox="0 0 64 64"><path d="M16 46c-2-5-3-10-2-15 2-10 9-17 18-17s16 6 18 15"/><path d="M22 52c-3-5-4-10-3-15 1-6 6-11 13-11 6 0 11 5 11 11v4"/><path d="M31 58c-3-5-5-11-5-18 0-3 3-6 6-6s5 3 5 6c0 6 2 11 5 15"/><path d="M43 52c-1-4-1-8-1-12"/><path d="M50 44c1-4 1-8 0-12"/></svg>';
  const pill = (cls, text, attr = '') => `<span class="pill ${cls}" ${attr}><i></i><span>${text}</span></span>`;
  const dishes = () => {
    const list = feed ? ranked(feed) : [];
    const fallback = [
      { key: 'smoked-rizo', ar: 'ريزو مدخن', en: 'Smoked Rizo', price: 6500 },
      { key: 'classic-burger', ar: 'كلاسيك برجر', en: 'Classic Burger', price: 6000 },
      { key: 'loaded-box', ar: 'لودد بوكس', en: 'Loaded Box', price: 6000 },
      { key: 'chicken-wrapper', ar: 'تشكن رابر', en: 'Chicken Wrapper', price: 5000 },
    ];
    if (list.length < 4) return fallback;
    return list.slice(0, 4).map((p) => ({ key: p.key, ar: productName(p, 'ar'), en: productName(p, 'en'), price: minPrice(p) }));
  };
  const dn = (d) => (en() ? d.en : d.ar);
  const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

  /** Each scene: build(screen) returns a list of [ms, step] played in order. */
  const SCENES = {
    pos: {
      app: 'Smokys POS',
      build(sc) {
        const d = dishes(); const items = [d[0], d[1], d[2]];
        sc.innerHTML = `<div class="sc sc-pos">
          <div class="pos-top"><span class="lbl">${en() ? 'Order #2417 · Takeaway' : 'طلب #2417 · سفري'}</span>
            ${pill('', en() ? 'Offline · orders saved' : 'بدون إنترنت · الطلبات محفوظة', 'data-net')}</div>
          <div class="panel"><div class="pos-lines" data-lines></div>
            <div class="pos-total"><span>${en() ? 'Total' : 'المجموع'}</span><span data-total>0 ${iqd()}</span></div>
            <div class="pos-pay" data-pay>${en() ? 'Pay' : 'دفع'}</div></div>
          <div class="pos-side" data-side><span class="lbl">${en() ? 'Kitchen printer' : 'طابعة المطبخ'}</span></div></div>`;
        let total = 0;
        const add = (it) => () => {
          total += it.price;
          $('[data-lines]', sc).insertAdjacentHTML('beforeend', `<div class="pos-line in"><span><em>1×</em>${esc(dn(it))}</span><b>${num(it.price)}</b></div>`);
          $('[data-total]', sc).textContent = `${num(total)} ${iqd()}`;
        };
        return [
          [500, add(items[0])], [700, add(items[1])], [700, add(items[2])],
          [900, () => { const b = $('[data-pay]', sc); b.classList.add('is-done'); b.textContent = en() ? 'Paid ✓' : 'تم الدفع ✓'; }],
          [300, () => $('[data-side]', sc).insertAdjacentHTML('beforeend', `<div class="ticket"><b>${en() ? 'KITCHEN · #2417' : 'المطبخ · #2417'}</b>${items.map((i) => `1× ${esc(dn(i))}`).join('<br>')}</div>`)],
          [1400, () => { const n = $('[data-net]', sc); n.classList.add('is-ok'); n.lastElementChild.textContent = en() ? 'Back online · synced with HQ' : 'رجع الإنترنت · تمت المزامنة مع الإدارة'; }],
        ];
      },
    },
    kds: {
      app: 'Smokys KDS',
      build(sc) {
        const d = dishes();
        const t = [{ id: 2415, s: 220, it: [d[0], d[2]] }, { id: 2416, s: 430, it: [d[1]] }, { id: 2414, s: 716, it: [d[3], d[0]] }];
        const card = (o, extra = '') => `<div class="kt ${extra}" data-kt="${o.id}"><div class="kt__hd"><span>#${o.id}</span><span class="kt__time" data-time>${mmss(o.s)}</span></div>
          <ul>${o.it.map((i) => `<li>1× ${esc(dn(i))}</li>`).join('')}</ul></div>`;
        sc.innerHTML = `<div class="sc sc-kds"><div class="kds-top"><span class="lbl">${en() ? 'Kitchen · 3 open orders' : 'المطبخ · 3 طلبات مفتوحة'}</span>
          ${pill('is-ok', en() ? 'All on time' : 'كل الطلبات بالوقت', 'data-alert')}</div>
          <div class="kds-cols" data-cols>${t.map((o) => card(o)).join('')}</div></div>`;
        const tick = () => t.forEach((o) => {
          o.s += 1; const el = $(`[data-kt="${o.id}"]`, sc); if (!el) return;
          $('[data-time]', el).textContent = mmss(o.s);
          if (o.s >= 720 && !el.classList.contains('is-late')) {
            el.classList.add('is-late');
            const a = $('[data-alert]', sc); a.classList.remove('is-ok'); a.classList.add('is-bad');
            a.lastElementChild.textContent = en() ? `Late order #${o.id}` : `تنبيه: الطلب #${o.id} متأخر`;
          }
        });
        const steps = [];
        for (let i = 0; i < 6; i++) steps.push([1000, tick]);
        steps.splice(2, 0, [0, () => { const el = $('[data-kt="2415"]', sc); el.classList.add('is-ready'); $('[data-time]', el).textContent = en() ? 'Ready' : 'جاهز'; t[0].s = -99999; }]);
        steps.splice(4, 0, [0, () => $('[data-kt="2415"]', sc).classList.add('is-out')]);
        steps.splice(6, 0, [0, () => {
          $('[data-kt="2415"]', sc).remove();
          const o = { id: 2417, s: 5, it: [d[0], d[1], d[2]] }; t.push(o);
          $('[data-cols]', sc).insertAdjacentHTML('beforeend', card(o, 'in'));
        }]);
        return steps;
      },
    },
    att: {
      app: 'Smokys HR',
      build(sc) {
        const rows = en()
          ? [['Cashier', '09:58', 'is-ok', 'On time'], ['Kitchen', '10:01', 'is-ok', 'On time'], ['Service', '10:09', 'is-bad', '9 min late']]
          : [['الكاشير', '09:58', 'is-ok', 'بالوقت'], ['المطبخ', '10:01', 'is-ok', 'بالوقت'], ['الخدمة', '10:09', 'is-bad', 'تأخير 9 د']];
        sc.innerHTML = `<div class="sc sc-att">
          <div class="att-top"><span class="lbl">${en() ? 'Today · Kirkuk branch' : 'اليوم · فرع كركوك'}</span>${pill('is-ok', '', 'data-count')}</div>
          <div class="att-pad">${FP}<p>${en() ? 'Place finger' : 'ضع إصبعك'}</p></div>
          <div><div class="att-log" data-log></div><div data-slip></div></div></div>`;
        let n = 0;
        const count = () => { $('[data-count]', sc).lastElementChild.textContent = en() ? `Checked in ${n} / 5` : `حضور ${n} / 5`; };
        count();
        const add = (r) => () => {
          n++; count();
          $('[data-log]', sc).insertAdjacentHTML('beforeend', `<div class="att-row in"><span>${r[0]}</span><b>${r[1]}</b>${pill(r[2], r[3])}</div>`);
        };
        return [
          [700, add(rows[0])], [1300, add(rows[1])], [1300, add(rows[2])],
          [1200, () => $('[data-slip]', sc).innerHTML = `<div class="panel att-slip in"><span class="lbl">${en() ? 'Payslip · applied automatically' : 'قسيمة الراتب · يُطبَّق تلقائياً'}</span>
            <p class="neg"><span>${en() ? 'Lateness deduction' : 'خصم تأخير'}</span><b>${en() ? '9 min · reason attached' : '9 دقائق · مع السبب'}</b></p></div>`],
        ];
      },
    },
    tv: {
      app: 'Smokys Signage',
      build(sc) {
        const d = dishes();
        sc.innerHTML = `<div class="sc sc-tv">
          <div class="tv" data-tv><div class="tv__board">${d.slice(0, 3).map((i) => `<div class="tv__item">
            <img src="/assets/v2/img/${esc(i.key)}-400.webp" alt="" width="400" height="290"><b>${esc(dn(i))}</b><span>${num(i.price)}</span></div>`).join('')}</div>
            <div class="tv__promo"><img src="/assets/v2/img/${esc(d[0].key)}-720.webp" alt="" width="720" height="459">
              <div><h4>${esc(dn(d[0]))}</h4><p>${en() ? 'Most ordered in Kirkuk' : 'الأكثر طلباً في كركوك'} · ${num(d[0].price)} ${iqd()}</p></div></div></div>
          <div class="tv-foot"><span class="lbl">${en() ? 'Screen 1 · Kirkuk' : 'الشاشة 1 · كركوك'}</span>${pill('is-ok', en() ? 'Live prices from the POS' : 'أسعار حيّة من نظام البيع', 'data-sync')}</div></div>`;
        return [
          [2600, () => $('[data-tv]', sc).classList.add('is-promo')],
          [2400, () => {
            $('[data-tv]', sc).classList.remove('is-promo');
            $$('.tv__item span', sc).forEach((s) => s.classList.add('is-new'));
            $('[data-sync]', sc).lastElementChild.textContent = en() ? 'Prices updated ✓' : 'تم تحديث الأسعار ✓';
          }],
        ];
      },
    },
  };

  const os = (() => {
    let box, tabs, screen, timers = [], idx = 0, visible = false, started = false;
    const clear = () => { timers.forEach(clearTimeout); timers = []; };
    function play(i, focus = false) {
      if (!box) return;
      clear();
      idx = (i + tabs.length) % tabs.length;
      tabs.forEach((t, k) => {
        const on = k === idx;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        const bar = $('.os__bar i', t); bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = '';
      });
      if (focus) tabs[idx].focus();
      const scene = SCENES[tabs[idx].dataset.scene];
      $('[data-os-panel]').setAttribute('aria-labelledby', tabs[idx].id);
      $('[data-os-app]').textContent = scene.app;
      const steps = scene.build(screen);
      if (reduced) { steps.forEach(([, fn]) => fn()); return; }
      let at = 0;
      steps.forEach(([ms, fn]) => { at += ms; timers.push(setTimeout(fn, at)); });
      if (visible) timers.push(setTimeout(() => play(idx + 1), SCENE_MS));
    }
    function setVisible(v) {
      visible = v;
      box.classList.toggle('is-paused', !v);
      if (v) play(idx); else clear();
    }
    function clock() {
      const el = $('[data-os-clock]'); if (!el) return;
      const { h, m } = baghdad(); el.textContent = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    }
    return {
      init() {
        box = $('[data-os]'); if (!box) return;
        tabs = $$('.os__tab', box); screen = $('[data-os-screen]');
        box.style.setProperty('--os-dur', `${SCENE_MS}ms`);
        tabs.forEach((t, k) => t.addEventListener('click', () => play(k)));
        $('.os__tabs', box).addEventListener('keydown', (e) => {
          const fwd = root.dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight', back = root.dir === 'rtl' ? 'ArrowRight' : 'ArrowLeft';
          if ([fwd, 'ArrowDown'].includes(e.key)) { e.preventDefault(); play(idx + 1, true); }
          if ([back, 'ArrowUp'].includes(e.key)) { e.preventDefault(); play(idx - 1, true); }
        });
        clock(); setInterval(clock, 30_000);
        started = true;
        if ('IntersectionObserver' in window && !reduced) {
          new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.25 }).observe(box);
        } else { visible = !reduced; play(0); }
        document.addEventListener('visibilitychange', () => { if (document.hidden) { clear(); box.classList.add('is-paused'); } else if (visible) setVisible(true); });
        play(0);
      },
      restart() { if (started) play(idx); },
    };
  })();

  let revealIO = null;
  function reveal(els) {
    if (!revealIO) { els.forEach((el) => el.classList.add('is-in')); return; }
    els.forEach((el, k) => { el.style.transitionDelay = `${(k % 4) * 60}ms`; revealIO.observe(el); });
  }

  // ── Chrome: header, mobile bar, reveals ────────────────────────────────────
  function chrome() {
    const hdr = $('[data-header]'), bar = $('[data-bar]'), hero = $('.hero');
    const onScroll = () => hdr.classList.toggle('is-scrolled', window.scrollY > 8);
    onScroll(); window.addEventListener('scroll', onScroll, { passive: true });
    if (!('IntersectionObserver' in window)) { bar.classList.add('is-on'); $$('.rv').forEach((el) => el.classList.add('is-in')); return; }
    new IntersectionObserver(([e]) => bar.classList.toggle('is-on', !e.isIntersecting), { threshold: 0.1 }).observe(hero);
    revealIO = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); revealIO.unobserve(e.target); } }), { rootMargin: '0px 0px -6% 0px' });
    reveal($$('.rv'));
  }

  document.addEventListener('DOMContentLoaded', () => {
    snapshotArabic();
    os.init();
    const q = new URLSearchParams(location.search).get('lang');
    let saved = null;
    try { saved = localStorage.getItem('smokys.lang'); } catch { /* ignore */ }
    if ((q === 'en' || q === 'ar' ? q : saved) === 'en') applyLang('en');
    $('[data-lang-toggle]').addEventListener('click', () => applyLang(en() ? 'ar' : 'en'));
    const y = $('[data-year]'); if (y) y.textContent = new Date().getFullYear();
    chrome();
    renderStatus();
    load();
    setInterval(renderStatus, 60_000);
  });
})();
