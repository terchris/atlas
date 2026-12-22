-- raw.udir_elevundersokelsen_stotte_hjemmefra_vgo — landing table for Udir's
-- Elevundersøkelsen "støtte hjemmefra til skolearbeidet" (support from home
-- for schoolwork) indicator and its three underlying survey questions, for
-- videregående skole (VGO) Vg1, per fylke, per school year. Populated by
-- atlas-data/ingest/src/sources/udir-elevundersokelsen-stotte-hjemmefra-vgo.
-- One row per region_code x year x measure.
--
-- 🔴 FYLKE GRAIN, NOT KOMMUNE — Atlas's first fylke-primary-grain indicator
-- table. Udir's own VGO EnhetID hierarchy resolves no lower than fylke
-- (Nasjonalt → Fylke → Enhet/school); the next tier down is individual
-- schools, not kommuner. Decided by Terje, urb-agents #2819, 2026-12-21:
-- ship at fylke grain rather than build a dim_school/kommune crosswalk. See
-- PLAN-udir-vgo-fylke-grain-decision.md.
--
-- region_code here is Udir's own EnhetID.kode for the fylke node (e.g. "42"
-- for Agder), NOT validated against dim_fylke at this layer — raw is
-- verbatim. 🔴 ONE OF THESE CODES, "25" ("Utlandet"), IS NOT A FYLKE AT ALL
-- — it is a geography sentinel at the same EnhetID tree depth as the real
-- 15 fylker, confirmed live 2026-12-22. Checked against the real dim_fylke
-- contents (not assumed): "25" does not match ANY fylke_nr there, active or
-- historical — dim_fylke's own historical range is 01-20/30/38/54, not 25.
-- The indicators model still resolves fylke_nr via an is_active = true join
-- against dim_fylke, as a defensive habit for any future report that DOES
-- reuse a legacy 01-20-shaped code, not because "25" itself collides with
-- anything today — see models/indicators/indicators__udir_elevundersokelsen_stotte_hjemmefra_vgo.sql.
--
-- v1 scope is Vg1 only (TrinnID 10, "Videregående trinn 1") — what
-- Samfunnspuls's own gap list asks for. No grade column, unlike the
-- grunnskole sibling's 7th/10th pair.

create table if not exists raw.udir_elevundersokelsen_stotte_hjemmefra_vgo (
  region_code   text        not null,
  year          integer     not null,
  measure       text        not null,
  measure_label text        not null,
  value         numeric,
  loaded_at     timestamptz not null default now(),
  primary key (region_code, year, measure)
);

comment on table raw.udir_elevundersokelsen_stotte_hjemmefra_vgo is
  'Udir Elevundersøkelsen — "støtte hjemmefra til skolearbeidet" indicator and its three underlying survey questions, Vg1 only, per fylke, per school year. Loaded by atlas-data/ingest/src/sources/udir-elevundersokelsen-stotte-hjemmefra-vgo.';

comment on column raw.udir_elevundersokelsen_stotte_hjemmefra_vgo.region_code is
  'Udir''s own EnhetID.kode for a fylke-level node (nivaa 2), e.g. "42" (Agder). One value, "25", is the "Utlandet" sentinel, not a real fylke — see this table''s header comment. Resolved to fylke_nr downstream only when it matches an ACTIVE dim_fylke row.';

comment on column raw.udir_elevundersokelsen_stotte_hjemmefra_vgo.year is
  'School year start, from Udir''s TidID (e.g. 202612 -> 2026). Full available history is ingested, not latest-year-only.';

comment on column raw.udir_elevundersokelsen_stotte_hjemmefra_vgo.measure is
  'Udir''s own stable identifier for the indicator or question (e.g. EUIndeks_1381, EUSpoersmaal_Q6839) — same codes as the grunnskole sibling uses for the same indicator family.';

comment on column raw.udir_elevundersokelsen_stotte_hjemmefra_vgo.measure_label is
  'The real Norwegian survey question or indicator text, verbatim from the API, alongside the stable code in measure.';

comment on column raw.udir_elevundersokelsen_stotte_hjemmefra_vgo.value is
  'Average score (1-5 scale) for this fylke/year/measure slice, Vg1 pupils. NULL when Udir itself suppressed the cell (its own marker, the literal character ''*'').';
