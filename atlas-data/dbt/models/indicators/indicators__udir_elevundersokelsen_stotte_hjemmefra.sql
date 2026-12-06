{{
  config(
    materialized='table',
    schema='marts'
  )
}}

-- Per-source indicator model for Udir's Elevundersøkelsen "støtte
-- hjemmefra til skolearbeidet" indicator and its three underlying
-- questions. One row per (region_code, grade, year, measure).
--
-- kommune_nr via region_code_to_kommune_nr/classify_region_code, same as
-- every other kommune-grain source. Verified live 2026-12-06: this report's
-- own EnhetID hierarchy carries the same two sentinels as the
-- udir_elevundersokelsen_mobbing sibling — Svalbard's pseudo-kommune (2100)
-- and 2599 ("Utlandet, uspesifisert") — resolving via classify_region_code's
-- existing svalbard and unspecified_within_fylke branches, no macro change
-- needed.
--
-- Same as the mobbing sibling, raw.udir_elevundersokelsen_stotte_hjemmefra
-- already carries a stable measure code from the API itself (e.g.
-- EUIndeks_1381) — no case-when label mapping needed; contents_code is a
-- direct, prefixed passthrough.

select
  'udir-elevundersokelsen-stotte-hjemmefra'::text as source_id,
  region_code,
  {{ region_code_to_kommune_nr('region_code') }} as kommune_nr,
  {{ classify_region_code('region_code') }} as region_kind,
  grade,
  year,
  ('udir_elevundersokelsen_stotte_hjemmefra__' || measure)::text as contents_code,
  measure_label::text as contents_label,
  value,
  loaded_at as updated_at
from {{ source('raw', 'udir_elevundersokelsen_stotte_hjemmefra') }}
