{{
  config(
    materialized='view',
    schema='marts'
  )
}}

-- indicators__udir_elevundersokelsen_stotte_hjemmefra_vgo — the per-source indicator relation for
-- `udir-elevundersokelsen-stotte-hjemmefra-vgo`, published verbatim from its own upstream rather
-- than folded into a cross-source mart.
--
-- 🔴 FYLKE GRAIN, NOT KOMMUNE — Atlas's first fylke-primary-grain indicator relation. No
-- kommune_nr column at all; Udir's own VGO EnhetID hierarchy resolves no lower than fylke.
-- Decided by Terje, urb-agents #2819, 2026-12-21. See PLAN-udir-vgo-fylke-grain-decision.md.
--
-- 🔴 stability:source. THE COLUMN SET HERE FOLLOWS UDIR-ELEVUNDERSOKELSEN-STOTTE-HJEMMEFRA-VGO,
-- NOT ATLAS. If the publisher adds, renames or drops a dimension, this relation changes with it.
-- Read `meta_endpoints` for the tag, and prefer a `stability:curated` relation if you need a
-- shape Atlas promises to hold still.
--
-- 🔵 Codes are codes. Decode them through `meta_dimensions` filtered to
-- source_id=udir-elevundersokelsen-stotte-hjemmefra-vgo.
--
-- 🔵 A VIEW, not a copy — the indicator model is already a table in marts.

select *
from {{ ref('indicators__udir_elevundersokelsen_stotte_hjemmefra_vgo') }}
