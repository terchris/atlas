/**
 * Pure parsing logic for the udir-sluttet-vgs ingest (Udir's "Sluttet i
 * løpet av året" — pupils who dropped out during the school year,
 * videregående skole, per fylke). Third of the four Samfunnspuls VGO
 * fylke-grain items Terje's decision unblocks (urb-agents #2819).
 *
 * Verified live 2026-12-22, ahead of writing this file:
 * - Report `VGO_slutta`, basePath `rest/v1/Statistikk/VGO/SluttaV/1/2`.
 * - ⚠️ UNLIKE THE EUV FAMILY (støtte-hjemmefra-vgo, mobbing-vgo): this
 *   report's own `metadata.rowHierarchy` is `["Nasjonalt","Fylke","Enhet"]`
 *   — geography IS the row hierarchy here, not Indikator/Spørsmål. So
 *   `radSti` genuinely expands geography for this report: one call with
 *   `EnhetID(-12)` + `radSti=-12.*` returns all 15 fylke rows directly.
 *   No per-fylke pinning needed — the opposite call shape from the EUV
 *   siblings, confirmed by testing (not assumed from the EUV pattern).
 * - `TrinnID` default is `-10` (all trinn) — no Vg1-only pinning needed;
 *   dropout is reported across all three VGO grades together.
 * - Three measures arrive in one row when both `VisAntallPersoner(1)` and
 *   `VisAntallPersonerSlutta(1)` are set (both default to 0/off): "Andel
 *   sluttet" (%), "Antall elever" (count), "Antall sluttet" (count), in
 *   that fixed order. Atlas pins both flags on — per the standing
 *   preference for counts over rates (urb-agents #2100's own "a count of
 *   people, not a share or a rate" instruction) — so every row carries the
 *   real counts, not just the percentage.
 * - Counts use a plain space (U+0020, confirmed by inspecting the raw
 *   bytes — not a non-breaking space) as the thousands separator, e.g.
 *   "12 458". Percentage uses the usual Norwegian decimal comma.
 * - No "Utlandet" row: the `-12.*` expansion returns exactly the 15 real
 *   fylker, nothing else — unlike the EUV siblings' EnhetID tree, which
 *   lists "Utlandet" as a nivaa-2 sibling of the real fylker. Checked
 *   directly (not assumed to mirror the EUV shape): "sluttet" is an
 *   administrative count of pupils enrolled in a Norwegian fylkeskommune
 *   VGO, so there is no "dropped out of a VGO you were never enrolled in
 *   domestically" category to report.
 * - 15 school years available (201206-202606) — the longest history of
 *   any VGO source here; ingesting all of it (15 calls total, one per
 *   year) rather than a shorter window, per urb-agents #2818's own
 *   Tid-widening audit.
 */

export type SluttetVgsRow = {
  region_code: string;
  year: number;
  andel_sluttet: number | null;
  antall_elever: number | null;
  antall_sluttet: number | null;
};

export type ResolvedReport = {
  /** e.g. "rest/v1/Statistikk/VGO/SluttaV/1/2" — data/filterVerdier/filterSpec hang off this. */
  basePath: string;
  /** Udir's own declared "current" school year, e.g. 202606. */
  defaultYearCode: number;
};

/**
 * Resolve the live rapportNr/rapportVersjon and current year from the
 * Rapportside endpoint (GET .../Rapportside/VGO_slutta). Never hardcode
 * these — report versions advance when Udir republishes.
 */
export function parseRapportside(json: unknown): ResolvedReport {
  const rappside = (json as any)?.rappside;
  const elementer = rappside?.rapportElementer;
  if (!Array.isArray(elementer) || elementer.length === 0) {
    throw new Error(
      "Rapportside response has no rapportElementer — Udir likely restructured VGO_slutta; investigate before retrying.",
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

/** Udir's own suppression marker is the literal character `*`. Strips the plain-space thousands separator. */
export function parseCell(raw: string): number | null {
  const s = raw.trim();
  if (!s || s === "*") return null;
  const n = Number.parseFloat(s.replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

/**
 * Parse one year's data response — a single call returns all 15 fylke
 * rows (geography is the row hierarchy for this report, see header). Each
 * row's `data` array has exactly 3 cells, in the fixed order Udir returns
 * them: andel sluttet (%), antall elever, antall sluttet.
 */
export function parseSluttetVgsData(json: unknown, year: number): SluttetVgsRow[] {
  const columns = (json as any)?.metadata?.columns;
  const rows = (json as any)?.rows;
  if (Array.isArray(columns) && columns.length === 0 && Array.isArray(rows) && rows.length === 0) {
    return []; // genuinely nothing to report for this year
  }

  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error(`Data response for year ${year} has no rows.`);
  }

  const out: SluttetVgsRow[] = [];
  for (const row of rows) {
    const kode: string | undefined = row?.kode;
    const data: unknown[] = row?.data;
    if (typeof kode !== "string") continue;
    if (!Array.isArray(data) || data.length !== 3) {
      throw new Error(
        `Row "${kode}" for year ${year} has ${Array.isArray(data) ? data.length : "no"} data cells, expected exactly 3 (andel/elever/sluttet) — layout may have changed.`,
      );
    }
    out.push({
      region_code: kode,
      year,
      andel_sluttet: parseCell(String(data[0])),
      antall_elever: parseCell(String(data[1])),
      antall_sluttet: parseCell(String(data[2])),
    });
  }

  return out;
}
