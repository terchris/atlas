# Plan: Resolve the Udir VGO fylke-grain decision — unblocks 4 Samfunnspuls items

Decides whether Atlas ships videregående-skole (VGO) indicators at fylke grain, builds a
school→kommune crosswalk, or declines to ship them — then, once decided, ingests all four
Samfunnspuls gap-items that share this one structural blocker: Vg1 mobbing, Vg1 støtte
hjemmefra, videregående fravær, and avbrudd/dropout (VIGO). This is a cross-cutting decision,
not a per-source implementation detail — flagged as such by `PLAN-017-udir-fravar.md` [Q4] on
2026-10-03/04 and still open.

> **IMPLEMENTATION RULES:** Before implementing this plan, read and follow:
> - [WORKFLOW.md](../../WORKFLOW.md) - The implementation process
> - [PLANS.md](../../PLANS.md) - Plan structure and best practices

## Status: Active — [Q1] decided, Phases 2 and 3 done for all four sources (2026-12-22); Phase 4
(deploy + verify) not started, blocked on Terje's publish sign-off, not on this agent

**[Q1] DECIDED 2026-12-21, Terje via urb-researcher (urb-agents #2819):** YES to option (a).
Ship at fylke grain, honestly labelled as county-level, reusing the existing `dim_fylke`
infrastructure. Do NOT build `dim_school`/the school→kommune crosswalk for v1. Note attached to
the decision: this settles the grain and authorises the build — the actual `api_v1` publication
is still public exposure and needs Terje's deploy sign-off (routed through urb-researcher) once
the four relations are built and tested.

**Goal**: Decide how Atlas handles indicator data that Udir's own API only resolves to fylke
(county), not kommune — then ship the four Samfunnspuls "Mangler i Atlas" items blocked on
that fact: Mobbing Vg1, Støtte hjemmefra Vg1, Fravær (videregående), and Avbrudd (VIGO).

**Last Updated**: 2026-12-06

**Investigation**: [INVESTIGATE-samfunnspuls-replacement-gaps.md](INVESTIGATE-samfunnspuls-replacement-gaps.md)
items 2, 4, 5, 6 (§[Q10] table); `PLAN-017-udir-fravar.md` [Q4] (first raised this exact
question, 2026-10-03/04, deliberately left open rather than decided per-source);
`INVESTIGATE-new-norwegian-public-sources.md` [Q40] (`udir-sluttet-vgs`, predicted to hit the
same blocker, confirmed live in Phase 1.4 below).

**Prerequisites**: None technically — but Phase 2 cannot be scoped concretely until [Q1] is
answered. This plan's Phase 1 is research only; it does not implement anything.

---

## Phase 1: Confirm the real shape and scope of the blocker — DONE (verified 2026-12-06)

### Tasks

- [x] 1.1 `VGO_fravaer` (fravær, videregående). **Inherited from `PLAN-017-udir-fravar.md`
  Phase 1.3, not re-run** — `EnhetID` hierarchy `["Nasjonalt","Fylke","Enhet"]`, no kommune
  level; next tier down is individual schools (org numbers).
- [x] 1.2 `VGO_EUV_mobbing` (mobbing, Vg1). Checked live earlier this session (recorded in
  `INVESTIGATE-samfunnspuls-replacement-gaps.md` item 2) — same hierarchy shape, no kommune
  level.
- [x] 1.3 `VGO_EUV_indikator` (støtte hjemmefra, Vg1). Checked live earlier this session (same
  investigation, item 4) — same hierarchy shape, no kommune level.
- [x] 1.4 `VGO_slutta` ("Sluttet i løpet av året" — avbrudd/dropout, the real report behind
  `udir-sluttet-vgs`/[Q40]). **Newly checked live in this plan**, not just inherited as a
  prediction: found via the full `Rapportside` listing (`rapportsidekode: "VGO_slutta"`,
  `tabellnavn` under `skjema: "VGO"`), data endpoint
  `rest/v1/Statistikk/VGO/SluttaV/1/2/data`. A fylke-level call (`EnhetID(-12)`,
  `radSti=-12.*`) returns the response's own `metadata.rowHierarchy`:
  `["Nasjonalt","Fylke","Enhet"]` — 15 fylke rows (e.g. Agder: "2,6" % sluttet, 12 210 elever,
  316 sluttet), confirming [Q40]'s prediction rather than assuming it true.
- [x] 1.5 **Generalize across all four independent reports, not per-source.** This is not a
  quirk of one report — every VGO report checked (fravær, EUV mobbing, EUV indikator, slutta)
  has the identical `["Nasjonalt","Fylke","Enhet"]` shape, because videregående skoler are
  organised and owned by fylkeskommune in Norway, not kommune — Udir's own `EnhetID` tree
  reflects that structurally. Treat this as settled going forward; it does not need re-checking
  per VGO source.
- [x] 1.6 **Checked how much of option (a) below already exists.** `dim_fylke` and a
  `fylke_nr` column already exist as a validated, joinable dimension
  (`atlas-data/dbt/models/marts/schema.yml`), used today as an attribute joined onto every
  kommune-level fact table (`fact_kommune_indicators.sql` joins `dim_fylke` using `fylke_nr`
  derived from `dim_kommune`). **Not yet used as a relation's own primary grain** — every
  `indicators__*`/`mart_indicators__*` relation today is keyed by `kommune_nr`. This narrows
  `PLAN-017`'s own framing of option (a): it is not "support a brand-new geographic concept,"
  it is "key one relation by a dimension Atlas already has, instead of by `kommune_nr`."
- [x] 1.7 **Checked how much of option (b) below already exists.** `dim_school` does not
  exist — confirmed by `grep -rl dim_school atlas-data/`, which finds it mentioned only as
  deferred future work in two README files (`udir-gsi`, `udir-fravar`), no actual table,
  migration, or seed. Option (b) is genuinely new infrastructure, not a small lift, consistent
  with it having been deferred twice already (`PLAN-010-udir-gsi.md` [Q2],
  `INVESTIGATE-new-norwegian-public-sources.md` [Q10]/[Q12]).
- [x] 1.8 **Checked whether a fylke-grain relation would need
  `check-kommune-marts-exclude-sentinels.sh` rewritten.** No — that gate derives its checklist
  from the dbt manifest by finding models that document a `kommune_nr` column; a relation with
  no `kommune_nr` column (fylke-grain) falls outside its scope automatically. Option (a) needs
  no gate changes.

### Validation

✅ Confirmed 2026-12-06. Four independent live API calls against
`statistikkportalen.udir.no/api/rapportering` (one per VGO report), plus a repo-wide grep
for `dim_school` and a read of `check-kommune-marts-exclude-sentinels.sh`'s actual matching
logic — not inherited from any single source's prose.

---

## Open Questions

- **[Q1] THE decision — needs a human, not resolvable by this agent.** Three real options for
  the four blocked items (Mobbing Vg1, Støtte hjemmefra Vg1, Fravær VGO, Avbrudd VIGO):

  - **(a) Fylke-grain as a new first-class indicator resolution.** Ship all four at fylke
    level, honestly labelled, reusing the `dim_fylke`/`fylke_nr` infrastructure that already
    exists (1.6). Fastest, least new infrastructure. Cost: these four relations would have no
    `kommune_nr` at all — a genuinely new shape a consumer must learn to expect from a VGO
    source, different from every kommune-grain indicator Atlas has shipped so far.
  - **(b) Build `dim_school` + a school→kommune crosswalk**, aggregate VGO's real per-school
    rows up to kommune. Matches every other Atlas indicator's grain. Cost: real new
    infrastructure (deferred twice already), a methodology choice with no clean answer
    (registered kommune vs. catchment kommune, for boarding/cross-kommune students — same
    unresolved question `INVESTIGATE-new-norwegian-public-sources.md` [Q10] already named), and
    a much larger call volume (per-school data calls, not per-fylke — hundreds of rows per
    report instead of 15).
  - **(c) Don't ship.** Leave these four Samfunnspuls items unaddressed. No existing Atlas
    source substitutes: `fhi-vgs-gjennomforing` measures 3-year completion, not within-year
    dropout ([Q40]'s own methodological note); nothing in Atlas today covers Vg1
    mobbing/støtte-hjemmefra at all.

  **Recommendation: (a) for v1.** It reuses infrastructure Atlas already has, ships a real
  signal for all four items fastest, and is honest about the grain rather than inventing a
  kommune figure Udir itself does not publish. (b) is worth revisiting only if a consumer
  specifically needs kommune-level VGO data and is willing to accept the registered-kommune
  methodology call — not needed to satisfy the Samfunnspuls gap list, which asks for these four
  statistics, not for a specific grain.

- **[Q2] If (a) is chosen: naming.** Does a fylke-grain relation get an explicit suffix (e.g.
  `indicators__udir_fravar_vgo_fylke`) or reuse the unsuffixed `indicators__X` pattern with a
  structurally-absent `kommune_nr`? **Recommendation: explicit suffix** — a consumer scanning
  relation names should see the grain difference without opening the schema, not discover it
  by noticing a missing column.
- **[Q3] Sequencing once [Q1] is decided.** Ship all four in one Phase 2–4 pass (same client,
  same decision, same new relation shape) or as four separate small plans each citing this
  one's decision? **Recommendation: one pass** — the same reasoning `PLAN-017` itself used for
  not deciding this per-source applies equally to not re-implementing it per-source once
  decided.
- **[Q4] Presentation sensitivity.** Fylke-level figures are far less small-cell-prone than
  kommune-level (15 fylker, each a large population) — likely **not** `sensitive` the way every
  kommune-grain Udir source this session has been. Confirm against real suppression rates
  during Phase 2 rather than assuming from grain alone.

---

## Phase 2: Ingest modules + raw tables — DONE, 2026-12-22

### Tasks

- [x] 2.1 Confirmed live, 2026-12-22, the exact shape for the two EUV (Elevundersøkelsen VGO)
  reports before writing any code:
  - `VGO_EUV_indikator` (støtte hjemmefra) → basePath `rest/v1/Statistikk/VGO/EUV/1/7`.
    `SpoersmaalID(-37)` ("Støtte hjemmefra", `EUIndeks_1381`) is the SAME id as the GSK sibling
    uses — scopes the call to 4 rows (indicator + 3 questions), confirmed live.
  - `VGO_EUV_mobbing` → basePath `rest/v1/Statistikk/VGO/EUV/5/5`.
  - Both default `TrinnID: 10` ("Videregående trinn 1" = Vg1) — exactly the grade Samfunnspuls
    asks for; v1 scope is Vg1 only, no grade column (unlike the GSK siblings' 7th/10th pair).
  - ⚠️ **Geography is NOT radSti-expandable on these two reports** — confirmed live:
    `EnhetID(-12)` (the "Hele landet" node) with `radSti=-12.*` returns **zero rows**, not 15
    fylke rows. Unlike `VGO_slutta` (1.4), these reports need `EnhetID` **pinned to one real
    fylke id per call**, same one-call-per-region shape the GSK kommune siblings already use —
    just 15 fylke calls instead of ~350 kommune calls. Confirmed live against Agder (`EnhetID(-41)`):
    returns exactly the 4 expected rows, columns metadata echoing "Agder".
  - The 15 real fylke `EnhetID` nodes are `filterVerdier.EnhetID` entries with `nivaa === 2` —
    confirmed live, 16 such nodes, not 15: the 16th is `kode: "25"`, `navn: "Utlandet"`, a
    geography sentinel at the same tree depth as the real fylker, not a 16th fylke.
  - ⚠️ **Checked, not just suspected, for a collision between `"25"` and a historical
    `fylke_nr`** — the first draft of this note guessed `dim_fylke` might carry 25 as an old
    pre-2020 code and recommended an `is_active=true` join as the fix. Queried the REAL
    `dim_fylke` contents (not assumed): its historical range is `01-20/30/38/54`; `25` matches
    nothing there, active or historical. **No actual collision today.** The indicators model
    still joins `dim_fylke` with `is_active = true` — kept as a defensive habit against some
    future report reusing a legacy code that genuinely does collide, not because this one needs
    it. Either way "Utlandet" resolves to a `null` fylke_nr (no match at all, not an excluded
    match) — the row is still kept, region_code `"25"` and its real value intact (represent,
    don't cover). Do **not** silently drop the Utlandet rows.
  - 6 years of `TidID` available (`202112`–`202612`); ingesting full history (15 fylker × 6
    years = 90 calls) from day one, not latest-year-only — see urb-agents #2818's own
    Tid-widening audit for why starting single-period is a mistake worth not repeating.
- [x] 2.1b `udir-elevundersokelsen-stotte-hjemmefra-vgo` built end to end: migration, ingest
  module, indicators + api wrapper models, schema docs, `api_v1` regenerated (109 wrappers).
  Verified against the real API into a local scratch Postgres — 384 rows (16 fylke nodes × 6
  years × 4 measures), dbt build + tests all green, including the `fylke_nr`→`dim_fylke`
  relationship test run against REAL `dim_fylke` data (ingested `ssb-klass-fylker` into the
  scratch DB first — an earlier pass of this check against an empty `dim_fylke` would have
  passed trivially without proving anything).
  **[Q4] (presentation sensitivity) answered**: 0 of 384 cells suppressed — confirms fylke
  grain is not small-cell-prone, as predicted.
- [x] 2.1c `udir-elevundersokelsen-mobbing-vgo` built end to end, same shape as 2.1b
  (`VGO_EUV_mobbing`, basePath `rest/v1/Statistikk/VGO/EUV/5/5`). One real difference worth
  recording: this report has no `SpoersmaalID` filter at all — the indicator plus its 3
  questions arrive together from the row hierarchy, no per-question pinning needed. Its value
  column is "Andel mobbet" (a real percentage), NOT "Snitt" like the støtte-hjemmefra VGO
  sibling — different indicators in the same EUV family can carry different units; checked, not
  assumed to transfer.
  ⚠️ **Mechanical correction found while building this one**: `radSti` never expands geography
  in this API at all — it only expands the row hierarchy (`Indikator`/`Spørsmål`). An anchored
  radSti (e.g. `-41.*` against a pinned fylke) returns **zero rows**; the correct value is
  always the literal `*.*`. Caught this by running a known-good control (the already-shipped
  kommune-grain `udir-elevundersokelsen-mobbing`) with the same wrong anchored radSti — it also
  returned zero, proving the problem was in the call, not VGO_EUV_mobbing's data. The 2.1a
  finding above ("geography is NOT radSti-expandable... one call per fylke") is still the right
  operational conclusion, just for this more general reason — and the already-shipped 2.1b
  `index.ts` already used the correct `"*.*"`, so no fix needed there.
  Verified against the real API into a local scratch Postgres: 384 rows (16 fylke nodes × 6
  years × 4 measures), dbt build + tests green including the `fylke_nr`→`dim_fylke`
  relationship test against real `dim_fylke` data. Agder's 202612 values spot-checked against
  the live API directly (5.5/3.7/2.7/2.2) — exact match. 19 of 384 cells suppressed (more than
  2.1b's 0/384 — plausible for a bullying-prevalence indicator with smaller sub-question
  counts; not investigated further, not a blocker).
- [x] 2.1d `udir-sluttet-vgs` built end to end (`VGO_slutta`, basePath
  `rest/v1/Statistikk/VGO/SluttaV/1/2`). Re-confirmed live, not just inherited from 1.4: this
  report's own row hierarchy IS geography (`["Nasjonalt","Fylke","Enhet"]`), so one call per
  school year with `EnhetID` pinned to the national anchor and `radSti=-12.*` returns all 15
  fylke rows at once — the opposite call shape from the EUV-family siblings (2.1b/2.1c), whose
  row hierarchy is Indikator/Spørsmål instead. Kept WIDE (andel_sluttet/antall_elever/
  antall_sluttet as separate columns), not the EUV siblings' long contents_code/value shape —
  a small fixed measure set fits the repo's own `indicators__ssb_06083`-style convention
  better. No "Utlandet" sentinel on this report (checked, not assumed) — pinned both
  `VisAntallPersoner`/`VisAntallPersonerSlutta` filters on so every row carries real counts, not
  just the percentage, per urb-agents #2100's own "count, not a rate" preference. 15 years of
  history available (longest of any VGO source here) — ingested all of it (15 calls total).
  Verified against the real API into a local scratch Postgres: 239 rows (varies by year — fylke
  count itself changed across the 2020/2024 regional reforms, not a bug), dbt build + tests
  green including the `fylke_nr`→`dim_fylke` relationship test against real data across that
  historical boundary. Agder's 202606 row spot-checked against the live API directly — exact
  match (2.9% / 12,458 elever / 367 sluttet). 0 of 239 cells suppressed.
- [x] 2.1e `udir-fravar-vgo` built end to end — fourth and last of the four. Report
  `VGO_fravaer`, basePath `rest/v1/Statistikk/VGO/ResultatV/1/3`. Same geography-is-the-row-
  hierarchy shape as `udir-sluttet-vgs`, but ⚠️ split across TWO national anchors per year, not
  one — "Utlandet" lives under a different nivaa-1 EnhetID node (`-13`) than the 15 real fylker
  (`-12`), confirmed live, and (unlike the EUV-family siblings' Utlandet) carries real,
  non-suppressed data (159 pupils, 2025-26) — represented, not dropped. The report's own stated
  default filter `FravaertypeID(1,2)` (comma-joined) is a genuine 400 from the API; omitting it
  gets the same both-types result. Two independent dimensions (fravaerstype, measure) packed
  per raw row — kept as a long shape (`contents_code`/`value`), folding both into one slug,
  mirroring the kommune-grain sibling `indicators__udir_fravar`'s own measure vocabulary.
  13 years of history ingested (13 × 2 anchors = 26 calls). Verified against the real API into
  a local scratch Postgres: 1,370 rows — row/cell counts vary genuinely by year (pre-2020 years
  have only 5 cells/region, not 10: the "Totalt fravær" vs. "Vitnemålsfravær" split did not
  exist as a separate breakdown before the 2020 regional reform, confirmed via the live
  `metadata.columns` shape for 2013-14, not assumed to be a parsing bug). dbt build + tests
  green including the `fylke_nr`→`dim_fylke` relationship test. Agder's and Utlandet's 2025-26
  rows both spot-checked against the live API directly — exact match. 60/1,370 cells suppressed
  (~4.4%).
- [x] 2.2 `manifest.yml` per source — `provider: udir`, `periodicity: P1Y`, `license: NLOD`,
  description stating the fylke-only grain explicitly (not silently narrower than a consumer
  would assume from the source name). Done for all four (2.1a-2.1e).
- [x] 2.3 Migrations: `raw.<source>(fylke_nr, year, ..., measure, value, loaded_at)` — no
  `kommune_nr` column at all, consistent with [Q1]'s decision. Done for all four (migrations
  081-085, excluding 081 which predates this plan — 082-085 are this plan's).
- [x] 2.4 `npm run ingest:<source>` added and verified FIRST, per
  `check-every-source-has-an-ingest-script.sh`, before any other Phase 2 work. Done for all four;
  `check-every-source-has-an-ingest-script.sh` green on every pass.

### Validation

Real run against the live API per source, zero rows silently dropped, cross-checked against
this plan's own Phase 1 fylke row counts (15 fylker + any sentinel/absence rows).

---

## Phase 3: dbt staging and marts — DONE, 2026-12-22

### Tasks

- [x] 3.1 Add each `raw.<source>` to `models/indicators/sources.yml`. Done for all four.
- [x] 3.2 `indicators__<source>.sql` per source, resolving `fylke_nr` through whatever
  validation `dim_fylke` already applies (not a new macro — reuse the existing join). Done for
  all four; two kept WIDE (udir-sluttet-vgs — small fixed measure set) and two kept long-shape
  (the EUV-family siblings' own dynamic-ish measure axis; udir-fravar-vgo's two-dimension cell
  packing), matching existing repo precedent in each case rather than one shape for all four.
- [x] 3.3 Per [Q2]: name the `marts/api/` relation per the decided convention; document every
  column (no `kommune_nr`) in `schema.yml`. Done for all four — `mart_indicators__<source>`,
  `stability:source`, wrapped into `api_v1_generated.sql` (112 wrappers total as of 2.1e).
- [x] 3.4 Confirmed `check-kommune-marts-exclude-sentinels.sh` genuinely skips these relations
  (predicted in 1.8 — verified against the real manifest on every one of the four builds' CI
  passes, not just the prediction: 53 published per-kommune relations throughout, unaffected).
- [x] 3.5 `dbt build` against real loaded data. Done for all four, each in its own fresh local
  scratch Postgres, each torn down before the next — never run against a shared or dirty DB.

### Validation

Real local Postgres, not an empty schema; explicit check that the new relations carry no
`kommune_nr` column (grain is honestly fylke, not a null-padded kommune grain).

---

## Phase 4: Deploy and verify arrival (not started — blocked on [Q1])

Same shape as every prior source's Phase 4 this session. Predict all four new relations as
served; independently re-verify against the live public API before closing the deploy task,
per this repo's "a deploy is not successful until the data arrived" rule.

---

## Acceptance Criteria

- [x] **The blocker is confirmed on all four items, independently, not inherited from one
  source's finding** — `VGO_fravaer`, `VGO_EUV_mobbing`, `VGO_EUV_indikator`, and `VGO_slutta`
  all checked live, all share the identical `["Nasjonalt","Fylke","Enhet"]` `EnhetID` hierarchy.
- [x] **Existing Atlas infrastructure for each option was checked, not assumed** —
  `dim_fylke`/`fylke_nr` already exist (option a is cheaper than `PLAN-017` [Q4] implied);
  `dim_school` does not exist (option b is real new work, not a small lift).
- [x] [Q1] is answered by a human.
- [x] All four sources ingest cleanly with zero rows silently dropped.
- [x] Their mart relations build and test clean against real loaded data, with no `kommune_nr`
  column (if option a).
- [ ] All four appear in `meta_sources.served_as` after a real deploy, independently verified
  via live `curl`. **Not done — this agent has no cluster access and does not deploy; waiting
  on the publish/deploy request routed through urb-researcher for Terje's sign-off, per this
  repo's `api_v1` public-exposure rule.**
- [ ] `INVESTIGATE-samfunnspuls-replacement-gaps.md` items 2, 4, 5, 6 and `PLAN-017`'s own [Q4]
  are updated to mark this decided and shipped (or, if (c), explicitly marked declined with the
  reason recorded).

---

## Implementation Notes

- **This plan intentionally does not implement anything in Phase 2–4 yet.** Per `PLANS.md` and
  the precedent `PLAN-017-udir-fravar.md` [Q4] itself set, a cross-cutting grain decision is not
  this plan's (or any single source's) call to make unilaterally — it is drafted here, with
  real research behind each option, for a human to decide.
- **Do not re-litigate the VGO-no-kommune finding per source.** It is now confirmed on four
  independent reports (1.1–1.5) — a structural property of how Norway organises videregående
  skole, not a per-report quirk worth re-checking a fifth time.
- **If (a) is chosen, this is Atlas's first fylke-primary-grain indicator relation** — a
  genuinely new shape, but built on dimension infrastructure (`dim_fylke`) that already exists
  and is already trusted elsewhere in the schema.

---

## Files to Modify

(Scoped precisely once [Q1]/[Q2] are decided — sketch below assumes option (a).)

- `atlas-data/ingest/src/sources/udir-fravar-vgo/`, `udir-elevundersokelsen-mobbing-vgo/`,
  `udir-elevundersokelsen-stotte-hjemmefra-vgo/`, `udir-sluttet-vgs/` (new source folders:
  `manifest.yml`, `index.ts`, `parse.ts`, `fetch_retry.ts` copied, `README.md`, `__tests__/`)
- `atlas-data/ingest/package.json` (four new `ingest:*` scripts — add FIRST)
- `atlas-data/migrations/<next>_raw_udir_vgo_*.sql` (new, four tables, fylke-keyed)
- `atlas-data/dagster/atlas_data/assets/raw_other.py`, `schedules.py` (registration — same
  weekly-polled annual-cadence group as the other Udir sources)
- `atlas-data/dbt/models/indicators/sources.yml`, four new `indicators__*.sql`, `schema.yml`
- `atlas-data/dbt/models/marts/api/` four new `mart_indicators__*.sql`, `schema.yml`
- `atlas-data/dbt/models/marts/api/mart_atlas_inventory.sql` (depends_on + counted list)
- `atlas-data/dbt/scripts/generate_api_v1.py` (`SCHEMA_COMMENT`'s listing — bump the count)
- `atlas-data/template-info.yaml`, `website/docs/developers/index.md` (regenerated counts)
- `website/docs/ai-developer/plans/backlog/INVESTIGATE-samfunnspuls-replacement-gaps.md` (mark
  items 2, 4, 5, 6 decided/shipped)
- `website/docs/ai-developer/plans/completed/PLAN-017-udir-fravar.md` (close out [Q4] with the
  decision actually made, carried forward rather than left open indefinitely)
- `website/docs/ai-developer/plans/backlog/1PRIORITY.md` (mark shipped)
