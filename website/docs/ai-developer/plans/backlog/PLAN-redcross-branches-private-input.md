---
schema: urb-plan/1
kind: plan
ref: redcross-branches-private-input
status: parked
owner: atlas
---

# PLAN: decide what `redcross-branches` does when its private input is absent

> **IMPLEMENTATION RULES:** Before implementing this plan, read and follow:
> - [WORKFLOW.md](../../WORKFLOW.md) - The implementation process
> - [PLANS.md](../../PLANS.md) - Plan structure and best practices

*Status note:* (Terje, 2026-08-25) — decision and design stand; only the data delivery is deferred

**Goal**: Stop `redcross-branches` hard-failing in the cluster, without silently publishing three permanently empty API views.

> ## ✅ Decision (Terje, via ops, 2026-08-25)
>
> **The Red Cross branches/organisations data is free, and Terje is its owner at Red
> Cross. `redcross-branches` is cleared for publication on public deployments.**
>
> This resolves the licensing/consent question that made option 1 a decision rather
> than a task. The private-source comparison below is historical — that source was
> removed on 2026-09-24 (urb-agents #1453) — Terje reviews it
> personally before it ever publishes, and its deliberately-empty-on-public behaviour
> remains the contract.
>
> **How** is Atlas's call. Recorded below.

**Last Updated**: 2026-08-25

**Origin**: F1 from the first full 41-source live run (`~/home/ai-developer/for-ops-atlas-data-run.md`). 39/41 sources succeeded; this was one of the two failures, and three of the thirteen published views are empty solely because of it.

---

## Problem Summary

`redcross-branches` throws `ENOENT` in the cluster because it reads

```
atlas-private-data-repo/redcross/organisations/api-getOrganizations-output-21apr26.json
```

and that directory is gitignored and deliberately absent from the polyglot image.

## ⚠️ Why "treat a missing private directory as no data" is the wrong fix

The obvious move is what the private source got: treat a missing private directory as "no data", materialise zero rows, exit 0. **For this source that would be worse than the crash.**

The two cases are not alike:

| | the private source | `redcross-branches` |
|---|---|---|
| What the private repo provides | *All* of its data, and it is **private by design** — the contract in `private_marts/sources.yml` says public deployments hold an empty table | Its **primary input**, a Red Cross API dump, feeding data intended to be **public** |
| Zero rows on a public deployment | Correct, expected, documented | A silent, permanent outage of three public API views |

Degrading here would convert a loud failure into a quiet one — and the loud one is the correct signal, because something *is* missing that should not be. Atlas already had one alarm that could never fire (that source's absent freshness policy, deliberately); it does not need a second that fires never *and* hides three empty views.

## The actual decision (Terje's, not the implementer's)

1. **Ship the dump into the image.** Makes the source work in-cluster and fills the three views. The dump is a static export of a Red Cross internal API, gitignored for a reason — so this is a licensing/consent question about publishing that data, not a technical one.
2. **Accept it as local-only and say so.** Remove it from cluster automation, mark the three views as expected-empty in the catalogue, and document that Red Cross chapter data needs the private repo. Honest, and cheap.
3. **Replace the input** with something public — scrape or request the chapter list from a public Red Cross source. Most work, best outcome, needs its own investigation.

**Until it is decided, leave the hard failure in place.** A failing source in the run report is visible; an empty view that nobody notices is not.

## Tasks (after the decision)

- [ ] 1.1 Terje picks 1, 2 or 3.
- [ ] 1.2 Implement, and either way make the *reason* legible at the failure site — the current `ENOENT` says nothing about the private repo, whereas the private source's equivalent logged `private_data_root_absent`.
- [ ] 1.3 If option 2, mark the three affected views as expected-empty rather than leaving them looking broken.

## Out of Scope

- that source's behaviour, which was correct and contractual.


---

## Design decision (2026-08-25): commit the dump into the repo, alongside the source

**Chosen**: the dump becomes tracked repo data under `atlas-data/ingest/src/`, and the
source reads it from there. Nothing else changes.

**Why this and not the alternatives:**

- It is **the pattern Atlas already used**. That source read
  `src/seed-sources/atlas-ngo-landscape/landscape.json`, which is committed and ships
  in the image today. `COPY ingest/src` already exists in the Dockerfile, so this needs
  **no Dockerfile change and no new mechanism** — and this thread has just spent four
  rounds on what happens when a file is expected somewhere the image does not have it.
- **Fetching at runtime** would add a network dependency, a hosting responsibility and
  a fresh failure mode, for data that is a static dated snapshot. Wrong shape.
- **A cluster volume mount** reintroduces exactly the coupling being removed.
- **A Dockerfile `COPY` from the private repo** is impossible: it is outside the build
  context.

### ⚠️ One consequence worth designing for now, not discovering later

A committed snapshot **ages silently**. `redcross-branches` carries a `FreshnessPolicy`,
but that measures *when the ingest last ran*, not *how old the underlying data is* — so
a two-year-old dump re-ingested nightly would report perfectly fresh. That is precisely
the "alarm that is always green" failure this repo has argued against three times.

So the implementation should record the **snapshot date** (the filename already carries
`21apr26`) as `upstreamUpdatedAt` on the materialisation, which the Pipes metadata path
already supports. Then the age of the *data* is visible, not just the age of the run.

### 🚧 Blocked on one thing: the file is not on this machine

`atlas-private-data-repo/` here contains only the committed `sample-ngo/` fixtures. The
real `redcross/organisations/api-getOrganizations-output-21apr26.json` is gitignored and
absent, and the `sample-ngo/orgunits/` placeholder is an unrelated shape (4 fields, for a
different ingest that is not yet wired).

**Needed from whoever holds the private repo**: that JSON file. Requested via
`~/home/ai-developer/for-ops-atlas-redcross-dump-request.md`.

Two things will be checked on receipt, before it is committed:
1. **Size.** If it is large enough to be unpleasant in git, a compressed or reshaped form is better than a raw dump — decided on sight rather than guessed at.
2. **Contents.** "Cleared for publication" covers the branches/organisations dataset. If the dump also carries per-person contact details, that is worth raising with Terje before it goes into a public repo — the clearance was for the dataset, and a due-diligence read costs nothing.

## Tasks

- [x] 1.1 Terje picks 1, 2 or 3 → **option 1**, cleared for publication.
- [ ] 1.2 Obtain the dump (blocked; requested).
- [ ] 1.3 Check size and contents on receipt.
- [ ] 1.4 Commit under `atlas-data/ingest/src/`, repoint `DUMP_PATH`, drop the private-repo dependency.
- [ ] 1.5 Report the snapshot date as `upstreamUpdatedAt` so a stale dump cannot look fresh.
- [ ] 1.6 Document the refresh path — who re-exports it, and how a contributor would know it is due.
- [ ] 1.7 Verify locally: ingest runs with no private repo present; the 3 dependent views populate.

## Parked — 2026-08-25

Terje parked the dump delivery. **Nothing about the decision is reopened**: the
clearance stands, option 1 stands, and the design below stands. Only the delivery of
the file is deferred, and it is deferred deliberately rather than forgotten.

**The interim state, accepted knowingly:**

- `redcross-branches` keeps its **loud failure** — which remains the right behaviour. A source that cannot find its input should say so, and this repo has argued three times that a silent zero is worse than a visible failure.
- Production on asgard starts at **10/13 populated views**, and that is fine.
- Nothing waits on this. The asgard plan proceeds.

**To un-park**: deliver the credential/file, then work tasks 1.2–1.7 below, and give the
asset back its cadence — `automation_condition=cadence.scraper_polled()` and
`freshness_policy=cadence.WEEKLY_FRESHNESS` in `assets/raw_other.py`, one line each.

### 2026-08-25: the automation condition was removed while parked

`raw/redcross_branches` carried `on_cron(30 3 * * 0, Europe/Oslo)`. Harmless while
everything ships STOPPED, but Phase 3.1 enables the automation sensor — so the soak
would have inherited a **guaranteed failure every Sunday at 03:30**, and Phase 3's
acceptance criterion is "no orphaned or hung runs". That would have been compromised
**by design rather than discovered**, which is the worse of the two.

It now sits alone in `cadence.UNSCHEDULED_SOURCES`, with no condition and no
freshness policy. The two omissions are deliberate and different: no condition means the
daemon cannot launch it; no freshness means it cannot report permanently-violated
staleness, since an alarm that is always on is the same as no alarm.

The other entry was permanent — private by design — and has since been removed.
**This one is a park**, and the comment says so
so nobody mistakes it for the same thing.

The `redcross_branches_refresh` job is deliberately kept, so the moment the credential
lands it can be exercised by hand before anything is re-armed.

**Note for whoever un-parks it**: ops now describes the blocker as *Terje's APIM
subscription key*, which is a different mechanism from the static dump this plan was
designed around. The design decision above (commit the dump into the repo) may need
revisiting if the data is to come from a live API instead. Worth settling before
implementing, not during.

### Exactly what is affected, since "3 empty views" is the headline but not the whole picture

Five api_v1 views sit downstream of `redcross-branches`, in two different states:

| View | State without the dump |
|---|---|
| `api_v1.activity_catalog` | **empty** |
| `api_v1.distrikt_summary` | **empty** |
| `api_v1.kommune_local_chapters` | **empty** |
| `api_v1.ngo_index` | populated, **missing Red Cross chapters** |
| `api_v1.ngo_overview` | populated, **missing Red Cross chapters** |

The last two are worth flagging, because they are the ones a consumer could be misled
by. An empty view says plainly that there is nothing there. A view that returns 250 rows
when it should return more says nothing at all — it under-reports silently, and Red
Cross is Norway's largest NGO by chapter count.

**Recommendation, not yet done** (it touches public-facing docs, so it is Terje's call):
note in the dataset catalogue which views are currently empty or partial and why. Cheap,
and it is the difference between "known gap, documented" and "the API quietly disagrees
with reality". Say the word and I will add it.

## Timing

Superseded by the park. The earlier note said this was worth landing before Phase 2.2's
fresh ingest for 13/13 views — that no longer applies, and the same note already said it
was **not** worth delaying the ingest for. That half stands: whenever the file arrives,
re-running one source is cheap and the pipeline is built for it.
