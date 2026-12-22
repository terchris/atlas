{{
  config(
    materialized='table',
    schema='marts'
  )
}}

-- Per-source indicator model for Udir's "Sluttet i løpet av året" (VGO
-- dropout) count, FYLKE grain. One row per (region_code, year). Third of
-- the four Samfunnspuls VGO fylke-grain items Terje's decision unblocks
-- (urb-agents #2819, PLAN-udir-vgo-fylke-grain-decision.md [Q1]).
--
-- Kept WIDE (andel_sluttet / antall_elever / antall_sluttet as separate
-- named columns), not the long contents_code/value shape the EUV-family
-- VGO siblings use — matching this repo's own convention for a source
-- with a small, fixed set of named measures (e.g. indicators__ssb_06083,
-- indicators__fhi_befolkning) rather than a dynamic per-row measure axis.
--
-- Still joined to dim_fylke with is_active=true for the human-readable
-- name, same as the EUV-family siblings — but unlike them, this join has
-- no sentinel to guard against: raw.udir_sluttet_vgs.region_code carries
-- no geography sentinel at all. Confirmed live, every region_code is one
-- of the 15 real fylker (see the raw migration's header for why).

select
  'udir-sluttet-vgs'::text as source_id,
  s.region_code,
  df.fylke_nr,
  df.fylke_name as region_name,
  s.year,
  s.andel_sluttet,
  s.antall_elever,
  s.antall_sluttet,
  s.loaded_at as updated_at
from {{ source('raw', 'udir_sluttet_vgs') }} s
left join {{ ref('dim_fylke') }} df
  on df.fylke_nr = s.region_code
  and df.is_active
