---
schema: urb-plan/1
kind: investigation
ref: samfunnspuls-replacement-gaps
status: backlog
owner: atlas
---

# Investigate: what Atlas is missing before it can replace Samfunnspuls

What a consumer needs from Atlas's DATA and API — not its documentation — to rebuild samfunnspuls.rodekors.no from Atlas alone, established by an outside agent that got 8 minutes from a standing start to a working prototype and then listed what stopped it going further.

> **IMPLEMENTATION RULES:** Before implementing this plan, read and follow:
> - [WORKFLOW.md](../../WORKFLOW.md) - The implementation process
> - [PLANS.md](../../PLANS.md) - Plan structure and best practices

**Goal**: Turn the second outside-consumer report into verified gaps, sized decisions and a sequence — separating what Atlas can decide alone from what needs Terje, and what is blocked on data that has not arrived.

**Last Updated**: 2026-12-06 (added [Q10]–[Q13]: the real Samfunnspuls product's own data-status page)

**Origin**: Terje asked the same fresh Claude Code agent that filed [INVESTIGATE-agent-onboarding-friction](INVESTIGATE-agent-onboarding-friction.md) to recreate [samfunnspuls.rodekors.no](https://samfunnspuls.rodekors.no/) using **only** Atlas. It built a working single-file prototype in ~8 minutes, then reported what a *full* replacement would need. The Samfunnspuls inventory comes from that project's own `RKS-PBI-reports-overview.xlsx`.

⚠️ **The report is input, not audit** — it says so, and it notes the graph-to-Atlas matching was done by title rather than by opening each Power BI file. The "partial" ratings are a starting point. Every claim used below was re-measured against the live API on 2026-09-29.

🔵 **2026-12-06 — a fourth report, and the first from the real product, not a replica.** The user pasted the data-status page of the actual Samfunnspuls rebuild (a Lovable app, `.../mangler-i-atlas`), not another agent's standalone recreation. It states Atlas serves **27 of 37** target statistics and lists exactly which 10 are missing, which 20 are limited to one year/period where the product wants a time series, and one partial gap in an existing dataset. See [Q10]–[Q13].

---

## 🔵 What already works, and why it is the important half

**~8 minutes to a tested prototype**, with a front page, per-indicator statistics pages, a searchable catalogue of all 235 indicators, CSV export and favourites — reading live from Atlas with **no backend**.

It worked because three earlier decisions happened to be right:

- **`indicator_summary` + `indicator_latest_values` let ONE generic page serve every indicator.** Samfunnspuls needs one Power BI report per graph. This is the single biggest structural advantage Atlas has over the thing it would replace.
- **Open CORS** — no backend, no key, no proxy.
- **`kommune_nr` joins cleanly everywhere**, and the "missing is not low need" caveats could be passed straight through to end users.

🔴 **Hold on to that framing.** The gaps below are real, but the prototype exists. The question is not "can Atlas do this" — it is "which five things make the numbers trustworthy without caveats".

---

## Verified before use

| claim | measured 2026-09-29 | verdict |
|---|---|---|
| ~234 indicators | `indicator_summary` = **235** | ✅ |
| median 12.3% vs national 11.4% for child poverty | median **12.30%**, count-weighted **11.36%** (124 669 / 1 097 107) | ✅ **exact** |
| `kommune_ngo_totals` has no fylke | columns are `kommune_nr, kommune_name, active_count` | ✅ |
| `contents_label` cannot identify a unit | `"Andel eller rate"` covers `fhi-befolkningsvekst` (percent), `fhi-kpr-1aar` (values 96–249, **not** percent) and `fhi-neet` (percent) | ✅ |
| `contents_label` cannot identify a topic | `"FHI-glattet estimat (andel)"` is shared by **9 sources** — alcohol, depression, loneliness, cannabis, life quality, … | ✅ |
| an indicator with no values | exactly **1**: `ssb-12063` / `KOSfritidredleie0000` | ✅ |
| stray `¬` in labels | **12** labels, all crime tables | ✅ |
| `ssb-07459` absent from `indicator_summary` | confirmed — reachable only via `kommune_befolkning_alder` | ✅ |

---

## The gaps

| # | gap | status |
|---|---|---|
| G1 | No time series in a uniform shape | **open** — [Q1] |
| G2 | No official fylke or national values | **open** — [Q2] |
| G3 | No unit / value-type metadata | **open** — [Q3] |
| G4 | 15 of 33 Samfunnspuls graphs have no Atlas data | **open** — [Q4] |
| G5 | No readable titles, descriptions or topics | **open** — [Q5], overlaps onboarding [Q2] |
| G6 | No kommune boundaries | ✅ **shipped** — PR #479 |
| G7 | Red Cross chapter tables empty | **blocked** — credential, not code |
| G8 | Small data-quality items | **planned** — [PLAN-010](PLAN-010-indicator-catalogue-data-quality.md) |
| G9 | The real product's own gap list: 10 missing, 20 single-year-only, 1 reference table | **open** — [Q10]–[Q13], mostly pointers to work already specified elsewhere |

🔴 **One of G8's suggestions is wrong, and acting on it would have caused a worse defect than the one reported.** See [Q6].

---

### [Q1] A long-format endpoint covering all years

**Today** `indicator_latest_values` returns only the latest year. History exists, but only inside the 40 per-source relations, each with its own columns and dimensions — so a generic page cannot draw a trend without source-specific code.

**Consequence:** the prototype has **no trend charts at all**, and "is it getting worse here?" is the question Samfunnspuls exists to answer.

**Asked for:** `indicator_values`, same columns as `indicator_latest_values` but every year.

⚠️ **Open sub-question, and it is the hard part:** which kommune set does history use? Municipalities merged in 2020 and 2024. A trend line that silently switches denominators is worse than no trend line. Options: resolve through `dim_kommune` to today's codes, or return the historical code and flag it. **Not decidable without a look at how many series actually cross a merger.**

### [Q2] Official fylke and national values

**Today** values are per-kommune only and PostgREST aggregates are disabled. Counts can be summed by a consumer. **Rates and shares cannot.**

🔴 **Measured, and this is the sharpest single finding in the report:**

```
child poverty (ssb-08764 / EUskala60)
  median of the 357 kommune shares   12.30 %
  count-weighted national rate       11.36 %
  difference                          0.94 pp
```

The prototype therefore shows *"Median for kommunene"* where the original says *"Norge"* — a different number, correctly labelled, and not the one a reader wants.

**Options:** (a) publish the publisher's own fylke/national rows — SSB and FHI both publish "hele landet"; (b) a sibling relation `indicator_latest_values_region` keyed by `region_kind` (`ref_region_kind` already exists); (c) where only numerator and denominator exist, an Atlas-weighted figure marked `derived`.

🔵 (a) is most consistent with Atlas's rule that values are the publisher's. ⚠️ But it needs checking per source whether the aggregate is actually ingested today — several sources request `GEO=0`, which **is** the national row.

### [Q3] Unit and value-type metadata — cheapest high-value item

**Today** nothing says what a `value` is. The consumer inferred units from label text **and got one wrong**, catching it only by checking against SSB counts.

**Asked for, on `indicator_summary`:** `unit` (`persons`/`percent`/`per_1000`/`nok`/`index_100`/`boolean`/`years`), `value_type` (`count` = summable, `share`/`rate` = not summable, `amount`, `boolean`), `decimals`, and optionally `polarity` (`higher_is_worse` / `higher_is_better` / `neutral`).

🔵 `value_type` is the one that prevents wrong arithmetic; `polarity` is the one that prevents a UI colouring "more volunteers" red.

⚠️ **This is 235 editorial judgements**, not a code change. It is cheap per row and cannot be derived from the labels — that is the whole finding.

### [Q4] The missing sources

**12 of 33** Samfunnspuls graphs are covered, **6 partial**, **15 not covered at all**: DSB (3), IMDi (2), NAV (1), Udir (4), Ungdata (3), SSB 10137 (1). Further SSB tables used by Samfunnspuls and absent from Atlas: **10137, 10539, 11042, 12203, 12767, 13006**.

🔴 **Correction, 2026-10-01 — `13006` is wrong; it does not exist.** I filed it here without checking, from the same source the report did. [`INVESTIGATE-new-norwegian-public-sources.md` §C.1 \[Q38\]](INVESTIGATE-new-norwegian-public-sources.md) resolved this in **May**: `13006` returns nothing from SSB's PxWebApi in any version, and the data it would hold is already in `ssb-13995`'s `ContentsCode` dimension (`KOSsosgjantmnd0000` and five age-banded siblings). **A second consumer — the Lovable-built UI — made the identical wrong claim independently**, which is why this is worth stating plainly rather than quietly fixing: the number is a tooling-side artefact (likely from the same Power BI dataset list both consumers read), not a real SSB table, and will keep surfacing until Samfunnspuls's own source list is corrected.

🔵 **And G4 is mostly already answered.** [`INVESTIGATE-new-norwegian-public-sources.md`](INVESTIGATE-new-norwegian-public-sources.md) fully specified NAV, IMDi and Udir as Tier-1 candidates in May 2026 — verified URLs, licences, open questions, a PLAN sequence. 🔴 **None of it was built.** Of ~14 Tier-1 candidates, only `bufdir-barnefattigdom` and `ssb-10826` shipped; not even the schema-prep PLAN that unblocks the rest was started. **The acquisition path for G4 is "execute that investigation", not "write a new one."**

🔴 **This is the only gap that leaves whole topics empty** — "Beredskap" (DSB) has nothing, "Flyktninger og asylsøkere" has one total.

**Suggested order from the report, which matches Atlas's own cost curve:** the SSB tables first (same ingest pattern Atlas already runs), then IMDi and NAV (open APIs), then Udir, then DSB.

⚠️ Each source is its own ingest with its own manifest, licence and cadence. This is a programme, not a task, and sizing it belongs in its own investigation.

### [Q5] Titles, descriptions and topics per indicator

The consumer **hand-wrote 35 titles, one-line descriptions and topic assignments**. Every Atlas consumer will repeat that work, slightly differently each time.

**Asked for:** `title_nb`, `description_nb`, `topics` (array from a controlled list), optional `featured`.

🔵 Samfunnspuls's own taxonomy is a proven starting point: *Barn og unge, Beredskap, Demografi og boforhold, Eldre, Flyktninger og innvandring, Frivillige, Helse, Økonomi, Trygghet*. The prototype's hand-written mapping can seed it.

⚠️ **Same underlying gap as [Q2] in the onboarding investigation**, reached from a different direction — there it was "an agent skipped all 40 indicator relations", here it is "a consumer wrote 35 titles by hand". Two independent consumers, one cause. **Decide it once.**

---

## What this changes about sequencing

🔵 [Q3] and [Q5] are both **metadata on `indicator_summary`**, both editorial rather than technical, and both block a generic client from rendering correctly. They are the cheapest per unit of consumer value and should be decided together.

🔴 [Q1] and [Q2] decide whether **the numbers can be shown without caveats**. [Q4] decides **how much of Samfunnspuls is covered at all**. Those are different kinds of question and should not be traded against each other.

---

### [Q6] 🔴 The stray `¬` is SSB's hierarchy marker. Do NOT strip it.

The report suggests *"Strip `¬` from labels"* as a cosmetic fix. **It is not cosmetic.**

Measured on `indicators__ssb_08484`, 37 distinct labels:

```
0 ¬   "Alle lovbruddsgrupper"                    code 1AAAAA-9ZZZZz   <- the TOTAL
1 ¬   "Eiendomstyveri"                           code 1AAAAA-1ZZZZz
2 ¬   "Forseelse mot arbeidsmiljøloven"          code BIZZZ
3 ¬   "Hjemmebrenning (forseelse)"               code BHBZZ
4 ¬   "Mindre tyveri fra butikk"                 code 1AAAZZ
5 ¬   "Tyveri fra fritidsbolig"                  code 1ABEBZ          <- a leaf
```

It is `U+00AC`, correctly encoded (`\xc2\xac`) — **not mojibake** — and the leading count is the
node's **depth in SSB's offence classification**. The codes corroborate it: Z-padding shrinks as
depth grows.

🔴 **Stripping it would do three things, in rising order of harm:**

1. destroy information Atlas did not create and is not entitled to remove;
2. **edit source data**, which this repository's first rule forbids;
3. **remove the only signal that separates a total from its own components.** A consumer summing
   every `contents_code` in a crime table today would already over-count several times over —
   the `¬` prefix is what tells them not to.

🔵 **The correct fix is the opposite of the one requested:** keep the label verbatim and publish
the depth as a DERIVED column beside it — `hierarchy_level`, the count of leading `¬` — plus a
warning on the relation that rows of different depth must not be added together. That is a
derivation recorded beside the source column, which the rule allows.

⚠️ **This is why a consumer report is verified before it is implemented.** The suggestion was
reasonable from outside — the character looks like an encoding fault, and nothing published says
otherwise. That it is not one is a gap in ATLAS's documentation, not an error by the consumer:
`meta_dimensions` does not explain it, and neither did any relation description until now.

---

## [Q7] RESOLVED — not an ingest gap. The mart reporting it has been stale since before the
data arrived, for every source, not just these two

A third consumer (a Lovable-built UI) reported FHI tables 175/932 as *"registered as loaded but
return no rows when queried"*. I measured the same thing and concluded worse — *"never ingested,
total_runs=0, confirmed"* — and filed it to ops-dev as urb-agents #1787 assuming a job-registration
bug. 🔴 **That conclusion was wrong, and the real cause is more interesting than either guess.**

ops-dev checked Dagster's event log directly, then the raw Postgres tables themselves, bypassing
`api_v1`/`marts` entirely:

```
raw.fhi_innvandrere   1 materialization, 2026-09-30T14:04:34Z,  123,680 rows — exact match in Postgres
raw.fhi_innvkat       1 materialization, 2026-09-30T14:04:39Z,  139,140 rows — exact match in Postgres
```

**Both ingested successfully, once, the afternoon before I checked.** The `meta_sources` row
reading `total_runs=0` is a **stale dbt mart**, not an ingest gap — proven by comparing against
`fhi-neet`, a working sibling that materialized *twice* that day (12:11 and again at 14:05 in the
same run as these two) while the mart still shows only the first. **The mart has not rebuilt since
before 12:11 UTC on 2026-09-30, for every source it covers, not only these two.**

🔴 **The actual cause: every Dagster schedule and sensor on the cluster is currently stopped** —
suspected side effect of a `rdctl reset --vm` the day before. Nothing is running on autopilot.
ops-dev correctly did not re-enable schedules themselves (a cluster action, held pending the
talk) and filed it as its own item.

⚠️ **Practical consequence for everything else in this file and its sibling investigation**: any
claim here measured through `api_v1`/`marts` **on or after 2026-09-30** is reading whatever state
existed at the last successful build, not necessarily current `raw`. The `ssb-13995` year-coverage
finding below is flagged accordingly. Claims about *structure* (column names, label text, schema)
are unaffected; claims about *row content* measured during this window are not yet verified fresh.

## [Q8] The bespoke extract: resolved — no public table substitutes, order is necessary

The original ask behind this whole report — *"Aldersgrupper og bosted (barn og unge)"*, children
0–18 by age band × tettbygd/spredtbygd × household type — is `ssb-spesialbestilt-bosted-husholdning`
in [`INVESTIGATE-new-norwegian-public-sources.md` §C.5 [Q46]](INVESTIGATE-new-norwegian-public-sources.md),
which had proposed two public tables as possible substitutes and left them unchecked. **Checked
2026-10-01: neither works.** `17376` does not exist (matches a deliberately-bogus table id's error
signature); `12578` exists but is vehicle mileage by fuel type. A keyword search against SSB's own
statbank surfaces only discontinued series from over a decade ago.

**So this one cannot be self-served.** Røde Kors needs to supply the data — either by locating the
original SSB order (the live Samfunnspuls page states *"Innhenting: spesialbestilt fra SSB"*, so
one already exists) or placing a new one via `bestilling@ssb.no`. The exact specification is in
the linked file's §C.5. Once a file exists, Atlas ingests it the same way `redcross-branches` was
ingested: a private, dated, static extract, documented as such.

## [Q9] Two corrections to the report's own claims

- **Housing crowding is FHI, not Bufdir.** The report says *"Atlas har bare «bor trangt» fra
  Bufdir"*. Atlas's `fhi-trangbodd` (FHI table 794) carries it, not Bufdir — `bufdir-barnefattigdom`
  is child poverty, a different source entirely. 🔴 **And "romslig" does not exist to add**: the
  manifest's own dimension notes say `BODD` is *"2 codes: trangt (overcrowded), uoppgitt
  (unknown)"* — FHI table 794 does not publish a third, spacious category. A genuine
  trangt/romslig/uoppgitt split needs a different source (SSB housing/ownership — see
  [Q46]/11042 in the sibling investigation), not a change to this one.
- **`ssb-13995` (sosialhjelpsmottakere) is not "2022–2024 only" — the SERVED relation shows
  2025 only.** Measured: 30,294 rows, every one `year = 2025`. The manifest declares
  `time_coverage: 2022–2025`.

  🔴 **⚠️ UNVERIFIED as of 2026-10-01, do not treat as settled.** ops-dev found (urb-agents #1787,
  checking the [Q7] finding below) that `mart_meta_sources` — and by the same mechanism, every
  dbt mart including this one — has not rebuilt since before 2026-09-30 12:11 UTC: every Dagster
  schedule and sensor on the cluster is currently stopped. **What I measured through `api_v1` is
  whatever `raw.ssb_13995` looked like as of that last successful build, not necessarily what is in
  `raw` right now.** The gap (one year served vs. four declared) may be real, or may close itself
  once the mart rebuilds. Re-measure after schedules resume before acting on this.
- **Confirmed, not new: no volunteer/member count field.** `ngo_overview`'s columns are
  `chapter_count, national_count, regional_count, local_count, activity_count, kommune_count` —
  no people-count of any kind. Matches [`INVESTIGATE-new-norwegian-public-sources.md` §C.5
  [Q47]](INVESTIGATE-new-norwegian-public-sources.md), already correctly scoped there as internal
  Røde Kors data belonging to the multi-NGO supply investigation, not a public-data gap.

---

## A fourth report, from the real product — 2026-12-06

Terje pasted the data-status page of the Samfunnspuls rebuild itself (`.../mangler-i-atlas`), not
another agent's standalone recreation. It names **37 target statistics**, says Atlas serves
**27**, and lists the remaining 10 by name, with the data each one needs. It separately lists 20
statistics Atlas serves but only for one year or period, where the product wants a series. And it
names one partial gap in a dataset Atlas already serves.

🔵 **Why this report is worth more than the two before it, not just another re-ask.** The first two
reports (this file's own origin, and [Q7]/[Q8]/[Q9] above) were built by agents *recreating*
Samfunnspuls from the outside, estimating fit by title. This one is the actual replacement
product's own build telling Atlas, by name, exactly which of its *real* target statistics are
missing and why — a precise 27/37, not an estimate. Treated as input, not audit, same as every
report before it: every claim below was checked against the live API or the repository on
2026-12-06, not assumed from the pasted text.

### [Q10] The 10 missing statistics — nine already have a named next step; one is genuinely new

| # | statistic | maps to | status |
|---|---|---|---|
| 1 | Barn og unge, aldersgruppe × bosted × husholdningstype | [Q46]/[Q8] `ssb-spesialbestilt-bosted-husholdning` | **blocked on Røde Kors/SSB** — no public table covers it, confirmed live 2026-10-01; needs a bespoke SSB order Røde Kors places or locates |
| 2 | Mobbing, Vg1 | [Q4] of `PLAN-015-udir-elevundersokelsen-mobbing.md` guessed VGO would be "a natural, cheap follow-up" — **checked live 2026-12-06, wrong**: `VGO_EUV_mobbing`'s `EnhetID` hierarchy is `["Nasjonalt","Fylke","EnhetNavn"]`, no kommune level, same shape as #5 | ✅ **drafted** — [`PLAN-udir-vgo-fylke-grain-decision.md`](PLAN-udir-vgo-fylke-grain-decision.md), [Q1] needs a human decision |
| 3 | Støtte hjemmefra, grunnskolen | [Q3] of the same PLAN — a *different* Elevundersøkelsen indicator family, GSK confirmed kommune-resolved live 2026-12-06 (`EnhetID` has a real `Kommune` level, unlike VGO) | ⚠️ **deployed to the database, not yet live on the real public API** — [`PLAN-udir-elevundersokelsen-stotte-hjemmefra.md`](../completed/PLAN-udir-elevundersokelsen-stotte-hjemmefra.md); `indicators__udir_elevundersokelsen_stotte_hjemmefra` serves 2804 rows via `api-atlas.urbalurba.no`, but `api-atlas.urbalurba.com` — the host `hosts.mjs`/`sources-registry.json` actually use — still 404s with `PGRST205`; escalated as urb-agents #2607 |
| 4 | Støtte hjemmefra, Vg1 | combination of #2 and #3's VGO half — checked live 2026-12-06: `VGO_EUV_indikator`'s `EnhetID` hierarchy is also `["Nasjonalt","Fylke","EnhetNavn"]`, no kommune level | ✅ **drafted** — same plan as #2, [Q1] needs a human decision |
| 5 | Fravær, videregående skole | `VGO_fravaer` has **no kommune-level resolution in Udir's API at all** (fylke/school-grain only, confirmed live in `PLAN-017-udir-fravar.md` Phase 1.3) | ✅ **drafted** — same plan as #2, [Q1] needs a human decision |
| 6 | Avbrudd (VIGO), videregående skole | [Q40] `udir-sluttet-vgs` — the sibling investigation predicted it "will also hit the identical structural blocker [Q40]" as #5 — **confirmed live 2026-12-06, not just predicted**: the real report is `VGO_slutta` ("Sluttet i løpet av året"), `EnhetID` hierarchy `["Nasjonalt","Fylke","Enhet"]`, same shape | ✅ **drafted** — same plan as #2, [Q1] needs a human decision |
| 7 | Demografi, aldersgruppe × husholdningstype × bosted, **whole population** | no existing investigation — [Q46]'s spec is scoped to persons 0–18 only | **new — see below** |
| 8 | Innvandrere, innvandringsgrunn × kjønn | [Q42] `imdi-innvandringsgrunn-kjonn`, fully specified in [`INVESTIGATE-imdikator-api.md`](INVESTIGATE-imdikator-api.md) | **open, no code blocker — needs one headless-browser session against `arkiv.imdi.no/statistikk/`**, not yet done |
| 9 | Røde Kors medlemmer, årsrapport | [Q47] `rk-internal-medlemmer-frivillige`, private data, scoped to [`INVESTIGATE-multi-ngo-supply-model-extensions.md`](INVESTIGATE-multi-ngo-supply-model-extensions.md) | **blocked on Røde Kors supplying it** — same shape as `PLAN-redcross-branches-private-input.md`, currently parked |
| 10 | Røde Kors frivillige, årsrapport | same as #9 | **blocked on Røde Kors**, same ask |

**Every one of the 10 already has a name and a next step.** Nine map directly onto work this
investigation or its sibling already specified. ⚠️ **Corrected 2026-12-06 — #2 and #4 are not
cheap, checked live.** The first pass through this table (written the same day, before checking)
assumed `udir-elevundersokelsen-mobbing`'s client made all four Elevundersøkelsen items (#2–4)
cheap reuses. Checking `EnhetID` hierarchies live found that is true for #3 only — #2 and #4 are
VGO, and VGO has no kommune-level resolution anywhere in Udir's API (confirmed on two independent
VGO reports), the same blocker #5/#6 already carry. **Four of the ten items, not two, are blocked
on the one cross-cutting Udir-VGO grain decision.** #3 is drafted
([`PLAN-udir-elevundersokelsen-stotte-hjemmefra.md`](../completed/PLAN-udir-elevundersokelsen-stotte-hjemmefra.md));
#2/#4/#5/#6 are now all drafted together as one plan
([`PLAN-udir-vgo-fylke-grain-decision.md`](PLAN-udir-vgo-fylke-grain-decision.md)), which confirms
a fourth VGO report (`VGO_slutta`, the real target behind [Q40]/#6) live rather than leaving it a
prediction, and surfaces that `dim_fylke`/`fylke_nr` already exist as a usable dimension — so the
"fylke-grain" option is cheaper than `PLAN-017`'s own [Q4] implied. That plan does not implement
anything yet; it needs a human decision ([Q1]) before Phase 2 can start.
#8 (IMDikator's known backend host) is still a cheap, no-code-blocker reuse, unaffected by this
correction. None of these needed a new idea, only a pointer to where the idea already lives — which
is itself the finding this file's sibling already made about this exact backlog: **"a
fully-specified plan rotting unexecuted is a different failure from a report never being filed at
all, and arguably a more wasteful one."** ⚠️ **And a label written the same day as the measurement
it describes can still be wrong — re-check before reusing a "cheap"/"blocked" claim from this file,
the same discipline [Q6] already demands of a consumer's own claims.**

**#7 is the one genuinely new question.** [Q46]'s SSB bespoke-extract specification is written for
*children 0–18 only* — this item asks for the same cross-tabulation (age band × bosted ×
household type) for the **whole population**. Not yet investigated whether Røde Kors's existing or
re-placed SSB order (per [Q46]/[Q8]) could cover both populations in one request, or whether this
needs a second, separate bespoke order. **Recommendation: fold this into the same conversation with
Røde Kors/SSB as #1, as one order with two population scopes, rather than filing a second bespoke-
extract process from scratch.**

### [Q11] The 20 "one year only" statistics are NOT purely the missing time-series endpoint — several are a per-source ingest-scope gap, found live

[Q1]'s diagnosis — "history exists, but only inside the 40 per-source relations […] no long-format
endpoint" — assumed `raw` already holds the history and only the *published shape* hides it. Checked
against four representative sources from this report's list, that assumption is **wrong for at
least four of them**, and the real cause is more specific and cheaper to name:

```
indicators__ssb_08764   (child poverty, EU-skala60)   1 790 rows, ALL year=2024
indicators__ssb_07459   (population by age × sex)                   same TOP(1) pattern in index.ts
indicators__ssb_13995   (sosialhjelp family, 4 of the 20 items)      30 294 rows, ALL year=2025
                                                                      — unchanged since the 2026-10-01
                                                                      finding, two months on
```

`ssb-08764`'s own manifest records *why*: **"2005–2024 (20 years); default v2-beta response is
latest year only"** — and its `index.ts` calls `fetchPxTableData({ tableId, lang })` with **no
`Tid` selection at all**, so it gets SSB's bare default (latest year). `ssb-07459` and `ssb-13995`
go further — their `index.ts` passes `Tid: "TOP(1)"` **explicitly**. Neither is a bug; both are a
deliberate ingest-scope choice for an annual snapshot source, made before anything needed more
than the latest year. `ssb-crime-tables` already proves the fix is cheap and known: its `index.ts`
passes `Tid: "*"` and ingests full history today.

🔴 **This resolves [Q9]'s "UNVERIFIED as of 2026-10-01" flag on `ssb-13995`, two months late and
the other way than that note hoped.** It is not a stale dbt mart waiting on stopped Dagster
schedules — `ssb_13995` is still exactly 2025-only, re-measured live 2026-12-06, because the
ingest still asks for `TOP(1)`. The schedule question was a red herring; the cause was always the
query, not the pipeline.

`nav-helt-ledige` is a different shape of the same class of gap: its own manifest says **"v1
tracks the live current-year file only; whether a historical archive exists for this specific
[table] is not yet checked"** — an open upstream-research question, not a known one-line fix like
the SSB family above.

**What this changes about [Q1]:** shipping `indicator_values` (the long-format endpoint) is still
necessary, but **it is not sufficient on its own** for most of this report's 20 items — if `raw`
itself only ever held one year, a time-series endpoint over it still returns one point. 🔵
**Recommendation: audit before building.** For each of the 20, check whether `raw` already carries
more history than the published relation shows (then [Q1] alone unlocks it) or whether the ingest
itself requests only the latest year/period (then the fix is source-specific — widen the `Tid`/
period selection, same technique `ssb-crime-tables` already uses — *before* [Q1] has anything to
expose). 🔵 **This is [SERVING-A-SOURCE.md](../../SERVING-A-SOURCE.md) trap 3, "the manifest
advertises the upstream's coverage, not Atlas's" — the SSB shape of a defect that document already
names for eleven FHI sources** (`fhi-depresjon` advertising 2012–2025 while the ingest requests
`AAR=bottom(4)`). `ssb-08764`'s manifest naming "2005–2024 (20 years)" while its `index.ts` fetches
none of them is the same claim-vs-ingest gap, on a different publisher. **Caught by nothing there
either** — worth fixing as one class of defect across both publishers, not source by source.

⚠️ **Not yet checked**, and worth doing before any of the above is treated as scoped: the remaining
sources on the 20-item list not named above (kommunale fritidstilbud, tilskudd per lag, antall
familier, utdanningsnivå, sykehjem/hjemmetjeneste beboere, Frivillighetsregisteret's own snapshot,
lavinntekt/vedvarende-lavinntekt). "Organisasjoner registrert i Frivillighetsregisteret:
**Gjeldende øyeblikksbilde**" may not even be a gap — a register's current state has no
alternate historical shape unless Atlas starts snapshotting it periodically, which is a bigger,
separate decision (does Atlas want to start dating register snapshots at all), not a one-line fix.

### [Q12] The `fhi-innvandrere` landbakgrunn reference table — the cheapest item in this whole report

Confirmed live, 2026-12-06: `indicators__fhi_innvandrere` carries a `country_background` column
with values including `1`, `5`, `100` — matching the report's claim of codes `1, 2, 3, 4, 5, 6,
456, 100` exactly. Confirmed live: **no `ref_fhi_landbak`-shaped relation exists** in `api_v1`
today. Atlas already has the exact right precedent for this, serving next to it: `ref_fhi_innvkat`
— a reference table for a *sibling* FHI table's own codes, in the same `ref_*` family as
`ref_ssb_household_type`, `ref_ssb_family_type`, `ref_region_kind`.

`meta_sources`' own record for `fhi-innvandrere` names the upstream table directly —
`statistikk-data.fhi.no/api/open/v1/nokkel/table/175` — and its landing-page URL already encodes
the LANDBAK values in use (`LANDBAK=100,1,2,3,456`). The code→label mapping almost certainly sits
in that same table's metadata (the same `/metadata`-endpoint technique Atlas already uses for SSB
tables), not yet fetched.

**This is not a new design.** It is the `ref_fhi_innvkat` pattern, executed once more for a second
FHI table's own dimension. Samfunnspuls's own stated workaround — code `100` = *"I alt"*, every
other code shown as *"Landbakgrunn, kode N"* until a real table loads — is exactly the kind of
caveat-in-the-data this file's own §"What already works" section already praised Atlas for making
possible; shipping `ref_fhi_landbak` removes the need for it rather than only explaining it.

### [Q13] What this changes about sequencing

- **Parts of [Q10] need nothing new from Atlas** — #3 and #8 reuse clients Atlas has already
  built and proved, and #3 is now drafted as a PLAN. ⚠️ **Corrected 2026-12-06**: #2 and #4 do
  NOT belong in this "nothing new" group — checked live, both are VGO, and VGO has no
  kommune-level resolution anywhere in Udir's API. #2, #4, #5 and #6 are all the **same** one real
  decision (fylke-only grain vs. `dim_school` vs. don't-ship) blocking four items at once, open
  since 2026-10-03/04 and a human's to make, not Atlas's; #1, #7, #9, #10 are blocked outside
  Atlas, on Røde Kors and SSB.
- **[Q12] is the single cheapest, highest-leverage item in this report** — no new infrastructure,
  no decision pending, the pattern already exists twice in the schema.
- **[Q11]'s real first step is the per-source audit, not building [Q1] blind.** Build [Q1] once the
  audit says which sources already have the history waiting for it, and widen the rest's `Tid`/
  period selection in the same pass — sequencing them together avoids shipping an endpoint with
  nothing behind it for most of the 20.
- 🔴 **The sharpest fact in this whole report is not any one gap — it's the 27/37.** This is the
  first time Atlas has heard from the actual replacement product, with a precise completion
  fraction tied to a real deadline rather than an estimate from a replica. It is the strongest
  signal yet, after two already-ignored ones ([Q4] above; the sibling investigation's own
  2026-10-01 header: *"a THIRD independent consumer re-asked almost every question this
  investigation already answered in May […] It simply was never executed"*), that the already-
  fully-specified, already-costed Tier-1 backlog — the IMDi reverse-engineering session, the
  Elevundersøkelsen VGO/støtte-hjemmefra follow-ups, the VGO-grain decision — should be executed
  next, not investigated a fourth time.
