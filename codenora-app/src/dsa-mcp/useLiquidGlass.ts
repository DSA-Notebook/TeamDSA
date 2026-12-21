/**
 * DSA Notebook — Unified Liquid Glass React Hooks
 *
 * Wraps the bundled, three-engine-verified `liquid-glass-web` engine
 * (`./lib/liquid-glass.js`). Never rewrites SVG displacement filters from
 * memory and always destroys GPU/SVG resources on unmount.
 *
 * Optical note:
 *   - Uses `mode: "backdrop"` with `fit: true` for floating chrome over the
 *     live Excalidraw canvas + dotted grid.
 *   - In Chromium (Chrome/Edge), this attaches real runtime SVG
 *     `feDisplacementMap` refraction via `backdrop-filter: url(#…)`.
 *   - In WebKit (Safari/iOS) and Gecko (Firefox), where `backdrop-filter: url()`
 *     is not supported, the engine cleanly applies the calibrated frosted
 *     `fallback` blur.
 */

import { useEffect, useRef, type RefObject } from "react";
import {
  createGlass,
  createSpring,
  engine as liquidGlassEngine,
  type LiquidGlassController,
  type LiquidGlassOptions,
  type SpringController,
} from "./lib/liquid-glass.js";

export type LiquidGlassPresetName =
  | "navbar"
  | "sidebar"
  | "capsuleBar"
  | "circularButton"
  | "canvasCard";

export const LIQUID_GLASS_PRESETS: Readonly<
  Record<LiquidGlassPresetName, LiquidGlassOptions>
> = {
  // Capsule navbar — luminous glass rod with strong specular rim & refraction
  navbar: {
    mode: "backdrop",
    fit: true,
    radius: 26,
    refraction: 20,
    bezel: 0.9,
    curvature: 2.6,
    ior: 1.52,
    chroma: 0.28,
    blur: 0.3,
    specular: 1.0,
    specularWidth: 3.1,
    lightAngle: -120,
    fallback: "blur(6px) saturate(1.6)",
  },
  // Left Universal Component Library — luminous clear optical glass panel
  sidebar: {
    mode: "backdrop",
    fit: true,
    radius: 28,
    refraction: 24,
    bezel: 0.38,
    curvature: 3.6,
    ior: 1.52,
    chroma: 0.26,
    blur: 0.4,
    specular: 1.0,
    specularWidth: 3.1,
    lightAngle: -120,
    fallback: "blur(6px) saturate(1.6)",
  },
  // Bottom floating capsule bars (Play/Next, Zoom, Contextual Format Bar)
  capsuleBar: {
    mode: "backdrop",
    fit: true,
    radius: 22,
    refraction: 18,
    bezel: 0.85,
    curvature: 2.8,
    ior: 1.52,
    chroma: 0.26,
    blur: 0.3,
    specular: 1.0,
    specularWidth: 2.9,
    lightAngle: -120,
    fallback: "blur(6px) saturate(1.6)",
  },
  // Standalone circular glass control (e.g. collapsed Components rail button)
  circularButton: {
    mode: "backdrop",
    fit: true,
    radius: 20,
    refraction: 16,
    bezel: 0.9,
    curvature: 2.8,
    ior: 1.52,
    chroma: 0.26,
    blur: 0.2,
    specular: 1.0,
    specularWidth: 2.7,
    lightAngle: -120,
    fallback: "blur(5px) saturate(1.6)",
  },
  // Canvas-native Question, Explanation & Dropdown cards (bright rim, clear center)
  canvasCard: {
    mode: "backdrop",
    fit: true,
    radius: 14,
    refraction: 16,
    bezel: 0.32,
    curvature: 3.8,
    ior: 1.5,
    chroma: 0.22,
    blur: 0.5,
    specular: 1.0,
    specularWidth: 2.7,
    lightAngle: -120,
    fallback: "blur(6px) saturate(1.5)",
  },
} as const;

export function isBackdropRefractionSupported(): boolean {
  return liquidGlassEngine === "blink";
}

function canMountOpticalGlass(el: HTMLElement | null): boolean {
  if (!el) return false;
  const win = el.ownerDocument?.defaultView;
  if (!win) return false;
  // jsdom lacks real canvas 2D image encoding; skip gracefully in unit tests
  if (typeof win.HTMLCanvasElement === "undefined") return false;
  if (
    typeof navigator !== "undefined" &&
    /jsdom/i.test(navigator.userAgent ?? "")
  ) {
    return false;
  }
  return true;
}

/**
 * Attaches the real `liquid-glass-web` optical refraction controller to an
 * HTML element using one of the calibrated application presets.
 */
export function useLiquidGlass<T extends HTMLElement>(
  preset: LiquidGlassPresetName,
  overrides?: Partial<LiquidGlassOptions>,
  mountKey: string | boolean | number = true,
): RefObject<T | null> {
  const ref = useRef<T | null>(null);
  const controllerRef = useRef<LiquidGlassController | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!mountKey || !canMountOpticalGlass(el) || !el) {
      return;
    }
    try {
      const options: LiquidGlassOptions = {
        ...LIQUID_GLASS_PRESETS[preset],
        ...(overrides ?? {}),
      };
      controllerRef.current = createGlass(el, options);
    } catch {
      // Fail gracefully to CSS tint + blur fallback if optical init fails
      controllerRef.current = null;
    }
    return () => {
      try {
        controllerRef.current?.destroy();
      } catch {
        // Ignore teardown errors
      }
      controllerRef.current = null;
    };
    // Create once per preset/mountKey transition; dynamic updates go through controller directly.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [preset, mountKey]);

  return ref;
}

/**
 * Drives tactile Liquid Glass press/release squish directly via `createSpring`
 * without triggering React re-renders. Automatically respects
 * `prefers-reduced-motion` inside `createSpring`.
 */
export function useLiquidPressSpring<T extends HTMLElement>(): {
  ref: RefObject<T | null>;
  handlers: {
    onPointerDown: () => void;
    onPointerUp: () => void;
    onPointerCancel: () => void;
    onPointerLeave: () => void;
  };
} {
  const ref = useRef<T | null>(null);
  const springRef = useRef<SpringController | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof window === "undefined") {
      return;
    }
    springRef.current = createSpring(
      0,
      (p) => {
        if (!ref.current) return;
        const scaleX = 1 + 0.045 * p;
        const scaleY = 1 - 0.025 * p;
        ref.current.style.transform =
          Math.abs(p) < 0.002 ? "" : `scale(${scaleX.toFixed(4)}, ${scaleY.toFixed(4)})`;
      },
      { stiffness: 520, damping: 30 },
    );
    return () => {
      springRef.current?.stop();
      springRef.current = null;
    };
  }, []);

  return {
    ref,
    handlers: {
      onPointerDown: () => springRef.current?.set(1),
      onPointerUp: () => springRef.current?.set(0),
      onPointerCancel: () => springRef.current?.set(0),
      onPointerLeave: () => springRef.current?.set(0),
    },
  };
}
