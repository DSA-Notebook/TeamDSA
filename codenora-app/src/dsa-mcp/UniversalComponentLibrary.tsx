/**
 * DSA Notebook — Universal Component Library (Stitch Design System)
 *
 * Left-side primary drawing-tool and component library:
 *   - Special Elements (QUESTION drag-only, EXPLANATION)
 *   - Selection & Nav (Select, Hand, Lock, Multi)
 *   - Basic Shapes (Rectangle, Rounded, Circle, Diamond, Triangle, Hexagon)
 *   - Lines & Connectors (Line, Arrow, Bi-Arrow, Connector)
 *   - Drawing (Pencil, Eraser)
 *   - Text & Annotation (Text, Callout, Heading, Mono)
 *   - Containers & Grids (Frame, Grid, Region, Divider)
 *   - Media (Image, Link)
 *
 * Preserves full underlying UDVE capabilities inside a collapsed secondary
 * section ("More Elements · UDVE"). Every standalone icon button and tool icon
 * uses crisp circular geometry (border-radius: 50%) with subtle purple states.
 */

import React, { useEffect, useState } from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { SZ_LAYERS } from "../platform/constants/layers";
import type { DsaNotebookState } from "../../../server/dsa/dsaStateModel";
import type { LayoutStrategy, UdveOperation } from "../../../server/udve/types";
import type { DsaActionResult } from "./useDsaMcpBridge";
import { useLiquidGlass, useLiquidPressSpring } from "./useLiquidGlass";
import { useAnimatedPresence } from "./liquid-glass/useAnimatedPresence";
import {
  IconArrowRightTool,
  IconBiArrow,
  IconChevronDown,
  IconChevronLeft,
  IconCircle,
  IconCode,
  IconConnector,
  IconDiamond,
  IconDragIndicator,
  IconEraser,
  IconFrame,
  IconGrid,
  IconHand,
  IconHelp,
  IconHexagon,
  IconImage,
  IconLine,
  IconLink,
  IconLock,
  IconLockOpen,
  IconMultiSelect,
  IconNote,
  IconPencil,
  IconRectangle,
  IconRoundedRect,
  IconSelect,
  IconText,
  IconTriangle,
  IconWidgets,
} from "./DsaIcons";

export const UNIVERSAL_DRAG_MIME = "application/x-dsa-universal-item";

export type UniversalDragPayload =
  | { kind: "question" }
  | { kind: "explanation" }
  | {
      kind: "udve";
      type: string;
      properties: Record<string, unknown>;
      dimensions?: { width: number; height: number };
    }
  | {
      kind: "dsa";
      toolName: string;
      args: Record<string, unknown>;
    };

export interface UniversalComponentLibraryProps {
  isOpen: boolean;
  onToggleOpen: (open: boolean) => void;
  excalidrawAPI: ExcalidrawImperativeAPI | null;
  dsaState: DsaNotebookState | null;
  onExecuteAction: (
    toolName: string,
    args: Record<string, unknown>,
    dropClientPoint?: { clientX: number; clientY: number },
  ) => DsaActionResult;
  onExecuteUdveOperation: (
    operation: UdveOperation,
    dropClientPoint?: { clientX: number; clientY: number },
  ) => DsaActionResult;
  onArrangeLayout?: (strategy: LayoutStrategy) => DsaActionResult;
  onAddExplanation?: () => void;
}

const UDVE_SECONDARY_ITEMS = [
  { id: "array", label: "Array", isLegacy: true as const },
  { id: "pointer", label: "Pointer", isLegacy: true as const },
  { id: "variable", label: "Variable", isLegacy: true as const },
  {
    id: "linked_list_node",
    label: "Linked List",
    properties: { value: 10, nextLabel: "null" },
  },
  { id: "tree_node", label: "Tree Node", properties: { value: 50 } },
  {
    id: "graph_node",
    label: "Graph Node",
    properties: { label: "A", value: 0 },
  },
  {
    id: "stack_container",
    label: "Stack",
    properties: { label: "Stack", items: [10, 20] },
  },
  {
    id: "queue_container",
    label: "Queue",
    properties: { label: "Queue", items: [1, 2, 3] },
  },
  {
    id: "dp_table",
    label: "DP Table",
    properties: {
      label: "dp",
      rows: 3,
      cols: 4,
      values: [
        [0, 0, 0, 0],
        [0, 1, 1, 2],
        [0, 1, 2, 3],
      ],
    },
  },
  {
    id: "hash_table_container",
    label: "Hash Table",
    properties: { label: "Map", buckets: [["a:1"], [], ["b:2"]] },
  },
] as const;

export const UniversalComponentLibrary: React.FC<
  UniversalComponentLibraryProps
> = ({
  isOpen,
  onToggleOpen,
  excalidrawAPI,
  dsaState,
  onExecuteAction,
  onExecuteUdveOperation,
  onArrangeLayout,
  onAddExplanation,
}) => {
  const { shouldRender: drawerRendered, state: drawerState } = useAnimatedPresence(isOpen, 230);
  const drawerGlassRef = useLiquidGlass<HTMLElement>("sidebar", undefined, drawerRendered);
  const railToggleGlassRef = useLiquidGlass<HTMLButtonElement>("circularButton", undefined, !drawerRendered);
  const railPress = useLiquidPressSpring<HTMLButtonElement>();
  const [notice, setNotice] = useState<string | null>(null);
  const [activeTool, setActiveTool] = useState<string>("selection");
  const [isToolLocked, setIsToolLocked] = useState<boolean>(false);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    drawing: false,
    text: false,
    containers: false,
    media: false,
    udve: false,
  });

  // Sync active tool & lock state with Excalidraw
  useEffect(() => {
    if (!excalidrawAPI?.onChange) {
      return;
    }
    const sync = () => {
      try {
        const st = excalidrawAPI.getAppState?.();
        if (st?.activeTool?.type) {
          setActiveTool(st.activeTool.type);
        }
        if (typeof st?.activeTool?.locked === "boolean") {
          setIsToolLocked(st.activeTool.locked);
        }
      } catch {
        // Ignore teardown
      }
    };
    sync();
    const unsub = excalidrawAPI.onChange((_els, appState) => {
      if (appState?.activeTool?.type) {
        setActiveTool((prev) =>
          prev === appState.activeTool.type ? prev : appState.activeTool.type,
        );
      }
      if (typeof appState?.activeTool?.locked === "boolean") {
        setIsToolLocked((prev) =>
          prev === appState.activeTool.locked ? prev : appState.activeTool.locked,
        );
      }
    });
    return () => unsub();
  }, [excalidrawAPI]);

  const toggleSection = (key: string) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const setTool = (toolType: string) => {
    setActiveTool(toolType);
    try {
      excalidrawAPI?.setActiveTool({ type: toolType as any });
    } catch {
      // Ignore in mocked tests
    }
  };

  const toggleToolLock = () => {
    const next = !isToolLocked;
    setIsToolLocked(next);
    if (!excalidrawAPI) {
      return;
    }
    try {
      const st = excalidrawAPI.getAppState?.();
      excalidrawAPI.setActiveTool({
        type: (activeTool || st?.activeTool?.type || "selection") as any,
        locked: next,
      });
    } catch {
      // Ignore
    }
  };

  const startDrag = (
    e: React.DragEvent<HTMLElement>,
    payload: UniversalDragPayload,
  ) => {
    setNotice(null);
    e.dataTransfer.setData(UNIVERSAL_DRAG_MIME, JSON.stringify(payload));
    e.dataTransfer.setData("text/plain", payload.kind);
    e.dataTransfer.effectAllowed = "copy";
  };

  const insertUdve = (
    type: string,
    properties: Record<string, unknown>,
    dimensions?: { width: number; height: number },
  ) => {
    const count = Object.keys(dsaState?.udve?.instances ?? {}).length;
    const res = onExecuteUdveOperation({
      op: "create_component",
      args: {
        type,
        position: {
          x: 260 + (count % 4) * 140,
          y: 200 + Math.floor(count / 4) * 100,
        },
        ...(dimensions ? { dimensions } : {}),
        properties: { ...properties },
      },
    });
    setNotice(res.ok ? null : res.error ?? "Could not add element.");
  };

  const insertLegacy = (id: "array" | "pointer" | "variable") => {
    if (id === "array") {
      const count = Object.values(dsaState?.structures ?? {}).filter(
        (s) => s.kind === "array",
      ).length;
      const res = onExecuteAction("create_array", {
        label: count === 0 ? "nums" : `nums_${count + 1}`,
        values: [10, 25, 7, 42, 18],
      });
      setNotice(res.ok ? null : res.error ?? "Could not add array.");
      return;
    }
    if (id === "pointer") {
      const arr = Object.values(dsaState?.structures ?? {}).find(
        (s) => s.kind === "array",
      );
      if (!arr) {
        setNotice("Add an array first to attach a pointer.");
        return;
      }
      const existing = Object.keys(dsaState?.pointers ?? {}).length;
      const res = onExecuteAction("create_pointer", {
        name: ["i", "j", "k"][existing] ?? `p${existing + 1}`,
        arrayId: arr.id,
        index: 0,
        bindingMode: "element",
        overwrite: true,
      });
      setNotice(res.ok ? null : res.error ?? "Could not add pointer.");
      return;
    }
    const varCount = Object.keys(dsaState?.variables ?? {}).length;
    const res = onExecuteAction("create_variable", {
      name: ["x", "temp", "ans", "count"][varCount] ?? `v${varCount + 1}`,
      value: 0,
      overwrite: true,
    });
    setNotice(res.ok ? null : res.error ?? "Could not add variable.");
  };

  const eyebrowStyle: React.CSSProperties = {
    margin: 0,
    padding: "4px 4px",
    fontSize: "11px",
    fontWeight: 500,
    letterSpacing: "0.05em",
    textTransform: "uppercase",
    color: "var(--dsa-on-surface-secondary)",
  };

  const accordionHeaderStyle: React.CSSProperties = {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    width: "100%",
    padding: "6px 8px",
    border: "none",
    background: "transparent",
    color: "var(--dsa-on-surface-secondary)",
    fontSize: "11px",
    fontWeight: 500,
    letterSpacing: "0.05em",
    textTransform: "uppercase",
    cursor: "pointer",
    fontFamily: "var(--dsa-font-sans)",
  };

  // Collapsed Circular Rail Button
  if (!drawerRendered) {
    return (
      <aside
        className="dsa-rail-toggle-wrap"
        style={{
          position: "absolute",
          left: "16px",
          top: "84px",
          zIndex: SZ_LAYERS.FLOATING_CONTROLS + 10,
          pointerEvents: "auto",
        }}
      >
        <button
          ref={(node) => {
            (railToggleGlassRef as React.MutableRefObject<HTMLButtonElement | null>).current = node;
            (railPress.ref as React.MutableRefObject<HTMLButtonElement | null>).current = node;
          }}
          type="button"
          data-testid="dsa-palette-toggle"
          aria-label="Expand Universal Component Library"
          title="Components"
          onClick={() => onToggleOpen(true)}
          {...railPress.handlers}
          className="dsa-icon-btn dsa-liquid-glass"
          style={{
            width: "40px",
            height: "40px",
            borderRadius: "50%",
            color: "var(--dsa-on-surface)",
          }}
        >
          <IconWidgets size={19} />
        </button>
      </aside>
    );
  }

  // Expanded Universal Component Library Drawer
  return (
    <aside
      ref={drawerGlassRef}
      data-testid="dsa-component-palette"
      data-state={drawerState}
      aria-label="Universal Component Library"
      className="dsa-component-drawer"
      style={{
        position: "absolute",
        left: "16px",
        top: "84px",
        bottom: "76px",
        width: "240px",
        zIndex: SZ_LAYERS.FLOATING_CONTROLS + 12,
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        pointerEvents: "auto",
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: "12px 12px 10px 16px",
          borderBottom: "1px solid rgba(15, 23, 42, 0.07)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexShrink: 0,
        }}
      >
        <span
          style={{
            fontSize: "11.5px",
            fontWeight: 500,
            letterSpacing: "0.06em",
            textTransform: "uppercase",
            color: "var(--dsa-on-surface)",
          }}
        >
          Components
        </span>
        <button
          type="button"
          data-testid="dsa-palette-collapse"
          aria-label="Collapse Component Library"
          onClick={() => onToggleOpen(false)}
          className="dsa-icon-btn"
          style={{ width: "28px", height: "28px", borderRadius: "50%" }}
        >
          <IconChevronLeft size={16} />
        </button>
      </div>

      {/* Scrollable Categories */}
      <div
        className="dsa-slim-scroll"
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "10px 10px 18px",
          display: "flex",
          flexDirection: "column",
          gap: "12px",
        }}
      >
        {/* 1. Special Elements — QUESTION lives ONLY here until dragged onto canvas */}
        <section className="dsa-stagger-section">
          <p
            style={{
              ...eyebrowStyle,
              color: "var(--dsa-primary)",
              fontWeight: 600,
            }}
          >
            Special Elements
          </p>
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "6px",
              marginTop: "4px",
            }}
          >
            <div
              role="button"
              tabIndex={0}
              data-testid="palette-item-question"
              draggable
              onDragStart={(e) => startDrag(e, { kind: "question" })}
              onClick={() =>
                setNotice("Drag Question onto the canvas to place it.")
              }
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  setNotice("Drag Question onto the canvas to place it.");
                }
              }}
              title="Drag onto canvas to ask Antigravity"
              className="dsa-sidebar-glass-pill dsa-sidebar-glass-pill--accent"
              style={{
                padding: "8px 12px",
                cursor: "grab",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "7px" }}>
                <IconHelp size={16} color="var(--dsa-primary)" />
                <span
                  style={{
                    fontSize: "11.5px",
                    fontWeight: 600,
                    letterSpacing: "0.05em",
                    color: "var(--dsa-on-surface)",
                  }}
                >
                  QUESTION
                </span>
              </div>
              <IconDragIndicator
                size={14}
                color="var(--dsa-on-surface-secondary)"
              />
            </div>

            <div
              role="button"
              tabIndex={0}
              data-testid="palette-item-explanation"
              draggable
              onDragStart={(e) => startDrag(e, { kind: "explanation" })}
              onClick={() => onAddExplanation?.()}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  onAddExplanation?.();
                }
              }}
              title="Drag or click to add a canvas explanation note"
              className="dsa-sidebar-glass-pill"
              style={{
                padding: "8px 12px",
                cursor: "grab",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <span
                  style={{
                    width: "8px",
                    height: "8px",
                    borderRadius: "9999px",
                    background: "var(--dsa-primary)",
                  }}
                />
                <span
                  style={{
                    fontSize: "11.5px",
                    fontWeight: 500,
                    letterSpacing: "0.05em",
                    color: "var(--dsa-on-surface)",
                  }}
                >
                  EXPLANATION
                </span>
              </div>
              <IconDragIndicator
                size={14}
                color="var(--dsa-on-surface-secondary)"
              />
            </div>
          </div>
        </section>

        {notice && (
          <div
            role="status"
            style={{
              margin: 0,
              padding: "6px 8px",
              fontSize: "11.5px",
              color: "var(--dsa-primary)",
              background: "var(--dsa-primary-container)",
              borderRadius: "9999px",
            }}
          >
            {notice}
          </div>
        )}

        {/* 2. Selection & Nav */}
        <section className="dsa-stagger-section">
          <p style={eyebrowStyle}>Selection &amp; Nav</p>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "2px",
              marginTop: "2px",
            }}
          >
            <button
              type="button"
              data-testid="sidebar-tool-selection"
              aria-pressed={activeTool === "selection"}
              onClick={() => setTool("selection")}
              className={`dsa-tool-row${activeTool === "selection" ? " is-active" : ""}`}
            >
              <span className="dsa-tool-icon-circle">
                <IconSelect size={14} color="currentColor" />
              </span>
              <span>Select</span>
            </button>
            <button
              type="button"
              data-testid="sidebar-tool-hand"
              aria-pressed={activeTool === "hand"}
              onClick={() => setTool("hand")}
              className={`dsa-tool-row${activeTool === "hand" ? " is-active" : ""}`}
            >
              <span className="dsa-tool-icon-circle">
                <IconHand size={14} color="currentColor" />
              </span>
              <span>Hand</span>
            </button>
            <button
              type="button"
              data-testid="sidebar-tool-lock"
              aria-pressed={isToolLocked}
              onClick={toggleToolLock}
              className={`dsa-tool-row${isToolLocked ? " is-active" : ""}`}
            >
              <span className="dsa-tool-icon-circle">
                {isToolLocked ? (
                  <IconLock size={14} color="currentColor" />
                ) : (
                  <IconLockOpen size={14} color="currentColor" />
                )}
              </span>
              <span>Lock</span>
            </button>
            <button
              type="button"
              data-testid="sidebar-tool-multi"
              onClick={() => setTool("selection")}
              className="dsa-tool-row"
            >
              <span className="dsa-tool-icon-circle">
                <IconMultiSelect size={14} color="currentColor" />
              </span>
              <span>Multi</span>
            </button>
          </div>
        </section>

        {/* 3. Basic Shapes */}
        <section className="dsa-stagger-section">
          <p style={eyebrowStyle}>Basic Shapes</p>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "2px",
              marginTop: "2px",
            }}
          >
            <button
              type="button"
              data-testid="sidebar-tool-rectangle"
              aria-pressed={activeTool === "rectangle"}
              draggable
              onDragStart={(e) =>
                startDrag(e, {
                  kind: "udve",
                  type: "rectangle",
                  properties: { label: "" },
                  dimensions: { width: 120, height: 72 },
                })
              }
              onClick={() => setTool("rectangle")}
              className={`dsa-tool-row${activeTool === "rectangle" ? " is-active" : ""}`}
            >
              <span className="dsa-tool-icon-circle">
                <IconRectangle size={14} color="currentColor" />
              </span>
              <span>Rectangle</span>
            </button>
            <button
              type="button"
              draggable
              onDragStart={(e) =>
                startDrag(e, {
                  kind: "udve",
                  type: "rectangle",
                  properties: { label: "", roundness: 12 },
                  dimensions: { width: 120, height: 72 },
                })
              }
              onClick={() => setTool("rectangle")}
              className="dsa-tool-row"
            >
              <span className="dsa-tool-icon-circle">
                <IconRoundedRect size={14} color="currentColor" />
              </span>
              <span>Rounded</span>
            </button>
            <button
              type="button"
              data-testid="sidebar-tool-ellipse"
              aria-pressed={activeTool === "ellipse"}
              draggable
              onDragStart={(e) =>
                startDrag(e, {
                  kind: "udve",
                  type: "circle",
                  properties: { label: "" },
                  dimensions: { width: 64, height: 64 },
                })
              }
              onClick={() => setTool("ellipse")}
              className={`dsa-tool-row${activeTool === "ellipse" ? " is-active" : ""}`}
            >
              <span className="dsa-tool-icon-circle">
                <IconCircle size={14} color="currentColor" />
              </span>
              <span>Circle</span>
            </button>
            <button
              type="button"
              data-testid="sidebar-tool-diamond"
              aria-pressed={activeTool === "diamond"}
              draggable
              onDragStart={(e) =>
                startDrag(e, {
                  kind: "udve",
                  type: "decision_node",
                  properties: { label: "" },
                  dimensions: { width: 88, height: 68 },
                })
              }
              onClick={() => setTool("diamond")}
              className={`dsa-tool-row${activeTool === "diamond" ? " is-active" : ""}`}
            >
              <span className="dsa-tool-icon-circle">
                <IconDiamond size={14} color="currentColor" />
              </span>
              <span>Diamond</span>
            </button>
            <button
              type="button"
              draggable
              onDragStart={(e) =>
                startDrag(e, {
                  kind: "udve",
                  type: "marker",
                  properties: { label: "" },
                  dimensions: { width: 64, height: 56 },
                })
              }
              onClick={() =>
                insertUdve("marker", { label: "" }, { width: 64, height: 56 })
              }
              className="dsa-tool-row"
            >
              <span className="dsa-tool-icon-circle">
                <IconTriangle size={14} color="currentColor" />
              </span>
              <span>Triangle</span>
            </button>
            <button
              type="button"
              draggable
              onDragStart={(e) =>
                startDrag(e, {
                  kind: "udve",
                  type: "box",
                  properties: { label: "" },
                  dimensions: { width: 88, height: 60 },
                })
              }
              onClick={() =>
                insertUdve("box", { label: "" }, { width: 88, height: 60 })
              }
              className="dsa-tool-row"
            >
              <span className="dsa-tool-icon-circle">
                <IconHexagon size={14} color="currentColor" />
              </span>
              <span>Hexagon</span>
            </button>
          </div>
        </section>

        {/* 4. Lines & Connectors */}
        <section className="dsa-stagger-section">
          <p style={eyebrowStyle}>Lines &amp; Connectors</p>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "2px",
              marginTop: "2px",
            }}
          >
            <button
              type="button"
              data-testid="sidebar-tool-line"
              aria-pressed={activeTool === "line"}
              onClick={() => setTool("line")}
              className={`dsa-tool-row${activeTool === "line" ? " is-active" : ""}`}
            >
              <span className="dsa-tool-icon-circle">
                <IconLine size={14} color="currentColor" />
              </span>
              <span>Line</span>
            </button>
            <button
              type="button"
              data-testid="sidebar-tool-arrow"
              aria-pressed={activeTool === "arrow"}
              onClick={() => setTool("arrow")}
              className={`dsa-tool-row${activeTool === "arrow" ? " is-active" : ""}`}
            >
              <span className="dsa-tool-icon-circle">
                <IconArrowRightTool size={14} color="currentColor" />
              </span>
              <span>Arrow</span>
            </button>
            <button
              type="button"
              onClick={() =>
                insertUdve(
                  "arrow",
                  { bidirectional: true },
                  { width: 120, height: 24 },
                )
              }
              className="dsa-tool-row"
            >
              <span className="dsa-tool-icon-circle">
                <IconBiArrow size={14} color="currentColor" />
              </span>
              <span>Bi-Arrow</span>
            </button>
            <button
              type="button"
              onClick={() =>
                insertUdve("connector", {}, { width: 120, height: 24 })
              }
              className="dsa-tool-row"
            >
              <span className="dsa-tool-icon-circle">
                <IconConnector size={14} color="currentColor" />
              </span>
              <span>Connector</span>
            </button>
          </div>
        </section>

        {/* Collapsible Universal Categories */}
        <section
          className="dsa-stagger-section"
          style={{
            borderTop: "1px solid rgba(15, 23, 42, 0.07)",
            paddingTop: "8px",
            display: "flex",
            flexDirection: "column",
            gap: "2px",
          }}
        >
          {/* Drawing */}
          <div>
            <button
              type="button"
              aria-expanded={Boolean(openSections.drawing)}
              onClick={() => toggleSection("drawing")}
              style={accordionHeaderStyle}
            >
              <span>Drawing</span>
              <IconChevronDown
                size={14}
                style={{
                  transform: openSections.drawing ? "rotate(180deg)" : "none",
                  transition: "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
                }}
              />
            </button>
            {openSections.drawing && (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: "2px",
                  padding: "2px 2px 6px",
                }}
              >
                <button
                  type="button"
                  data-testid="sidebar-tool-freedraw"
                  aria-pressed={activeTool === "freedraw"}
                  onClick={() => setTool("freedraw")}
                  className={`dsa-tool-row${activeTool === "freedraw" ? " is-active" : ""}`}
                >
                  <span className="dsa-tool-icon-circle">
                    <IconPencil size={14} color="currentColor" />
                  </span>
                  <span>Pencil</span>
                </button>
                <button
                  type="button"
                  data-testid="sidebar-tool-eraser"
                  aria-pressed={activeTool === "eraser"}
                  onClick={() => setTool("eraser")}
                  className={`dsa-tool-row${activeTool === "eraser" ? " is-active" : ""}`}
                >
                  <span className="dsa-tool-icon-circle">
                    <IconEraser size={14} color="currentColor" />
                  </span>
                  <span>Eraser</span>
                </button>
              </div>
            )}
          </div>

          {/* Text & Annotation */}
          <div>
            <button
              type="button"
              aria-expanded={Boolean(openSections.text)}
              onClick={() => toggleSection("text")}
              style={accordionHeaderStyle}
            >
              <span>Text &amp; Annotation</span>
              <IconChevronDown
                size={14}
                style={{
                  transform: openSections.text ? "rotate(180deg)" : "none",
                  transition: "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
                }}
              />
            </button>
            {openSections.text && (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: "2px",
                  padding: "2px 2px 6px",
                }}
              >
                <button
                  type="button"
                  data-testid="sidebar-tool-text"
                  aria-pressed={activeTool === "text"}
                  onClick={() => setTool("text")}
                  className={`dsa-tool-row${activeTool === "text" ? " is-active" : ""}`}
                >
                  <span className="dsa-tool-icon-circle">
                    <IconText size={14} color="currentColor" />
                  </span>
                  <span>Text</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    insertUdve(
                      "annotation",
                      { text: "Note" },
                      { width: 140, height: 48 },
                    )
                  }
                  className="dsa-tool-row"
                >
                  <span className="dsa-tool-icon-circle">
                    <IconNote size={14} color="currentColor" />
                  </span>
                  <span>Callout</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    insertUdve(
                      "text_label",
                      { text: "Heading", fontSize: 20 },
                      { width: 160, height: 32 },
                    )
                  }
                  className="dsa-tool-row"
                >
                  <span className="dsa-tool-icon-circle">
                    <IconText size={14} color="currentColor" />
                  </span>
                  <span>Heading</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    insertUdve(
                      "index_label",
                      { text: "O(log n)" },
                      { width: 84, height: 28 },
                    )
                  }
                  className="dsa-tool-row"
                >
                  <span className="dsa-tool-icon-circle">
                    <IconCode size={14} color="currentColor" />
                  </span>
                  <span>Mono</span>
                </button>
              </div>
            )}
          </div>

          {/* Containers & Grids */}
          <div>
            <button
              type="button"
              aria-expanded={Boolean(openSections.containers)}
              onClick={() => toggleSection("containers")}
              style={accordionHeaderStyle}
            >
              <span>Containers &amp; Grids</span>
              <IconChevronDown
                size={14}
                style={{
                  transform: openSections.containers ? "rotate(180deg)" : "none",
                  transition: "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
                }}
              />
            </button>
            {openSections.containers && (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: "2px",
                  padding: "2px 2px 6px",
                }}
              >
                <button
                  type="button"
                  data-testid="sidebar-tool-frame"
                  aria-pressed={activeTool === "frame"}
                  onClick={() => setTool("frame")}
                  className={`dsa-tool-row${activeTool === "frame" ? " is-active" : ""}`}
                >
                  <span className="dsa-tool-icon-circle">
                    <IconFrame size={14} color="currentColor" />
                  </span>
                  <span>Frame</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    insertUdve(
                      "grid",
                      {
                        label: "Table",
                        rows: 3,
                        cols: 3,
                        values: [
                          ["A", "0", "—"],
                          ["B", "∞", "—"],
                          ["C", "∞", "—"],
                        ],
                      },
                      { width: 220, height: 130 },
                    )
                  }
                  className="dsa-tool-row"
                >
                  <span className="dsa-tool-icon-circle">
                    <IconGrid size={14} color="currentColor" />
                  </span>
                  <span>Grid</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    insertUdve(
                      "boundary",
                      { label: "Region" },
                      { width: 220, height: 120 },
                    )
                  }
                  className="dsa-tool-row"
                >
                  <span className="dsa-tool-icon-circle">
                    <IconMultiSelect size={14} color="currentColor" />
                  </span>
                  <span>Region</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    insertUdve(
                      "divider",
                      { orientation: "horizontal" },
                      { width: 200, height: 16 },
                    )
                  }
                  className="dsa-tool-row"
                >
                  <span className="dsa-tool-icon-circle">
                    <IconLine size={14} color="currentColor" />
                  </span>
                  <span>Divider</span>
                </button>
              </div>
            )}
          </div>

          {/* Media */}
          <div>
            <button
              type="button"
              aria-expanded={Boolean(openSections.media)}
              onClick={() => toggleSection("media")}
              style={accordionHeaderStyle}
            >
              <span>Media</span>
              <IconChevronDown
                size={14}
                style={{
                  transform: openSections.media ? "rotate(180deg)" : "none",
                  transition: "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
                }}
              />
            </button>
            {openSections.media && (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: "2px",
                  padding: "2px 2px 6px",
                }}
              >
                <button
                  type="button"
                  data-testid="sidebar-tool-image"
                  aria-pressed={activeTool === "image"}
                  onClick={() => setTool("image")}
                  className={`dsa-tool-row${activeTool === "image" ? " is-active" : ""}`}
                >
                  <span className="dsa-tool-icon-circle">
                    <IconImage size={14} color="currentColor" />
                  </span>
                  <span>Image</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    insertUdve(
                      "badge",
                      { text: "https://" },
                      { width: 120, height: 32 },
                    )
                  }
                  className="dsa-tool-row"
                >
                  <span className="dsa-tool-icon-circle">
                    <IconLink size={14} color="currentColor" />
                  </span>
                  <span>Link</span>
                </button>
              </div>
            )}
          </div>

          {/* Secondary collapsed UDVE primitives */}
          <div
            style={{
              marginTop: "4px",
              borderTop: "1px solid rgba(15, 23, 42, 0.07)",
              paddingTop: "6px",
            }}
          >
            <button
              type="button"
              data-testid="palette-udve-toggle"
              aria-expanded={Boolean(openSections.udve)}
              onClick={() => toggleSection("udve")}
              style={accordionHeaderStyle}
            >
              <span>More Elements (UDVE)</span>
              <IconChevronDown
                size={14}
                style={{
                  transform: openSections.udve ? "rotate(180deg)" : "none",
                  transition: "transform 220ms cubic-bezier(0.22, 1, 0.36, 1)",
                }}
              />
            </button>
            {openSections.udve && (
              <div
                data-testid="palette-udve-library"
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: "4px",
                  padding: "4px",
                }}
              >
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: "3px",
                  }}
                >
                  {UDVE_SECONDARY_ITEMS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      data-testid={`palette-udve-${item.id}`}
                      onClick={() => {
                        if ("isLegacy" in item) {
                          insertLegacy(item.id);
                        } else {
                          insertUdve(item.id, item.properties);
                        }
                      }}
                      className="dsa-sidebar-glass-pill"
                      style={{
                        fontSize: "11.5px",
                        color: "var(--dsa-on-surface)",
                        padding: "5px 10px",
                        cursor: "pointer",
                        textAlign: "left",
                        fontFamily: "var(--dsa-font-sans)",
                      }}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                {onArrangeLayout && (
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: "3px",
                      marginTop: "4px",
                    }}
                  >
                    {(
                      [
                        "horizontal",
                        "grid",
                        "tree",
                        "graph",
                        "circular",
                      ] as LayoutStrategy[]
                    ).map((st) => (
                      <button
                        key={st}
                        type="button"
                        data-testid={`palette-layout-${st}`}
                        onClick={() => {
                          const res = onArrangeLayout(st);
                          setNotice(
                            res.ok ? null : res.error ?? "Layout failed.",
                          );
                        }}
                        className="dsa-sidebar-glass-pill"
                        style={{
                          fontSize: "10.5px",
                          color: "var(--dsa-on-surface-secondary)",
                          padding: "2px 8px",
                          cursor: "pointer",
                          textTransform: "capitalize",
                        }}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </section>
      </div>
    </aside>
  );
};
