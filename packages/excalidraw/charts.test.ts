import {
  isSpreadsheetValidForChartType,
  tryParseCells,
  tryParseNumber,
} from "./charts";
import type { Spreadsheet } from "./charts";

describe("charts", () => {
  describe("tryParseNumber", () => {
    it.each<[string, number]>([
      ["1", 1],
      ["0", 0],
      ["-1", -1],
      ["0.1", 0.1],
      [".1", 0.1],
      ["1.", 1],
      ["424.", 424],
      ["$1", 1],
      ["-.1", -0.1],
      ["-$1", -1],
      ["$-1", -1],
    ])("should correctly identify %s as numbers", (given, expected) => {
      expect(tryParseNumber(given)).toEqual(expected);
    });

    it.each<[string]>([["a"], ["$"], ["$a"], ["-$a"]])(
      "should correctly identify %s as not a number",
      (given) => {
        expect(tryParseNumber(given)).toBeNull();
      },
    );
  });

  describe("tryParseCells", () => {
    it("Successfully parses a spreadsheet", () => {
      const spreadsheet = [
        ["time", "value"],
        ["01:00", "61"],
        ["02:00", "-60"],
        ["03:00", "85"],
        ["04:00", "-67"],
        ["05:00", "54"],
        ["06:00", "95"],
      ];

      const result = tryParseCells(spreadsheet);

      expect(result.ok).toBe(true);

      const { title, labels, series } = (
        result as { ok: true; data: Spreadsheet }
      ).data;

      expect(title).toEqual("value");
      expect(labels).toEqual([
        "01:00",
        "02:00",
        "03:00",
        "04:00",
        "05:00",
        "06:00",
      ]);
      expect(series).toEqual([
        { title: "value", values: [61, -60, 85, -67, 54, 95] },
      ]);
    });

    it("Uses the second column as the label if it is not a number", () => {
      const spreadsheet = [
        ["time", "value"],
        ["01:00", "61"],
        ["02:00", "-60"],
        ["03:00", "85"],
        ["04:00", "-67"],
        ["05:00", "54"],
        ["06:00", "95"],
      ];

      const result = tryParseCells(spreadsheet);

      expect(result.ok).toBe(true);

      const { title, labels, series } = (
        result as { ok: true; data: Spreadsheet }
      ).data;

      expect(title).toEqual("value");
      expect(labels).toEqual([
        "01:00",
        "02:00",
        "03:00",
        "04:00",
        "05:00",
        "06:00",
      ]);
      expect(series).toEqual([
        { title: "value", values: [61, -60, 85, -67, 54, 95] },
      ]);
    });

    it("treats the first column as labels if both columns are numbers", () => {
      const spreadsheet = [
        ["time", "value"],
        ["01", "61"],
        ["02", "-60"],
        ["03", "85"],
        ["04", "-67"],
        ["05", "54"],
        ["06", "95"],
      ];

      const result = tryParseCells(spreadsheet);

      expect(result.ok).toBe(true);

      const { title, labels, series } = (
        result as { ok: true; data: Spreadsheet }
      ).data;

      expect(title).toEqual("value");
      expect(labels).toEqual(["01", "02", "03", "04", "05", "06"]);
      expect(series).toEqual([
        { title: "value", values: [61, -60, 85, -67, 54, 95] },
      ]);
    });

    it("parses multi-series cells for radar charts", () => {
      const spreadsheet = [
        ["Metric", "Player A", "Player B", "Player C"],
        ["Speed", "80", "60", "75"],
        ["Strength", "65", "85", "70"],
        ["Agility", "90", "70", "88"],
        ["Intelligence", "70", "88", "92"],
        ["Stamina", "85", "75", "80"],
      ];

      const result = tryParseCells(spreadsheet);

      expect(result.ok).toBe(true);

      const parsed = (result as { ok: true; data: Spreadsheet }).data;

      expect(parsed.title).toEqual("Metric");
      expect(parsed.labels).toEqual([
        "Speed",
        "Strength",
        "Agility",
        "Intelligence",
        "Stamina",
      ]);
      expect(parsed.series).toEqual([
        { title: "Player A", values: [80, 65, 90, 70, 85] },
        { title: "Player B", values: [60, 85, 70, 88, 75] },
        { title: "Player C", values: [75, 70, 88, 92, 80] },
      ]);
    });

    it("treats first row as title+series headers only when all cells are non-numeric", () => {
      const spreadsheet = [
        ["Trait", "10", "20"],
        ["Physical Strength", "4", "8"],
        ["Strategy", "6", "9"],
        ["Charisma", "7", "5"],
      ];

      const result = tryParseCells(spreadsheet);
      expect(result.ok).toBe(true);

      const parsed = (result as { ok: true; data: Spreadsheet }).data;

      expect(parsed.title).toBeNull();
      expect(parsed.labels?.[0]).toEqual("Trait");
      expect(parsed.series[0].title).toEqual("Series 1");
      expect(parsed.series[1].title).toEqual("Series 2");
    });

    it("supports header row with series labels but no chart title", () => {
      const spreadsheet = [
        ["", "Dunk", "Egg"],
        ["Physical Strength", "10", "2"],
        ["Swordsmanship", "8", "1"],
        ["Political Instinct", "3", "9"],
      ];

      const result = tryParseCells(spreadsheet);
      expect(result.ok).toBe(true);

      const parsed = (result as { ok: true; data: Spreadsheet }).data;

      expect(parsed.title).toBeNull();
      expect(parsed.labels).toEqual([
        "Physical Strength",
        "Swordsmanship",
        "Political Instinct",
      ]);
      expect(parsed.series).toEqual([
        { title: "Dunk", values: [10, 8, 3] },
        { title: "Egg", values: [2, 1, 9] },
      ]);
    });

    it("parses 2-row multi-series data with header row", () => {
      const spreadsheet = [
        ["trait", "Dunk", "Egg"],
        ["Physical Strength", "10", "2"],
        ["Swordsmanship skill", "8", "1"],
      ];

      const result = tryParseCells(spreadsheet);
      expect(result.ok).toBe(true);

      const parsed = (result as { ok: true; data: Spreadsheet }).data;

      expect(parsed.title).toEqual("trait");
      expect(parsed.labels).toEqual([
        "Physical Strength",
        "Swordsmanship skill",
      ]);
      expect(parsed.series).toEqual([
        { title: "Dunk", values: [10, 8] },
        { title: "Egg", values: [2, 1] },
      ]);
    });

    it("parses 2-row multi-series data without header and keeps first column as labels", () => {
      const spreadsheet = [
        ["Physical Strength", "10", "2"],
        ["Swordsmanship skill", "8", "1"],
      ];

      const result = tryParseCells(spreadsheet);
      expect(result.ok).toBe(true);

      const parsed = (result as { ok: true; data: Spreadsheet }).data;

      expect(parsed.title).toBeNull();
      expect(parsed.labels).toEqual([
        "Physical Strength",
        "Swordsmanship skill",
      ]);
      expect(parsed.series).toEqual([
        { title: "Series 1", values: [10, 8] },
        { title: "Series 2", values: [2, 1] },
      ]);
    });

    it("always interprets 2-column data as label in first column and numeric value in second", () => {
      const spreadsheet = [
        ["10", "2"],
        ["8", "Swordsmanship skill"],
        ["6", "3"],
      ];

      const result = tryParseCells(spreadsheet);
      expect(result).toEqual({
        ok: false,
        reason: "Value is not numeric",
      });
    });
  });

  describe("isSpreadsheetValidForChartType", () => {
    it("rejects radar charts with only 2 dimensions", () => {
      const spreadsheet: Spreadsheet = {
        title: "trait",
        labels: ["Physical Strength", "Swordsmanship skill"],
        series: [
          { title: "Dunk", values: [10, 8] },
          { title: "Egg", values: [2, 1] },
        ],
      };

      expect(isSpreadsheetValidForChartType(spreadsheet, "radar")).toBe(false);
      expect(isSpreadsheetValidForChartType(spreadsheet, "bar")).toBe(true);
      expect(isSpreadsheetValidForChartType(spreadsheet, "line")).toBe(true);
    });

    it("accepts radar charts with 3 or more dimensions", () => {
      const spreadsheet: Spreadsheet = {
        title: "trait",
        labels: [
          "Physical Strength",
          "Swordsmanship skill",
          "Political Instinct",
        ],
        series: [
          { title: "Dunk", values: [10, 8, 3] },
          { title: "Egg", values: [2, 1, 9] },
        ],
      };

      expect(isSpreadsheetValidForChartType(spreadsheet, "radar")).toBe(true);
    });
  });
});
