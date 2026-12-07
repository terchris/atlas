# udir-elevundersokelsen-stotte-hjemmefra

Udir **Elevundersøkelsen** — the annual nationwide pupil survey on school/learning environment —
"støtte hjemmefra til skolearbeidet" (support from home for schoolwork) indicator and its three
underlying questions, per kommune, per grade (7th and 10th), for the latest school year. Atlas's
third Udir source, adapted from `udir-elevundersokelsen-mobbing`'s client against the same
`statistikkportalen.udir.no` API — same shape, a different report, and a fixed `SpoersmaalID`
filter.

## What the script does

1. `GET` the `GSK_EUG_indikator` Rapportside to resolve the live report version and current year —
   never hardcoded. Confirmed live 2026-12-06: this is a genuinely different report/version pair
   from the mobbing sibling's `GSK_EUG_mobbing` (`rest/v1/Statistikk/GSK/EUG/1/7` here vs. `.../5/5`
   there), despite sharing the `GSK/EUG` schema family.
2. `GET` `filterVerdier` once to discover every valid school year AND the full national list of
   "kommune-equivalent" region nodes (confirmed live: **351**, the identical count to the mobbing
   sibling).
3. For the **latest school year only**, for **each of the 351 region nodes** × **each of 2 grades**
   (7th, 10th): `GET` the data endpoint with that region's internal `EnhetID` pinned, that grade's
   `TrinnID` pinned, and `SpoersmaalID(-37)` fixed — scoping the ~12-indicator report down to just
   the "Støtte hjemmefra" indicator and its 3 questions (4 rows per call). **~702 calls for one
   run**, the same call shape as the mobbing sibling.
4. **Replace** `raw.udir_elevundersokelsen_stotte_hjemmefra` on each run (`DELETE` then batched
   `INSERT … ON CONFLICT …`), same convention as every other source this project.
5. Mirror rows to `atlas-data/ingest/output/udir-elevundersokelsen-stotte-hjemmefra.ndjson`.

## The real API shape — read this before touching `parse.ts`

Verified live 2026-12-06 (`PLAN-udir-elevundersokelsen-stotte-hjemmefra.md` Phase 1). Same shape
as the mobbing sibling: `rowHierarchy` is `["Indikator","Spørsmål"]`, `EnhetID` is a pure
filter/column dimension (not a row hierarchy), and a specific non-wildcarded `EnhetID` collapses
the response to one column, `"Alle skoler"` — the region's own aggregate.

**Unlike the mobbing sibling, this report bundles roughly a dozen indicators under one
Rapportside** (trivsel, støtte fra lærer, støtte hjemmefra, vurdering for læring, læringskultur,
mestring, motivasjon, elevdemokrati, felles regler, utdannings- og yrkesveiledning, faglig
utfordring, and more). `SpoersmaalID(-37)` — the "Støtte hjemmefra" indicator's own filter id — is
what scopes a call to exactly 4 rows (the indicator + its 3 questions), confirmed live, rather
than the full unfiltered report. Comma-joined multi-value `SpoersmaalID` filters are a 400
("Ugyldige tegn i filter"), the same restriction the mobbing sibling found for `TrinnID` —
passing the parent id alone already returns its children.

## Known quirks / fragility

- **~702 HTTP calls per run, same order of magnitude as the mobbing sibling — not re-measured
  for wall time in this plan's Phase 1.** Budget a comparable 45-60+ minute run; flag the same
  "SLOW RUN, NOT STUCK" note in the deploy request if Phase 2's real run confirms it.
- **No "all grades" sentinel**, same as the mobbing sibling — `TrinnID`'s real `filterVerdier`
  only lists ids `4`-`9` (grades 5-10), ids 6/9 map to 7th/10th. `parse.ts` cross-checks the
  response's own column label against the requested grade on every call.
- **A region/grade pair can be genuinely ABSENT, not suppressed — confirmed live on Hægebostad
  (kommune 4226), 10th grade, 2025-26: `{"metadata":{"columns":[]},"rows":[]}`.** This is the
  SAME kommune/grade pair the mobbing sibling's own Phase 2 found empty — confirming this is a
  real fact about Hægebostad's 2025-26 ungdomsskole cohort, not specific to either report.
- **Suppression is per-row, not per-indicator or per-kommune — confirmed with a DIFFERENT
  pattern from the mobbing sibling.** On Bykle, the composite indicator (`EUIndeks_1381`) and two
  of its three underlying questions carried real values while the third question
  (`EUSpoersmaal_Q6839`) was suppressed (`*`). The mobbing sibling's own Bykle fixture instead had
  its composite indicator suppressed. Both are real, different outcomes of the same per-row
  suppression rule — not a defect in either source.
- **Svalbard (2100) is NOT suppressed in this report's fixture**, unlike the mobbing sibling's own
  (fully-suppressed) Svalbard fixture — a different real outcome, same suppression mechanism.
  Internal `EnhetID` values are also report-specific: Svalbard's id here is `-906`, not whatever
  the mobbing sibling's client uses for it — looked up fresh for this report, never assumed to
  transfer.
- **351 region nodes, not ~357-359** — same Elevundersøkelsen `EnhetID` tree quirk as the mobbing
  sibling: a kommune with nothing to report that year is absent from the tree, not
  present-and-suppressed.
- **Two sentinels, same resolution as the mobbing sibling.** `2100` (Svalbard) and `2599`
  ("Utlandet, uspesifisert") both confirmed present at the same tree depth; both resolve through
  `classify_region_code`'s existing branches, no macro change needed.
- **VGO (videregående) is out of scope — confirmed blocked, not assumed.** `VGO_EUV_indikator`'s
  `EnhetID` hierarchy has no kommune level at all (fylke/school-grain only), the identical
  structural blocker `PLAN-017-udir-fravar.md` found for `VGO_fravaer`. Tracked as its own
  cross-cutting decision: `PLAN-udir-vgo-fylke-grain-decision.md`.
- **Historical backfill deferred**, same reasoning as the mobbing sibling — 5 years are equally
  live-queryable, but each extra year multiplies the ~702-call cost linearly.
- **Licence is NLOD** — re-confirmed directly on Udir's own data portal (`udir.no/om-udir/data/`),
  2026-12-06, re-fetched specifically for this source rather than assumed to transfer from the
  mobbing sibling.

## References

- Elevundersøkelsen page: https://www.udir.no/tall-og-forskning/brukerundersokelser/elevundersokelsen/
- Rapportside: https://statistikkportalen.udir.no/api/rapportering/rest/v1/Rapportside/GSK_EUG_indikator
- Swagger: https://statistikkportalen.udir.no/api/rapportering/swagger/v1/swagger.json
- Licence: https://data.norge.no/nlod/no/2.0
- Shared helpers: `atlas-data/ingest/src/lib/postgres.ts`, `atlas-data/ingest/src/lib/output.ts`, `atlas-data/ingest/src/lib/ingest_run.ts`
- Plan: [`PLAN-udir-elevundersokelsen-stotte-hjemmefra.md`](../../../../../website/docs/ai-developer/plans/backlog/PLAN-udir-elevundersokelsen-stotte-hjemmefra.md)
- Sibling source: `udir-elevundersokelsen-mobbing` (same client pattern, different report)
- VGO blocker (out of scope here): [`PLAN-udir-vgo-fylke-grain-decision.md`](../../../../../website/docs/ai-developer/plans/backlog/PLAN-udir-vgo-fylke-grain-decision.md)
