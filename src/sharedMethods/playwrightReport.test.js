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

  it("reports all 14 results with failures, flaky tests, tags, and clean errors", async () => {
    const dataSet = JSON.parse(readFileSync(fixturePath, "utf8"));
    const testPayload = transformPlaywrightToFriendlyFormat(dataSet.suites);
    const entries = await processTestSuites(testPayload, true);

    expect(entries).toHaveLength(14);

    const byState = entries.reduce((acc, row) => {
      acc[row.state] = (acc[row.state] || 0) + 1;
      return acc;
    }, {});
    expect(byState).toEqual({
      passed: 8,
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
    expect(summary[1][7]).toBe("# passed tests");
    expect(summary[1][8]).toBe("8 (57%)");
    expect(summary[2][7]).toBe("# failed tests");
    expect(summary[2][8]).toBe("2 (14%)");
    expect(summary[3][7]).toBe("# flaky tests");
    expect(summary[3][8]).toBe("2 (14%)");
    expect(summary[4][7]).toBe("# skipped/pending tests");
    expect(summary[4][8]).toBe("2 (14%)");
    expect(summary[5][7]).toBe("# total tests");
    expect(summary[5][8]).toBe("14");
  });
});
