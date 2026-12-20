/* franchise.smokys.net v3 — language toggle + inquiry form (POST /api/v1/franchise). */
(() => {
  'use strict';
  const API = 'https://smokys.net/api/v1/franchise';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = document.documentElement;
  const AR = {};
  const lang = () => (root.lang === 'en' ? 'en' : 'ar');
  const T = {
    ar: {
      title: 'امتياز سموكيز جريل هاوس | افتح فرعك — استرداد متوقع خلال ~28 شهراً',
      required: 'يرجى تعبئة كل الحقول بشكل صحيح.',
      short: 'اكتب نبذة لا تقل عن 10 أحرف.',
      email: 'البريد الإلكتروني غير صحيح.',
      net: 'تعذّر الإرسال. تحقّق من الاتصال وحاول مرة أخرى.',
      busy: 'جاري الإرسال…',
      limit: 'أرسلت عدة طلبات. حاول بعد ساعة.',
    },
    en: {
      title: 'Smokys Grill House franchise | Open your branch — ~28-month target payback',
      required: 'Please fill in every field correctly.',
      short: 'Please write at least 10 characters.',
      email: 'That email address is not valid.',
      net: 'Could not send. Check your connection and try again.',
      busy: 'Sending…',
      limit: 'Too many applications. Please try again in an hour.',
    },
  };

  function snapshot() {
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
    document.title = T[l].title;
    try { localStorage.setItem('smokys.lang', l); } catch { /* private mode */ }
  }

  function form() {
    const f = $('[data-form]'), err = $('[data-form-err]'), btn = $('[data-form-btn]');
    const show = (msg) => { err.textContent = msg; err.hidden = false; };
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      err.hidden = true;
      $$('input, textarea', f).forEach((el) => el.setAttribute('aria-invalid', String(!el.checkValidity())));
      const bad = $$('input, textarea', f).find((el) => !el.checkValidity());
      if (bad) {
        const t = T[lang()];
        show(bad.name === 'email' ? t.email : bad.name === 'message' ? t.short : t.required);
        bad.focus();
        return;
      }
      const data = Object.fromEntries(new FormData(f));
      const label = btn.innerHTML;
      btn.disabled = true;
      btn.textContent = T[lang()].busy;
      try {
        const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
        const j = await r.json().catch(() => ({}));
        if (r.ok && j.success) {
          f.hidden = true;
          $('[data-form-ok]').hidden = false;
          $('[data-form-ok]').scrollIntoView({ behavior: 'smooth', block: 'center' });
          return;
        }
        show(r.status === 429 ? T[lang()].limit : (j.message || T[lang()].required));
      } catch {
        show(T[lang()].net);
      } finally {
        btn.disabled = false;
        btn.innerHTML = label;
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    snapshot();
    const q = new URLSearchParams(location.search).get('lang');
    let saved = null;
    try { saved = localStorage.getItem('smokys.lang'); } catch { /* ignore */ }
    if ((q || saved) === 'en') applyLang('en');
    $('[data-lang-toggle]').addEventListener('click', () => applyLang(lang() === 'en' ? 'ar' : 'en'));
    const hdr = $('[data-header]');
    const onScroll = () => hdr.classList.toggle('is-scrolled', window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    const y = $('[data-year]'); if (y) y.textContent = new Date().getFullYear();
    form();
    // scroll reveals
    const rv = [...document.querySelectorAll('.rv')];
    if (!('IntersectionObserver' in window)) { rv.forEach((el) => el.classList.add('is-in')); return; }
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
    rv.forEach((el, i) => { el.style.transitionDelay = `${(i % 4) * 70}ms`; io.observe(el); });
  });
})();
