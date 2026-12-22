/**
 * Udir "Fravær i videregående skole" — documented absence (median/average
 * days and hours) plus participant count, per fylke, split by
 * fraværstype, per school year.
 *
 * Fourth and last of the four Samfunnspuls items Terje's VGO fylke-grain
 * decision unblocks (urb-agents #2819, 2026-12-21). See
 * PLAN-udir-vgo-fylke-grain-decision.md.
 *
 * Same geography-is-the-row-hierarchy shape as `udir-sluttet-vgs`, but
 * split across TWO national anchors per year (`-12` for the 15 real
 * fylker, `-13` for "Utlandet") — see parse.ts's header for the full
 * live-verified shape.
 *
 * Pure parsing lives in `./parse.ts`; this file owns HTTP + Postgres +
 * pacing + lifecycle.
 */
import { recordIngestRun } from "../../lib/ingest_run.js";
import { logger } from "../../lib/logger.js";
import { ndjsonStreamingWriter } from "../../lib/output.js";
import { fetchWithRetry, sleep } from "./fetch_retry.js";
import { getSql, upsert } from "../../lib/postgres.js";
import {
  parseAvailableYears,
  parseFravarVgoData,
  parseRapportside,
  type FravarVgoRow,
} from "./parse.js";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const SOURCE_ID = "udir-fravar-vgo";

const API_ROOT = "https://statistikkportalen.udir.no/api/rapportering";
const RAPPORTSIDE_URL = `${API_ROOT}/rest/v1/Rapportside/VGO_fravaer`;

/** The two national anchors this report's EnhetID tree splits geography across — see parse.ts header. */
const NATIONAL_ANCHORS = [-12, -13] as const;

const TARGET_TABLE = "raw.udir_fravar_vgo";
const OUTPUT_PATH = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../../output/udir-fravar-vgo.ndjson",
);

const WRITE_COLUMNS = [
  "region_code",
  "year",
  "fravaerstype",
  "measure",
  "value",
  "loaded_at",
] as const;
const CONFLICT_KEYS = ["region_code", "year", "fravaerstype", "measure"] as const;

const UA_HEADERS = {
  "user-agent": "AtlasDataIngest/udir-fravar-vgo",
  accept: "application/json",
} as const;

/** Pace between data calls — courtesy, not a documented rate limit. See fetch_retry.ts's header. */
const CALL_PACING_MS = 75;

async function fetchJson(url: string, label: string): Promise<unknown> {
  const started = Date.now();
  const res = await fetchWithRetry(url, { headers: UA_HEADERS }, label, {
    onRetry: (wait) => logger.warn("udir.fetch.retry", { label, url, wait_ms: wait }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`${label}: HTTP ${res.status} ${res.statusText} — ${body.slice(0, 400)}`);
  }
  const json = await res.json();
  logger.info("http.json.ok", { label, url, duration_ms: Date.now() - started });
  return json;
}

function filterVerdierUrl(basePath: string, anchorYear: number): string {
  const params = new URLSearchParams({ filter: `TidID(${anchorYear})_EnhetID(*)` });
  return `${API_ROOT}/${basePath}/filterVerdier?${params.toString()}`;
}

function dataUrl(basePath: string, year: number, nationalAnchor: number): string {
  const filter = `TidID(${year})_TrinnID(-10)_KjoennID(-10)_EierformID(-10)_ProgramomraadeID(-10)_VisAntallPersoner(1)_VisMaaltall(1)_EnhetID(${nationalAnchor})`;
  const params = new URLSearchParams({ filter, radSti: `${nationalAnchor}.*`, inkluderKoder: "true" });
  return `${API_ROOT}/${basePath}/data?${params.toString()}`;
}

export type UdirFravarVgoSummary = {
  rowsWritten: number;
  outputPath: string;
  wroteToPostgres: boolean;
  years: number[];
};

export async function run(): Promise<UdirFravarVgoSummary> {
  return recordIngestRun(SOURCE_ID, async () => {
    logger.info("source.start", { source_id: SOURCE_ID });
    const started = Date.now();

    const rapportside = await fetchJson(RAPPORTSIDE_URL, "rapportside.json");
    const { basePath, defaultYearCode } = parseRapportside(rapportside);
    logger.info("report.resolved", { basePath, defaultYearCode });

    const filterVerdier = await fetchJson(
      filterVerdierUrl(basePath, defaultYearCode),
      "filterVerdier.json",
    );
    const years = parseAvailableYears(filterVerdier);
    logger.info("discovery.done", { years });

    const allRows: FravarVgoRow[] = [];
    let calls = 0;
    for (const year of years) {
      for (const anchor of NATIONAL_ANCHORS) {
        const url = dataUrl(basePath, year, anchor);
        const data = await fetchJson(url, `data.${year}.${anchor}.json`);
        const rows = parseFravarVgoData(data, year);
        allRows.push(...rows);
        calls++;
        await sleep(CALL_PACING_MS);
      }
      logger.info("year.done", { year, calls_so_far: calls, rows_so_far: allRows.length });
    }

    if (allRows.length === 0) {
      throw new Error("Every year/anchor call parsed to zero rows — investigate before retrying.");
    }

    const nd = await ndjsonStreamingWriter(OUTPUT_PATH);
    let rowsWrittenToPg = 0;
    const wroteToPostgres = Boolean(process.env["DATABASE_URL"]);
    const sql = wroteToPostgres ? getSql() : null;

    if (sql) {
      await sql`delete from raw.udir_fravar_vgo`;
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
      logger.info("postgres.upsert.done", {
        table: TARGET_TABLE,
        rows_written: rowsWrittenToPg,
      });
    } else {
      logger.info("postgres.upsert.skipped", {
        reason: "DATABASE_URL not set — NDJSON outputs only",
      });
    }

    logger.info("source.done", {
      source_id: SOURCE_ID,
      duration_ms: Date.now() - started,
      years,
      calls,
      rows: allRows.length,
      rows_written: rowsWrittenToPg,
    });

    const summary: UdirFravarVgoSummary = {
      rowsWritten: rowsWrittenToPg,
      outputPath: OUTPUT_PATH,
      wroteToPostgres,
      years,
    };

    return {
      output: summary,
      record: {
        rowsScraped: calls + 2,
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
