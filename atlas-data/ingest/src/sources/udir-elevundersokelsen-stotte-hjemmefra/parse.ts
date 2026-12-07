/**
 * Pure parsing logic for the udir-elevundersokelsen-stotte-hjemmefra ingest
 * (Udir's Elevundersøkelsen — pupil survey — "støtte hjemmefra til
 * skolearbeidet" / support from home for schoolwork — indicator and its
 * three underlying questions, per kommune, per grade (7th and 10th), per
 * school year). Atlas's third Udir source, adapted from
 * `udir-elevundersokelsen-mobbing`'s client against the same
 * statistikkportalen.udir.no ("USS — Udirs StatistikkSystem") API.
 *
 * Verified live 2026-12-06 (PLAN-udir-elevundersokelsen-stotte-hjemmefra.md
 * Phase 1) — same response shape as the mobbing sibling: `EnhetID`
 * (geography) is a filter/column dimension here, not a row hierarchy;
 * `rowHierarchy` is `["Indikator","Spørsmål"]`, identical to mobbing's.
 *
 * ⚠️ UNLIKE MOBBING'S REPORT, THIS ONE BUNDLES ~12 INDICATORS UNDER ONE
 * RAPPORTSIDE (`GSK_EUG_indikator`) — trivsel, støtte fra lærer, støtte
 * hjemmefra, vurdering for læring, læringskultur, mestring, motivasjon,
 * elevdemokrati, felles regler, utdannings- og yrkesveiledning, faglig
 * utfordring, and more. `SpoersmaalID(-37)` (the "Støtte hjemmefra"
 * indicator's own filter id) is what scopes a call to exactly this
 * indicator plus its three underlying questions (4 rows) — confirmed live,
 * not the ~50-row unfiltered pull. Comma-joined multi-value `SpoersmaalID`
 * filters are a 400 ("Ugyldige tegn i filter"), same restriction mobbing's
 * own `TrinnID` filter has — passing the parent id alone already returns
 * its children.
 *
 * Reuses `GRADE_TO_TRINN_ID`/`GRADE_COLUMN_LABEL`/`parseCell`'s exact
 * conventions from the sibling source — confirmed live here too: `TrinnID`
 * id 6 = "7. årstrinn", id 9 = "10. årstrinn", Norwegian decimal-comma
 * cells, `*` suppression marker.
 */

export type StotteHjemmefraRow = {
  region_code: string;
  grade: number;
  year: number;
  measure: string;
  measure_label: string;
  value: number | null;
};

/** Real grade number -> Udir's internal TrinnID id. Confirmed live 2026-12-06: id 6 -> "7. årstrinn", id 9 -> "10. årstrinn" — same ids as the mobbing sibling. */
export const GRADE_TO_TRINN_ID: Record<number, number> = {
  7: 6,
  10: 9,
};

/** The expected column label for each grade, used as a defensive cross-check against the response. */
const GRADE_COLUMN_LABEL: Record<number, string> = {
  7: "7. årstrinn",
  10: "10. årstrinn",
};

/** The current report's data endpoint path, resolved dynamically. */
export type ResolvedReport = {
  /** e.g. "rest/v1/Statistikk/GSK/EUG/1/7" — data/filterVerdier/filterSpec hang off this. */
  basePath: string;
  /** Udir's own declared "current" school year, e.g. 202512. */
  defaultYearCode: number;
};

/**
 * Resolve the live rapportNr/rapportVersjon and current year from the
 * Rapportside endpoint (GET .../Rapportside/GSK_EUG_indikator). Never
 * hardcode these — report versions advance when Udir republishes.
 *
 * Confirmed live 2026-12-06: real basePath is
 * `rest/v1/Statistikk/GSK/EUG/1/7`, defaultYearCode `202512` — a genuinely
 * different report/version pair from mobbing's own `GSK_EUG_mobbing`
 * (`.../5/5`), despite sharing the `GSK/EUG` schema family.
 */
export function parseRapportside(json: unknown): ResolvedReport {
  const rappside = (json as any)?.rappside;
  const elementer = rappside?.rapportElementer;
  if (!Array.isArray(elementer) || elementer.length === 0) {
    throw new Error(
      "Rapportside response has no rapportElementer — Udir likely restructured GSK_EUG_indikator; investigate before retrying.",
    );
  }
  const dataEndepunkt: string | undefined = elementer[0]?.dataEndepunkt;
  if (!dataEndepunkt || typeof dataEndepunkt !== "string") {
    throw new Error("Rapportside response's first rapportElement has no dataEndepunkt.");
  }
  const basePath = dataEndepunkt.replace(/\/data$/, "");
  if (basePath === dataEndepunkt) {
    throw new Error(`dataEndepunkt "${dataEndepunkt}" did not end in "/data" as expected.`);
  }

  const defaultYearCode = rappside?.filterDefaultVerdier?.TidID?.[0];
  if (typeof defaultYearCode !== "number") {
    throw new Error("Rapportside response has no filterDefaultVerdier.TidID[0] (current year).");
  }

  return { basePath, defaultYearCode };
}

/**
 * Extract every valid school-year code from a filterVerdier response — same
 * discovery convention as the mobbing sibling, not hardcoded.
 */
export function parseAvailableYears(json: unknown): number[] {
  const tidId = (json as any)?.TidID;
  if (!Array.isArray(tidId) || tidId.length === 0) {
    throw new Error("filterVerdier response has no TidID list — cannot discover available years.");
  }
  const years = tidId
    .map((t: any) => t?.id)
    .filter((id: unknown): id is number => typeof id === "number");
  if (years.length === 0) {
    throw new Error("filterVerdier TidID list parsed to zero numeric year codes.");
  }
  return years.sort((a, b) => a - b);
}

export type RegionNode = {
  /** Internal EnhetID — what the data-call filter needs, e.g. -720 for Arendal. */
  id: number;
  /** The real region code, e.g. "4203" (Arendal), "2100" (Svalbard pseudo-kommune), "2599" (Utlandet, uspesifisert). */
  kode: string;
  navn: string;
};

/**
 * Extract every "kommune-equivalent" node (EnhetID hierarchy nivaa 3) from a
 * filterVerdier response — same "discover once" convention as the mobbing
 * sibling.
 *
 * ⚠️ Confirmed live 2026-12-06: exactly 351 nivaa-3 nodes, the identical
 * count to the mobbing sibling's own finding — this report shares the same
 * underlying EnhetID tree (one GSK/EUG schema family), not a coincidence.
 * Internal ids for the same kommune can still differ between reports
 * (Svalbard here is `-906`, not mobbing's own id for it) — confirmed by
 * direct lookup each time, never assumed to transfer from the sibling
 * source's fixtures.
 *
 * `region_code` here is NOT always a real kommune, same discipline as
 * `udir-gsi`/the mobbing sibling: `2100` (Svalbard) and `2599` ("Utlandet,
 * uspesifisert") both confirmed present at this same tree depth.
 * `region_kind` is resolved downstream via `classify_region_code`, never
 * assumed from this list alone.
 */
export function parseRegionNodes(json: unknown): RegionNode[] {
  const enhetId = (json as any)?.EnhetID;
  if (!Array.isArray(enhetId) || enhetId.length === 0) {
    throw new Error("filterVerdier response has no EnhetID list — cannot discover region nodes.");
  }
  const nodes: RegionNode[] = [];
  for (const e of enhetId) {
    if (e?.nivaa !== 3) continue;
    const id = e?.id;
    const kode = e?.kode;
    const navn = e?.navn;
    if (typeof id !== "number" || typeof kode !== "string" || typeof navn !== "string") continue;
    nodes.push({ id, kode, navn });
  }
  if (nodes.length === 0) {
    throw new Error("filterVerdier EnhetID list parsed to zero nivaa-3 (kommune-equivalent) nodes.");
  }
  return nodes;
}

/**
 * Udir's own suppression marker is the literal character `*` — same
 * convention as every other Udir/NAV source this project has shipped.
 * Confirmed live on Bykle (one of its three underlying questions
 * suppressed while the composite indicator and the other two questions
 * were not — a different suppression pattern from the mobbing sibling's
 * own Bykle fixture, where the composite indicator itself was null).
 */
export function parseCell(raw: string): number | null {
  const s = raw.trim();
  if (!s || s === "*") return null;
  const n = Number.parseFloat(s.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

/**
 * Parse one region/grade/year's data response. Every filter dimension is
 * pinned to a single value (no wildcarding), so each row's `data` array has
 * exactly one cell — confirmed live. Rows are the indicator ("Støtte
 * hjemmefra") plus its three underlying survey questions; `kode` is a
 * stable identifier the API provides directly (e.g. "EUIndeks_1381",
 * "EUSpoersmaal_Q6839").
 *
 * Defensive cross-check: the response's own column metadata names the
 * grade column (e.g. "10. årstrinn") — verified to match the grade this
 * call asked for, same guard the mobbing sibling uses.
 *
 * ⚠️ A GENUINELY EMPTY RESPONSE (`metadata.columns: []`, `rows: []`) IS NOT
 * AN ERROR — confirmed live on Hægebostad (kommune 4226), 10th grade,
 * 2025-26: THE SAME kommune/grade pair the mobbing sibling's own Phase 2
 * found empty, not a different one — this is a property of Hægebostad's
 * actual ungdomsskole cohort that school year, not specific to either
 * report. Represented here as zero rows, not an exception, matching the
 * sibling source's own precedent.
 */
export function parseStotteHjemmefraData(
  json: unknown,
  regionCode: string,
  grade: number,
  year: number,
): StotteHjemmefraRow[] {
  const expectedLabel = GRADE_COLUMN_LABEL[grade];
  if (!expectedLabel) {
    throw new Error(`parseStotteHjemmefraData called with unknown grade ${grade} — expected 7 or 10.`);
  }

  const columns = (json as any)?.metadata?.columns;
  const rows = (json as any)?.rows;
  if (Array.isArray(columns) && columns.length === 0 && Array.isArray(rows) && rows.length === 0) {
    return []; // genuinely nothing to report for this region/grade — see this function's header comment
  }

  if (!Array.isArray(columns)) {
    throw new Error(`Data response for region ${regionCode} grade ${grade} year ${year} has no metadata.columns.`);
  }
  const gradeLevel = columns.find((level: unknown) => {
    return Array.isArray(level) && level.some((c: any) => typeof c?.name === "string" && c.name === expectedLabel);
  });
  if (!gradeLevel) {
    throw new Error(
      `Data response for region ${regionCode} grade ${grade} year ${year} does not carry the expected "${expectedLabel}" column — the grade filter may have silently resolved to the wrong grade.`,
    );
  }

  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error(`Data response for region ${regionCode} grade ${grade} year ${year} has no rows.`);
  }

  const out: StotteHjemmefraRow[] = [];
  for (const row of rows) {
    const kode: string | undefined = row?.kode;
    const navn: string | undefined = row?.navn;
    const data: unknown[] = row?.data;
    if (typeof kode !== "string" || typeof navn !== "string") continue;
    if (!Array.isArray(data) || data.length !== 1) {
      throw new Error(
        `Row "${kode}" for region ${regionCode} grade ${grade} year ${year} has ${Array.isArray(data) ? data.length : "no"} data cells, expected exactly 1 — layout may have changed.`,
      );
    }
    out.push({
      region_code: regionCode,
      grade,
      year,
      measure: kode,
      measure_label: navn,
      value: parseCell(String(data[0])),
    });
  }

  return out;
}
