{{
  config(
    materialized='table',
    schema='marts'
  )
}}

-- Per-source indicator model for Valgdirektoratet's kommunestyrevalg (municipal council
-- election) results. One row per (kommune_nr, year, parti_kode-or-sentinel, measure). Atlas's
-- first Valgdirektoratet source, and its first civic-engagement signal.
--
-- kommune_nr via region_code_to_kommune_nr/classify_region_code, same as every other
-- kommune-grain source — the raw table's own kommune_nr is already a real SSB code (confirmed
-- live), but still re-derived here rather than trusted at face value.

select
  'valgresultat-kommunestyrevalg'::text as source_id,
  kommune_nr as region_code,
  {{ region_code_to_kommune_nr('kommune_nr') }} as kommune_nr,
  {{ classify_region_code('kommune_nr') }} as region_kind,
  year,
  parti_kode,
  parti_navn,
  (
    'valgresultat_kommunestyrevalg__' || measure
  )::text as contents_code,
  measure::text as contents_label,
  value,
  loaded_at as updated_at
from {{ source('raw', 'valgresultat_kommunestyrevalg') }}
