/**
 * Valgresultat — kommunestyrevalg (municipal council election results):
 * turnout, per-party vote share, and per-party council seats, per kommune.
 * Atlas's first Valgdirektoratet source.
 *
 * Discovers the fylke list from the national-level response's own
 * `_links.related`, then each fylke's own kommune list the same way (never
 * hardcoded), then fetches one result per kommune directly — there is no
 * bulk-fetch shape for this API (confirmed live, PLAN-021 Phase 1.3).
 *
 * v1 scope: `ko` (kommunestyrevalg) only, latest cycle only (2023) — see
 * parse.ts and the PLAN for why backfill across cycles is deferred.
 *
 * Pure parsing lives in `./parse.ts`; this file owns HTTP + Postgres +
 * lifecycle.
 */
import { recordIngestRun } from "../../lib/ingest_run.js";
import { logger } from "../../lib/logger.js";
import { ndjsonStreamingWriter } from "../../lib/output.js";
import { fetchWithRetry } from "./fetch_retry.js";
import { getSql, upsert } from "../../lib/postgres.js";
import { parseKommuneResult, parseRelatedLinks, type ValgresultatRow } from "./parse.js";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const SOURCE_ID = "valgresultat-kommunestyrevalg";

const API_ROOT = "https://valgresultat.no/api";
const ELECTION_YEAR = 2023;
const VALGTYPE = "ko";

const TARGET_TABLE = "raw.valgresultat_kommunestyrevalg";
const OUTPUT_PATH = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../../output/valgresultat-kommunestyrevalg.ndjson",
);

const WRITE_COLUMNS = ["kommune_nr", "year", "parti_kode", "parti_navn", "measure", "value", "loaded_at"] as const;
const CONFLICT_KEYS = ["kommune_nr", "year", "parti_kode", "measure"] as const;

const UA_HEADERS = {
  "user-agent": "AtlasDataIngest/valgresultat-kommunestyrevalg",
  accept: "application/hal+json, application/json",
} as const;

async function fetchJson(url: string, label: string): Promise<unknown> {
  const started = Date.now();
  const res = await fetchWithRetry(url, { headers: UA_HEADERS }, label, {
    onRetry: (wait) => logger.warn("valg.fetch.retry", { label, url, wait_ms: wait }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`${label}: HTTP ${res.status} ${res.statusText} — ${body.slice(0, 400)}`);
  }
  const json = await res.json();
  logger.info("http.json.ok", { label, url, duration_ms: Date.now() - started });
  return json;
}

export type ValgresultatSummary = {
  rowsWritten: number;
  outputPath: string;
  wroteToPostgres: boolean;
  calls: number;
};

export async function run(): Promise<ValgresultatSummary> {
  return recordIngestRun(SOURCE_ID, async () => {
    logger.info("source.start", { source_id: SOURCE_ID });
    const started = Date.now();
    let calls = 0;

    const nationalUrl = `${API_ROOT}/${ELECTION_YEAR}/${VALGTYPE}`;
    const national = await fetchJson(nationalUrl, "national.json");
    calls++;
    const fylker = parseRelatedLinks(national);
    logger.info("fylker.discovered", { count: fylker.length });

    const allRows: ValgresultatRow[] = [];
    for (const fylke of fylker) {
      const fylkeUrl = `${nationalUrl}/${fylke.nr}`;
      const fylkeJson = await fetchJson(fylkeUrl, `fylke.${fylke.nr}.json`);
      calls++;
      const kommuner = parseRelatedLinks(fylkeJson);
      logger.info("kommuner.discovered", { fylke: fylke.nr, count: kommuner.length });

      for (const kommune of kommuner) {
        const kommuneUrl = `${fylkeUrl}/${kommune.nr}`;
        const kommuneJson = await fetchJson(kommuneUrl, `kommune.${kommune.nr}.json`);
        calls++;
        const rows = parseKommuneResult(kommuneJson, ELECTION_YEAR);
        allRows.push(...rows);
      }
    }

    if (allRows.length === 0) {
      throw new Error("Every discovered kommune parsed to zero rows — investigate before retrying.");
    }

    const nd = await ndjsonStreamingWriter(OUTPUT_PATH);
    let rowsWrittenToPg = 0;
    const wroteToPostgres = Boolean(process.env["DATABASE_URL"]);
    const sql = wroteToPostgres ? getSql() : null;

    if (sql) {
      await sql`delete from raw.valgresultat_kommunestyrevalg`;
      logger.info("postgres.table_cleared", { table: TARGET_TABLE });
    }

    for (const r of allRows) {
      await nd.writeRow(r);
    }
    await nd.close();

    if (sql) {
      const stamp = new Date();
      const UPSERT_BATCH = 500;
      for (let i = 0; i < allRows.length; i += UPSERT_BATCH) {
        const slice = allRows.slice(i, i + UPSERT_BATCH).map((r) => ({
          ...r,
          loaded_at: stamp,
        }));
        rowsWrittenToPg += await upsert(sql, {
          table: TARGET_TABLE,
          rows: slice,
          columns: WRITE_COLUMNS,
          conflictKeys: CONFLICT_KEYS,
        });
      }
      logger.info("postgres.upsert.done", { table: TARGET_TABLE, rows_written: rowsWrittenToPg });
    } else {
      logger.info("postgres.upsert.skipped", { reason: "DATABASE_URL not set — NDJSON outputs only" });
    }

    logger.info("source.done", {
      source_id: SOURCE_ID,
      duration_ms: Date.now() - started,
      calls,
      rows: allRows.length,
      rows_written: rowsWrittenToPg,
    });

    const summary: ValgresultatSummary = {
      rowsWritten: rowsWrittenToPg,
      outputPath: OUTPUT_PATH,
      wroteToPostgres,
      calls,
    };

    return {
      output: summary,
      record: {
        rowsScraped: calls,
        rowsParsed: allRows.length,
        upstreamUpdatedAt: null,
      },
    };
  });
}

run().catch((err) => {
  logger.error("source.failed", {
    source_id: SOURCE_ID,
    error: err instanceof Error ? err.message : String(err),
    stack: err instanceof Error ? err.stack : undefined,
  });
  process.exit(1);
});
