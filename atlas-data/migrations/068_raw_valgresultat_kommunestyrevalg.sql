-- raw.valgresultat_kommunestyrevalg — landing table for Valgdirektoratet's
-- kommunestyrevalg (municipal council election) results: turnout,
-- per-party vote share, and council seats won, per kommune. Populated by
-- atlas-data/ingest/src/sources/valgresultat-kommunestyrevalg. Long
-- format: one row per (kommune_nr, year, parti_kode-or-null, measure).
--
-- Atlas's first Valgdirektoratet source, and its first civic-engagement
-- signal. Not the investigation's own URL (a press/info page) — the real
-- mechanism is valgresultat.no/api/, a real anonymous HAL+JSON REST API
-- with no bulk-fetch shape: one HTTP call per kommune (confirmed live,
-- ~371 calls for one cycle).
--
-- v1 ships kommunestyrevalg only (not Storting/fylkesting/sameting) and
-- the 2023 cycle only (latest available) — backfill to 2011/2015/2019
-- deferred, their response shape was not verified to match 2023's.
--
-- parti_kode is NOT NULL (a Postgres primary-key requirement) — the
-- kommune-level turnout (frammote_prosent) row, which has no real party
-- dimension, uses the sentinel '_TURNOUT' (never a real or possible API
-- partikode value). parti_navn stays NULL for that row since it is not
-- part of the key. Real pseudo-party codes (BLANKE/Andre/Andre2) appear
-- alongside registered parties, kept verbatim.

create table if not exists raw.valgresultat_kommunestyrevalg (
  kommune_nr  text        not null,
  year        integer     not null,
  parti_kode  text        not null,
  parti_navn  text,
  measure     text        not null,
  value       numeric     not null,
  loaded_at   timestamptz not null default now(),
  primary key (kommune_nr, year, parti_kode, measure)
);

comment on table raw.valgresultat_kommunestyrevalg is
  'Valgdirektoratet kommunestyrevalg — turnout, per-party vote share, and council seats won, per kommune. Loaded by atlas-data/ingest/src/sources/valgresultat-kommunestyrevalg.';

comment on column raw.valgresultat_kommunestyrevalg.kommune_nr is
  'The kommune''s real 4-digit SSB kommune code, from the API''s own id.nr field.';

comment on column raw.valgresultat_kommunestyrevalg.year is
  'The election year. v1 ships 2023 only (the latest kommunestyrevalg cycle).';

comment on column raw.valgresultat_kommunestyrevalg.parti_kode is
  'The party''s (or pseudo-party''s, e.g. BLANKE/Andre/Andre2) stable short code. The sentinel ''_TURNOUT'' for the kommune-level turnout row, which has no real party dimension (NOT NULL because this column is part of the primary key).';

comment on column raw.valgresultat_kommunestyrevalg.parti_navn is
  'The party''s (or pseudo-party''s) full name, verbatim from the API. NULL for the kommune-level turnout row.';

comment on column raw.valgresultat_kommunestyrevalg.measure is
  'Which figure this row''s value is: frammote_prosent (kommune-level turnout), or stemmer_prosent/stemmer_antall/mandater_antall (per-party vote share/count/seats).';

comment on column raw.valgresultat_kommunestyrevalg.value is
  'The measure''s value. No suppression marker — election results are not small-cell-suppressed data.';
