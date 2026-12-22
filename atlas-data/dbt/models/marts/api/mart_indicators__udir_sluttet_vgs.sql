{{
  config(
    materialized='view',
    schema='marts'
  )
}}

-- indicators__udir_sluttet_vgs — the per-source indicator relation for `udir-sluttet-vgs`,
-- published verbatim from its own upstream rather than folded into a cross-source mart.
--
-- 🔴 FYLKE GRAIN, NOT KOMMUNE — same reason as the other three items in this VGO fylke-grain
-- group. Decided by Terje, urb-agents #2819, 2026-12-21. See PLAN-udir-vgo-fylke-grain-decision.md.
--
-- 🔴 stability:source. THE COLUMN SET HERE FOLLOWS UDIR-SLUTTET-VGS, NOT ATLAS. If the publisher
-- adds, renames or drops a dimension, this relation changes with it. Read `meta_endpoints` for
-- the tag, and prefer a `stability:curated` relation if you need a shape Atlas promises to hold
-- still.
--
-- 🔵 A VIEW, not a copy — the indicator model is already a table in marts.

select *
from {{ ref('indicators__udir_sluttet_vgs') }}
