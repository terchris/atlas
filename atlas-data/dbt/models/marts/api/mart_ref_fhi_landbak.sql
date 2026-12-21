{{
  config(
    materialized='view',
    schema='marts'
  )
}}

-- ref_fhi_landbak — published code list, a passthrough over the seed of the same name.
-- Decodes LANDBAK (country/world-region background) as FHI table 175 (fhi-innvandrere)
-- publishes it on indicators__fhi_innvandrere.country_background.
--
-- 🔵 A VIEW, NOT A TABLE, same reasoning as ref_fhi_innvkat: the seed is already a
-- relation in the warehouse, so a view is zero-copy and cannot drift from it.
--
-- 🔴 '456' IS A SUM, NOT A LEAF. It is "Nord-, Sør- og Mellom-Amerika og Oseania" —
-- the combination of '4' (Nord-Amerika), '5' (Sør- og Mellom-Amerika) and '6' (Oseania).
-- Summing '456' together with any of '4'/'5'/'6' over-counts. Confirmed live against
-- FHI table 175's own json-stat2 response, 2026-12-21 — the same table 175 call that
-- supplied country_background on indicators__fhi_innvandrere returns this exact 8-code
-- set in its LANDBAK dimension metadata, labels verbatim from FHI, not translated.
--
-- 🔵 '100' is "totalt" — the national total across every background, same convention as
-- GEO=0 elsewhere. Not a region.
select
  code,
  label_no,
  label_en,
  sort_order
from {{ ref('ref_fhi_landbak') }}
order by sort_order
