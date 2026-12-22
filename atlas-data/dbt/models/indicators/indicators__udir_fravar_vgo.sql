{{
  config(
    materialized='table',
    schema='marts'
  )
}}

-- Per-source indicator model for Udir's "Fravær i videregående skole"
-- documented-absence statistics, FYLKE grain. One row per (region_code,
-- year, fravaerstype, measure). Fourth and last of the four Samfunnspuls
-- VGO fylke-grain items Terje's decision unblocks (urb-agents #2819,
-- PLAN-udir-vgo-fylke-grain-decision.md [Q1]).
--
-- Long shape (contents_code/contents_label/value), like the EUV-family
-- VGO siblings and the kommune-grain sibling indicators__udir_fravar —
-- this source packs TWO independent dimensions (fravaerstype, measure)
-- into each raw row, which a wide shape would force into ten separate
-- named columns; contents_code folds both into one slug instead, mirroring
-- indicators__udir_fravar's own case-mapped measure vocabulary.
--
-- 🔴 fylke_nr resolved via an is_active=true join against dim_fylke, same
-- pattern as the EUV-family siblings. raw.udir_fravar_vgo.region_code
-- carries one sentinel, "25" ("Utlandet"), at the same tree depth as the
-- 15 real fylker — but UNLIKE the EUV-family siblings' Utlandet (which
-- resolves to null values) this report's Utlandet carries real,
-- non-suppressed data (confirmed live: 159 pupils, school year 2025-26).
-- The row is kept either way (represent, don't cover) — here it simply
-- also keeps a real value, not just a surviving sentinel code.

select
  'udir-fravar-vgo'::text as source_id,
  s.region_code,
  df.fylke_nr,
  df.fylke_name as region_name,
  s.year,
  (
    'udir_fravar_vgo__' ||
    case s.fravaerstype
      when 'Vitnemålsfravær' then 'vitnemal'
      when 'Totalt fravær' then 'totalt'
    end ||
    '__' ||
    case s.measure
      when 'Median dager' then 'median_dager'
      when 'Median timer' then 'median_timer'
      when 'Snitt dager' then 'snitt_dager'
      when 'Snitt timer' then 'snitt_timer'
      when 'Antall elever' then 'antall_elever'
    end
  )::text as contents_code,
  (s.fravaerstype || ': ' || s.measure)::text as contents_label,
  s.value,
  s.loaded_at as updated_at
from {{ source('raw', 'udir_fravar_vgo') }} s
left join {{ ref('dim_fylke') }} df
  on df.fylke_nr = s.region_code
  and df.is_active
