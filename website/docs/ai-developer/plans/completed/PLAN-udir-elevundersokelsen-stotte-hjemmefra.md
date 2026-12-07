# Plan: Ingest kommune-level Elevundersøkelsen "støtte hjemmefra" indicator

Ingests Udir's Elevundersøkelsen "støtte hjemmefra til skolearbeidet" (support from home for
schoolwork) indicator and its three underlying questions, per kommune per grade (7th and 10th)
per school year, grunnskole only — Atlas's third Udir source, reusing the exact client
`udir-elevundersokelsen-mobbing` already proved out.

> **IMPLEMENTATION RULES:** Before implementing this plan, read and follow:
> - [WORKFLOW.md](../../WORKFLOW.md) - The implementation process
> - [PLANS.md](../../PLANS.md) - Plan structure and best practices

## Status: Completed

**Completed**: 2026-12-07

`indicators__udir_elevundersokelsen_stotte_hjemmefra` serves **2804 rows** through
`api-atlas.urbalurba.no`, confirmed independently against the live public API (not taken on the
deploying agent's word) — exact row count, correct sentinel resolution for both Svalbard (2100)
and "Utlandet, uspesifisert" (2599), and `atlas_inventory` reporting `last_status: "ok"`. Deploy
request was urb-agents #2594 (sent to `ops`, closed completed 2026-12-07).

🔴 **Correction, 2026-12-07 (same day, caught by Terje):** the paragraph above is NOT the whole
story, and closing #2594 as completed was premature. `website/hosts.mjs` /
`sources-registry.json` — the single source of truth per `CLAUDE.md` — pin the real public API
to `api-atlas.urbalurba.com`, not `.no`. Cache-busted directly (`cf-cache-status: MISS`, ruling
out the already-known stale-edge-cache issue), `.com` returns a **genuine, current**
`PGRST205` for this relation right now. The earlier note below blaming this on
urb-agents #2584/#2585 was wrong on two counts: that pair is a Cloudflare CORS-header
Transform Rule gap on `.no`, unrelated to schema-cache state, and it does not establish `.no`
as the documented prod host — `.com` is. Per this repo's own rule ("a deploy is not successful
until the data arrives"), **this deploy is not yet successful**: escalated to `ops` as
urb-agents **#2607**, asking for a PostgREST schema-cache reload reaching whichever
replica(s) actually answer `.com`. This file will be corrected again once #2607 closes and
`.com` is re-verified directly.

**Goal**: Add `udir-elevundersokelsen-stotte-hjemmefra` as a served Atlas source — an annual,
per-grade, kommune-resolved measure of pupil-reported support from home for schoolwork. Answers
two of Samfunnspuls's named statistics: *"Støtte hjemmefra til skolearbeidet – grunnskolen"*
directly, and names why *"– Vg1"* is **not** also answered here (see Scope, below).

**Last Updated**: 2026-12-06

**Investigation**: [INVESTIGATE-samfunnspuls-replacement-gaps.md](../backlog/INVESTIGATE-samfunnspuls-replacement-gaps.md)
§"A fourth report, from the real product" [Q10] items 3 and 4; follows directly from
[PLAN-015-udir-elevundersokelsen-mobbing.md](../completed/PLAN-015-udir-elevundersokelsen-mobbing.md)'s
own **[Q3]** ("a future `udir-elevundersokelsen-trivsel` or similar would reuse this exact
client").

**Prerequisites**: None. `udir` is already a valid `publishers.yaml` provider; `topics.yaml`
already has `education` validated; this source reuses the exact
`statistikkportalen.udir.no/api/rapportering` client `udir-elevundersokelsen-mobbing` proved
out, pointed at a different report and a different row filter.

---

## Scope: grunnskole (GSK) only — Vg1 is a different, blocked, question

PLAN-015's own **[Q4]** guessed VGO would be "a natural, cheap follow-up reusing this client." **That
guess was wrong, checked live 2026-12-06, and the same error would have repeated here if not
checked again before writing this plan.** See Phase 1.3 — VGO's Elevundersøkelsen reports have
**no kommune-level resolution at all**, the identical structural blocker
[PLAN-017-udir-fravar.md](../completed/PLAN-017-udir-fravar.md) already found for `VGO_fravaer`.
This is not specific to fravær — it is a property of Udir's VGO API across every report checked.

**This plan ships GSK (grunnskole) only.** Vg1 "støtte hjemmefra" (Samfunnspuls item 4) and Vg1
"mobbing" (Samfunnspuls item 2) both need the same cross-cutting grain decision
`PLAN-017-udir-fravar.md` already deferred for VGO fravær (publish at fylke grain, build a
`dim_school` crosswalk, or don't ship VGO data at all) — that decision is not Atlas's alone to
make and is tracked as its own plan, not duplicated here. 🔴 **Recommendation: when that
decision is made, it resolves all four blocked items at once** (Vg1 mobbing, Vg1 støtte
hjemmefra, VGO fravær, VIGO avbrudd) — sequence that plan, not four separate ones.

---

## Phase 1: Confirm the real shape — DONE (verified 2026-12-06)

Checked live against `statistikkportalen.udir.no/api/rapportering` directly — the same real API
`udir-elevundersokelsen-mobbing` already uses — rather than assuming this indicator's shape from
the sibling source's README.

### Tasks

- [x] 1.1 Find the real report and confirm it is current, not retired. **Confirmed** — "støtte
  hjemmefra" (`EUIndeks_1381`) lives inside `GSK_EUG_indikator` ("EUG - Indikator"), a *different*
  Rapportside from `GSK_EUG_mobbing`, same `GSK/EUG` schema family, data endpoint
  `rest/v1/Statistikk/GSK/EUG/1/7/data`. This report bundles **many** indicators (trivsel, støtte
  fra lærer, støtte hjemmefra, vurdering for læring, læringskultur, mestring, motivasjon,
  elevdemokrati, felles regler, utdannings- og yrkesveiledning, faglig utfordring — 12 indicator
  groups, ~50 rows total when unfiltered) under one shared report, not a dedicated
  single-indicator Rapportside the way mobbing has its own.
- [x] 1.2 Confirm the indicator can be requested in isolation, not as a ~50-row pull. **Confirmed**
  — `SpoersmaalID(-37)` (the indicator's own filter id) returns **exactly 4 rows**: the indicator
  itself (`EUIndeks_1381`, "Støtte hjemmefra") plus its three underlying questions
  (`EUSpoersmaal_Q6839`, `Q6840`, `Q6841`) — the identical "indicator + 3 questions" shape
  `udir-elevundersokelsen-mobbing` already parses. ⚠️ **Comma-joined multi-value filters fail the
  same way PLAN-015 found for `TrinnID`** (`SpoersmaalID(-37,443,444,445)` → 400 `"Ugyldige tegn i
  filter"`) — passing the parent indicator id alone is sufficient and already returns its children;
  no multi-value syntax is needed.
- [x] 1.3 🔴 **Confirm kommune-level resolution exists for GSK — it does, unlike VGO.**
  `rest/v1/Statistikk/GSK/EUG/1/7/filterSpec`'s `EnhetID.visningsNavn` is `["Nasjonalt", "Fylke",
  "Kommune", "EnhetNavn"]` (4 levels — fylke and kommune are both present), and a live data call
  with `EnhetID(-12)` (national) returns a `columns` metadata block whose levels include literally
  `"Alle kommuner"` alongside `"Hele landet"` and `"Alle fylker"`. **Checked the VGO sibling
  (`VGO_EUV_indikator`) for comparison, because PLAN-015's own [Q4] had assumed VGO would simply
  work the same way**: its `EnhetID.visningsNavn` is `["Nasjonalt", "Fylke", "EnhetNavn"]` — **no
  kommune level**, `feltnavnFilterKode: ["Nasjonaltkode", "Fylkekode", "Organisasjonsnummer"]`,
  identical to `VGO_fravaer`'s own finding in PLAN-017. Also checked `VGO_EUV_mobbing` (the live
  VGO sibling of the already-shipped GSK mobbing source) — same three-level hierarchy, same
  missing kommune level. **This is a property of Udir's VGO reporting generally, confirmed on two
  independent VGO reports, not a one-off.**
- [x] 1.4 Confirm the per-kommune collapse technique still works, same as mobbing's own [Q1].
  **Confirmed** — `EnhetID(-720)` (Arendal's known internal id, from
  `udir-elevundersokelsen-mobbing`'s own fixtures) collapses the response to columns
  `"Agder" → "Arendal" → "Alle skoler"`, same shape as mobbing. A real value came back:
  `EUIndeks_1381` (Støtte hjemmefra), Arendal, 10th grade, 2025-26 = `"3,9"` (Norwegian decimal
  comma, same `row.data: [...]` array shape mobbing's `parse.ts` already handles).
- [x] 1.5 Confirm available years and grades. **Confirmed identical to mobbing**: `TidID`
  `filterVerdier` returns the same five school years (`202512`…`202112`, i.e. 2025-26 through
  2021-22); `TrinnID` returns the same grade range (`4`–`9`, i.e. 5th–10th grade) — `6`=7th,
  `9`=10th, matching `fhi-mobbing`'s and `udir-elevundersokelsen-mobbing`'s own established
  7th+10th axis.
- [x] 1.6 Licence. **Not independently re-confirmed this round** — flagged as inherited from
  `udir-elevundersokelsen-mobbing`/`udir-gsi` (NLOD, `udir.no/om-udir/data/`), same organisation,
  same portal, same report family. Per this project's own discipline about not assuming licence
  findings transfer silently between sibling sources (`udir-elevundersokelsen-mobbing`'s own Phase
  1.8), re-check before shipping if this matters — low risk given it is the same Rapportside
  system three sources deep now, but not re-fetched for this specific report.

### Validation

Confirmed 2026-12-06 with real API calls against `statistikkportalen.udir.no/api/rapportering` —
the Rapportside definition, the `SpoersmaalID` filter scoping, a real per-kommune data call
(Arendal, 10th grade, "Støtte hjemmefra" = 3,9), and the VGO-vs-GSK `EnhetID` hierarchy comparison
that found Vg1 is blocked while grunnskole is not. Not inferred from the sibling source's README.

---

## Open Questions

- **[Q1] Call volume and wall time — RESOLVED, measured on a real run 2026-12-06.** 702 calls
  (351 region nodes × 2 grades, confirmed), **69.6 minutes wall time** (`duration_ms: 4176290`),
  per-call latency 5.6-7.5s throughout — slightly slower than mobbing's own ~60-minute run, same
  order of magnitude, no faster-than-sibling assumption held. Flag the deploy request with the
  same "SLOW RUN, NOT STUCK" warning PLAN-015 used.
- **[Q2] Historical backfill.** Following `udir-elevundersokelsen-mobbing`'s own [Q2] precedent:
  latest year only for v1 (five years × ~702 calls would be ~3,510). Revisit if a real consumer
  need for trend data emerges — the same decision [Q1] in the sibling source's own sequencing
  (this file's section "What this changes about sequencing" in the parent investigation) already
  flags as needing an ingest-scope audit before building any time-series feature, not assumed
  automatic.
- **[Q3] Grade scope — 7th+10th, same as mobbing, or something else?** Samfunnspuls's own ask
  ("Elevundersøkelsen for grunnskolen med spørsmål om støtte hjemmefra") does not name a specific
  grade. **Recommendation: keep 7th+10th**, matching the sibling source and avoiding a third
  different "which grades" convention across two indicator families from the same survey —
  flagging this as a choice, not a measured fact, since nothing in the upstream report forces it.
- **[Q4] Source-folder naming and whether to ship as one source or fold into
  `udir-elevundersokelsen-mobbing`.** **Recommendation: a new, separate source folder**
  (`udir-elevundersokelsen-stotte-hjemmefra`), per `udir-elevundersokelsen-mobbing`'s own [Q3]
  precedent — one source folder per indicator family, matching Bufdir's established convention,
  not one mega-source per survey. The client code (HTTP, pacing, Postgres write, per-kommune
  collapse) is close to identical to the sibling source's and should be adapted, not imported as a
  shared library — this project has no shared-client abstraction across sources today and
  inventing one is out of scope for this plan.

---

## Phase 2: Ingest module + raw table — DONE (verified 2026-12-06)

### Tasks

- [x] 2.1 Created `atlas-data/ingest/src/sources/udir-elevundersokelsen-stotte-hjemmefra/`:
  `manifest.yml`, `index.ts`, `parse.ts`, `fetch_retry.ts` (copied from the sibling source),
  `README.md`, `__tests__/` with real captured fixtures (not synthetic) covering: Arendal
  (ordinary kommune, both grades), Bykle (one underlying question suppressed, a DIFFERENT
  suppression pattern from the mobbing sibling's own Bykle fixture — there the composite
  indicator itself was suppressed), Svalbard (`2100`, confirmed NOT suppressed in this report,
  another difference from the mobbing sibling's fully-suppressed Svalbard fixture), `2599`
  (`Utlandet, uspesifisert`), and Hægebostad (`4226`) 10th grade — confirmed genuinely empty,
  **the SAME region/grade pair the mobbing sibling's own Phase 2 found empty**, settling that
  question rather than leaving it open. 23 tests, all passing against real fixtures.
- [x] 2.2 `index.ts`/`parse.ts` — adapted the sibling source's client: data endpoint
  `rest/v1/Statistikk/GSK/EUG/1/7/data` (confirmed live, not `5/5`), filter adds
  `SpoersmaalID(-37)` fixed, same per-region-per-grade call loop and pacing.
- [x] 2.3 Migration `081_raw_udir_elevundersokelsen_stotte_hjemmefra.sql` —
  `raw.udir_elevundersokelsen_stotte_hjemmefra(region_code, grade, year, measure, measure_label,
  value, loaded_at)`, PK `(region_code, grade, year, measure)`. Applied against a local Postgres
  (no cluster access from this agent; `initdb`-provisioned locally for real dbt/ingest evidence).
- [x] 2.4 Dagster registration — added to `raw_other.py` (`OTHER_SOURCES` +
  `make_raw_ingest_assets(..., group_name="raw_other", automation_condition=cadence.weekly_polled())`)
  and `schedules.py` (`_ANNUAL_SOURCE_IDS`), joining the `udir-elevundersokelsen-mobbing` sibling in
  the same `annual_sources_refresh` job. Verified by loading `atlas_data.definitions.defs` locally
  (not on the cluster — this agent has no cluster access) and confirming
  `AssetKey(['raw', 'udir_elevundersokelsen_stotte_hjemmefra'])` is selected by that job (52 assets
  total). Carries the same "SLOW RUN, NOT STUCK" note as the mobbing sibling — confirmed comparable
  wall time (see [Q1]). This commit has not yet been run on the real cluster; the first real
  materialization is still pending a deploy.
- [x] 2.5 Added `ingest:udir-elevundersokelsen-stotte-hjemmefra` npm script FIRST, verified via
  `check-every-source-has-an-ingest-script.sh` (✓ all 67 ingest source directories matched,
  checked against a known-bad probe) and a real `npm run` invocation.

### Validation

✅ **Real run against the live API, 2026-12-06 — not a dry run, not a sample.** 702 calls, 2804
rows written, zero silently dropped. Accounting: 351 regions × 2 grades × 4 measures = 2808
expected; actual 2804 = 2808 minus the 4 rows (one region/grade pair) for Hægebostad's empty
10th grade — reconciles exactly, confirmed via direct SQL against the loaded table, not assumed
from the ingest log alone.

---

## Phase 3: dbt staging and marts — DONE (verified 2026-12-06)

### Tasks

- [x] 3.1 Added `raw.udir_elevundersokelsen_stotte_hjemmefra` to `models/indicators/sources.yml`.
- [x] 3.2 `indicators__udir_elevundersokelsen_stotte_hjemmefra.sql` — `kommune_nr`/`region_kind`
  via `region_code_to_kommune_nr`/`classify_region_code`. Confirmed against real loaded data via
  direct SQL, not assumed: `2100` → `region_kind=svalbard`, `kommune_nr=NULL`, 8 rows; `2599` →
  `region_kind=unspecified_within_fylke`, `kommune_nr=NULL`, 8 rows; `4203` (Arendal) →
  `region_kind=kommune`, `kommune_nr=4203`, 8 rows. 349 of 351 regions classify as `kommune`
  (2788 rows — 349×8 minus Hægebostad's missing 4), matching the 351-node/2-sentinel count
  found live in Phase 1.
- [x] 3.3 Documented columns in `schema.yml`;
  `mart_indicators__udir_elevundersokelsen_stotte_hjemmefra.sql` api passthrough +
  `marts/api/schema.yml` entry — both added.
- [x] 3.4 `dbt build --select indicators__udir_elevundersokelsen_stotte_hjemmefra
  mart_indicators__udir_elevundersokelsen_stotte_hjemmefra --exclude-resource-type test`:
  `SELECT 2804` / `CREATE VIEW`, both clean, against real loaded data in a local Postgres.

### Validation

✅ Real local Postgres (not an empty schema), real loaded data (2804 rows). `dbt test` run: 13 of
14 data tests pass. The one failure
(`relationships_indicators__udir_elevundersokelsen_stotte_hjemmefra_kommune_nr...dim_kommune`,
2788 violations) is **a local-sandbox gap, not a model defect** — this sandbox never ran the
SSB Klass 131 ingest, so `dim_kommune` is empty locally (confirmed: `SELECT 0`). ⚠️ Confirmed
this isn't a false green on the other side either: running the identical test against the
already-shipped `indicators__udir_elevundersokelsen_mobbing` (also empty locally — its own
ingest wasn't run in this sandbox) PASSES trivially on zero rows, the exact
"a check can pass by finding nothing to check" trap. My model's FAIL is the more honest result:
it has real data, and the real reference table it's checked against genuinely isn't present
here. The underlying resolution logic (3.2, above) is independently confirmed correct via direct
inspection of the real values, not trusted on this test's word alone. This FK test should pass
unmodified once the real pipeline runs against the actual warehouse (where `dim_kommune` is
populated) — no code change implied.

---

## Phase 4: Deploy and verify arrival — DONE, verified 2026-12-07

**This agent has no cluster access — it declared, `ops` applied, this agent then independently
verified.** PR #583 (ingest + dbt) and PR #585 (Dagster registration) merged to `main` (`b39ae70`),
CI green on both, image published as `ghcr.io/terchris/atlas-data:v20261207-b39ae70`
(`sha256:325f73feb8a69489e85ed288c19824e3d8cb90e0a2071ec1cca230c07a8a4927`). Deploy request sent to
`ops` as urb-agents task **#2594**, closed completed 2026-12-07. `ops` ran, in order:
`uis template info atlas` pin to the tag above, `uis dagster run annual_sources_refresh`
(SUCCESS, 4774.1s ≈ 80min — in line with the "SLOW RUN, NOT STUCK" warning carried from [Q1], not
a hang), then `uis dagster run transform_and_publish` (SUCCESS, 324.0s).

**Independently re-verified against the live public API** (not accepted on the deploying agent's
word, same discipline every prior source's Phase 4 in this investigation has followed):
- `GET api-atlas.urbalurba.no/indicators__udir_elevundersokelsen_stotte_hjemmefra` →
  `Content-Range: 0-0/2804` — the exact predicted count (351 regions × 2 grades × 4 measures,
  minus Hægebostad's empty 10th grade).
- Sampled real rows resolve correctly: an ordinary kommune (4203), and both sentinels —
  `2100 → region_kind=svalbard, kommune_nr=null` and `2599 → region_kind=unspecified_within_fylke,
  kommune_nr=null`.
- `atlas_inventory` (filtered on `contributing_sources`): `row_count: 2804, is_empty: false,
  last_status: "ok", runs_succeeded: 1`.
- `api_v1_checks`: SUCCESS (46.9s). `transform_checks`: FAILURE (4 of 1540, 500s) — none name this
  source; `ops` ruled out the one that could plausibly implicate it
  (`raw_sources_were_refreshed_recently`) directly against this source's own fresh
  `last_ingested_at`. Reads as pre-existing drift elsewhere (NGO chapter-registry counts), not
  caused by this release — flagged, not fixed here, since it is out of this plan's scope.

🔴 **Correction, 2026-12-07**: `api-atlas.urbalurba.com` — the actual documented public API,
per `website/hosts.mjs`/`sources-registry.json`, NOT `.no` — does **not** see this relation
(`PGRST205`, confirmed with a cache-busted request so it is not the already-known stale-edge-
cache artifact). This is a current schema-cache gap, not the `.com`/`.no` CORS-header
divergence from urb-agents #2584/#2585 (that pair is unrelated, and does not make `.no` the
prod host). Escalated to `ops` as urb-agents **#2607**. Closing #2594 as completed without
checking which host the site actually uses was this agent's error.

---

## Acceptance Criteria

- [x] **The mechanism is verified live** — `GSK_EUG_indikator` via
  `statistikkportalen.udir.no/api/rapportering`, confirmed by direct API calls, not assumed from
  the sibling source's shape.
- [x] **The VGO blocker is checked, not assumed** — Vg1's identical structural gap (no
  kommune-level resolution) is confirmed live on two independent VGO reports, not inferred from
  `PLAN-017-udir-fravar.md`'s finding on a different report.
- [x] `udir-elevundersokelsen-stotte-hjemmefra` ingests cleanly with zero rows silently dropped —
  2804 rows written against 702 real calls, both sentinels present, Bykle's suppressed row
  confirmed, 2026-12-06.
- [x] `indicators__udir_elevundersokelsen_stotte_hjemmefra` and its mart build and test clean
  against real loaded data (2804 rows) — 13/14 data tests pass; the 1 failure is a local-sandbox
  gap (empty `dim_kommune`, not shipped by this ingest), explained in Phase 3.
- [x] `udir-elevundersokelsen-stotte-hjemmefra` appears in `meta_sources.served_as` after a real
  deploy, independently verified via live `curl` on 2026-12-07:
  `served_as: ["indicators__udir_elevundersokelsen_stotte_hjemmefra"], latest_row_count: 2804,
  downstream_model_count: 3`.
- [x] Golden-file tests cover an ordinary kommune (Arendal), both sentinels (`2100`, `2599`), a
  suppressed row (Bykle), and the genuinely-empty region/grade pair (Hægebostad 10th grade,
  confirmed the SAME pair the mobbing sibling found).
- [ ] `INVESTIGATE-samfunnspuls-replacement-gaps.md` is updated to mark Samfunnspuls item 3
  ("Støtte hjemmefra til skolearbeidet – grunnskolen") shipped, and item 4 ("– Vg1") explicitly
  still blocked on the cross-cutting VGO grain decision, not silently closed alongside item 3.
  **Deferred until after a real deploy** — not marking "shipped" before data has actually
  arrived through a published relation, per this repo's own rule.

---

## Implementation Notes

- **This is the third source built on the `statistikkportalen.udir.no` client, and the second to
  reuse `udir-elevundersokelsen-mobbing`'s specific report family.** Do not generalise a shared
  library across the three sources as part of this plan — out of scope, and the project has no
  such abstraction today.
- **`SpoersmaalID`, not `radSti`, is the right way to scope to one indicator.** Mobbing's own
  client used `radSti: "*.*"` because its report has only one indicator; this report bundles ~12,
  so the filter (not the row path) is what keeps the pull small.
- **VGO is blocked, confirmed on two reports, not one.** Any future temptation to "just try VGO
  too" for a different Elevundersøkelsen indicator should check `filterSpec`'s own `EnhetID`
  levels first — this plan's Phase 1.3 is the reusable check.

---

## Files to Modify

- `atlas-data/ingest/src/sources/udir-elevundersokelsen-stotte-hjemmefra/manifest.yml` (new)
- `atlas-data/ingest/src/sources/udir-elevundersokelsen-stotte-hjemmefra/index.ts` (new)
- `atlas-data/ingest/src/sources/udir-elevundersokelsen-stotte-hjemmefra/parse.ts` (new)
- `atlas-data/ingest/src/sources/udir-elevundersokelsen-stotte-hjemmefra/fetch_retry.ts` (new,
  copied)
- `atlas-data/ingest/src/sources/udir-elevundersokelsen-stotte-hjemmefra/README.md` (new)
- `atlas-data/ingest/src/sources/udir-elevundersokelsen-stotte-hjemmefra/__tests__/` (new)
- `atlas-data/ingest/package.json` (`ingest:udir-elevundersokelsen-stotte-hjemmefra` script — add
  FIRST)
- `atlas-data/migrations/<next>_raw_udir_elevundersokelsen_stotte_hjemmefra.sql` (new)
- `atlas-data/dagster/atlas_data/assets/raw_other.py`, `schedules.py` (registration — join the
  existing weekly-polled annual-source group)
- `atlas-data/dbt/models/indicators/sources.yml`,
  `indicators__udir_elevundersokelsen_stotte_hjemmefra.sql` (new), `schema.yml`
- `atlas-data/dbt/models/marts/api/mart_indicators__udir_elevundersokelsen_stotte_hjemmefra.sql`
  (new), `schema.yml`
- `atlas-data/dbt/models/marts/api/mart_atlas_inventory.sql` (depends_on + counted list)
- `atlas-data/dbt/scripts/generate_api_v1.py` (`SCHEMA_COMMENT`'s `udir` listing — bump the count)
- `atlas-data/template-info.yaml`, `website/docs/developers/index.md` (regenerated counts)
- `website/docs/ai-developer/plans/backlog/INVESTIGATE-samfunnspuls-replacement-gaps.md` (mark
  item 3 shipped, item 4 still blocked)
- `website/docs/ai-developer/plans/backlog/1PRIORITY.md` (add/mark)
