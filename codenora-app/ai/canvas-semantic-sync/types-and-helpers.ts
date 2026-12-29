/**
 * Manual override types and semantic-key helper functions for canvas/model sync.
 */

import type { ExcalidrawElement } from "@excalidraw/element/types";

export interface ManualEntityOverride {
  semanticId: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  strokeColor?: string;
  backgroundColor?: string;
  opacity?: number;
  locked?: boolean;
  groupIds?: readonly string[];
  text?: string;
  label?: string;
  value?: unknown;
  visualElementType?: string;
  visualProps?: Record<string, unknown>;
  editedAtStep: number;
  fields: string[];
  updatedAt: number;
}

export interface ManualConnectorOverride {
  id: string;
  startBinding?: any;
  endBinding?: any;
  points?: any;
  x?: number;
  y?: number;
  strokeColor?: string;
  strokeStyle?: string;
  label?: string;
  updatedAt: number;
}

export interface ManualCanvasOverrides {
  modifiedEntities: Map<string, ManualEntityOverride>;
  deletedEntityIds: Set<string>;
  userElements: ExcalidrawElement[];
  modifiedConnectors: Map<string, ManualConnectorOverride>;
  conflicts: Array<{
    semanticId: string;
    stepIndex: number;
    reason: string;
    timestamp: number;
  }>;
}

export function createEmptyManualOverrides(): ManualCanvasOverrides {
  return {
    modifiedEntities: new Map(),
    deletedEntityIds: new Set(),
    userElements: [],
    modifiedConnectors: new Map(),
    conflicts: [],
  };
}

export function getSemanticKey(el: ExcalidrawElement): string {
  const raw =
    (el.customData?.semanticId as string | undefined) ||
    (el.customData?.dslId as string | undefined);
  if (!raw) return el.id;
  return raw.replace(/-(?:val|idx|label|group|box|bg|divider)$/, "");
}

export function isManagedAiElement(el: ExcalidrawElement): boolean {
  if (el.customData?.isDsaMcp) {
    return false;
  }
  return Boolean(
    el.customData?.dslId ||
      el.customData?.semanticId ||
      el.customData?.isAiTeaching ||
      el.customData?.isAI,
  );
}
