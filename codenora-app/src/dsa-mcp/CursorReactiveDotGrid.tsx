/**
 * DSA Notebook — Cursor-Reactive Infinite Dotted Canvas Background
 *
 * Pure white background (#FFFFFF) with a subtle, dense dotted grid (#B0B2C0).
 * Uses power-of-2 octave adaptive spacing so dot density stays balanced
 * across all zoom levels (50%–200%+) while staying anchored to world
 * coordinates during panning. Dots near the mouse pointer smoothly brighten
 * with a tight brand-blue (#2563EB) optical falloff — no harsh boundary,
 * no excessive glow, and zero interference with Excalidraw interactions.
 */

import React, { useEffect, useRef } from "react";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";

import { resolveDomOwnership } from "../platform/utils/domOwnership";

export interface CursorReactiveDotGridProps {
  excalidrawAPI?: ExcalidrawImperativeAPI | null;
  containerRef?: React.RefObject<HTMLElement | null>;
  ownerDocument?: Document;
  ownerWindow?: Window;
  dotSpacing?: number;
  baseRadius?: number;
}

export const CursorReactiveDotGrid: React.FC<CursorReactiveDotGridProps> = ({
  excalidrawAPI,
  containerRef,
  ownerDocument,
  ownerWindow,
  dotSpacing = 18,
  baseRadius = 1.05,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const apiRef = useRef(excalidrawAPI);
  apiRef.current = excalidrawAPI;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { doc, win } = resolveDomOwnership(canvas, ownerDocument, ownerWindow);
    if (!doc || !win) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReducedMotion =
      typeof win.matchMedia === "function" &&
      win.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId: number | null = null;
    let disposed = false;

    // Cursor state (smoothly interpolated for liquid fade-in / fade-out)
    let targetX = -9999;
    let targetY = -9999;
    let currentX = -9999;
    let currentY = -9999;
    let targetIntensity = 0;
    let currentIntensity = 0;

    // Track last viewport values so we only repaint when something changes
    let lastScrollX = 0;
    let lastScrollY = 0;
    let lastZoom = 1;
    let needsDraw = true;

    const getViewport = () => {
      try {
        const st = apiRef.current?.getAppState?.();
        if (st) {
          return {
            scrollX: st.scrollX ?? 0,
            scrollY: st.scrollY ?? 0,
            zoom: st.zoom?.value ?? 1,
          };
        }
      } catch {
        // Fallback to identity viewport if API is tearing down
      }
      return { scrollX: 0, scrollY: 0, zoom: 1 };
    };

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      width = Math.max(1, Math.round(rect.width));
      height = Math.max(1, Math.round(rect.height));
      dpr = Math.min(2, win.devicePixelRatio || 1);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      needsDraw = true;
      scheduleFrame();
    };

    const draw = () => {
      const { scrollX, scrollY, zoom } = getViewport();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Pure white infinite canvas ground
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(0, 0, width, height);

      // Single mathematically uniform square dot grid with octave-adaptive zoom
      // spacing so visible dot count stays tightly balanced across 50%–200%+ zoom
      // while remaining locked to the infinite canvas coordinate system.
      const safeZoom = Math.max(0.1, Math.min(8, zoom || 1));
      const octave = Math.round(Math.log2(safeZoom));
      const worldStep = dotSpacing * Math.pow(2, -octave);
      const step = worldStep * safeZoom;
      const offsetX = (((scrollX * safeZoom) % step) + step) % step;
      const offsetY = (((scrollY * safeZoom) % step) + step) % step;

      // Visually consistent dot diameter across zoom levels
      const rBase = baseRadius;

      // First pass: uniform subtle neutral light-gray square grid across the entire viewport
      ctx.fillStyle = "rgba(176, 178, 192, 0.62)";
      ctx.beginPath();
      for (let y = offsetY; y <= height + step; y += step) {
        for (let x = offsetX; x <= width + step; x += step) {
          ctx.moveTo(x + rBase, y);
          ctx.arc(x, y, rBase, 0, Math.PI * 2);
        }
      }
      ctx.fill();

      // Second pass: prominent, smooth brand-blue (#2563EB / #3B82F6) cursor spotlight
      if (!prefersReducedMotion && currentIntensity > 0.01) {
        const sigma = 92;
        const maxRadius = sigma * 2.5;
        const invTwoSigmaSq = 1 / (2 * sigma * sigma);
        const maxInfluenceSq = maxRadius * maxRadius;

        const startX =
          offsetX + Math.floor((currentX - maxRadius - offsetX) / step) * step;
        const endX = currentX + maxRadius;
        const startY =
          offsetY + Math.floor((currentY - maxRadius - offsetY) / step) * step;
        const endY = currentY + maxRadius;

        for (let y = startY; y <= endY; y += step) {
          if (y < -step || y > height + step) {
            continue;
          }
          const dy = y - currentY;
          const dySq = dy * dy;
          for (let x = startX; x <= endX; x += step) {
            if (x < -step || x > width + step) {
              continue;
            }
            const dx = x - currentX;
            const distSq = dx * dx + dySq;
            if (distSq > maxInfluenceSq) {
              continue;
            }

            // Smooth Gaussian falloff with zero harsh boundary
            const falloff =
              Math.exp(-distSq * invTwoSigmaSq) * currentIntensity;
            if (falloff < 0.02) {
              continue;
            }

            // Concentrated, clearly visible brand-blue illumination + gentle dot lift
            const alpha = Math.min(0.92, falloff * 0.92);
            const dotR = rBase + falloff * 0.85;
            const r = Math.round(37 + falloff * 22);
            const g = Math.round(99 + falloff * 31);
            const b = Math.round(235 + falloff * 11);

            ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(x, y, dotR, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      lastScrollX = scrollX;
      lastScrollY = scrollY;
      lastZoom = zoom;
    };

    const tick = () => {
      rafId = null;
      if (disposed) return;

      const vp = getViewport();
      const viewportChanged =
        Math.abs(vp.scrollX - lastScrollX) > 0.01 ||
        Math.abs(vp.scrollY - lastScrollY) > 0.01 ||
        Math.abs(vp.zoom - lastZoom) > 0.001;

      let animating = false;
      if (!prefersReducedMotion) {
        const dx = targetX - currentX;
        const dy = targetY - currentY;
        const di = targetIntensity - currentIntensity;

        if (Math.abs(di) > 0.004) {
          currentIntensity += di * (targetIntensity > currentIntensity ? 0.14 : 0.08);
          animating = true;
        } else {
          currentIntensity = targetIntensity;
        }

        if (currentX < -1000 && targetX > -1000) {
          currentX = targetX;
          currentY = targetY;
          animating = true;
        } else if (Math.abs(dx) > 0.2 || Math.abs(dy) > 0.2) {
          currentX += dx * 0.22;
          currentY += dy * 0.22;
          animating = true;
        } else {
          currentX = targetX;
          currentY = targetY;
        }
      }

      if (needsDraw || viewportChanged || animating) {
        draw();
        needsDraw = false;
      }

      if (animating) {
        scheduleFrame();
      }
    };

    const scheduleFrame = () => {
      if (rafId !== null || disposed) return;
      if (typeof win.requestAnimationFrame === "function") {
        rafId = win.requestAnimationFrame(tick);
      } else {
        draw();
      }
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (prefersReducedMotion) return;
      const rect = canvas.getBoundingClientRect();
      targetX = e.clientX - rect.left;
      targetY = e.clientY - rect.top;
      targetIntensity = 1;
      scheduleFrame();
    };

    const handlePointerLeave = () => {
      targetIntensity = 0;
      scheduleFrame();
    };

    // Listen on the workspace container (falls back to window) so pointer works over Excalidraw
    const targetEl = containerRef?.current ?? win;
    targetEl.addEventListener("pointermove", handlePointerMove as EventListener, {
      passive: true,
    });
    targetEl.addEventListener("pointerleave", handlePointerLeave as EventListener, {
      passive: true,
    });
    win.addEventListener("blur", handlePointerLeave);

    let unsubscribeChange: (() => void) | undefined;
    if (excalidrawAPI?.onChange) {
      unsubscribeChange = excalidrawAPI.onChange(() => {
        const vp = getViewport();
        if (
          Math.abs(vp.scrollX - lastScrollX) > 0.01 ||
          Math.abs(vp.scrollY - lastScrollY) > 0.01 ||
          Math.abs(vp.zoom - lastZoom) > 0.001
        ) {
          needsDraw = true;
          scheduleFrame();
        }
      });
    }

    let resizeObserver: ResizeObserver | undefined;
    if (typeof win.ResizeObserver === "function" && canvas.parentElement) {
      resizeObserver = new win.ResizeObserver(resize);
      resizeObserver.observe(canvas.parentElement);
    } else {
      win.addEventListener("resize", resize);
    }

    resize();

    return () => {
      disposed = true;
      if (rafId !== null && typeof win.cancelAnimationFrame === "function") {
        win.cancelAnimationFrame(rafId);
      }
      targetEl.removeEventListener(
        "pointermove",
        handlePointerMove as EventListener,
      );
      targetEl.removeEventListener(
        "pointerleave",
        handlePointerLeave as EventListener,
      );
      win.removeEventListener("blur", handlePointerLeave);
      win.removeEventListener("resize", resize);
      resizeObserver?.disconnect();
      unsubscribeChange?.();
    };
  }, [excalidrawAPI, containerRef, ownerDocument, ownerWindow, dotSpacing, baseRadius]);

  return (
    <canvas
      ref={canvasRef}
      data-testid="cursor-reactive-dot-grid"
      aria-hidden="true"
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        pointerEvents: "none",
        zIndex: 0,
        display: "block",
      }}
    />
  );
};
