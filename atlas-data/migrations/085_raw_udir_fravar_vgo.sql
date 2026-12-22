-- raw.udir_fravar_vgo — Udir's "Fravær i videregående skole" documented
-- absence statistics, per fylke, split by fraværstype.
-- urb-agents #2818/#2819 (fourth and last of the four Samfunnspuls VGO
-- fylke-grain items).
--
-- Fylke grain, same decision and reason as the three siblings (migrations
-- 082-084). Same geography-is-the-row-hierarchy call shape as
-- raw.udir_sluttet_vgs (one call per year bulk-fetches fylke rows), but
-- split across TWO national anchors per year, not one — see the ingest
-- source's parse.ts header for the full live-verified shape.
--
-- ⚠️ region_code "25" ("Utlandet") IS present here and DOES carry real,
-- non-suppressed data (confirmed live, 159 pupils 2025-26) — unlike the
-- EUV-family siblings, where "Utlandet" is a sentinel that mostly
-- resolves to null values, and unlike raw.udir_sluttet_vgs, which has no
-- "Utlandet" row at all. Checked directly for this report specifically,
-- not assumed from either sibling pattern.

create table if not exists raw.udir_fravar_vgo (
  region_code   text        not null,
  year          integer     not null,
  fravaerstype  text        not null,
  measure       text        not null,
  value         numeric,
  loaded_at     timestamptz not null default now(),
  primary key (region_code, year, fravaerstype, measure)
);

comment on table raw.udir_fravar_vgo is
  'Udir "Fravær i videregående skole" documented absence statistics, per fylke, split by fravaerstype, per school year. Loaded by atlas-data/ingest/src/sources/udir-fravar-vgo. Fylke grain — see this migration''s header and PLAN-udir-vgo-fylke-grain-decision.md.';

comment on column raw.udir_fravar_vgo.region_code is
  'Udir''s own 2-digit fylke code, or "25" for "Utlandet" (schools abroad) — which carries real, non-suppressed data here, unlike the EUV-family siblings'' Utlandet sentinel. See this migration''s header.';
comment on column raw.udir_fravar_vgo.year is
  'School year code from Udir''s own TidID dimension, e.g. 202606 = school year 2025-26. Full available history ingested (13 years), not latest-year-only.';
comment on column raw.udir_fravar_vgo.fravaerstype is
  'Which absence definition this row answers: "Vitnemålsfravær" (certificate-recorded) or "Totalt fravær" (total), verbatim from the API. No stable upstream code for this dimension.';
comment on column raw.udir_fravar_vgo.measure is
  'Which absence metric this row answers: Median dager, Median timer, Snitt dager, Snitt timer, or Antall elever — same 5-measure vocabulary as the kommune-grain sibling raw.udir_fravar.';
comment on column raw.udir_fravar_vgo.value is
  'The measure''s value for this fylke/year/fravaerstype/measure slice. NULL when Udir itself suppressed the cell.';
comment on column raw.udir_fravar_vgo.loaded_at is
  'When Atlas fetched this row.';
