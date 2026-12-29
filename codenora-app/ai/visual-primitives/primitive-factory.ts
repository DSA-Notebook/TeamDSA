/**
 * Visual Primitive Factory
 *
 * Maps abstract semantic entities to concrete Cognora visual primitives on the Excalidraw canvas.
 * Encapsulates primitive creation and in-place updates while preserving stable element identities.
 */

export { sanitizeDisplayLabel } from "./factory/shared";
export type { RenderedPrimitive } from "./factory/shared";
export { createVisualPrimitive } from "./factory/create-primitive";
export { updateVisualPrimitive } from "./factory/update-primitive";
