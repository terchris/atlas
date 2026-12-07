import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  parseAvailableYears,
  parseCell,
  parseRapportside,
  parseRegionNodes,
  parseStotteHjemmefraData,
} from "../parse.js";

const here = dirname(fileURLToPath(import.meta.url));

function loadFixture(name: string): unknown {
  return JSON.parse(readFileSync(resolve(here, "fixtures", name), "utf-8"));
}

// ─────────────────────────────────────────────────────────────────────────────
// parseRapportside
// ─────────────────────────────────────────────────────────────────────────────

describe("parseRapportside — real GSK_EUG_indikator fixture", () => {
  it("resolves the live basePath and default year — a different report/version than the mobbing sibling", () => {
    const { basePath, defaultYearCode } = parseRapportside(loadFixture("rapportside.json"));
    expect(basePath).toBe("rest/v1/Statistikk/GSK/EUG/1/7");
    expect(defaultYearCode).toBeGreaterThanOrEqual(202512);
  });

  it("throws when rapportElementer is missing", () => {
    expect(() => parseRapportside({ rappside: {} })).toThrow(/rapportElementer/);
  });

  it("throws when dataEndepunkt doesn't end in /data", () => {
    expect(() =>
      parseRapportside({
        rappside: { rapportElementer: [{ dataEndepunkt: "rest/v1/Statistikk/GSK/EUG/1/7/filterVerdier" }] },
      }),
    ).toThrow(/did not end in/);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// parseAvailableYears
// ─────────────────────────────────────────────────────────────────────────────

describe("parseAvailableYears — real filterVerdier fixture", () => {
  const years = parseAvailableYears(loadFixture("filterVerdier.json"));

  it("discovers all 5 live school years, sorted ascending — same years as the mobbing sibling", () => {
    expect(years).toEqual([202112, 202212, 202312, 202412, 202512]);
  });

  it("the latest year is 2025-26 (202512)", () => {
    expect(years[years.length - 1]).toBe(202512);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// parseRegionNodes
// ─────────────────────────────────────────────────────────────────────────────

describe("parseRegionNodes — real filterVerdier fixture", () => {
  const nodes = parseRegionNodes(loadFixture("filterVerdier.json"));

  it("finds exactly 351 nivaa-3 (kommune-equivalent) nodes — the identical count to the mobbing sibling", () => {
    expect(nodes.length).toBe(351);
  });

  it("includes Arendal with its real internal EnhetID", () => {
    const arendal = nodes.find((n) => n.kode === "4203");
    expect(arendal).toBeDefined();
    expect(arendal?.id).toBe(-720);
    expect(arendal?.navn).toBe("Arendal");
  });

  it("includes the Svalbard pseudo-kommune (2100) — note its internal id differs from the mobbing sibling's, confirmed by direct lookup, not assumed", () => {
    const svalbard = nodes.find((n) => n.kode === "2100");
    expect(svalbard).toBeDefined();
    expect(svalbard?.id).toBe(-906);
    expect(svalbard?.navn).toBe("Svalbard");
  });

  it("includes the Utlandet, uspesifisert sentinel (2599)", () => {
    const utlandet = nodes.find((n) => n.kode === "2599");
    expect(utlandet).toBeDefined();
    expect(utlandet?.id).toBe(-476);
    expect(utlandet?.navn).toBe("Utlandet, uspesifisert");
  });

  it("does not include fylke-level (nivaa 2) or school-level (nivaa 4) nodes", () => {
    expect(nodes.some((n) => n.navn === "Agder")).toBe(false);
    expect(nodes.some((n) => n.kode === "990334021")).toBe(false); // a real school org number
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// parseCell
// ─────────────────────────────────────────────────────────────────────────────

describe("parseCell", () => {
  it("treats Udir's own suppression marker (*) as null", () => {
    expect(parseCell("*")).toBeNull();
    expect(parseCell("")).toBeNull();
  });

  it("parses a plain percentage with a Norwegian decimal comma", () => {
    expect(parseCell("3,9")).toBeCloseTo(3.9);
    expect(parseCell("0,0")).toBe(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// parseStotteHjemmefraData — real per-region fixtures
// ─────────────────────────────────────────────────────────────────────────────

describe("parseStotteHjemmefraData — Arendal, 10th grade, real fixture", () => {
  const rows = parseStotteHjemmefraData(loadFixture("data.arendal.10.json"), "4203", 10, 202512);

  it("produces exactly 4 rows: the composite indicator + 3 questions", () => {
    expect(rows).toHaveLength(4);
  });

  it("matches the real indicator value exactly", () => {
    const indicator = rows.find((r) => r.measure === "EUIndeks_1381");
    expect(indicator?.measure_label).toBe("Støtte hjemmefra");
    expect(indicator?.value).toBeCloseTo(3.9);
  });

  it("carries the stable question codes, not just free text", () => {
    expect(rows.map((r) => r.measure).sort()).toEqual(
      ["EUIndeks_1381", "EUSpoersmaal_Q6839", "EUSpoersmaal_Q6840", "EUSpoersmaal_Q6841"].sort(),
    );
  });

  it("every row carries the requested region/grade/year", () => {
    for (const r of rows) {
      expect(r.region_code).toBe("4203");
      expect(r.grade).toBe(10);
      expect(r.year).toBe(202512);
    }
  });
});

describe("parseStotteHjemmefraData — Arendal, 7th grade, real fixture", () => {
  const rows = parseStotteHjemmefraData(loadFixture("data.arendal.7.json"), "4203", 7, 202512);

  it("matches the real 7th-grade indicator value, distinct from 10th grade's", () => {
    const indicator = rows.find((r) => r.measure === "EUIndeks_1381");
    expect(indicator?.value).toBeCloseTo(4.2);
  });
});

describe("parseStotteHjemmefraData — Bykle, real fixture with one suppressed question, not the composite", () => {
  const rows = parseStotteHjemmefraData(loadFixture("data.bykle.10.json"), "4222", 10, 202512);

  it("represents a different suppression pattern than the mobbing sibling: the composite indicator is real, one underlying question is suppressed", () => {
    expect(rows).toHaveLength(4);
    const indicator = rows.find((r) => r.measure === "EUIndeks_1381");
    expect(indicator?.value).toBeCloseTo(4.1);
    const suppressed = rows.find((r) => r.measure === "EUSpoersmaal_Q6839");
    expect(suppressed?.value).toBeNull();
    const notSuppressed = rows.find((r) => r.measure === "EUSpoersmaal_Q6840");
    expect(notSuppressed?.value).toBeCloseTo(3.6);
  });
});

describe("parseStotteHjemmefraData — Svalbard (2100), real fixture, NOT suppressed here", () => {
  const rows = parseStotteHjemmefraData(loadFixture("data.svalbard.10.json"), "2100", 10, 202512);

  it("carries real data for every measure — a different result from the mobbing sibling's own (fully-suppressed) Svalbard fixture", () => {
    expect(rows).toHaveLength(4);
    expect(rows.every((r) => r.value !== null)).toBe(true);
    const indicator = rows.find((r) => r.measure === "EUIndeks_1381");
    expect(indicator?.value).toBeCloseTo(3.8);
  });
});

describe("parseStotteHjemmefraData — Utlandet, uspesifisert (2599), real fixture", () => {
  const rows = parseStotteHjemmefraData(loadFixture("data.utlandet.10.json"), "2599", 10, 202512);

  it("is a real, data-bearing region, not empty", () => {
    expect(rows).toHaveLength(4);
    const indicator = rows.find((r) => r.measure === "EUIndeks_1381");
    expect(indicator?.value).toBeCloseTo(4.1);
  });
});

describe("parseStotteHjemmefraData — Hægebostad (4226), 10th grade, the SAME empty region/grade pair the mobbing sibling found", () => {
  it("returns zero rows, not an error, confirming this is a real Hægebostad 2025-26 cohort fact, not report-specific", () => {
    const rows = parseStotteHjemmefraData(loadFixture("data.hagebostad.10.json"), "4226", 10, 202512);
    expect(rows).toEqual([]);
  });
});

describe("parseStotteHjemmefraData — error handling", () => {
  it("throws when the grade column is missing (TrinnID silently resolved wrong)", () => {
    const arendal10 = loadFixture("data.arendal.10.json");
    expect(() => parseStotteHjemmefraData(arendal10, "4203", 7, 202512)).toThrow(/does not carry the expected/);
  });

  it("throws for an unknown grade", () => {
    expect(() => parseStotteHjemmefraData(loadFixture("data.arendal.10.json"), "4203", 8, 202512)).toThrow(
      /unknown grade/,
    );
  });
});
