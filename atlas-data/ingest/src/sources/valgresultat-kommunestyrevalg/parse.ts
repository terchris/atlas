/**
 * Pure parsing logic for the valgresultat-kommunestyrevalg ingest
 * (Valgdirektoratet's municipal council election results — turnout,
 * per-party vote share, and per-party council seats, per kommune). Atlas's
 * first Valgdirektoratet source.
 *
 * Verified live 2026-10-04 (PLAN-021-valgresultat-kommunestyrevalg.md
 * Phase 1) — NOT the investigation's own URL (a press/info page). The
 * real, working base is `https://valgresultat.no/api/`, a real anonymous
 * HAL+JSON REST API.
 *
 * ⚠️ There is no bulk-fetch shape — confirmed live, a fylke-level response
 * is only that fylke's own aggregate, not a container of its kommuners'
 * results (`?dybde=2` has no effect). The real hierarchy is
 * `land → fylke → kommune`, discovered via each level's own `_links.related`
 * array (never hardcode the fylke or kommune list) — one HTTP call per
 * kommune is required for the real result.
 */

export type RelatedLink = {
  nr: string;
  navn: string;
};

/**
 * Extract the next level's navigable links from a HAL+JSON response's own
 * `_links.related` array. Used both to discover the 15 fylker from the
 * national-level response, and to discover each fylke's own kommuner —
 * same shape at both levels, confirmed live.
 */
export function parseRelatedLinks(json: unknown): RelatedLink[] {
  const related = (json as any)?._links?.related;
  if (!Array.isArray(related)) {
    throw new Error("Response has no _links.related array — Valgdirektoratet likely restructured the API; investigate before retrying.");
  }
  const out: RelatedLink[] = [];
  for (const item of related) {
    const nr = item?.nr;
    const navn = item?.navn;
    if (typeof nr !== "string" || typeof navn !== "string") continue;
    out.push({ nr, navn });
  }
  if (out.length === 0) {
    throw new Error("Response's _links.related array parsed to zero valid entries.");
  }
  return out;
}

/**
 * Sentinel `parti_kode` for the kommune-level turnout row, which has no
 * party dimension. NOT a real or possible `partikode` value from the API
 * (every real one, including the pseudo-party codes `BLANKE`/`Andre`/
 * `Andre2`, is a short alphabetic code with no leading underscore) — used
 * instead of NULL because `parti_kode` is part of this table's primary
 * key, and Postgres primary-key columns cannot be NULL.
 */
export const TURNOUT_PARTI_KODE = "_TURNOUT";

export type ValgresultatRow = {
  kommune_nr: string;
  year: number;
  parti_kode: string;
  parti_navn: string | null;
  measure: string;
  value: number;
};

/**
 * Parse one kommune's full election result (fetched directly, e.g.
 * `/api/2023/ko/11/1103`) into long-format rows: one kommune-level
 * `frammote_prosent` (turnout) row with no party dimension, plus three
 * per-party rows (`stemmer_prosent`, `stemmer_antall`, `mandater_antall`)
 * for every party — confirmed live to include real pseudo-party codes
 * (`BLANKE` blank votes, `Andre`/`Andre2` catch-all others), not just
 * registered parties, kept verbatim rather than filtered out.
 */
export function parseKommuneResult(json: unknown, year: number): ValgresultatRow[] {
  const id = (json as any)?.id;
  const kommuneNr = id?.nr;
  if (typeof kommuneNr !== "string") {
    throw new Error(`Result has no id.nr (kommune code) — cannot attribute this result to a kommune.`);
  }

  const out: ValgresultatRow[] = [];

  const turnout = (json as any)?.frammote?.prosent;
  if (typeof turnout !== "number") {
    throw new Error(`Kommune ${kommuneNr}: frammote.prosent is missing or not a number.`);
  }
  out.push({
    kommune_nr: kommuneNr,
    year,
    parti_kode: TURNOUT_PARTI_KODE,
    parti_navn: null,
    measure: "frammote_prosent",
    value: turnout,
  });

  const partier = (json as any)?.partier;
  if (!Array.isArray(partier) || partier.length === 0) {
    throw new Error(`Kommune ${kommuneNr}: partier array is missing or empty.`);
  }
  for (const p of partier) {
    const partiKode = p?.id?.partikode;
    const partiNavn = p?.id?.navn;
    if (typeof partiKode !== "string" || typeof partiNavn !== "string") {
      throw new Error(`Kommune ${kommuneNr}: a party entry is missing id.partikode/id.navn.`);
    }
    const stemmerProsent = p?.stemmer?.resultat?.prosent;
    const stemmerAntall = p?.stemmer?.resultat?.antall?.total;
    const mandaterAntall = p?.mandater?.resultat?.antall;
    if (typeof stemmerProsent === "number") {
      out.push({ kommune_nr: kommuneNr, year, parti_kode: partiKode, parti_navn: partiNavn, measure: "stemmer_prosent", value: stemmerProsent });
    }
    if (typeof stemmerAntall === "number") {
      out.push({ kommune_nr: kommuneNr, year, parti_kode: partiKode, parti_navn: partiNavn, measure: "stemmer_antall", value: stemmerAntall });
    }
    if (typeof mandaterAntall === "number") {
      out.push({ kommune_nr: kommuneNr, year, parti_kode: partiKode, parti_navn: partiNavn, measure: "mandater_antall", value: mandaterAntall });
    }
  }

  return out;
}
