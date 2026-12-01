import { readFileSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { transformPlaywrightToFriendlyFormat } from "./convertPayloads.js";
import { processTestSuites } from "../dailyReportMethods/processing/processTestSuites.js";
import { calculateDailySummaryMetrics } from "./csvHandler.js";

const fixturePath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../__tests__/fixtures/playwright/nested-and-flaky.report.json",
);

describe("Playwright repro fixture", () => {
  beforeAll(() => {
    global.shadowConfigDetails = {
      teamNames: ["billing", "platform", "unicorns", "robots"],
      testTypes: ["api", "ui", "unit", "integration"],
      testCategories: [
        "smoke",
        "regression",
        "sanity",
        "exploratory",
        "functional",
      ],
    };
  });

  afterAll(() => {
    global.shadowConfigDetails = {};
  });

  it("reports all 16 results with failures, flaky tests, tags, and clean errors", async () => {
    const dataSet = JSON.parse(readFileSync(fixturePath, "utf8"));
    const testPayload = transformPlaywrightToFriendlyFormat(dataSet.suites);
    const entries = await processTestSuites(testPayload, true);

    expect(entries).toHaveLength(16);

    const byState = entries.reduce((acc, row) => {
      acc[row.state] = (acc[row.state] || 0) + 1;
      return acc;
    }, {});
    expect(byState).toEqual({
      passed: 10,
      failed: 2,
      flaky: 2,
      skipped: 2,
    });

    const failures = entries.filter((row) => row.state === "failed");
    expect(failures).toHaveLength(2);
    expect(
      failures.every((row) => row.testName.includes("fails at file level")),
    ).toBe(true);

    const flaky = entries.filter((row) => row.state === "flaky");
    expect(flaky).toHaveLength(2);
    expect(
      flaky.every((row) => row.testName.includes("flaky in nested describe")),
    ).toBe(true);

    const native = entries.filter((row) =>
      row.testName.includes("passes at file level with native tags"),
    );
    expect(native).toHaveLength(2);
    expect(native.every((row) => row.category === "regression")).toBe(true);
    expect(native.every((row) => row.team === "platform")).toBe(true);

    const fileLevelSmoke = entries.filter(
      (row) => row.team === "billing" && row.category === "smoke",
    );
    expect(fileLevelSmoke).toHaveLength(2);

    const bothTagged = entries.filter((row) =>
      row.testName.includes("covers both owners"),
    );
    expect(bothTagged).toHaveLength(2);
    expect(bothTagged.every((row) => row.team === "billing,platform")).toBe(
      true,
    );
    expect(
      bothTagged.every((row) => row.category === "smoke,regression"),
    ).toBe(true);

    failures.forEach((row) => {
      expect(row.error).toBeTruthy();
      expect(row.error).not.toMatch(/\u001b/);
      expect(row.error).toContain("expect(received).toBe(expected)");
    });

    // Item 5 is unchanged: Area is still the Playwright project name.
    expect(new Set(entries.map((row) => row.area))).toEqual(
      new Set(["desktop", "mobile"]),
    );

    const body = entries.map((entry) => [
      entry.area,
      entry.spec,
      entry.testName,
      entry.type,
      entry.category,
      entry.team,
      entry.priority,
      entry.status,
      entry.state,
      entry.manualTestId,
      entry.error,
      entry.speed,
    ]);
    const summary = calculateDailySummaryMetrics(body);
    const labelValue = (label) => {
      for (const row of summary) {
        const index = row.indexOf(label);
        if (index !== -1) return row[index + 1];
      }
      return undefined;
    };

    expect(summary[1][7]).toBe("# passed tests");
    expect(summary[1][8]).toBe("10 (63%)");
    expect(summary[2][7]).toBe("# failed tests");
    expect(summary[2][8]).toBe("2 (13%)");
    expect(summary[3][7]).toBe("# flaky tests");
    expect(summary[3][8]).toBe("2 (13%)");
    expect(summary[4][7]).toBe("# skipped/pending tests");
    expect(summary[4][8]).toBe("2 (13%)");
    expect(summary[5][7]).toBe("# total tests");
    expect(summary[5][8]).toBe("16");
    expect(labelValue("# billing tests passed")).toBe("4 of 4 - (100%)");
    expect(labelValue("# platform tests passed")).toBe("6 of 6 - (100%)");
    expect(labelValue("# smoke tests passed")).toBe("4 of 4 - (100%)");
    expect(labelValue("# regression tests passed")).toBe("6 of 6 - (100%)");
    expect(labelValue("# billing,platform tests passed")).toBeUndefined();
  });
});
