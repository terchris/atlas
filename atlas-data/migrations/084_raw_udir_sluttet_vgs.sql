-- raw.udir_sluttet_vgs — Udir's "Sluttet i løpet av året" (dropped out
-- during the school year) count, videregående skole (VGO), per fylke.
-- urb-agents #2818/#2819 (third of the four Samfunnspuls VGO fylke-grain
-- items).
--
-- Fylke grain, same decision and reason as the two EUV-family siblings
-- (migrations 082, 083). Different upstream call shape, though: this
-- report's own row hierarchy IS geography (Nasjonalt -> Fylke -> Enhet),
-- so a single call per school year returns all 15 fylke rows — no
-- per-fylke pinning needed. See the ingest source's parse.ts header for
-- the full live-verified shape.
--
-- ⚠️ No "Utlandet" sentinel here, unlike the EUV-family siblings: the
-- national-anchor radSti expansion returns exactly the 15 real fylker.
-- Checked directly (2026-12-22), not assumed to mirror that shape —
-- "sluttet" counts pupils enrolled in a Norwegian fylkeskommune VGO, so
-- there is no "dropped out of a VGO you were never enrolled in
-- domestically" category to report. Nothing here needs the is_active
-- defensive join the EUV siblings use for exactly this reason.
--
-- Carries real counts, not just the percentage: Udir's VisAntallPersoner
-- and VisAntallPersonerSlutta filters are both pinned on in the ingest,
-- per the standing preference for counts over rates (urb-agents #2100).

create table if not exists raw.udir_sluttet_vgs (
  region_code    text        not null,
  year           integer     not null,
  andel_sluttet  numeric,
  antall_elever  numeric,
  antall_sluttet numeric,
  loaded_at      timestamptz not null default now(),
  primary key (region_code, year)
);

comment on table raw.udir_sluttet_vgs is
  'Udir "Sluttet i løpet av året" dropout count, videregående skole, per fylke, per school year. Loaded by atlas-data/ingest/src/sources/udir-sluttet-vgs. Fylke grain — see this migration''s header and PLAN-udir-vgo-fylke-grain-decision.md.';

comment on column raw.udir_sluttet_vgs.region_code is
  'Udir''s own 2-digit fylke code, e.g. "42" (Agder). Exactly the 15 real fylker — no geography sentinel on this report, unlike its EUV-family siblings. See this migration''s header.';
comment on column raw.udir_sluttet_vgs.year is
  'School year code from Udir''s own TidID dimension, e.g. 202606 = school year 2025-26. Full available history ingested (15 years), not latest-year-only.';
comment on column raw.udir_sluttet_vgs.andel_sluttet is
  'Percentage of VGO pupils in this fylke/year who dropped out during the year. NULL when Udir itself suppressed the cell.';
comment on column raw.udir_sluttet_vgs.antall_elever is
  'Total enrolled VGO pupil count for this fylke/year (the denominator). NULL when Udir itself suppressed the cell.';
comment on column raw.udir_sluttet_vgs.antall_sluttet is
  'Count of VGO pupils in this fylke/year who dropped out during the year (the numerator). NULL when Udir itself suppressed the cell.';
comment on column raw.udir_sluttet_vgs.loaded_at is
  'When Atlas fetched this row.';
