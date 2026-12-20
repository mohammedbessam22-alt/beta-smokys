# Smokys website — resume notes (last session 2026-12-20)

Static vanilla HTML/CSS/JS, served by nginx from `/var/www/website` at **www.smokys.net** (and smokys.net).
Repo owner: `ubuntu`. Run git as `sudo -u ubuntu git …`. Remote `origin` = `git@github-website:mohammedbessam22-alt/beta-smokys.git`
(write deploy key `/home/ubuntu/.ssh/github_website`). Last pushed commit: `42fbb2e`.

## What is live
| Page | File | Preview (noindex) |
|---|---|---|
| Home | `index.html` | `preview/index.html` → /preview/ |
| Franchise | `franchise/index.html` → /franchise/ | `preview/franchise/index.html` → /preview/franchise/ |

- **franchise.smokys.net** 301-redirects to www.smokys.net/franchise/ (nginx `/etc/nginx/sites-available/pos`).
  `/var/www/franchise` is kept only for rollback and for certbot's ACME path.
- Workflow: edit the **preview** first, show the owner the link, then on the owner's OK copy it to the live file.
  Remove `<meta name="robots" content="noindex">` and change `/preview/` links back. Then commit and push.

## Design: "v4", the owner's interior design language
- Source: the owner's interior design PDF `/root/سموكيز.pdf` (Mudanya Decor renders).
  The renders are in `assets/v4/img/place/*-{800,1600}.webp`.
- Palette:
  - charcoal `#232220`
  - army green `#3B4730` (header, storefront)
  - wood `#7A5235`
  - **cognac buttons `#C27A3F` with charcoal text** (contrast 4.65)
  - concrete `#D9D5CE` / `#E6E3DD`
  - white LED-line motif `.led`
- CSS: `assets/v4/css/site.css`. Tokens are remapped in later blocks at the end of the file, so read to the bottom.
  Franchise-only styles: `assets/v4/css/franchise.css`.
- JS: `assets/v4/js/site.js` (menu feed, tiles, ticker, hero price, smash section, systems demo, language toggle).
  `assets/v4/js/franchise.js` (language toggle and form, POST to `https://smokys.net/api/v1/franchise`, which emails info@smokys.net).
- Bump `?v=` on CSS/JS links after every change. Current: `site.css?v=15`, `franchise.css?v=2`, `site.js?v=4`.
- Fonts: Noto Kufi Arabic / Noto Sans Arabic (Arabic), Bebas Neue / Source Sans 3 (English). Arabic is the default; `?lang=en` switches to English.

## Home page sections
1. Hero: the interior render as background, with the **signature dish Crispy Roll Chicken**.
   - Image: `assets/v4/img/crispy-roll-chicken-*.webp`, 4× upscaled from the owner's HD photo.
   - The script that made it: `/root/vidaa-signage/photos-hq/hero_roll.py`.
2. Smash burger "new category" spotlight (live prices).
3. Menu bento (8 best sellers from the feed) and categories.
4. How to order.
5. Systems demo (POS/KDS/HR/signage).
6. Franchise teaser (~28-month *target* payback, with a not-guaranteed disclaimer).
7. "مكاننا" (Our place) gallery.
8. Visit.
9. Footer.

The navbar has an admin login button (`.hdr__admin` → `/pos/`). The AI chat widget was **removed** ("for now"); `webchat-widget.js` is still in the repo folder.

## Live menu data
`tools/menu-feed.sh` runs from cron every 15 min as ubuntu and writes `assets/v2/data/menu.json` from the POS database.
- Content: featured promos, categories, branch open state, and a `signature` block.
- The signature price is 8,000, from item ITM-000094. The owner confirmed this price.

## Owner decisions / rejected
- Kirkuk only. Arabic first. Online ordering first. No real sales figures. Investment amounts only after an inquiry.
- Rejected:
  - v2 ("cheap AI look")
  - v3 editorial
  - v4 red/gold
  - **generated brick textures** (SVG and procedural). Use real photos/renders only.
- The owner wants "a little modern, not too much", with branded transitions. Respect reduced motion.

## Open items
- Confirm opening hours (`HOURS` in site.js = 10:00–03:00).
- Duplicate POS item "كرسبي رول دجاج اورجنال" at 7,500 (ITM-000204) is still active. The owner was told.
- The gallery uses the 2024 designer renders. Swap in real restaurant photos when the owner sends them.
- On mobile the hero roll photo is fine now that the chat widget is gone. Re-check if the widget comes back.
- Not in git: `assets/css/style.css` changes, `webchat-*` files, `assets/v3/`, `design-system/` (not mine/unused).

## Rollback
- Pre-v4 pages: `/root/backups/website-golive-20261220/`.
- Nginx before the franchise move: `nginx-pos.conf` in the same folder.
- Older: `/root/backups/website-golive-20261219/`.

## QA tooling
Playwright scripts live in `/root/.claude/jobs/3153beeb/tmp/pw`, which is temporary and may be deleted.
To recreate, use Chromium with `PLAYWRIGHT_BROWSERS_PATH`, screenshot desktop 1440 / mobile 390 / `?lang=en`, and check for horizontal scroll and console errors.
