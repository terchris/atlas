/**
 * Pure parsing logic for the udir-elevundersokelsen-mobbing-vgo ingest
 * (Udir's Elevundersøkelsen — "mobbing" / bullying — Vg1, per fylke).
 * Adapted from the fylke-grain sibling
 * (`udir-elevundersokelsen-stotte-hjemmefra-vgo`) against the `VGO_EUV_mobbing`
 * report, and from the kommune-grain mobbing sibling
 * (`udir-elevundersokelsen-mobbing`, report `GSK_EUG_mobbing`) for the
 * "andel"/percentage semantics.
 *
 * Verified live 2026-12-22, ahead of writing this file:
 * - basePath `rest/v1/Statistikk/VGO/EUV/5/5`. No `SpoersmaalID` filter on
 *   this report at all (unlike the støtte-hjemmefra sibling) — `gyldigeFiltre`
 *   doesn't list it, and the response's own row hierarchy
 *   (`Indikator` → `Spørsmål`) already yields exactly 4 rows per call:
 *   the indicator (`EUIndeks_1398`, "Mobbing på skolen") plus its 3
 *   underlying questions.
 * - `TrinnID` pinned to `10` ("Videregående trinn 1" = Vg1), same as the
 *   støtte-hjemmefra sibling — v1 scope is Vg1 only.
 * - The value column is **"Andel mobbet"** (percentage bullied, confirmed
 *   in the response's own `metadata.columns`) — a real percentage, matching
 *   the kommune-grain `udir-elevundersokelsen-mobbing` sibling's own
 *   semantics, and NOT the "Snitt" 1-5 average the støtte-hjemmefra VGO
 *   sibling uses. Different indicators in the same EUV family can carry
 *   different units; checked per-source rather than assumed to transfer.
 * - ⚠️ CORRECTED FINDING, found while building this source: `radSti` never
 *   expands geography in this API, in ANY report checked so far — it
 *   expands the row hierarchy declared in `metadata.rowHierarchy`
 *   (`Indikator`/`Spørsmål` here), nothing else. An anchored radSti like
 *   `-41.*` against a pinned fylke's own `EnhetID` returns **zero rows**;
 *   the correct value is always the literal `*.*`, confirmed by testing
 *   this report, the already-shipped kommune-grain
 *   `udir-elevundersokelsen-mobbing` (a known-good control — it also
 *   returned zero rows with an anchored radSti, proving the problem was in
 *   the call, not the data) and this source's own fylke-grain sibling
 *   (whose shipped `index.ts` already used the correct `"*.*"`, so no fix
 *   needed there — the earlier "not radSti-expandable" note in
 *   PLAN-udir-vgo-fylke-grain-decision.md was right about one call per
 *   fylke being required, just for the general reason above, not an
 *   EUV-specific quirk).
 * - `filterVerdier.EnhetID` nivaa===2 nodes are the 15 real fylker PLUS one
 *   sentinel (`kode: "25"`, `navn: "Utlandet"`, this report's own id for it
 *   is -34 — ids are per-report, not reused across reports) — NOT a 16th
 *   fylke, same shape as the støtte-hjemmefra sibling. See this source's
 *   migration file for the dim_fylke non-collision finding, which applies
 *   unchanged (same code "25", same check).
 */

export type MobbingVgoRow = {
  region_code: string;
  year: number;
  measure: string;
  measure_label: string;
  value: number | null;
};

/** Real grade (Vg1) -> Udir's internal TrinnID id. Confirmed live 2026-12-22. */
export const TRINN_ID_VG1 = 10;

export type ResolvedReport = {
  /** e.g. "rest/v1/Statistikk/VGO/EUV/5/5" — data/filterVerdier/filterSpec hang off this. */
  basePath: string;
  /** Udir's own declared "current" school year, e.g. 202612. */
  defaultYearCode: number;
};

/**
 * Resolve the live rapportNr/rapportVersjon and current year from the
 * Rapportside endpoint (GET .../Rapportside/VGO_EUV_mobbing). Never
 * hardcode these — report versions advance when Udir republishes.
 */
export function parseRapportside(json: unknown): ResolvedReport {
  const rappside = (json as any)?.rappside;
  const elementer = rappside?.rapportElementer;
  if (!Array.isArray(elementer) || elementer.length === 0) {
    throw new Error(
      "Rapportside response has no rapportElementer — Udir likely restructured VGO_EUV_mobbing; investigate before retrying.",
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

export type FylkeNode = {
  /** Internal EnhetID — what the data-call filter needs, e.g. -41 for Agder. */
  id: number;
  /** Udir's own region code, e.g. "42" (Agder), or "25" ("Utlandet" — not a fylke, see header comment). */
  kode: string;
  navn: string;
};

/**
 * Extract every fylke-level node (EnhetID hierarchy nivaa 2) from a
 * filterVerdier response — "discover once" convention, same as every other
 * Udir source here.
 *
 * ⚠️ Includes the "Utlandet" sentinel (nivaa 2, kode "25") deliberately —
 * represent, don't cover. It is excluded from fylke_nr resolution
 * downstream (dbt layer), not dropped here.
 */
export function parseFylkeNodes(json: unknown): FylkeNode[] {
  const enhetId = (json as any)?.EnhetID;
  if (!Array.isArray(enhetId) || enhetId.length === 0) {
    throw new Error("filterVerdier response has no EnhetID list — cannot discover fylke nodes.");
  }
  const nodes: FylkeNode[] = [];
  for (const e of enhetId) {
    if (e?.nivaa !== 2) continue;
    const id = e?.id;
    const kode = e?.kode;
    const navn = e?.navn;
    if (typeof id !== "number" || typeof kode !== "string" || typeof navn !== "string") continue;
    nodes.push({ id, kode, navn });
  }
  if (nodes.length === 0) {
    throw new Error("filterVerdier EnhetID list parsed to zero nivaa-2 (fylke) nodes.");
  }
  return nodes;
}

/** Udir's own suppression marker is the literal character `*`, Norwegian decimal comma otherwise. */
export function parseCell(raw: string): number | null {
  const s = raw.trim();
  if (!s || s === "*") return null;
  const n = Number.parseFloat(s.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

/**
 * Parse one fylke/year's data response. Every filter dimension is pinned to
 * a single value (no wildcarding), so each row's `data` array has exactly
 * one cell. Rows are the indicator ("Mobbing på skolen") plus its three
 * underlying survey questions; `kode` is a stable identifier the API
 * provides directly.
 */
export function parseMobbingVgoData(
  json: unknown,
  regionCode: string,
  year: number,
): MobbingVgoRow[] {
  const columns = (json as any)?.metadata?.columns;
  const rows = (json as any)?.rows;
  if (Array.isArray(columns) && columns.length === 0 && Array.isArray(rows) && rows.length === 0) {
    return []; // genuinely nothing to report for this fylke/year
  }

  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error(`Data response for region ${regionCode} year ${year} has no rows.`);
  }

  const out: MobbingVgoRow[] = [];
  for (const row of rows) {
    const kode: string | undefined = row?.kode;
    const navn: string | undefined = row?.navn;
    const data: unknown[] = row?.data;
    if (typeof kode !== "string" || typeof navn !== "string") continue;
    if (!Array.isArray(data) || data.length !== 1) {
      throw new Error(
        `Row "${kode}" for region ${regionCode} year ${year} has ${Array.isArray(data) ? data.length : "no"} data cells, expected exactly 1 — layout may have changed.`,
      );
    }
    out.push({
      region_code: regionCode,
      year,
      measure: kode,
      measure_label: navn,
      value: parseCell(String(data[0])),
    });
  }

  return out;
}
