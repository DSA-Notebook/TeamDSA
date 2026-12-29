import { FONT_FAMILY } from "@excalidraw/common";
import { DEFAULT_CHART_COLOR_INDEX, getAllColorsSpecificShade } from "@excalidraw/common";
import type { ExcalidrawLineElement, NonDeleted } from "@excalidraw/element/types";
import { renderSpreadsheet } from "./charts";
import type { Spreadsheet } from "./charts";

describe("charts", () => {
  describe("renderSpreadsheet", () => {
    it("renders one closed polygon line per radar series", () => {
      const spreadsheet: Spreadsheet = {
        title: "Metric",
        labels: ["Speed", "Strength", "Agility", "Intelligence", "Stamina"],
        series: [
          { title: "Player A", values: [80, 65, 90, 70, 85] },
          { title: "Player B", values: [60, 85, 70, 88, 75] },
          { title: "Player C", values: [75, 70, 88, 92, 80] },
        ],
      };

      const elements = renderSpreadsheet("radar", spreadsheet, 0, 0);
      const seriesPolygons = elements!.filter(
        (element): element is NonDeleted<ExcalidrawLineElement> =>
          element.type === "line" &&
          "polygon" in element &&
          element.polygon === true &&
          element.strokeWidth === 2,
      );

      expect(seriesPolygons).toHaveLength(3);
      for (const polygon of seriesPolygons) {
        expect(polygon.points[0]).toEqual(
          polygon.points[polygon.points.length - 1],
        );
      }
    });

    it("normalizes multi-series radar values with global scale", () => {
      const spreadsheet: Spreadsheet = {
        title: "Scores",
        labels: ["alpha", "beta", "gamma", "delta", "epsilon"],
        series: [
          { title: "Series 1", values: [40000, 8300, 95400, 7820, 5000000] },
          { title: "Series 2", values: [76000, 3150, 51200, 4670, 60000] },
        ],
      };

      const elements = renderSpreadsheet("radar", spreadsheet, 0, 0);
      const seriesPolygons = elements!.filter(
        (element): element is NonDeleted<ExcalidrawLineElement> =>
          element.type === "line" &&
          "polygon" in element &&
          element.polygon === true &&
          element.strokeWidth === 2,
      );

      const series1 = seriesPolygons[0];
      const series2 = seriesPolygons[1];
      const getRadius = (point: readonly [number, number]) =>
        Math.hypot(point[0], point[1]);

      // On alpha axis, second series is about ~1.9x first series.
      const alphaRatio =
        getRadius(series2.points[0]!) / getRadius(series1.points[0]!);
      expect(alphaRatio).toBeCloseTo(76000 / 40000, 1);

      // On epsilon axis, first series should dominate strongly.
      const epsilonRatio =
        getRadius(series1.points[4]!) / getRadius(series2.points[4]!);
      expect(epsilonRatio).toBeGreaterThan(50);
    });

    // it("always renders radar step rings regardless of axis scale ratio", () => {
    //   const spreadsheet: Spreadsheet = {
    //     title: "Scores",
    //     labels: ["alpha", "beta", "gamma", "delta", "epsilon"],
    //     series: [
    //       { title: "Series 1", values: [40000, 8300, 95400, 7820, 5000000] },
    //       { title: "Series 2", values: [76000, 3150, 51200, 4670, 60000] },
    //     ],
    //   };

    //   const elements = renderSpreadsheet("radar", spreadsheet, 0, 0);
    //   const stepRings = elements!.filter(
    //     (element) =>
    //       element.type === "line" &&
    //       "polygon" in element &&
    //       element.polygon &&
    //       element.strokeStyle === "solid" &&
    //       element.strokeWidth === 1,
    //   );

    //   expect(stepRings).toHaveLength(4);
    // });

    it("uses log normalization for highly skewed single-series radar data", () => {
      const spreadsheet: Spreadsheet = {
        title: "Scores",
        labels: ["alpha", "beta", "gamma", "delta", "epsilon"],
        series: [
          {
            title: "Scores",
            values: [40000, 8300, 95400, 7820, 5000000],
          },
        ],
      };

      const elements = renderSpreadsheet("radar", spreadsheet, 0, 0);
      const seriesPolygons = elements!.filter(
        (element): element is NonDeleted<ExcalidrawLineElement> =>
          element.type === "line" &&
          "polygon" in element &&
          element.polygon === true &&
          element.strokeWidth === 2,
      );

      const polygon = seriesPolygons[0];
      const getRadius = (point: readonly [number, number]) =>
        Math.hypot(point[0], point[1]);

      const alphaRadius = getRadius(polygon.points[0]!);
      const epsilonRadius = getRadius(polygon.points[4]!);

      // With linear scaling this would collapse near 0; log keeps it visible.
      expect(alphaRadius).toBeGreaterThan(40);
      expect(epsilonRadius).toBeGreaterThan(alphaRadius);
    });

    it("does not render 0/max value labels for radar charts", () => {
      const spreadsheet: Spreadsheet = {
        title: "Scores",
        labels: ["alpha", "beta", "gamma", "delta", "epsilon"],
        series: [
          {
            title: "Scores",
            values: [40000, 8300, 95400, 7820, 5000000],
          },
        ],
      };

      const elements = renderSpreadsheet("radar", spreadsheet, 0, 0);
      const textElements = elements!.filter(
        (element) => element.type === "text",
      );

      expect(textElements.some((element) => element.text === "0")).toBe(false);
      expect(
        textElements.some(
          (element) =>
            element.text ===
            Math.max(...spreadsheet.series[0].values).toLocaleString(),
        ),
      ).toBe(false);
    });

    it("wraps long radar axis labels instead of ellipsifying", () => {
      const spreadsheet: Spreadsheet = {
        title: "Trait",
        labels: [
          "Physical Strength",
          "Swordsmanship",
          "Political Instinct",
          "Book Knowledge",
          "Strategic Thinking",
          "Charisma",
          "Courage",
          "Stubbornness",
          "Empathy",
          "Practical Survival Skills",
        ],
        series: [
          { title: "Dunk", values: [10, 8, 3, 2.5, 5, 7, 9, 8, 8, 9] },
          { title: "Egg", values: [2, 1, 9, 8, 9, 8, 7, 9, 8, 4] },
        ],
      };

      const elements = renderSpreadsheet("radar", spreadsheet, 0, 0);
      const textElements = elements!.filter(
        (element) => element.type === "text",
      );
      const wrappedAxisLabels = textElements.filter(
        (element) =>
          element.text.includes("\n") &&
          element.text !== "Trait" &&
          element.text !== "Dunk" &&
          element.text !== "Egg",
      );

      expect(wrappedAxisLabels.length).toBeGreaterThan(0);
      expect(
        wrappedAxisLabels.every(
          (element) =>
            typeof element.originalText === "string" &&
            !element.originalText.includes("\n"),
        ),
      ).toBe(true);
      expect(
        textElements.some(
          (element) => element.text.includes("...") && element.text !== "Dunk",
        ),
      ).toBe(false);
      expect(
        textElements.some(
          (element) =>
            element.originalText === "Stubbornness" &&
            !element.text.includes("\n") &&
            element.text === "Stubbornness",
        ),
      ).toBe(true);
      expect(
        textElements.some(
          (element) =>
            element.originalText === "Physical Strength" &&
            element.text.includes("Physical\nStrength"),
        ),
      ).toBe(true);

      const topLabel = textElements.find(
        (element) => element.originalText === "Physical Strength",
      );
      const topSpokeY = Math.min(
        ...elements!
          .filter(
            (element): element is NonDeleted<ExcalidrawLineElement> =>
              element.type === "line" &&
              "polygon" in element &&
              !element.polygon &&
              element.strokeStyle === "solid" &&
              element.strokeWidth === 1,
          )
          .map((element) => element.y + element.points[1][1]),
      );
      expect(topLabel).toBeDefined();
      expect(topLabel!.y + topLabel!.height).toBeLessThan(topSpokeY - 2);
    });

    it("renders radar title and series legend labels in Lilita One", () => {
      const spreadsheet: Spreadsheet = {
        title: "Trait",
        labels: ["Physical Strength", "Swordsmanship", "Strategy", "Charisma"],
        series: [
          { title: "Dunk", values: [10, 8, 5, 7] },
          { title: "Egg", values: [2, 1, 9, 8] },
        ],
      };

      const elements = renderSpreadsheet("radar", spreadsheet, 0, 0);
      const textElements = elements!.filter(
        (element) => element.type === "text",
      );
      const title = textElements.find((element) =>
        element.text.includes("Trait"),
      );
      const dunkLabel = textElements.find((element) => element.text === "Dunk");
      const eggLabel = textElements.find((element) => element.text === "Egg");

      expect(title?.fontFamily).toBe(FONT_FAMILY["Lilita One"]);
      expect(title?.originalText).toBe("Trait");
      expect(dunkLabel?.fontFamily).toBe(FONT_FAMILY["Lilita One"]);
      expect(eggLabel?.fontFamily).toBe(FONT_FAMILY["Lilita One"]);
    });

    it("positions radar title with vertical clearance above axis labels", () => {
      const spreadsheet: Spreadsheet = {
        title: "Trait",
        labels: [
          "Physical Strength",
          "Swordsmanship",
          "Political Instinct",
          "Book Knowledge",
          "Strategic Thinking",
          "Charisma",
          "Courage",
          "Stubbornness",
          "Empathy",
          "Practical Survival Skills",
        ],
        series: [
          { title: "Dunk", values: [10, 8, 3, 2.5, 5, 7, 9, 8, 8, 9] },
          { title: "Egg", values: [2, 1, 9, 8, 9, 8, 7, 9, 8, 4] },
        ],
      };

      const elements = renderSpreadsheet("radar", spreadsheet, 0, 0);
      const textElements = elements!.filter(
        (element) => element.type === "text",
      );
      const title = textElements.find(
        (element) => element.fontFamily === FONT_FAMILY["Lilita One"],
      );
      const axisLabels = textElements.filter(
        (element) =>
          element.fontFamily === FONT_FAMILY.Excalifont &&
          element.text !== "Dunk" &&
          element.text !== "Egg",
      );
      const topAxisLabelY = Math.min(...axisLabels.map((element) => element.y));

      expect(title).toBeDefined();
      expect(title!.y + title!.height).toBeLessThan(topAxisLabelY - 4);
    });

    it("spreads radar series colors across palette to avoid similar adjacent colors", () => {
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
      const elements = renderSpreadsheet("radar", spreadsheet, 0, 0);
      randomSpy.mockRestore();

      const seriesPolygons = elements!.filter(
        (element) =>
          element.type === "line" &&
          "polygon" in element &&
          element.polygon === true &&
          element.strokeWidth === 2,
      );
      const colorIndices = seriesPolygons.map((polygon) =>
        palette.findIndex((color) => color === polygon.strokeColor),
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

    it("positions series legend below the lowest axis label with clearance", () => {
      const spreadsheet: Spreadsheet = {
        title: "Trait",
        labels: [
          "Psychological Warfare",
          "Divine Favor",
          "Confidence",
          "Morale",
          "Armor Protection long wrapped label from above",
          "Accuracy",
          "Agility",
          "Weapon Reach",
        ],
        series: [
          { title: "David", values: [6, 7, 8, 9, 7, 8, 6, 9] },
          { title: "Goliath", values: [9, 3, 2, 6, 10, 2, 8, 1] },
        ],
      };

      const elements = renderSpreadsheet("radar", spreadsheet, 0, 0);
      const textElements = elements!.filter(
        (element) => element.type === "text",
      );
      const axisLabels = textElements.filter((element) =>
        spreadsheet.labels?.includes(element.originalText),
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
      expect(legendLabels.length).toBeGreaterThan(0);
      expect(legendTopY).toBeGreaterThan(axisBottomY + 2);
    });
  });
});
