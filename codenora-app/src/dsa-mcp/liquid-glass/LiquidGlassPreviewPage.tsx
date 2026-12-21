/**
 * Local Liquid Glass Laboratory (`/__dev/liquid-glass-preview`)
 *
 * Isolated dev preview page inside smart-zero-monorepo demonstrating the actual
 * `liquidglass.dev` web components (`lg-panel`, `lg-button`, `lg-navbar`,
 * `lg-menubar`, `lg-menu`, `lg-lens`, `toast()`) over DSA Notebook's uniform
 * cursor-reactive white dotted canvas and brand blue (#2563EB) token system.
 */

import React, { useMemo, useRef, useState } from "react";
import { engine } from "../lib/liquid-glass.js";
import { CursorReactiveDotGrid } from "../CursorReactiveDotGrid";
import {
  DsaNotebookLogoMark,
  IconChevronDown,
  IconCloudDone,
  IconHelp,
  IconNextStep,
  IconPlay,
} from "../DsaIcons";
import {
  LiquidGlassButton,
  LiquidGlassContextMenu,
  LiquidGlassDropdown,
  LiquidGlassLens,
  LiquidGlassMenubar,
  LiquidGlassNavbar,
  LiquidGlassPanel,
  type LiquidGlassMenuItem,
} from "./LiquidGlassPrimitives";
import { showLiquidToast } from "./registerLiquidGlass";

const PREVIEW_CATEGORIES = [
  {
    title: "Special Elements",
    items: ["Question", "Explanation"],
  },
  {
    title: "Selection & Navigation",
    items: ["Select", "Hand", "Lock", "Multi-select"],
  },
  {
    title: "Basic Shapes",
    items: ["Rectangle", "Rounded", "Circle", "Diamond", "Triangle", "Hexagon"],
  },
  {
    title: "Lines & Connectors",
    items: ["Line", "Arrow", "Bi-Arrow", "Connector"],
  },
  {
    title: "Drawing",
    items: ["Pencil", "Brush", "Highlighter", "Eraser"],
  },
  {
    title: "Text & Annotation",
    items: ["Text", "Number Label", "Sticky Note", "Callout"],
  },
  {
    title: "Containers & Grids",
    items: ["Container", "Group", "Frame", "Grid", "Table"],
  },
  {
    title: "Media",
    items: ["Image", "Attachment"],
  },
] as const;

const MATERIAL_SWATCHES = [
  {
    name: "Clear Glass",
    bg: "linear-gradient(135deg, rgba(255,255,255,0.42), rgba(241,245,249,0.22))",
    border: "1px solid rgba(203,213,225,0.7)",
  },
  {
    name: "Soft Glass",
    bg: "linear-gradient(135deg, rgba(239,246,255,0.72), rgba(219,234,254,0.45))",
    border: "1px solid rgba(147,197,253,0.8)",
  },
  {
    name: "Frosted",
    bg: "rgba(248,250,252,0.88)",
    border: "1px solid #d4d4de",
  },
  {
    name: "Solid",
    bg: "#ffffff",
    border: "1px solid #17171c",
  },
  {
    name: "Outline",
    bg: "transparent",
    border: "1.5px solid #17171c",
  },
] as const;

export const LiquidGlassPreviewPage: React.FC<{
  onBackToNotebook?: () => void;
}> = ({ onBackToNotebook }) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [activeNav, setActiveNav] = useState("overview");
  const [activeTool, setActiveTool] = useState("Select");
  const [isNbOpen, setIsNbOpen] = useState(false);
  const [isShareOpen, setIsShareOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [ctxMenu, setCtxMenu] = useState<{ x: number; y: number } | null>(null);
  const [questionOpen, setQuestionOpen] = useState(false);
  const [questionText, setQuestionText] = useState("");
  const [explanationCollapsed, setExplanationCollapsed] = useState(false);
  const [selectedNotebook, setSelectedNotebook] = useState("Notebook 2");

  const notebookMenuItems = useMemo<LiquidGlassMenuItem[]>(
    () => [
      { id: "nb-1", label: "Graph Algorithms", selected: selectedNotebook === "Graph Algorithms", onSelect: () => setSelectedNotebook("Graph Algorithms") },
      { id: "nb-2", label: "Notebook 2", selected: selectedNotebook === "Notebook 2", onSelect: () => setSelectedNotebook("Notebook 2") },
      { id: "nb-3", label: "Dynamic Programming", selected: selectedNotebook === "Dynamic Programming", onSelect: () => setSelectedNotebook("Dynamic Programming") },
      { id: "new", label: "New notebook", separatorBefore: true, shortcut: "⌘N", onSelect: () => showLiquidToast("Created new notebook", { icon: "check" }) },
    ],
    [selectedNotebook],
  );

  const shareMenuItems = useMemo<LiquidGlassMenuItem[]>(
    () => [
      { id: "copy", label: "Copy share link", shortcut: "⌘C", onSelect: () => showLiquidToast("Share link copied", { icon: "check" }) },
      { id: "export", label: "Export snapshot", onSelect: () => showLiquidToast("Snapshot ready", { icon: "info" }) },
      { id: "readonly", label: "Invite viewer", separatorBefore: true, badge: "Link" },
    ],
    [],
  );

  const profileMenuItems = useMemo<LiquidGlassMenuItem[]>(
    () => [
      { id: "acct", label: "Account settings" },
      { id: "lab", label: "Open DSA Notebook", onSelect: () => onBackToNotebook?.() },
      { id: "signout", label: "Sign out", danger: true, separatorBefore: true },
    ],
    [onBackToNotebook],
  );

  const contextMenuItems = useMemo<LiquidGlassMenuItem[]>(
    () => [
      { id: "dup", label: "Duplicate", shortcut: "⌘D" },
      { id: "front", label: "Bring to front", shortcut: "]" },
      { id: "explain", label: "Add explanation", separatorBefore: true },
      { id: "del", label: "Delete", danger: true, shortcut: "⌫", separatorBefore: true },
    ],
    [],
  );

  const lensPreviewHtml = useMemo(
    () => `
      <div style="width:100%;height:100%;padding:28px;background:#ffffff;background-image:radial-gradient(rgba(148,163,184,0.6) 1.2px, transparent 1.2px);background-size:18px 18px;display:flex;align-items:center;justify-content:center;gap:14px;font-family:Inter,sans-serif;">
        ${[12, 24, 38, 51, 67, 82]
          .map(
            (v, idx) => `
          <div style="width:52px;height:52px;border-radius:14px;background:${idx === 3 ? "rgba(239,246,255,0.9)" : "#ffffff"};border:${idx === 3 ? "2px solid #2563EB" : "1px solid #cbd5e1"};display:flex;flex-direction:column;align-items:center;justify-content:center;box-shadow:0 6px 16px -6px rgba(15,23,42,0.12);">
            <span style="font-size:15px;font-weight:600;color:${idx === 3 ? "#2563EB" : "#17171c"};">${v}</span>
            <span style="font-size:10px;color:#64748b;">[${idx}]</span>
          </div>`,
          )
          .join("")}
      </div>
    `,
    [],
  );

  const engineLabel =
    engine === "blink"
      ? "Chromium Blink — real SVG feDisplacementMap backdrop refraction"
      : `${engine} — frosted blur fallback (backdrop-filter: url() unavailable in this engine)`;

  return (
    <div
      ref={stageRef}
      data-testid="liquid-glass-preview-page"
      onContextMenu={(e) => {
        e.preventDefault();
        setCtxMenu({ x: e.clientX, y: e.clientY });
      }}
      style={{
        position: "relative",
        width: "100vw",
        height: "100vh",
        overflow: "hidden",
        background: "#ffffff",
        fontFamily: "var(--dsa-font-sans, Inter, sans-serif)",
        color: "#17171c",
      }}
    >
      {/* Existing uniform cursor-reactive dotted canvas background */}
      <CursorReactiveDotGrid containerRef={stageRef} dotSpacing={18} baseRadius={1.05} />

      {/* Top Floating Official Liquid Glass Navbar */}
      <LiquidGlassPanel
        as="header"
        radius="capsule"
        tone="light"
        refraction={16}
        bezel={0.85}
        chroma={0.14}
        blur={1.2}
        specular={0.62}
        testId="preview-navbar"
        style={{
          position: "absolute",
          top: "16px",
          left: "50%",
          transform: "translateX(-50%)",
          width: "calc(100% - 32px)",
          maxWidth: "1200px",
          height: "52px",
          zIndex: 40,
        }}
      >
        <div
          style={{
            height: "100%",
            padding: "0 14px 0 16px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "12px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <button
              type="button"
              onClick={() => onBackToNotebook?.()}
              className="dsa-glass-btn dsa-glass-btn--label"
              style={{ display: "inline-flex", alignItems: "center", gap: "8px", padding: "5px 10px" }}
            >
              <DsaNotebookLogoMark size={22} />
              <span style={{ fontSize: "14px", fontWeight: 600, color: "#17171c" }}>
                DSA Notebook
              </span>
            </button>
            <span style={{ color: "#cbd5e1" }}>/</span>
            <div style={{ position: "relative" }}>
              <button
                type="button"
                data-testid="preview-notebook-trigger"
                className="dsa-glass-btn dsa-glass-btn--label"
                onClick={() => {
                  setIsNbOpen((v) => !v);
                  setIsShareOpen(false);
                  setIsProfileOpen(false);
                }}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                  padding: "5px 10px",
                  fontSize: "13px",
                  fontWeight: 500,
                  color: "#17171c",
                }}
              >
                {selectedNotebook}
                <IconChevronDown size={14} color="#64748b" />
              </button>
              <LiquidGlassDropdown
                isOpen={isNbOpen}
                onClose={() => setIsNbOpen(false)}
                items={notebookMenuItems}
                heading="Notebooks"
                testId="preview-notebook-menu"
              />
            </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: "5px", fontSize: "12px", fontWeight: 500 }}>
              <IconCloudDone size={15} color="#17171c" />
              Saved
            </span>

            <div style={{ position: "relative" }}>
              <LiquidGlassButton
                label="Share"
                compact
                tone="light"
                testId="preview-share-btn"
                onClick={() => {
                  setIsShareOpen((v) => !v);
                  setIsNbOpen(false);
                  setIsProfileOpen(false);
                }}
              />
              <LiquidGlassDropdown
                isOpen={isShareOpen}
                onClose={() => setIsShareOpen(false)}
                items={shareMenuItems}
                heading="Share"
                align="right"
                testId="preview-share-menu"
              />
            </div>

            <div style={{ position: "relative" }}>
              <button
                type="button"
                data-testid="preview-profile-trigger"
                className="dsa-glass-btn dsa-glass-btn--label"
                onClick={() => {
                  setIsProfileOpen((v) => !v);
                  setIsNbOpen(false);
                  setIsShareOpen(false);
                }}
                style={{ display: "inline-flex", alignItems: "center", gap: "4px", padding: "3px 6px 3px 3px" }}
              >
                <span
                  style={{
                    width: "28px",
                    height: "28px",
                    borderRadius: "50%",
                    background: "#eff6ff",
                    color: "#1e3a8a",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: "11.5px",
                    fontWeight: 600,
                  }}
                >
                  VK
                </span>
                <IconChevronDown size={14} color="#64748b" />
              </button>
              <LiquidGlassDropdown
                isOpen={isProfileOpen}
                onClose={() => setIsProfileOpen(false)}
                items={profileMenuItems}
                heading="Account"
                align="right"
                testId="preview-profile-menu"
              />
            </div>
          </div>
        </div>
      </LiquidGlassPanel>

      {/* Left Floating Official <lg-panel> Components Sidebar */}
      <LiquidGlassPanel
        as="aside"
        radius={28}
        tone="light"
        refraction={14}
        bezel={0.3}
        chroma={0.08}
        blur={2}
        specular={0.5}
        testId="preview-sidebar"
        style={{
          position: "absolute",
          left: "16px",
          top: "84px",
          bottom: "76px",
          width: "240px",
          zIndex: 30,
          overflow: "hidden",
        }}
      >
        <div style={{ padding: "14px 16px 10px", borderBottom: "1px solid rgba(226,232,240,0.8)", fontSize: "11.5px", fontWeight: 600, letterSpacing: "0.06em" }}>
          COMPONENTS
        </div>
        <div className="dsa-slim-scroll" style={{ flex: 1, overflowY: "auto", padding: "10px 10px 14px", display: "flex", flexDirection: "column", gap: "12px" }}>
          {PREVIEW_CATEGORIES.map((cat) => (
            <div key={cat.title}>
              <div style={{ fontSize: "10.5px", fontWeight: 600, letterSpacing: "0.05em", textTransform: "uppercase", color: cat.title === "Special Elements" ? "#2563eb" : "#64748b", padding: "0 6px 5px" }}>
                {cat.title}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: cat.title === "Special Elements" ? "1fr" : "1fr 1fr", gap: "4px" }}>
                {cat.items.map((item) => {
                  const isActive = activeTool === item;
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setActiveTool(item)}
                      className={`dsa-tool-row${isActive ? " is-active" : ""}`}
                      style={
                        cat.title === "Special Elements"
                          ? {
                              border: item === "Question" ? "1px solid #2563eb" : "1px solid rgba(226,232,240,0.9)",
                              background: "rgba(255,255,255,0.72)",
                              padding: "7px 12px",
                              fontWeight: 600,
                              fontSize: "11.5px",
                              letterSpacing: "0.04em",
                            }
                          : undefined
                      }
                    >
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{item}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </LiquidGlassPanel>

      {/* Center Laboratory Canvas */}
      <main
        className="dsa-slim-scroll"
        style={{
          position: "absolute",
          left: "276px",
          right: "24px",
          top: "84px",
          bottom: "24px",
          overflowY: "auto",
          padding: "8px 16px 40px",
          display: "flex",
          flexDirection: "column",
          gap: "24px",
          zIndex: 10,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "12px" }}>
          <div>
            <h1 style={{ margin: 0, fontSize: "20px", fontWeight: 600, letterSpacing: "-0.02em" }}>
              Liquid Glass Laboratory
            </h1>
            <p style={{ margin: "4px 0 0", fontSize: "12.5px", color: "#64748b" }}>
              {engineLabel} · Right-click anywhere for context menu
            </p>
          </div>
          <LiquidGlassButton
            label="Show Toast"
            tone="tinted"
            compact
            onClick={() => showLiquidToast("Liquid Glass active", { icon: "check" })}
          />
        </div>

        {/* Official <lg-navbar> & <lg-menubar> Showcase */}
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "16px" }}>
          <LiquidGlassNavbar
            items={[
              { id: "overview", label: "Overview" },
              { id: "optics", label: "Optics" },
              { id: "components", label: "Components" },
              { id: "menus", label: "Menus" },
            ]}
            activeId={activeNav}
            onSelect={setActiveNav}
          />
          <LiquidGlassMenubar
            menus={[
              {
                id: "file",
                label: "File",
                items: [
                  { id: "new", label: "New notebook", shortcut: "⌘N" },
                  { id: "save", label: "Save snapshot", shortcut: "⌘S" },
                  { id: "export", label: "Export PNG", separatorBefore: true },
                ],
              },
              {
                id: "view",
                label: "View",
                items: [
                  { id: "zoom100", label: "Zoom to 100%", shortcut: "⌘0" },
                  { id: "grid", label: "Adaptive dot grid" },
                ],
              },
            ]}
            onSelect={(m, it) => showLiquidToast(`${m} → ${it}`, { icon: "info" })}
          />
        </div>

        {/* Interactive Official <lg-lens> Dome Magnifier over DSA Array */}
        <div>
          <div style={{ fontSize: "11px", fontWeight: 600, letterSpacing: "0.05em", textTransform: "uppercase", color: "#64748b", marginBottom: "8px" }}>
            Interactive &lt;lg-lens&gt; Dome Magnifier
          </div>
          <LiquidGlassLens
            width={160}
            height={110}
            radius={55}
            refraction={28}
            chroma={0.16}
            specular={0.55}
            contentHtml={lensPreviewHtml}
            style={{
              height: "152px",
              border: "1px solid rgba(226,232,240,0.9)",
              background: "#ffffff",
            }}
          />
        </div>

        {/* Question + Explanation Interactive Surfaces */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "16px" }}>
          <LiquidGlassPanel
            radius={16}
            tone="light"
            refraction={10}
            bezel={0.28}
            blur={2}
            style={{ border: "1px solid #2563eb", padding: "14px" }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: questionOpen ? "10px" : 0 }}>
              <IconHelp size={16} color="#2563eb" />
              <span style={{ fontSize: "11.5px", fontWeight: 600, letterSpacing: "0.05em" }}>QUESTION</span>
              <button
                type="button"
                className="dsa-glass-btn dsa-glass-btn--label"
                onClick={() => setQuestionOpen((v) => !v)}
                style={{ marginLeft: "auto", padding: "3px 10px", fontSize: "11.5px", color: "#2563eb" }}
              >
                {questionOpen ? "Collapse" : "Click to ask"}
              </button>
            </div>
            {questionOpen && (
              <div style={{ display: "flex", gap: "8px" }}>
                <input
                  value={questionText}
                  onChange={(e) => setQuestionText(e.target.value)}
                  placeholder="Visualize binary search step by step..."
                  style={{
                    flex: 1,
                    borderRadius: "9999px",
                    border: "1px solid #cbd5e1",
                    padding: "7px 12px",
                    fontSize: "12.5px",
                    outline: "none",
                  }}
                />
                <LiquidGlassButton
                  label="Ask"
                  compact
                  tone="tinted"
                  onClick={() => showLiquidToast("Question queued for MCP", { icon: "check" })}
                />
              </div>
            )}
          </LiquidGlassPanel>

          <LiquidGlassPanel
            radius={16}
            tone="light"
            refraction={10}
            bezel={0.28}
            blur={2}
            style={{ border: "1px solid rgba(226,232,240,0.9)", padding: "14px" }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: explanationCollapsed ? 0 : "6px" }}>
              <span style={{ fontSize: "12.5px", fontWeight: 600 }}>Binary Search Invariant</span>
              <button
                type="button"
                className="dsa-glass-btn dsa-glass-btn--label"
                onClick={() => setExplanationCollapsed((v) => !v)}
                style={{ padding: "3px 10px", fontSize: "11.5px", color: "#64748b" }}
              >
                {explanationCollapsed ? "Expand" : "Collapse"}
              </button>
            </div>
            {!explanationCollapsed && (
              <p style={{ margin: 0, fontSize: "12.5px", lineHeight: 1.5, color: "#475569" }}>
                Target remains inside <code>[low, high]</code> after comparing <code>nums[mid]</code>.
              </p>
            )}
          </LiquidGlassPanel>
        </div>

        {/* Material Variant Comparison */}
        <div>
          <div style={{ fontSize: "11px", fontWeight: 600, letterSpacing: "0.05em", textTransform: "uppercase", color: "#64748b", marginBottom: "8px" }}>
            Canvas Element Material Variants
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: "10px" }}>
            {MATERIAL_SWATCHES.map((m) => (
              <div
                key={m.name}
                style={{
                  height: "64px",
                  borderRadius: "14px",
                  background: m.bg,
                  border: m.border,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: "12px",
                  fontWeight: 500,
                }}
              >
                {m.name}
              </div>
            ))}
          </div>
        </div>
      </main>

      {/* Bottom-left circular Liquid Glass execution pair */}
      <LiquidGlassPanel
        radius="capsule"
        tone="light"
        refraction={14}
        bezel={0.85}
        style={{
          position: "absolute",
          left: "16px",
          bottom: "16px",
          padding: "4px",
          zIndex: 40,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
          <button type="button" className="dsa-glass-btn" aria-label="Play" style={{ width: "36px", height: "36px", borderRadius: "50%" }}>
            <IconPlay size={18} />
          </button>
          <button type="button" className="dsa-glass-btn" aria-label="Next step" style={{ width: "36px", height: "36px", borderRadius: "50%" }}>
            <IconNextStep size={18} />
          </button>
        </div>
      </LiquidGlassPanel>

      <LiquidGlassContextMenu
        position={ctxMenu}
        items={contextMenuItems}
        onClose={() => setCtxMenu(null)}
      />
    </div>
  );
};
