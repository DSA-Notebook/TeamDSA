/**
 * Mathematical Visualization Library — SMART ZERO Phase III
 *
 * Reusable, structured, editable mathematical primitives:
 * - Coordinate Planes (Cartesian axes, gridlines, ticks, scaling, labels)
 * - Number Lines (horizontal/vertical, fractions/decimals, intervals, points, ranges)
 * - Function Graphs (linear, quadratic, polynomial, exp, log, trig, piecewise, tangents)
 * - Vector Visualization (components, magnitude, direction, add/subtract/resultant)
 * - Geometric Elements (points, segments, lines, rays, angles, circles, polygons, parallel/perp)
 * - Mathematical Annotations (formula blocks, equation containers, callouts, highlights)
 */

export type { MathBounds, MathPrimitiveResult } from "./math/shared";

export {
  createCoordinatePlane,
  evaluateMathFunction,
  createFunctionGraph,
} from "./math/coordinate-and-functions";
export type {
  CoordinatePlaneProps,
  MathFunctionKind,
  FunctionCurveSpec,
  FunctionGraphProps,
} from "./math/coordinate-and-functions";

export { createNumberLine } from "./math/number-line";
export type { NumberLineProps } from "./math/number-line";

export { createVectorVisualization } from "./math/vectors";
export type {
  VectorSpec,
  VectorVisualizationProps,
} from "./math/vectors";

export {
  createGeometricElement,
  createMathAnnotation,
  updateMathVisualization,
} from "./math/geometry-and-annotations";
export type {
  GeometricKind,
  GeometricElementProps,
  MathAnnotationProps,
} from "./math/geometry-and-annotations";
