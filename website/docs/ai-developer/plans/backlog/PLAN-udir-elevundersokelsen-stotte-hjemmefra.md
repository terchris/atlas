# Plan: Ingest kommune-level Elevundersøkelsen "støtte hjemmefra" indicator

Ingests Udir's Elevundersøkelsen "støtte hjemmefra til skolearbeidet" (support from home for
schoolwork) indicator and its three underlying questions, per kommune per grade (7th and 10th)
per school year, grunnskole only — Atlas's third Udir source, reusing the exact client
`udir-elevundersokelsen-mobbing` already proved out.

> **IMPLEMENTATION RULES:** Before implementing this plan, read and follow:
> - [WORKFLOW.md](../../WORKFLOW.md) - The implementation process
> - [PLANS.md](../../PLANS.md) - Plan structure and best practices

## Status: Backlog — Phase 1 complete, ready to move to active/ for Phase 2

**Goal**: Add `udir-elevundersokelsen-stotte-hjemmefra` as a served Atlas source — an annual,
per-grade, kommune-resolved measure of pupil-reported support from home for schoolwork. Answers
two of Samfunnspuls's named statistics: *"Støtte hjemmefra til skolearbeidet – grunnskolen"*
directly, and names why *"– Vg1"* is **not** also answered here (see Scope, below).

**Last Updated**: 2026-12-06

**Investigation**: [INVESTIGATE-samfunnspuls-replacement-gaps.md](INVESTIGATE-samfunnspuls-replacement-gaps.md)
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

- **[Q1] Call volume and wall time — expected same order of magnitude as mobbing, not yet
  measured for a real run.** Mobbing's own ~702 calls (351 kommune-equivalent nodes × 2 grades)
  took ~60 minutes wall time in dev once per-call latency settled to ~3.5-6s after an initial fast
  burst (PLAN-015's own Phase 2 finding). This source has the identical call shape (one call per
  region node per grade, `SpoersmaalID(-37)` fixed). **Not re-measured here** — Phase 2 should
  budget for a comparable run, and flag the deploy request with the same "SLOW RUN, NOT STUCK"
  warning PLAN-015 used, rather than assuming a faster number without a real run.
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

## Phase 2: Ingest module + raw table (not started)

### Tasks

- [ ] 2.1 Create `atlas-data/ingest/src/sources/udir-elevundersokelsen-stotte-hjemmefra/`:
  `manifest.yml`, `index.ts`, `parse.ts`, `fetch_retry.ts` (copied from the sibling source),
  `README.md`, `__tests__/` with real captured fixtures covering: an ordinary kommune (reuse
  Arendal for continuity with the sibling source's fixtures), a suppressed row if one is found
  (check Bykle, the sibling source's own suppressed example, first), the `2100`/Svalbard and
  `2599`/`Utlandet, uspesifisert` sentinels (expected to resolve identically — both are
  `EnhetID` nivaa-3 tree properties of the GSK schema generally, not specific to the mobbing
  report — confirm, don't assume), and any genuinely-empty region/grade pair found on the real
  run (mobbing's own Phase 2 found one unpredicted, Hægebostad's 10th grade — check whether the
  same kommune/grade is empty here too, or whether it is report-specific).
- [ ] 2.2 `index.ts`/`parse.ts` — adapt the sibling source's client: data endpoint
  `rest/v1/Statistikk/GSK/EUG/1/7/data` (not `5/5`), filter adds `SpoersmaalID(-37)` fixed, same
  per-region-per-grade call loop, same pacing (`CALL_PACING_MS`, courtesy not a documented limit).
  Reuse `GRADE_TO_TRINN_ID`/`parseRegionNodes`-equivalent logic rather than re-deriving it.
- [ ] 2.3 Migration `<next>_raw_udir_elevundersokelsen_stotte_hjemmefra.sql` —
  `raw.udir_elevundersokelsen_stotte_hjemmefra(region_code, grade, year, measure, measure_label,
  value, loaded_at)`, PK `(region_code, grade, year, measure)` — same shape as the sibling
  source's table.
- [ ] 2.4 Dagster registration — add to the same weekly-polled annual-source group
  `udir-elevundersokelsen-mobbing` already joined in `raw_other.py`/`schedules.py`. Flag the same
  "not a hang" note in the asset docstring if [Q1]'s real run confirms comparable wall time.
- [ ] 2.5 Add `ingest:udir-elevundersokelsen-stotte-hjemmefra` npm script FIRST, verify via
  `check-every-source-has-an-ingest-script.sh` and a real `npm run` invocation.

### Validation

Real run against the live API. Zero rows silently dropped — cross-check the written row count
against (region nodes × grades × 4 measures), the same accounting method PLAN-015 used to find
its own one genuinely-empty region/grade pair.

---

## Phase 3: dbt staging and marts (not started)

### Tasks

- [ ] 3.1 Add `raw.udir_elevundersokelsen_stotte_hjemmefra` to `models/indicators/sources.yml`.
- [ ] 3.2 `indicators__udir_elevundersokelsen_stotte_hjemmefra.sql` — `kommune_nr`/`region_kind`
  via `region_code_to_kommune_nr`/`classify_region_code`, same macros the sibling source uses.
  Confirm the `2100`/`2599` sentinels resolve the same way against real loaded data rather than
  assuming they carry over unchanged.
- [ ] 3.3 Document columns in `schema.yml`;
  `mart_indicators__udir_elevundersokelsen_stotte_hjemmefra.sql` api passthrough +
  `marts/api/schema.yml` entry.
- [ ] 3.4 `dbt build --select indicators__udir_elevundersokelsen_stotte_hjemmefra
  mart_indicators__udir_elevundersokelsen_stotte_hjemmefra` against real loaded data.

### Validation

Real local Postgres, not an empty schema — same sentinel-resolution check PLAN-015 did
(`region_kind` for `2100`/`2599`, `kommune_nr` NULL for both).

---

## Phase 4: Deploy and verify arrival (not started)

Same shape as every prior Udir source's Phase 4. **Only predict
`indicators__udir_elevundersokelsen_stotte_hjemmefra` as a served relation** — per
`PLAN-014-nav-helt-ledige.md`'s closing lesson (`[[mart-prefix-is-never-a-served-endpoint]]`),
already applied correctly by the sibling source. If [Q1]'s real Phase 2 run confirms a long wall
time comparable to mobbing's ~60 minutes, carry the same "SLOW RUN, NOT STUCK" warning into the
deploy request rather than assuming a shorter run. Independently re-verify against the live
public API before closing the deploy task — do not accept a deploy report on its own word, same
discipline every prior source's Phase 4 in this investigation has followed.

---

## Acceptance Criteria

- [x] **The mechanism is verified live** — `GSK_EUG_indikator` via
  `statistikkportalen.udir.no/api/rapportering`, confirmed by direct API calls, not assumed from
  the sibling source's shape.
- [x] **The VGO blocker is checked, not assumed** — Vg1's identical structural gap (no
  kommune-level resolution) is confirmed live on two independent VGO reports, not inferred from
  `PLAN-017-udir-fravar.md`'s finding on a different report.
- [ ] `udir-elevundersokelsen-stotte-hjemmefra` ingests cleanly with zero rows silently dropped,
  including both sentinels and at least one suppressed row if found.
- [ ] `indicators__udir_elevundersokelsen_stotte_hjemmefra` and its mart build and test clean
  against real loaded data.
- [ ] `udir-elevundersokelsen-stotte-hjemmefra` appears in `meta_sources.served_as` after a real
  deploy, independently verified via live `curl`.
- [ ] Golden-file tests cover an ordinary kommune, both sentinels, and any genuinely-empty
  region/grade pair found on the real run.
- [ ] `INVESTIGATE-samfunnspuls-replacement-gaps.md` is updated to mark Samfunnspuls item 3
  ("Støtte hjemmefra til skolearbeidet – grunnskolen") shipped, and item 4 ("– Vg1") explicitly
  still blocked on the cross-cutting VGO grain decision, not silently closed alongside item 3.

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
