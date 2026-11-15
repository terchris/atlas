import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { parseKommuneResult, parseRelatedLinks, TURNOUT_PARTI_KODE } from "../parse.js";

const here = dirname(fileURLToPath(import.meta.url));

function loadFixture(name: string): unknown {
  return JSON.parse(readFileSync(resolve(here, "fixtures", name), "utf-8"));
}

// ─────────────────────────────────────────────────────────────────────────────
// parseRelatedLinks
// ─────────────────────────────────────────────────────────────────────────────

describe("parseRelatedLinks — real fixtures", () => {
  it("discovers all 15 real fylker from the national-level response", () => {
    const links = parseRelatedLinks(loadFixture("national.json"));
    expect(links).toHaveLength(15);
    expect(links.map((l) => l.nr)).toContain("11"); // Rogaland
    expect(links.find((l) => l.nr === "11")?.navn).toBe("Rogaland");
  });

  it("discovers all 23 real kommuner from a fylke-level response", () => {
    const links = parseRelatedLinks(loadFixture("fylke-rogaland.json"));
    expect(links).toHaveLength(23);
    expect(links.find((l) => l.nr === "1103")?.navn).toBe("Stavanger");
  });

  it("throws if _links.related is missing", () => {
    expect(() => parseRelatedLinks({})).toThrow(/_links.related/);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// parseKommuneResult — real fixtures
// ─────────────────────────────────────────────────────────────────────────────

describe("parseKommuneResult — Stavanger (large kommune, 20 parties), real fixture", () => {
  const rows = parseKommuneResult(loadFixture("kommune-stavanger.json"), 2023);

  it("produces exactly one turnout row with no party dimension", () => {
    const turnout = rows.filter((r) => r.measure === "frammote_prosent");
    expect(turnout).toHaveLength(1);
    expect(turnout[0]!.kommune_nr).toBe("1103");
    expect(turnout[0]!.parti_kode).toBe(TURNOUT_PARTI_KODE);
    expect(turnout[0]!.value).toBeCloseTo(66.4);
  });

  it("matches Arbeiderpartiet's real vote share, vote count, and seats exactly", () => {
    const ap = rows.filter((r) => r.parti_kode === "A");
    const byMeasure = Object.fromEntries(ap.map((r) => [r.measure, r.value]));
    expect(byMeasure["stemmer_prosent"]).toBeCloseTo(32.08168);
    expect(byMeasure["stemmer_antall"]).toBe(23897);
    expect(byMeasure["mandater_antall"]).toBe(22);
  });

  it("every row carries the passed-in year", () => {
    for (const r of rows) expect(r.year).toBe(2023);
  });

  it("produces 20 parties x 3 measures + 1 turnout row", () => {
    expect(rows).toHaveLength(20 * 3 + 1);
  });
});

describe("parseKommuneResult — Hjelmeland (small kommune, pseudo-party codes), real fixture", () => {
  const rows = parseKommuneResult(loadFixture("kommune-hjelmeland.json"), 2023);

  it("matches the real turnout figure", () => {
    const turnout = rows.find((r) => r.measure === "frammote_prosent");
    expect(turnout!.value).toBeCloseTo(71.9);
    expect(turnout!.kommune_nr).toBe("1133");
  });

  it("includes the real BLANKE (blank votes) and Andre/Andre2 (catch-all) pseudo-party codes, not filtered out", () => {
    const codes = new Set(rows.filter((r) => r.parti_kode !== TURNOUT_PARTI_KODE).map((r) => r.parti_kode));
    expect(codes).toContain("BLANKE");
    expect(codes).toContain("Andre");
    expect(codes).toContain("Andre2");
  });

  it("matches Senterpartiet's real dominant result in this kommune", () => {
    const sp = rows.filter((r) => r.parti_kode === "SP");
    const byMeasure = Object.fromEntries(sp.map((r) => [r.measure, r.value]));
    expect(byMeasure["stemmer_prosent"]).toBeCloseTo(48.21429);
    expect(byMeasure["mandater_antall"]).toBe(9);
  });
});

describe("parseKommuneResult — defensive edge cases", () => {
  it("throws if id.nr (kommune code) is missing", () => {
    expect(() => parseKommuneResult({ frammote: { prosent: 50 }, partier: [] }, 2023)).toThrow(/id\.nr/);
  });

  it("throws if frammote.prosent is missing", () => {
    expect(() => parseKommuneResult({ id: { nr: "1103" }, partier: [] }, 2023)).toThrow(/frammote\.prosent/);
  });

  it("throws if partier is empty", () => {
    expect(() => parseKommuneResult({ id: { nr: "1103" }, frammote: { prosent: 50 }, partier: [] }, 2023)).toThrow(/partier/);
  });
});
