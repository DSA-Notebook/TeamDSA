/**
 * DSA Notebook — Minimal Floating Zoom Indicator
 *
 * Sharp 0px Liquid Glass control anchored bottom-right showing live zoom
 * percentage in Red Hat Mono with tabular-nums, zoom in/out, and click-to-reset.
 */

import React, { useEffect, useState } from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { SZ_LAYERS } from "../platform/constants/layers";
import { IconMinus, IconPlus } from "./DsaIcons";
import { useLiquidGlass, useLiquidPressSpring } from "./useLiquidGlass";

export interface FloatingZoomControlsProps {
  excalidrawAPI: ExcalidrawImperativeAPI | null;
}

export const FloatingZoomControls: React.FC<FloatingZoomControlsProps> = ({
  excalidrawAPI,
}) => {
  const barGlassRef = useLiquidGlass<HTMLDivElement>("capsuleBar");
  const outPress = useLiquidPressSpring<HTMLButtonElement>();
  const inPress = useLiquidPressSpring<HTMLButtonElement>();
  const [zoomPct, setZoomPct] = useState(100);

  useEffect(() => {
    if (!excalidrawAPI?.onChange) return;
    const sync = () => {
      try {
        const z = excalidrawAPI.getAppState?.()?.zoom?.value ?? 1;
        setZoomPct(Math.round(z * 100));
      } catch {
        // Ignore teardown
      }
    };
    sync();
    const unsub = excalidrawAPI.onChange((_els, appState) => {
      const z = appState?.zoom?.value;
      if (typeof z === "number") {
        const next = Math.round(z * 100);
        setZoomPct((prev) => (prev === next ? prev : next));
      }
    });
    return () => unsub();
  }, [excalidrawAPI]);

  const applyZoom = (nextScale: number) => {
    const clamped = Math.max(0.2, Math.min(4, Number(nextScale.toFixed(2))));
    setZoomPct(Math.round(clamped * 100));
    if (!excalidrawAPI) return;
    try {
      excalidrawAPI.updateScene({
        appState: {
          zoom: { value: clamped as any },
        } as any,
      });
    } catch {
      // Ignore in mocked tests
    }
  };

  return (
    <div
      ref={barGlassRef}
      data-testid="floating-zoom-controls"
      className="dsa-liquid-glass dsa-liquid-glass--capsule"
      style={{
        position: "absolute",
        right: "16px",
        bottom: "16px",
        padding: "4px 6px",
        display: "flex",
        alignItems: "center",
        gap: "2px",
        borderRadius: "9999px",
        zIndex: SZ_LAYERS.FLOATING_CONTROLS + 10,
        pointerEvents: "auto",
      }}
    >
      <button
        ref={outPress.ref}
        type="button"
        data-testid="zoom-out-btn"
        aria-label="Zoom out"
        title="Zoom out"
        onClick={() => applyZoom(zoomPct / 100 - 0.1)}
        {...outPress.handlers}
        className="dsa-glass-btn"
        style={{ width: "28px", height: "28px", borderRadius: "50%" }}
      >
        <IconMinus size={14} />
      </button>

      <button
        type="button"
        data-testid="zoom-reset-btn"
        aria-label={`Current zoom ${zoomPct}%. Click to reset to 100%`}
        title="Reset zoom to 100%"
        onClick={() => applyZoom(1)}
        className="dsa-glass-btn dsa-glass-btn--label"
        style={{
          height: "28px",
          padding: "0 10px",
          borderRadius: "9999px",
          fontFamily: "var(--dsa-font-mono)",
          fontSize: "12px",
          fontWeight: 500,
          fontVariantNumeric: "tabular-nums",
          color: "var(--dsa-on-surface)",
          minWidth: "46px",
        }}
      >
        {zoomPct}%
      </button>

      <button
        ref={inPress.ref}
        type="button"
        data-testid="zoom-in-btn"
        aria-label="Zoom in"
        title="Zoom in"
        onClick={() => applyZoom(zoomPct / 100 + 0.1)}
        {...inPress.handlers}
        className="dsa-glass-btn"
        style={{ width: "28px", height: "28px", borderRadius: "50%" }}
      >
        <IconPlus size={14} />
      </button>
    </div>
  );
};
