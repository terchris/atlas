/**
 * Udir Elevundersøkelsen — "støtte hjemmefra til skolearbeidet" (support
 * from home for schoolwork) indicator and its three underlying survey
 * questions, Vg1 only, per fylke, per school year.
 *
 * Atlas's first fylke-primary-grain indicator source — ships the VGO side
 * of the grunnskole sibling (`udir-elevundersokelsen-stotte-hjemmefra`)
 * that Udir's own API cannot resolve below fylke for videregående skole.
 * Decided by Terje, urb-agents #2819, 2026-12-21: fylke grain, no
 * dim_school/kommune crosswalk. See
 * PLAN-udir-vgo-fylke-grain-decision.md.
 *
 * One call per fylke node per school year (15 fylker × however many years
 * are discovered) against the same statistikkportalen.udir.no API the
 * grunnskole sibling uses — see parse.ts's header for why geography needs
 * one call per fylke, not a single radSti-expanded call.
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
  TRINN_ID_VG1,
  parseAvailableYears,
  parseFylkeNodes,
  parseRapportside,
  parseStotteHjemmefraVgoData,
  type StotteHjemmefraVgoRow,
} from "./parse.js";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const SOURCE_ID = "udir-elevundersokelsen-stotte-hjemmefra-vgo";

const API_ROOT = "https://statistikkportalen.udir.no/api/rapportering";
const RAPPORTSIDE_URL = `${API_ROOT}/rest/v1/Rapportside/VGO_EUV_indikator`;

/** Scopes every data call to the "Støtte hjemmefra" indicator (EUIndeks_1381) and its 3 questions — same id as the grunnskole sibling. Confirmed live: comma-joined multi-value SpoersmaalID is a 400, so this is a fixed single value. */
const SPOERSMAAL_ID = -37;

const TARGET_TABLE = "raw.udir_elevundersokelsen_stotte_hjemmefra_vgo";
const OUTPUT_PATH = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../../output/udir-elevundersokelsen-stotte-hjemmefra-vgo.ndjson",
);

const WRITE_COLUMNS = [
  "region_code",
  "year",
  "measure",
  "measure_label",
  "value",
  "loaded_at",
] as const;
const CONFLICT_KEYS = ["region_code", "year", "measure"] as const;

const UA_HEADERS = {
  "user-agent": "AtlasDataIngest/udir-elevundersokelsen-stotte-hjemmefra-vgo",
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

function dataUrl(basePath: string, year: number, enhetId: number): string {
  const filter = `TidID(${year})_TrinnID(${TRINN_ID_VG1})_KjoennID(-10)_EierformID(-10)_ProgramomraadeID(-10)_VisAntallBesvart(0)_EnhetID(${enhetId})_SpoersmaalID(${SPOERSMAAL_ID})`;
  const params = new URLSearchParams({ filter, radSti: "*.*", inkluderKoder: "true" });
  return `${API_ROOT}/${basePath}/data?${params.toString()}`;
}

export type UdirStotteHjemmefraVgoSummary = {
  rowsWritten: number;
  outputPath: string;
  wroteToPostgres: boolean;
  years: number[];
  fylkeCount: number;
};

export async function run(): Promise<UdirStotteHjemmefraVgoSummary> {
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
    const fylker = parseFylkeNodes(filterVerdier);
    logger.info("discovery.done", { years, fylke_count: fylker.length });

    const allRows: StotteHjemmefraVgoRow[] = [];
    let calls = 0;
    for (const year of years) {
      for (const fylke of fylker) {
        const url = dataUrl(basePath, year, fylke.id);
        const data = await fetchJson(url, `data.${year}.${fylke.kode}.json`);
        const rows = parseStotteHjemmefraVgoData(data, fylke.kode, year);
        allRows.push(...rows);
        calls++;
        await sleep(CALL_PACING_MS);
      }
      logger.info("year.done", { year, calls_so_far: calls, rows_so_far: allRows.length });
    }

    if (allRows.length === 0) {
      throw new Error("Every fylke/year call parsed to zero rows — investigate before retrying.");
    }

    const nd = await ndjsonStreamingWriter(OUTPUT_PATH);
    let rowsWrittenToPg = 0;
    const wroteToPostgres = Boolean(process.env["DATABASE_URL"]);
    const sql = wroteToPostgres ? getSql() : null;

    if (sql) {
      await sql`delete from raw.udir_elevundersokelsen_stotte_hjemmefra_vgo`;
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
      fylke_count: fylker.length,
      calls,
      rows: allRows.length,
      rows_written: rowsWrittenToPg,
    });

    const summary: UdirStotteHjemmefraVgoSummary = {
      rowsWritten: rowsWrittenToPg,
      outputPath: OUTPUT_PATH,
      wroteToPostgres,
      years,
      fylkeCount: fylker.length,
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
