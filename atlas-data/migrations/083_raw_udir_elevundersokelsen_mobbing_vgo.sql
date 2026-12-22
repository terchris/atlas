-- raw.udir_elevundersokelsen_mobbing_vgo — Udir's Elevundersøkelsen "mobbing"
-- (bullying) indicator, videregående skole (VGO) Vg1, per fylke.
-- urb-agents #2818/#2819 (second of the four Samfunnspuls VGO fylke-grain
-- items).
--
-- Fylke grain, not kommune — same decision, same reason, as the sibling
-- raw.udir_elevundersokelsen_stotte_hjemmefra_vgo (migration 082): Udir's
-- own VGO EnhetID hierarchy resolves no lower than fylke, because
-- videregående skoler are organised and owned by fylkeskommune. Decided by
-- Terje, urb-agents #2819, 2026-12-21. See
-- PLAN-udir-vgo-fylke-grain-decision.md.
--
-- ⚠️ region_code "25" ("Utlandet") is a geography sentinel at the same tree
-- depth as the 15 real fylker, not a 16th fylke. Checked against the real
-- dim_fylke contents (2026-12-22): "25" matches no fylke_nr there today,
-- active or historical (that range is 01-20/30/38/54) — no actual
-- collision. The indicators model still resolves fylke_nr via an
-- is_active=true join as a defensive habit, not because this code needs it
-- today — see migration 082's header for the fuller reasoning, which
-- applies unchanged here.

create table if not exists raw.udir_elevundersokelsen_mobbing_vgo (
  region_code   text        not null,
  year          integer     not null,
  measure       text        not null,
  measure_label text        not null,
  value         numeric,
  loaded_at     timestamptz not null default now(),
  primary key (region_code, year, measure)
);

comment on table raw.udir_elevundersokelsen_mobbing_vgo is
  'Udir Elevundersøkelsen "mobbing" (bullying) indicator and its three underlying survey questions, Vg1 only, per fylke, per school year. Loaded by atlas-data/ingest/src/sources/udir-elevundersokelsen-mobbing-vgo. Fylke grain — see this migration''s header and PLAN-udir-vgo-fylke-grain-decision.md.';

comment on column raw.udir_elevundersokelsen_mobbing_vgo.region_code is
  'Udir''s own EnhetID.kode for a fylke-level node. 15 real 2-digit fylke codes plus one sentinel, "25" ("Utlandet") — not a 16th fylke. See this migration''s header.';
comment on column raw.udir_elevundersokelsen_mobbing_vgo.year is
  'School year code from Udir''s own TidID dimension, e.g. 202612 = school year 2026-27. Full available history ingested, not latest-year-only.';
comment on column raw.udir_elevundersokelsen_mobbing_vgo.measure is
  'Udir''s own stable code for the indicator or question this row answers, e.g. EUIndeks_1398 (the composite indicator) or EUSpoersmaal_Q11811/Q11824/Q11816 (the three underlying questions).';
comment on column raw.udir_elevundersokelsen_mobbing_vgo.measure_label is
  'The real Norwegian survey question or indicator text, verbatim from the API.';
comment on column raw.udir_elevundersokelsen_mobbing_vgo.value is
  'Percentage of Vg1 pupils reporting bullying ("Andel mobbet", confirmed in the API response''s own metadata.columns) for this fylke/year/measure slice. NULL when Udir itself suppressed the cell.';
comment on column raw.udir_elevundersokelsen_mobbing_vgo.loaded_at is
  'When Atlas fetched this row.';
