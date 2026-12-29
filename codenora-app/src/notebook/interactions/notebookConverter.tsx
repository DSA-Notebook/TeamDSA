import React, { type Dispatch, type MutableRefObject, type SetStateAction } from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import type { DsaActionResult } from "../../dsa-mcp/useDsaMcpBridge";
import { revealNotebookArea } from "../notebookLayout";
import {
  buildToolCallForParsedItem,
  PARSED_TYPE_LABELS,
  parseDsaExampleInput,
  type ParsedExampleItem,
  type ParsedExampleTargetType,
} from "../exampleInputParser";
import type { NotebookBlock } from "../notebookTypes";
import { getEstimatedBlockHeight } from "../notebookUtils";

export interface ConverterState {
  anchorBlockId: string;
  items: ParsedExampleItem[];
  overrides: Record<string, ParsedExampleTargetType>;
}

export interface NotebookConverterParams {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
  blocksRef: MutableRefObject<readonly NotebookBlock[]>;
  converterState: ConverterState | null;
  setConverterState: Dispatch<SetStateAction<ConverterState | null>>;
  onExecuteDsaAction?: (
    toolName: string,
    args: Record<string, unknown>,
    dropClientPoint?: { clientX: number; clientY: number },
  ) => DsaActionResult;
}

export function createNotebookConverter({
  excalidrawAPI,
  blocksRef,
  converterState,
  setConverterState,
  onExecuteDsaAction,
}: NotebookConverterParams) {
  const openConverterForRaw = (anchorBlockId: string, raw: string) => {
    const items = parseDsaExampleInput(raw);
    if (items.length === 0) return;
    const overrides: Record<string, ParsedExampleTargetType> = {};
    for (const it of items) overrides[it.id] = it.targetType;
    setConverterState({ anchorBlockId, items, overrides });
  };

  const commitConverter = () => {
    if (!converterState || !onExecuteDsaAction) {
      setConverterState(null);
      return;
    }
    const anchorBlock = blocksRef.current.find(
      (b) => b.id === converterState.anchorBlockId,
    );
    const appState = excalidrawAPI?.getAppState?.() as
      | {
          offsetLeft?: number;
          offsetTop?: number;
          scrollX?: number;
          scrollY?: number;
          zoom?: { value?: number };
        }
      | undefined;

    const estimateItemHeight = (toolName: string) => {
      if (toolName === "create_variable") return 92;
      if (
        toolName === "create_tree" ||
        toolName === "create_graph" ||
        toolName === "create_dp_table"
      ) {
        return 240;
      }
      return 156;
    };

    const calls = converterState.items.map((item) =>
      buildToolCallForParsedItem(
        item,
        converterState.overrides[item.id] ?? item.targetType,
      ),
    );
    const totalBatchHeight = calls.reduce(
      (sum, c) => sum + estimateItemHeight(c.toolName),
      0,
    );

    let batchTopY = anchorBlock
      ? anchorBlock.y + getEstimatedBlockHeight(anchorBlock) + 92
      : 120;
    const batchLeftX = anchorBlock ? anchorBlock.x : 120;
    const batchRightX = batchLeftX + Math.max(anchorBlock?.width ?? 420, 400);

    if (anchorBlock) {
      // Shift below any sibling notebook blocks occupying the drop footprint
      for (let attempt = 0; attempt < 8; attempt++) {
        let maxCollidingBottom = -Infinity;
        for (const other of blocksRef.current) {
          if (other.id === anchorBlock.id) continue;
          const otherRight = other.x + other.width;
          const otherBottom =
            other.y +
            (other.kind === "section"
              ? other.height
              : getEstimatedBlockHeight(other));
          const xOverlap = other.x < batchRightX && otherRight > batchLeftX;
          const yOverlap =
            other.y < batchTopY + totalBatchHeight &&
            otherBottom > batchTopY - 24;
          if (xOverlap && yOverlap) {
            maxCollidingBottom = Math.max(maxCollidingBottom, otherBottom);
          }
        }
        if (maxCollidingBottom === -Infinity) break;
        batchTopY = maxCollidingBottom + 92;
      }
    }

    let inserted = false;
    const errors: string[] = [];
    let cursorY = batchTopY;
    calls.forEach((call) => {
      const isVar = call.toolName === "create_variable";
      const itemHeight = estimateItemHeight(call.toolName);
      let point;
      if (anchorBlock && appState) {
        const z = appState.zoom?.value || 1;
        // Compensate for useDsaMcpBridge dropClientPoint centering offsets
        const sceneX = batchLeftX + (isVar ? 80 : 120);
        const sceneY = cursorY + (isVar ? 24 : 36);
        const clientX =
          (sceneX + (appState.scrollX ?? 0)) * z + (appState.offsetLeft ?? 0);
        const clientY =
          (sceneY + (appState.scrollY ?? 0)) * z + (appState.offsetTop ?? 0);
        point = { clientX, clientY };
      }
      const result = point
        ? onExecuteDsaAction(call.toolName, call.args, point)
        : onExecuteDsaAction(call.toolName, call.args);
      if (result.ok) {
        inserted = true;
        cursorY += itemHeight;
      } else {
        errors.push(result.error || "Could not insert example");
      }
    });
    if (inserted && excalidrawAPI) {
      revealNotebookArea(excalidrawAPI, {
        x: Math.max(40, batchLeftX),
        y: Math.max(80, batchTopY) - 48,
        width: batchRightX - batchLeftX,
        height: cursorY - batchTopY + 48,
      });
    }
    if (errors.length) {
      excalidrawAPI?.setToast({ message: errors.join(" ") });
    }
    setConverterState(null);
  };

  const insertDsaItemsBesideBlock = (
    anchorBlock: NotebookBlock,
    items: ParsedExampleItem[],
    overrideType?: ParsedExampleTargetType,
  ) => {
    if (!onExecuteDsaAction || items.length === 0) return;
    const appState = excalidrawAPI?.getAppState?.() as
      | {
          offsetLeft?: number;
          offsetTop?: number;
          scrollX?: number;
          scrollY?: number;
          zoom?: { value?: number };
        }
      | undefined;

    const defaultLabelByType: Partial<Record<ParsedExampleTargetType, string>> =
      {
        linked_list: "head",
        stack: "stack",
        queue: "queue",
        tree: "root",
        dp_table: "grid",
        graph: "graph",
      };

    const startY = anchorBlock.y;
    let cursorY = startY;
    const targetX = anchorBlock.x + anchorBlock.width + 48;
    let anyInserted = false;
    items.forEach((item) => {
      const chosenType = overrideType ?? item.targetType;
      const resolvedName =
        overrideType &&
        item.id.startsWith("ex_array") &&
        defaultLabelByType[overrideType]
          ? defaultLabelByType[overrideType]!
          : item.name;
      const call = buildToolCallForParsedItem(
        { name: resolvedName, parsedValue: item.parsedValue },
        chosenType,
      );
      if (appState) {
        const z = appState.zoom?.value || 1;
        const isVar = call.toolName === "create_variable";
        const sceneX = targetX + (isVar ? 80 : 120);
        const sceneY = cursorY + (isVar ? 24 : 36);
        const clientX =
          (sceneX + (appState.scrollX ?? 0)) * z + (appState.offsetLeft ?? 0);
        const clientY =
          (sceneY + (appState.scrollY ?? 0)) * z + (appState.offsetTop ?? 0);
        if (
          onExecuteDsaAction(call.toolName, call.args, { clientX, clientY }).ok
        ) {
          anyInserted = true;
        }
      } else {
        if (onExecuteDsaAction(call.toolName, call.args).ok) {
          anyInserted = true;
        }
      }
      cursorY += call.toolName === "create_variable" ? 90 : 156;
    });
    if (anyInserted && excalidrawAPI) {
      revealNotebookArea(excalidrawAPI, {
        x: targetX,
        y: Math.max(40, startY - 36),
        width: 420,
        height: Math.max(120, cursorY - startY + 48),
      });
    }
  };

  const renderConverterPopover = (anchorBlockId: string) => {
    if (!converterState || converterState.anchorBlockId !== anchorBlockId)
      return null;
    return (
      <div
        className="nb-converter-popover"
        data-testid="nb-example-converter-popover"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <strong style={{ fontSize: 12, color: "var(--studio-text, #09090b)" }}>
            Review & insert on canvas
          </strong>
          <button
            type="button"
            className="nb-icon-btn"
            aria-label="Close converter"
            onClick={() => setConverterState(null)}
          >
            ×
          </button>
        </div>
        {converterState.items.map((item) => (
          <div key={item.id} className="nb-converter-row">
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontWeight: 600, color: "var(--studio-text, #18181b)" }}>
                {item.name}
              </div>
              <code>{item.preview}</code>
            </div>
            <select
              aria-label={`Structure type for ${item.name}`}
              data-testid={`nb-converter-type-${item.name}`}
              className="nb-converter-select"
              value={converterState.overrides[item.id] ?? item.targetType}
              onChange={(e) =>
                setConverterState((prev) =>
                  prev
                    ? {
                        ...prev,
                        overrides: {
                          ...prev.overrides,
                          [item.id]: e.target.value as ParsedExampleTargetType,
                        },
                      }
                    : null,
                )
              }
            >
              {item.suggestedTypes.map((tp) => (
                <option key={tp} value={tp}>
                  {PARSED_TYPE_LABELS[tp]}
                </option>
              ))}
            </select>
          </div>
        ))}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 6 }}>
          <button
            type="button"
            className="nb-icon-btn"
            onClick={() => setConverterState(null)}
          >
            Cancel
          </button>
          <button
            type="button"
            data-testid="nb-converter-insert-btn"
            className="nb-problem-create-btn"
            style={{
              marginTop: 0,
              background: "#2563eb",
              color: "#fff",
              borderColor: "#2563eb",
            }}
            onClick={commitConverter}
          >
            Insert on canvas
          </button>
        </div>
      </div>
    );
  };

  return {
    openConverterForRaw,
    commitConverter,
    insertDsaItemsBesideBlock,
    renderConverterPopover,
  };
}
