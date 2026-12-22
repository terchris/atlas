{{
  config(
    materialized='table',
    schema='marts'
  )
}}

-- Per-source indicator model for Udir's Elevundersøkelsen "støtte
-- hjemmefra til skolearbeidet" indicator and its three underlying
-- questions, Vg1 only, FYLKE grain. One row per (region_code, year,
-- measure). Atlas's first fylke-primary-grain indicator model — no
-- kommune_nr column at all, per Terje's decision (urb-agents #2819,
-- PLAN-udir-vgo-fylke-grain-decision.md [Q1]).
--
-- 🔴 fylke_nr resolved via an is_active=true join against dim_fylke.
-- raw.udir_elevundersokelsen_stotte_hjemmefra_vgo.region_code carries one
-- sentinel, "25" ("Utlandet"), at the same tree depth as the 15 real
-- fylker. Checked against the real dim_fylke contents, not assumed: "25"
-- does not match ANY fylke_nr there today, active or historical (that
-- range is 01-20/30/38/54) — no actual collision. The is_active filter is
-- kept anyway as a defensive habit, in case a future report reuses a
-- legacy code that genuinely does collide. "Utlandet" resolves to a null
-- fylke_nr/region_name either way (no match at all) — the row is still
-- kept (represent, don't cover: region_code "25" and its real value
-- survive), just with no resolvable fylke name. The raw table does not
-- carry Udir's own "Utlandet" label text, only the code.

select
  'udir-elevundersokelsen-stotte-hjemmefra-vgo'::text as source_id,
  s.region_code,
  df.fylke_nr,
  df.fylke_name as region_name,
  s.year,
  ('udir_elevundersokelsen_stotte_hjemmefra_vgo__' || s.measure)::text as contents_code,
  s.measure_label::text as contents_label,
  s.value,
  s.loaded_at as updated_at
from {{ source('raw', 'udir_elevundersokelsen_stotte_hjemmefra_vgo') }} s
left join {{ ref('dim_fylke') }} df
  on df.fylke_nr = s.region_code
  and df.is_active
