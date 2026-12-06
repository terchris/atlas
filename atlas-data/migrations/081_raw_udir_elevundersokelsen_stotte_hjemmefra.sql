-- raw.udir_elevundersokelsen_stotte_hjemmefra — landing table for Udir's
-- Elevundersøkelsen "støtte hjemmefra til skolearbeidet" (support from home
-- for schoolwork) indicator and its three underlying survey questions, per
-- kommune, per grade (7th and 10th), per school year. Populated by
-- atlas-data/ingest/src/sources/udir-elevundersokelsen-stotte-hjemmefra.
-- One row per region_code x grade x year x measure.
--
-- Atlas's third Udir source, sharing the same GSK/EUG EnhetID tree as
-- udir_elevundersokelsen_mobbing but a different Rapportside/report
-- (GSK_EUG_indikator, scoped to this one indicator family via a fixed
-- SpoersmaalID filter — the report itself bundles roughly a dozen
-- indicators).
--
-- region_code is NOT always a real kommune: confirmed live 2026-12-06,
-- Svalbard's pseudo-kommune (2100) and "Utlandet, uspesifisert" (2599) both
-- present at the same tree depth as genuine kommuner — same two sentinels
-- as the mobbing sibling, resolved the same way through
-- classify_region_code's existing svalbard and unspecified_within_fylke
-- branches.
--
-- A region/grade combination can be genuinely ABSENT (no rows at all —
-- confirmed live on Hægebostad/4226's 10th grade, the SAME kommune/grade
-- pair the mobbing sibling also found empty) as well as per-row SUPPRESSED
-- (value NULL, Udir's own "*" marker). Absence is not represented here at
-- all (no row written); suppression is a NULL value.

create table if not exists raw.udir_elevundersokelsen_stotte_hjemmefra (
  region_code   text        not null,
  grade         integer     not null,
  year          integer     not null,
  measure       text        not null,
  measure_label text        not null,
  value         numeric,
  loaded_at     timestamptz not null default now(),
  primary key (region_code, grade, year, measure)
);

comment on table raw.udir_elevundersokelsen_stotte_hjemmefra is
  'Udir Elevundersøkelsen — "støtte hjemmefra til skolearbeidet" indicator and its three underlying survey questions, per region, per grade, per school year. Loaded by atlas-data/ingest/src/sources/udir-elevundersokelsen-stotte-hjemmefra.';

comment on column raw.udir_elevundersokelsen_stotte_hjemmefra.region_code is
  'Udir''s own region code from the EnhetID hierarchy (nivaa 3, "kommune-equivalent") — a 4-digit kommune code (including the Svalbard pseudo-kommune 2100), or the literal 2599 ("Utlandet, uspesifisert" — Norwegian schools abroad). region_kind is derived downstream via classify_region_code, not stored here.';

comment on column raw.udir_elevundersokelsen_stotte_hjemmefra.grade is
  'The real grade number, 7 or 10 — matching udir_elevundersokelsen_mobbing''s own established axis. Udir''s internal TrinnID filter has no "all grades" sentinel for this report; every row names its grade explicitly.';

comment on column raw.udir_elevundersokelsen_stotte_hjemmefra.measure is
  'Udir''s own stable identifier for the indicator or question (e.g. EUIndeks_1381, EUSpoersmaal_Q6839) — a real code, not just a label, at the measure level.';

comment on column raw.udir_elevundersokelsen_stotte_hjemmefra.measure_label is
  'The real Norwegian survey question or indicator text, verbatim from the API, alongside the stable code in measure.';

comment on column raw.udir_elevundersokelsen_stotte_hjemmefra.value is
  'Percentage of surveyed pupils, for this region/grade/year/measure slice. NULL when Udir itself suppressed the cell (its own marker, the literal character ''*''). A region/grade pair with nothing to report at all (confirmed live on Hægebostad''s 10th grade — the same pair the mobbing sibling found empty) has no row here — absence, not a NULL value.';
