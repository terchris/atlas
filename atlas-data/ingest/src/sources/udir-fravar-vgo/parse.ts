/**
 * Pure parsing logic for the udir-fravar-vgo ingest (Udir's "Fravær i
 * videregående skole" — median/average days and hours of documented
 * absence, plus participant count, per fylke, split by fraværstype).
 * Fourth and last of the four Samfunnspuls VGO fylke-grain items Terje's
 * decision unblocks (urb-agents #2819).
 *
 * Verified live 2026-12-22, ahead of writing this file:
 * - Report `VGO_fravaer`, basePath `rest/v1/Statistikk/VGO/ResultatV/1/3`.
 * - Same geography-IS-the-row-hierarchy shape as `udir-sluttet-vgs`
 *   (`["Nasjonalt","Fylke","Enhet"]`) — one call per year bulk-fetches
 *   fylke rows via `radSti`, no per-fylke pinning needed.
 * - ⚠️ TWO SEPARATE NATIONAL ANCHORS, not one. `EnhetID(-12)` +
 *   `radSti=-12.*` returns only the 15 real fylker. "Utlandet" (schools
 *   abroad) lives under a DIFFERENT nivaa-1 node, `EnhetID(-13)`, and
 *   needs its own `radSti=-13.*` call — same two-branch tree shape the
 *   kommune-grain sibling `udir-fravar` already documented for
 *   `udir-nasjonale-prover`'s hierarchy. Confirmed live: Utlandet carries
 *   real, non-suppressed data (159 pupils, 2025-26) — represent it, don't
 *   drop it for being structurally awkward to reach.
 * - ⚠️ `FravaertypeID(1,2)` (the report's own stated default, comma-joined)
 *   is a genuine 400 ("Ugyldige tegn i filter") — the comma is rejected
 *   inside the filter string's syntax. Omitting the filter entirely gets
 *   the same both-types default result; this module never sets it.
 * - Each row packs TWO dimensions into one `data` array: fraværstype
 *   ("Vitnemålsfravær" / "Totalt fravær") and measure (Median
 *   dager/Median timer/Snitt dager/Snitt timer/Antall elever — requested
 *   via `VisAntallPersoner(1)_VisMaaltall(1)`, matching the kommune-grain
 *   sibling's own 5-measure vocabulary exactly) — 10 cells per row. There
 *   is no stable upstream code for either dimension at the row level (no
 *   `SpoersmaalID`-style per-cell `kode`); both are read from
 *   `metadata.columns`' last two levels, zipped positionally — the same
 *   "read measure names from metadata.columns" technique `udir-fravar`
 *   (kommune-grain) already uses, extended one level to also carry
 *   fraværstype.
 */

export type FravarVgoRow = {
  region_code: string;
  year: number;
  fravaerstype: string;
  measure: string;
  value: number | null;
};

export type ResolvedReport = {
  /** e.g. "rest/v1/Statistikk/VGO/ResultatV/1/3" — data/filterVerdier/filterSpec hang off this. */
  basePath: string;
  /** Udir's own declared "current" school year, e.g. 202606. */
  defaultYearCode: number;
};

/**
 * Resolve the live rapportNr/rapportVersjon and current year from the
 * Rapportside endpoint (GET .../Rapportside/VGO_fravaer). Never hardcode
 * these — report versions advance when Udir republishes.
 */
export function parseRapportside(json: unknown): ResolvedReport {
  const rappside = (json as any)?.rappside;
  const elementer = rappside?.rapportElementer;
  if (!Array.isArray(elementer) || elementer.length === 0) {
    throw new Error(
      "Rapportside response has no rapportElementer — Udir likely restructured VGO_fravaer; investigate before retrying.",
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

/** Extract every valid school-year code from a filterVerdier response — discovered, never hardcoded. */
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

/** Udir's own suppression marker is the literal character `*`, Norwegian decimal comma otherwise. */
export function parseCell(raw: string): number | null {
  const s = raw.trim();
  if (!s || s === "*") return null;
  const n = Number.parseFloat(s.replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

/**
 * Expand the second-to-last `metadata.columns` level (fraværstype, each
 * entry spanning `columnCount` cells) into a flat array the same length
 * as the last level (measure names) — so cell `i` maps to
 * `(fravaerstypeNames[i], measureNames[i])`.
 */
function expandColumnLevel(level: unknown, expectedLength: number): string[] {
  if (!Array.isArray(level) || level.length === 0) {
    throw new Error("metadata.columns level is empty or not an array.");
  }
  const out: string[] = [];
  for (const entry of level as any[]) {
    const name = entry?.name;
    const count = entry?.columnCount;
    if (typeof name !== "string" || !name || typeof count !== "number" || count < 1) {
      throw new Error("metadata.columns entry missing a valid name/columnCount.");
    }
    for (let i = 0; i < count; i++) out.push(name);
  }
  if (out.length !== expectedLength) {
    throw new Error(
      `metadata.columns level expanded to ${out.length} cells, expected ${expectedLength} — layout may have changed.`,
    );
  }
  return out;
}

/**
 * Parse one anchor/year's data response (all fylke rows for that anchor —
 * either the 15 real fylker under `-12`, or "Utlandet" under `-13`).
 * Every row's `data` array has exactly 10 cells: 2 fraværstyper × 5
 * measures, read positionally from `metadata.columns`' last two levels.
 */
export function parseFravarVgoData(json: unknown, year: number): FravarVgoRow[] {
  const columns = (json as any)?.metadata?.columns;
  const rows = (json as any)?.rows;
  if (Array.isArray(columns) && columns.length === 0 && Array.isArray(rows) && rows.length === 0) {
    return []; // genuinely nothing to report for this anchor/year
  }

  if (!Array.isArray(columns) || columns.length < 2) {
    throw new Error(`Fravær (VGO) data response for year ${year} has no usable metadata.columns.`);
  }
  const measureLevel = columns[columns.length - 1];
  const fravaerstypeLevel = columns[columns.length - 2];
  const measureNames = expandColumnLevel(
    measureLevel,
    Array.isArray(measureLevel) ? measureLevel.length : 0,
  );
  const fravaerstypeNames = expandColumnLevel(fravaerstypeLevel, measureNames.length);

  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error(`Fravær (VGO) data response for year ${year} has no rows.`);
  }

  const out: FravarVgoRow[] = [];
  for (const row of rows) {
    const kode: string | undefined = row?.kode;
    const data: unknown[] = row?.data;
    if (typeof kode !== "string") continue;
    if (!Array.isArray(data) || data.length !== measureNames.length) {
      throw new Error(
        `Row "${kode}" for year ${year} has ${Array.isArray(data) ? data.length : "no"} data cells, expected ${measureNames.length} — layout may have changed.`,
      );
    }
    for (let i = 0; i < measureNames.length; i++) {
      out.push({
        region_code: kode,
        year,
        fravaerstype: fravaerstypeNames[i]!,
        measure: measureNames[i]!,
        value: parseCell(String(data[i])),
      });
    }
  }

  return out;
}
