import { DEFAULT_CHART_COLOR_INDEX, getAllColorsSpecificShade } from "@excalidraw/common";
import type { ExcalidrawLineElement, ExcalidrawTextElement, NonDeleted } from "@excalidraw/element/types";
import { renderSpreadsheet, tryParseCells } from "./charts";
import type { Spreadsheet } from "./charts";

describe("charts", () => {
  const getRotatedBounds = (element: ExcalidrawTextElement) => {
    const cos = Math.abs(Math.cos(element.angle));
    const sin = Math.abs(Math.sin(element.angle));
    const rotatedWidth = element.width * cos + element.height * sin;
    const rotatedHeight = element.width * sin + element.height * cos;
    const centerX = element.x + element.width / 2;
    const centerY = element.y + element.height / 2;
    return {
      left: centerX - rotatedWidth / 2,
      right: centerX + rotatedWidth / 2,
      top: centerY - rotatedHeight / 2,
      bottom: centerY + rotatedHeight / 2,
      centerX,
    };
  };

  describe("renderSpreadsheet", () => {
    it("renders grouped bars and legend for multi-series bar charts", () => {
      const spreadsheet: Spreadsheet = {
        title: "Trait",
        labels: ["A", "B", "C", "D", "E"],
        series: [
          { title: "Dunk", values: [10, 8, 3, 2.5, 5] },
          { title: "Egg", values: [2, 1, 9, 8, 9] },
          { title: "Aerion", values: [7, 8, 7, 4, 5] },
        ],
      };

      const elements = renderSpreadsheet("bar", spreadsheet, 0, 0);
      const bars = elements!.filter(
        (element) =>
          element.type === "rectangle" &&
          element.strokeWidth === 1 &&
          element.opacity === 100 &&
          !element.roundness,
      );
      const textElements = elements!.filter(
        (element) => element.type === "text",
      );
      const axisLabels = textElements.filter((element) =>
        spreadsheet.labels?.includes(element.originalText || ""),
      );
      const legendLabels = textElements.filter((element) =>
        spreadsheet.series.some(
          (series) => series.title === element.originalText,
        ),
      );

      const axisBottomY = Math.max(
        ...axisLabels.map((axisLabel) => axisLabel.y + axisLabel.height),
      );
      const legendTopY = Math.min(
        ...legendLabels.map((legendLabel) => legendLabel.y),
      );

      expect(bars).toHaveLength(
        spreadsheet.series.length * spreadsheet.series[0].values.length,
      );
      expect(legendLabels).toHaveLength(spreadsheet.series.length);
      expect(legendTopY).toBeGreaterThan(axisBottomY + 2);
    });

    it("spreads grouped bar series colors across palette", () => {
      const palette = getAllColorsSpecificShade(DEFAULT_CHART_COLOR_INDEX);
      const spreadsheet: Spreadsheet = {
        title: "Trait",
        labels: ["A", "B", "C", "D", "E"],
        series: [
          { title: "S1", values: [1, 2, 3, 4, 5] },
          { title: "S2", values: [2, 3, 4, 5, 1] },
          { title: "S3", values: [3, 4, 5, 1, 2] },
          { title: "S4", values: [4, 5, 1, 2, 3] },
        ],
      };

      const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0);
      const elements = renderSpreadsheet("bar", spreadsheet, 0, 0);
      randomSpy.mockRestore();

      const bars = elements!.filter(
        (element) =>
          element.type === "rectangle" &&
          element.strokeWidth === 1 &&
          element.opacity === 100 &&
          !element.roundness,
      );
      const uniqueColors = Array.from(
        new Set(bars.map((bar) => bar.backgroundColor)),
      );
      const colorIndices = uniqueColors.map((color) =>
        palette.findIndex((paletteColor) => paletteColor === color),
      );

      expect(uniqueColors).toHaveLength(spreadsheet.series.length);
      expect(colorIndices.every((index) => index >= 0)).toBe(true);

      const circularDistance = (first: number, second: number) => {
        const absoluteDistance = Math.abs(first - second);
        return Math.min(absoluteDistance, palette.length - absoluteDistance);
      };
      const minDistance = Math.min(
        ...colorIndices.flatMap((index, i) =>
          colorIndices
            .slice(i + 1)
            .map((other) => circularDistance(index, other)),
        ),
      );
      expect(minDistance).toBeGreaterThan(1);
    });

    it("renders grouped bars for parsed multi-series cells without header row", () => {
      const cells = [
        ["Physical Strength", "10", "2", "7"],
        ["Swordsmanship", "8", "1", "8"],
        ["Political Instinct", "3", "9", "7"],
        ["Book Knowledge", "2.5", "8", "4"],
      ];
      const parsedResult = tryParseCells(cells);
      expect(parsedResult.ok).toBe(true);
      const parsedSpreadsheet = (
        parsedResult as {
          ok: true;
          data: Spreadsheet;
        }
      ).data;

      const elements = renderSpreadsheet("bar", parsedSpreadsheet, 0, 0);
      const bars = elements!.filter(
        (element) =>
          element.type === "rectangle" &&
          element.strokeWidth === 1 &&
          element.opacity === 100 &&
          !element.roundness,
      );
      const textElements = elements!.filter(
        (element) => element.type === "text",
      );
      const legendLabels = textElements
        .map((element) => element.originalText)
        .filter((text): text is string => typeof text === "string");

      expect(bars).toHaveLength(
        parsedSpreadsheet.series[0].values.length *
          parsedSpreadsheet.series.length,
      );
      expect(legendLabels).toContain("Series 1");
      expect(legendLabels).toContain("Series 2");
      expect(legendLabels).toContain("Series 3");
    });

    it("makes multi-series bar charts wider than single-series bar charts", () => {
      const singleSeries: Spreadsheet = {
        title: "Trait",
        labels: ["A", "B", "C", "D"],
        series: [{ title: "Trait", values: [10, 8, 3, 2.5] }],
      };
      const multiSeries: Spreadsheet = {
        title: "Trait",
        labels: ["A", "B", "C", "D"],
        series: [
          { title: "Dunk", values: [10, 8, 3, 2.5] },
          { title: "Egg", values: [2, 1, 9, 8] },
          { title: "Aerion", values: [7, 8, 7, 4] },
        ],
      };

      const singleElements = renderSpreadsheet("bar", singleSeries, 0, 0);
      const multiElements = renderSpreadsheet("bar", multiSeries, 0, 0);
      const getXAxisWidth = (elements: ReturnType<typeof renderSpreadsheet>) =>
        elements!.find(
          (element): element is NonDeleted<ExcalidrawLineElement> =>
            element.type === "line" &&
            element.strokeStyle === "solid" &&
            element.points[0][1] === 0 &&
            element.points[1][1] === 0 &&
            element.points[1][0] > 0,
        )?.width || 0;

      expect(getXAxisWidth(multiElements)).toBeGreaterThan(
        getXAxisWidth(singleElements),
      );
    });

    it("makes multi-series line charts wider than single-series line charts", () => {
      const singleSeries: Spreadsheet = {
        title: "Trait",
        labels: ["A", "B", "C", "D"],
        series: [{ title: "Trait", values: [10, 8, 3, 2.5] }],
      };
      const multiSeries: Spreadsheet = {
        title: "Trait",
        labels: ["A", "B", "C", "D"],
        series: [
          { title: "Dunk", values: [10, 8, 3, 2.5] },
          { title: "Egg", values: [2, 1, 9, 8] },
          { title: "Aerion", values: [7, 8, 7, 4] },
        ],
      };

      const singleElements = renderSpreadsheet("line", singleSeries, 0, 0);
      const multiElements = renderSpreadsheet("line", multiSeries, 0, 0);
      const getXAxisWidth = (elements: ReturnType<typeof renderSpreadsheet>) =>
        elements!.find(
          (element): element is NonDeleted<ExcalidrawLineElement> =>
            element.type === "line" &&
            element.strokeStyle === "solid" &&
            element.points[0][1] === 0 &&
            element.points[1][1] === 0 &&
            element.points[1][0] > 0,
        )?.width || 0;

      expect(getXAxisWidth(multiElements)).toBeGreaterThan(
        getXAxisWidth(singleElements),
      );
    });

    it("wraps grouped bar labels with spaces and still ellipsifies long single words", () => {
      const spreadsheet: Spreadsheet = {
        title: "Trait",
        labels: [
          "Supercalifragilisticexpialidocious",
          "Data Flow",
          "Logic Layer",
        ],
        series: [
          { title: "Dunk", values: [8, 3, 2.5] },
          { title: "Egg", values: [1, 9, 8] },
          { title: "Aerion", values: [8, 7, 4] },
        ],
      };

      const elements = renderSpreadsheet("bar", spreadsheet, 0, 0);
      const longWordLabel = elements!.find(
        (element): element is NonDeleted<ExcalidrawTextElement> =>
          element.type === "text" &&
          Math.abs(element.angle) > 0 &&
          element.text.includes("..."),
      );
      const spacedLabels = elements!.filter(
        (element): element is NonDeleted<ExcalidrawTextElement> =>
          element.type === "text" &&
          (element.originalText === "Data Flow" ||
            element.originalText === "Logic Layer"),
      );

      expect(longWordLabel).toBeDefined();
      expect(longWordLabel?.text).toContain("...");
      expect(longWordLabel?.originalText).toBe(longWordLabel?.text);
      expect(
        (longWordLabel?.text || "").replace("...", "").length,
      ).toBeGreaterThan(0);
      expect(spacedLabels.some((label) => label.text.includes("\n"))).toBe(
        true,
      );
      expect(
        spacedLabels.every(
          (label) => !!label.originalText && !label.originalText.includes("\n"),
        ),
      ).toBe(true);
    });

    it("keeps single-series bar x-axis labels below axis and avoids neighbor overlap", () => {
      const spreadsheet: Spreadsheet = {
        title: "Dunk",
        labels: [
          "Physical Strength",
          "Swordsmanship",
          "Political Instinct",
          "Book Knowledge",
          "Strategic Thinking",
          "charisma",
          "courage",
          "Stubbornness",
          "Empathy",
          "Practical Survival Skills",
        ],
        series: [{ title: "Dunk", values: [10, 8, 3, 2.5, 5, 7, 9, 8, 8, 9] }],
      };

      const elements = renderSpreadsheet("bar", spreadsheet, 0, 0);
      const axisLabels = elements!.filter(
        (element): element is NonDeleted<ExcalidrawTextElement> =>
          element.type === "text" && Math.abs(element.angle) > 0,
      );

      expect(axisLabels).toHaveLength(spreadsheet.labels!.length);

      const bounds = axisLabels.map(getRotatedBounds);
      for (const bound of bounds) {
        expect(bound.top).toBeGreaterThan(0);
      }

      const sortedBounds = bounds.sort(
        (left, right) => left.centerX - right.centerX,
      );
      for (let index = 1; index < sortedBounds.length; index++) {
        expect(sortedBounds[index - 1].right).toBeLessThanOrEqual(
          sortedBounds[index].left + 2,
        );
      }
    });

    it("renders one line per series and one dot per data point for multi-series line charts", () => {
      const spreadsheet: Spreadsheet = {
        title: "Scores",
        labels: ["alpha", "beta", "gamma", "delta", "epsilon"],
        series: [
          { title: "Team A", values: [42150, 8300, 95400, 7820, 310500] },
          { title: "Team B", values: [63400, 3150, 51200, 4670, 125800] },
        ],
      };

      const elements = renderSpreadsheet("line", spreadsheet, 0, 0);
      const seriesLines = elements!.filter(
        (element): element is NonDeleted<ExcalidrawLineElement> =>
          element.type === "line" && element.strokeWidth === 2,
      );
      const dots = elements!.filter(
        (element) => element.type === "ellipse" && element.strokeWidth === 2,
      );

      expect(seriesLines).toHaveLength(spreadsheet.series.length);
      expect(dots).toHaveLength(
        spreadsheet.series.length * spreadsheet.series[0].values.length,
      );
    });

    it("spreads line series colors across palette to avoid similar adjacent colors", () => {
      const palette = getAllColorsSpecificShade(DEFAULT_CHART_COLOR_INDEX);
      const spreadsheet: Spreadsheet = {
        title: "Trait",
        labels: ["A", "B", "C", "D", "E"],
        series: [
          { title: "S1", values: [1, 2, 3, 4, 5] },
          { title: "S2", values: [2, 3, 4, 5, 1] },
          { title: "S3", values: [3, 4, 5, 1, 2] },
          { title: "S4", values: [4, 5, 1, 2, 3] },
        ],
      };

      const randomSpy = vi.spyOn(Math, "random").mockReturnValue(0);
      const elements = renderSpreadsheet("line", spreadsheet, 0, 0);
      randomSpy.mockRestore();

      const seriesLines = elements!.filter(
        (element) => element.type === "line" && element.strokeWidth === 2,
      );
      const colorIndices = seriesLines.map((line) =>
        palette.findIndex((color) => color === line.strokeColor),
      );

      expect(colorIndices.every((index) => index >= 0)).toBe(true);

      const circularDistance = (first: number, second: number) => {
        const absoluteDistance = Math.abs(first - second);
        return Math.min(absoluteDistance, palette.length - absoluteDistance);
      };
      const minDistance = Math.min(
        ...colorIndices.flatMap((index, i) =>
          colorIndices
            .slice(i + 1)
            .map((other) => circularDistance(index, other)),
        ),
      );

      expect(minDistance).toBeGreaterThan(1);
    });

    it("uses colorSeed to deterministically pick chart colors", () => {
      const spreadsheet: Spreadsheet = {
        title: "Trait",
        labels: ["A", "B", "C", "D"],
        series: [
          { title: "S1", values: [1, 2, 3, 4] },
          { title: "S2", values: [4, 3, 2, 1] },
          { title: "S3", values: [2, 3, 4, 1] },
        ],
      };

      const getSeriesLineColors = (seed: number) => {
        const elements = renderSpreadsheet("line", spreadsheet, 0, 0, seed);
        return elements!
          .filter(
            (element): element is NonDeleted<ExcalidrawLineElement> =>
              element.type === "line" && element.strokeWidth === 2,
          )
          .map((line) => line.strokeColor);
      };

      expect(getSeriesLineColors(0.125)).toEqual(getSeriesLineColors(0.125));
      expect(getSeriesLineColors(0.125)).not.toEqual(
        getSeriesLineColors(0.875),
      );
    });

    it("renders multi-series line legend below axis labels with clearance", () => {
      const spreadsheet: Spreadsheet = {
        title: "Scores",
        labels: ["alpha", "beta", "gamma", "delta", "epsilon"],
        series: [
          { title: "Team A", values: [42150, 8300, 95400, 12600, 310500] },
          { title: "Team B", values: [63400, 3150, 51200, 9200, 125800] },
        ],
      };

      const elements = renderSpreadsheet("line", spreadsheet, 0, 0);
      const textElements = elements!.filter(
        (element) => element.type === "text",
      );
      const axisLabels = textElements.filter((element) =>
        spreadsheet.labels?.includes(element.originalText || ""),
      );
      const legendLabels = textElements.filter((element) =>
        spreadsheet.series.some(
          (series) => series.title === element.originalText,
        ),
      );

      const axisBottomY = Math.max(
        ...axisLabels.map((axisLabel) => axisLabel.y + axisLabel.height),
      );
      const legendTopY = Math.min(
        ...legendLabels.map((legendLabel) => legendLabel.y),
      );

      expect(axisLabels.length).toBeGreaterThan(0);
      expect(legendLabels.length).toBe(2);
      expect(legendTopY).toBeGreaterThan(axisBottomY + 2);
    });

    it("keeps multi-series line x-axis labels below axis and avoids neighbor overlap", () => {
      const spreadsheet: Spreadsheet = {
        title: "trait",
        labels: [
          "Physical Strength",
          "Swordsmanship",
          "Political Instinct",
          "Book Knowledge",
          "Strategic Thinking",
          "charisma",
          "courage",
          "Stubbornness",
          "Empathy",
          "Practical Survival Skills",
        ],
        series: [
          { title: "Dunk", values: [10, 8, 3, 2.5, 5, 7, 9, 8, 8, 9] },
          { title: "Egg", values: [2, 1, 9, 8, 9, 8, 7, 9, 8, 4] },
        ],
      };

      const elements = renderSpreadsheet("line", spreadsheet, 0, 0);
      const axisLabels = elements!.filter(
        (element): element is NonDeleted<ExcalidrawTextElement> =>
          element.type === "text" && Math.abs(element.angle) > 0,
      );

      expect(axisLabels).toHaveLength(spreadsheet.labels!.length);

      const bounds = axisLabels.map(getRotatedBounds);
      for (const bound of bounds) {
        expect(bound.top).toBeGreaterThan(0);
      }

      const sortedBounds = bounds.sort(
        (left, right) => left.centerX - right.centerX,
      );
      for (let index = 1; index < sortedBounds.length; index++) {
        expect(sortedBounds[index - 1].right).toBeLessThanOrEqual(
          sortedBounds[index].left + 2,
        );
      }
    });
  });
});
