#!/bin/bash
# Website menu feed: live prices + best sellers from the POS, written to
# assets/v2/data/menu.json for the public site (no POS API call from visitors).
# Runs from cron (ubuntu, every 15 min). Read-only on the POS database.
#   featured   = signage promos (the menu-TV packshots) with live prices, best seller first
#   categories = item groups that are on the online menu AND sold in the last 60 days
set -euo pipefail
OUT_DIR="/var/www/website/assets/v2/data"
ENV_FILE="/var/www/pos/backend/.env"
URL="$(grep -E '^DATABASE_URL=' "$ENV_FILE" | head -1 | cut -d= -f2- | tr -d '"' | sed -E 's/\?.*$//')"
BRANCH="kirkuk"
TMP="$(mktemp "$OUT_DIR/.menu.XXXXXX")"
trap 'rm -f "$TMP"' EXIT

psql "$URL" -At -v ON_ERROR_STOP=1 -v branch="$BRANCH" > "$TMP" <<'SQL'
with b as (select id from branches where slug = :'branch'),
sold as (
  select sii.item_id, sum(sii.qty)::int qty
  from sales_invoice_items sii join sales_invoices si on si.id = sii.invoice_id
  where si.posting_date > now() - interval '60 days' and si.status <> 'CANCELLED'
  group by 1
),
promo as (
  select p.key, p.sort_order, p.headline_ar, p.headline_en, p.tagline_ar,
         coalesce((select sum(s.qty) from sold s where s.item_id = any(p.item_ids)), 0) as sold60,
         (select json_agg(json_build_object('nameAr', trim(i.name_ar), 'name', trim(i.name), 'price', round(i.standard_rate))
                          order by i.standard_rate)
            from items i where i.id = any(p.item_ids) and i.is_active) as items
  from signage_promos p
  where p.branch_id = (select id from b) and p.enabled
),
cat as (
  select g.id, trim(coalesce(g.name_ar, g.name)) as name_ar, trim(g.name) as name, g.sort_order,
         count(i.id) as items, min(i.standard_rate) as min_price, coalesce(sum(s.qty), 0) as sold60
  from item_groups g
  join items i on i.item_group_id = g.id and i.is_active and not i.hide_from_online_menu and not i.is_skewer
  left join sold s on s.item_id = i.id
  group by g.id
  having coalesce(sum(s.qty), 0) >= 20  -- drops dead and test groups
)
select json_build_object(
  'updatedAt', to_char(now() at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
  'currency', 'IQD',
  'branch', (select json_build_object('slug', br.slug, 'phone', br.phone,
              'orderingOpen', coalesce((select ps.is_manually_open from branch_portal_schedules ps where ps.branch_id = br.id), false))
             from branches br where br.id = (select id from b)),
  'featured', coalesce((select json_agg(json_build_object('key', key, 'headlineAr', headline_ar, 'headlineEn', headline_en,
                  'taglineAr', tagline_ar, 'items', items, 'sold60', sold60) order by sold60 desc, sort_order)
                from promo where items is not null), '[]'::json),
  'signature', json_build_object('key', 'crispy-roll-chicken', 'nameAr', 'كرسبي رول دجاج', 'name', 'Crispy Roll Chicken',
                 'minPrice', (select round(max(i.standard_rate)) from items i  -- owner 2026-12-20: price is 8,000 (a 7,500 duplicate also exists)
                               where i.is_active and not i.hide_from_online_menu and trim(i.name_ar) = 'كرسبي رول دجاج اورجنال')),
  'categories', coalesce((select json_agg(json_build_object('nameAr', name_ar, 'name', name, 'items', items,
                  'minPrice', round(min_price), 'sold60', sold60) order by sold60 desc) from cat), '[]'::json)
);
SQL

# Sanity: must parse and hold at least a few featured items, else keep the old file.
python3 -c "import json,sys; d=json.load(open(sys.argv[1])); assert len(d['featured'])>=4 and len(d['categories'])>=4" "$TMP"
chmod 644 "$TMP"
mv "$TMP" "$OUT_DIR/menu.json"
trap - EXIT
