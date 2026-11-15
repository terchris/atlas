# valgresultat-kommunestyrevalg

Valgdirektoratet **kommunestyrevalg** (municipal council election) results — turnout, per-party
vote share, and council seats won — per kommune, for the 2023 cycle. Atlas's first
Valgdirektoratet source, and its first civic-engagement (rather than need-side or supply-side)
signal.

## What the script does

1. `GET` the national-level result (`/api/2023/ko`) to discover the 15 real fylker from its own
   `_links.related` array — never hardcoded.
2. For each fylke, `GET` its own result to discover its real kommune list, the same way.
3. For every discovered kommune, `GET` its full result directly — turnout plus every party's
   (and pseudo-party's) vote share, vote count, and council seats.
4. **Replace** `raw.valgresultat_kommunestyrevalg` on each run (`DELETE` then batched
   `INSERT … ON CONFLICT …`), same convention as every other source this project.
5. Mirror rows to `atlas-data/ingest/output/valgresultat-kommunestyrevalg.ndjson`.

## The real API — read this before touching `parse.ts`

Verified live 2026-10-04 (`PLAN-021-valgresultat-kommunestyrevalg.md` Phase 1/2). **Not** the
investigation's own URL
(`valg.no/om-valgdirektoratet/.../API-med-valgresultater/`) — that is a press/info page. The
real, working base is `https://valgresultat.no/api/`, a real anonymous HAL+JSON REST API,
confirmed live with no auth.

⚠️ **No bulk-fetch shape exists.** A fylke-level response is only that fylke's own aggregate —
confirmed live, `?dybde=2` has no effect. The real hierarchy is `land → fylke → kommune`,
navigated via each level's own `_links.related` array; one HTTP call per kommune is required for
the real per-kommune result. **~371 calls for one cycle** (15 fylke-discovery calls + ~356
kommune result calls) — cheap in absolute terms, but not a single bulk call.

⚠️ **Coverage starts 2009, not 1999** as the investigation assumed — confirmed live on the API's
own root listing. Four election types alternate on a 2-year cycle: `st`/`sa` (Storting +
Sameting) in odd years, `fy`/`ko` (Fylkesting + Kommunestyre) in even years.

## Scope — v1 is `ko` only, 2023 only

- **`ko` (kommunestyrevalg) only** — the most directly kommune-governance-relevant of the four
  election types. `st`/`sa` are national-list results reported at kommune level as a secondary
  view, not kommune government itself; `fy` is fylke-grain. Both deliberately out of scope.
- **2023 only** — the latest available `ko` cycle. Backfilling 2011/2015/2019 would be cheap in
  call-volume terms, but this source does NOT verify those years' response shape matches 2023's.
  Given a sibling source this session (`lottstift-momskompensasjon`) found genuine year-to-year
  schema drift across less than a decade of files, assuming continuity across 12+ years of
  election cycles without checking each one directly would be the same mistake.

## Known quirks / fragility

- **Real pseudo-party codes alongside registered parties** — confirmed live: `BLANKE` (blank
  votes) and `Andre`/`Andre2` (catch-all "others") appear as their own `partikode` entries,
  structurally identical to a real party's row. Kept verbatim, not filtered out — they are real
  published figures, not an artefact.
- **Turnout (`frammote.prosent`) has no party dimension** — represented as its own row with
  `parti_navn` NULL and `parti_kode` set to the sentinel `_TURNOUT` (not a real or possible API
  value), distinct from every per-party row. `parti_kode` can't be NULL here because it's part
  of the raw table's primary key, and Postgres primary-key columns cannot be NULL.
- **No suppression marker** — election results are not small-cell-suppressed the way health or
  benefits data is. Every kommune's real party list and turnout is expected to be fully present.
- **Licence is NLOD** — not independently confirmed on a dedicated Valgdirektoratet terms page
  (none found); applied under this project's own default for an unstated Norwegian
  public-sector licence, same convention as `imdi-bosetting`'s own manifest note.

## References

- API: https://valgresultat.no/api/
- Browse: https://valgresultat.no/
- Shared helpers: `atlas-data/ingest/src/lib/postgres.ts`, `atlas-data/ingest/src/lib/output.ts`, `atlas-data/ingest/src/lib/ingest_run.ts`
- Plan: [`PLAN-021-valgresultat-kommunestyrevalg.md`](../../../../../website/docs/ai-developer/plans/active/PLAN-021-valgresultat-kommunestyrevalg.md)
