import { Mesh, Program, RenderTarget, Renderer, Texture, Triangle } from "ogl";

import { resolveDomOwnership } from "../../../../platform/utils/domOwnership";
import {
  diffuse,
  fitScale,
  getBlueNoise,
  hexToRgb,
  measureEdge,
  wanderAt,
} from "./algorithms";
import { maskFragment, vertex, viewFragment } from "./shaders";
import {
  BURST_SECONDS,
  HOLD,
  INTRO_MS,
  KERNELS,
  MASK_SCALE,
  MAX_BURSTS,
  ORDERED,
} from "./types";

import type { MutableRefObject } from "react";
import type { VeilSettings } from "./types";

export interface DitherVeilEngineOptions {
  container: HTMLDivElement;
  src: string;
  settingsRef: MutableRefObject<VeilSettings>;
  wakeRef: MutableRefObject<() => void>;
  setFallbackMode: (fallback: boolean) => void;
}

export const mountDitherVeilEngine = ({
  container,
  src,
  settingsRef,
  wakeRef,
  setFallbackMode,
}: DitherVeilEngineOptions): (() => void) | undefined => {
  const { doc, win } = resolveDomOwnership(container);
  if (!win) {
    return undefined;
  }

  const probeCanvas = doc.createElement("canvas");
  let hasWebGL2 = false;
  try {
    hasWebGL2 = Boolean(probeCanvas.getContext?.("webgl2"));
  } catch {
    hasWebGL2 = false;
  }

  if (!hasWebGL2) {
    setFallbackMode(true);
    return undefined;
  }

  setFallbackMode(false);
  const reducedMotion =
    win.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

  const renderer = new Renderer({
    dpr: Math.min(win.devicePixelRatio || 1, 2),
    alpha: false,
    antialias: false,
  });
  const gl = renderer.gl;
  if (!gl) {
    setFallbackMode(true);
    return undefined;
  }

  const canvas = gl.canvas as HTMLCanvasElement;
  canvas.style.display = "block";
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  container.appendChild(canvas);

  const floatMask =
    renderer.isWebgl2 &&
    Boolean(renderer.getExtension("EXT_color_buffer_float"));
  const geometry = new Triangle(gl);

  const dataTexture = () =>
    new Texture(gl, {
      image: new Uint8Array(4),
      width: 1,
      height: 1,
      generateMipmaps: false,
      flipY: false,
      minFilter: gl.NEAREST,
      magFilter: gl.NEAREST,
    });

  const imageTexture = new Texture(gl, {
    minFilter: gl.LINEAR_MIPMAP_LINEAR,
    magFilter: gl.LINEAR,
  });
  const noiseTexture = dataTexture();
  const diffusedTexture = dataTexture();

  const createMask = (w: number, h: number) => {
    const gl2 = renderer.isWebgl2
      ? (gl as unknown as WebGL2RenderingContext)
      : null;
    return new RenderTarget(gl, {
      width: w,
      height: h,
      depth: false,
      type: floatMask && gl2 ? gl2.HALF_FLOAT : gl.UNSIGNED_BYTE,
      internalFormat: floatMask && gl2 ? gl2.RGBA16F : gl.RGBA,
      minFilter: gl.LINEAR,
      magFilter: gl.LINEAR,
    });
  };

  const destroyMask = (target: RenderTarget) => {
    gl.deleteFramebuffer(target.buffer);
    gl.deleteTexture(target.texture.texture);
  };

  let masks = [createMask(2, 2), createMask(2, 2)];

  const maskUniforms = {
    tPrev: { value: masks[0].texture },
    uSize: { value: [1, 1] },
    uFrom: { value: [0, 0] },
    uTo: { value: [0, 0] },
    uRadius: { value: 1 },
    uSoftness: { value: 0.5 },
    uStrength: { value: 0 },
    uFade: { value: 1 },
    uHold: { value: HOLD },
  };

  const viewUniforms = {
    tImage: { value: imageTexture },
    tMask: { value: masks[0].texture },
    tNoise: { value: noiseTexture },
    tDiffused: { value: diffusedTexture },
    uResolution: { value: [1, 1] },
    uCover: { value: [1, 1] },
    uLod: { value: 0 },
    uCell: { value: 3 },
    uPattern: { value: 0 },
    uPalette: { value: 0 },
    uLevels: { value: 2 },
    uInk: { value: [0, 0, 0] },
    uPaper: { value: [1, 1, 1] },
    uRimColor: { value: [1, 1, 1] },
    uRim: { value: 0 },
    uContrast: { value: 1 },
    uBrightness: { value: 0 },
    uReverse: { value: 0 },
    uIntro: { value: 0 },
    uHold: { value: HOLD },
    uMatte: { value: [0, 0, 0] },
    uKey: { value: 0 },
    uSize: { value: [1, 1] },
    uBursts: { value: Array.from({ length: MAX_BURSTS * 4 }, () => 0) },
    uBurstWidth: { value: 60 },
  };

  const makeProgram = (
    fragment: string,
    uniforms: Record<string, { value: unknown }>,
  ) =>
    new Program(gl, {
      vertex,
      fragment,
      uniforms,
      depthTest: false,
      depthWrite: false,
    });

  const maskMesh = new Mesh(gl, {
    geometry,
    program: makeProgram(maskFragment, maskUniforms),
  });
  const viewMesh = new Mesh(gl, {
    geometry,
    program: makeProgram(viewFragment, viewUniforms),
  });

  const sampler = doc.createElement("canvas");
  const samplerContext = sampler.getContext("2d", {
    willReadFrequently: true,
  });

  let image: HTMLImageElement | null = null;
  let introStart = 0;
  let diffusedKey = "";
  let diffusionBlocked = false;
  let width = 1;
  let height = 1;
  let visible = true;
  let raf = 0;
  let last = win.performance?.now() ?? Date.now();
  let trailUntil = 0;
  let presence = 0;
  let drift = 0;
  const pointer = { x: 0, y: 0, inside: false, fresh: true, placed: false };
  const brush = { x: 0, y: 0, px: 0, py: 0 };
  const bursts: Array<{ x: number; y: number; start: number }> = [];

  let resizePending = false;
  const applyLayout = () => {
    width = Math.max(1, container.clientWidth);
    height = Math.max(1, container.clientHeight);
    renderer.setSize(width, height);
    viewUniforms.uResolution.value = [canvas.width, canvas.height];
    maskUniforms.uSize.value = [width, height];
    viewUniforms.uSize.value = [width, height];
    const mw = Math.max(2, Math.round(width * MASK_SCALE));
    const mh = Math.max(2, Math.round(height * MASK_SCALE));
    if (mw !== masks[0].width || mh !== masks[0].height) {
      const previous = masks;
      masks = [createMask(mw, mh), createMask(mw, mh)];
      maskUniforms.tPrev.value = previous[0].texture;
      maskUniforms.uStrength.value = 0;
      maskUniforms.uFade.value = 0;
      renderer.render({ scene: maskMesh, target: masks[0] });
      previous.forEach(destroyMask);
    }
    if (!pointer.placed) {
      pointer.x = width / 2;
      pointer.y = height / 2;
    }
  };

  const layout = () => {
    resizePending = true;
    wake();
  };

  const updateDiffusion = (cell: number, s: VeilSettings) => {
    if (!image || !samplerContext) {
      return;
    }
    const cols = Math.max(1, Math.ceil(canvas.width / cell));
    const rows = Math.max(1, Math.ceil(canvas.height / cell));
    const key = [
      s.pattern,
      s.levels,
      s.palette,
      s.contrast,
      s.brightness,
      s.fit,
      cols,
      rows,
      canvas.width,
      canvas.height,
    ].join("|");
    if (key === diffusedKey) {
      return;
    }
    diffusedKey = key;
    const [cx, cy] = viewUniforms.uCover.value as [number, number];
    const iw = Math.max(1, image.naturalWidth);
    const ih = Math.max(1, image.naturalHeight);
    sampler.width = cols;
    sampler.height = rows;
    samplerContext.imageSmoothingEnabled = true;
    samplerContext.imageSmoothingQuality = "high";
    const [mr, mg, mb] = viewUniforms.uMatte.value as [number, number, number];
    samplerContext.fillStyle = `rgb(${mr * 255}, ${mg * 255}, ${mb * 255})`;
    samplerContext.fillRect(0, 0, cols, rows);
    const sx = (0.5 - 0.5 * cx) * iw;
    const sy = (0.5 - 0.5 * cy) * ih;
    const sw = ((cols * cell) / Math.max(1, canvas.width)) * cx * iw;
    const sh = ((rows * cell) / Math.max(1, canvas.height)) * cy * ih;
    const x0 = Math.max(sx, 0);
    const y0 = Math.max(sy, 0);
    const x1 = Math.min(sx + sw, iw);
    const y1 = Math.min(sy + sh, ih);
    if (x1 > x0 && y1 > y0 && sw > 0 && sh > 0) {
      samplerContext.drawImage(
        image,
        x0,
        y0,
        x1 - x0,
        y1 - y0,
        ((x0 - sx) / sw) * cols,
        ((y0 - sy) / sh) * rows,
        ((x1 - x0) / sw) * cols,
        ((y1 - y0) / sh) * rows,
      );
    }
    const grade = (v: number) =>
      Math.pow(
        Math.min(1, Math.max(0, (v - 0.5) * s.contrast + 0.5 + s.brightness)),
        1.6,
      );
    const pixels = samplerContext.getImageData(0, 0, cols, rows).data;
    diffusedTexture.image = diffuse(
      pixels,
      cols,
      rows,
      KERNELS[s.pattern],
      s.levels,
      s.palette === "rgb",
      grade,
    );
    diffusedTexture.width = cols;
    diffusedTexture.height = rows;
    diffusedTexture.needsUpdate = true;
  };

  const frame = (now: number) => {
    raf = 0;
    if (resizePending) {
      resizePending = false;
      applyLayout();
    }
    const s = settingsRef.current;
    if (!s || s.paused) {
      return;
    }
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;

    const wanderOn = s.wander && !reducedMotion;
    let targetX = pointer.x;
    let targetY = pointer.y;
    if (!pointer.inside && wanderOn) {
      drift = Math.min(1, drift + dt / 1.2);
      const [wx, wy] = wanderAt(now / 1000, width, height);
      const k = drift * drift * (3 - 2 * drift);
      targetX += (wx - targetX) * k;
      targetY += (wy - targetY) * k;
    } else {
      drift = 0;
    }

    presence +=
      ((pointer.inside || wanderOn ? 1 : 0) - presence) *
      (1 - Math.exp(-dt / 0.16));

    if (pointer.fresh) {
      brush.x = brush.px = targetX;
      brush.y = brush.py = targetY;
      pointer.fresh = false;
    } else {
      const follow = 1 - Math.exp(-dt / 0.035);
      brush.x += (targetX - brush.x) * follow;
      brush.y += (targetY - brush.y) * follow;
    }

    const burstData = viewUniforms.uBursts.value;
    burstData.fill(0);
    for (let i = bursts.length - 1; i >= 0; i--) {
      if ((now - bursts[i].start) / 1000 >= BURST_SECONDS) {
        bursts.splice(i, 1);
      }
    }
    bursts.forEach((b, i) => {
      const k = Math.max(0, (now - b.start) / 1000 / BURST_SECONDS);
      const reach =
        Math.hypot(Math.max(b.x, width - b.x), Math.max(b.y, height - b.y)) +
        viewUniforms.uBurstWidth.value;
      burstData[i * 4] = b.x;
      burstData[i * 4 + 1] = b.y;
      burstData[i * 4 + 2] = reach * Math.sin((k * Math.PI) / 2);
      burstData[i * 4 + 3] = 1 - k * k * k;
    });

    if (presence > 0.002) {
      trailUntil = now + s.linger * 1000 + 150;
    }

    const minFade = floatMask ? 0 : 1.5 / 255;
    const fade = s.linger > 0 ? dt / s.linger : 1;
    maskUniforms.tPrev.value = masks[0].texture;
    maskUniforms.uFrom.value = [brush.px, brush.py];
    maskUniforms.uTo.value = [brush.x, brush.y];
    maskUniforms.uRadius.value = s.revealRadius * (0.45 + 0.55 * presence);
    maskUniforms.uSoftness.value = s.softness;
    maskUniforms.uStrength.value = presence;
    maskUniforms.uFade.value = Math.max(fade, minFade);
    viewUniforms.uBurstWidth.value = Math.max(60, s.revealRadius * 0.9);
    renderer.render({ scene: maskMesh, target: masks[1] });
    masks.reverse();
    brush.px = brush.x;
    brush.py = brush.y;

    const cell = Math.max(1, Math.round(s.pixelSize * renderer.dpr));
    if (image) {
      viewUniforms.uCover.value = fitScale(
        canvas.width,
        canvas.height,
        image.naturalWidth,
        image.naturalHeight,
        s.fit === "contain",
      );
    }
    let patternIndex = ORDERED[s.pattern] ?? 0;
    if (KERNELS[s.pattern]) {
      patternIndex = 0;
      if (image && !diffusionBlocked) {
        try {
          updateDiffusion(cell, s);
          patternIndex = 3;
        } catch {
          diffusionBlocked = true;
        }
      }
    }
    if (patternIndex === 1 && noiseTexture.width !== 64) {
      noiseTexture.image = getBlueNoise();
      noiseTexture.width = 64;
      noiseTexture.height = 64;
      noiseTexture.needsUpdate = true;
    }

    const texelsPerPixel = image
      ? (viewUniforms.uCover.value[0] * image.naturalWidth) /
        Math.max(1, canvas.width)
      : 1;
    viewUniforms.tMask.value = masks[0].texture;
    viewUniforms.uCell.value = cell;
    viewUniforms.uLod.value = Math.log2(Math.max(cell * texelsPerPixel, 1));
    viewUniforms.uPattern.value = patternIndex;
    viewUniforms.uPalette.value = s.palette === "rgb" ? 1 : 0;
    viewUniforms.uLevels.value = Math.max(2, Math.round(s.levels));
    viewUniforms.uInk.value = hexToRgb(s.inkColor);
    viewUniforms.uPaper.value = hexToRgb(s.paperColor);
    viewUniforms.uRimColor.value = hexToRgb(s.rimColor);
    viewUniforms.uRim.value = Math.min(Math.max(s.rim, 0), 0.95);
    viewUniforms.uContrast.value = s.contrast;
    viewUniforms.uBrightness.value = s.brightness;
    viewUniforms.uReverse.value = s.reverse ? 1 : 0;
    const intro = image ? Math.min(1, (now - introStart) / INTRO_MS) : 0;
    viewUniforms.uIntro.value = 1 - Math.pow(1 - intro, 2);
    renderer.render({ scene: viewMesh });

    const busy =
      pointer.inside ||
      wanderOn ||
      presence > 0.002 ||
      bursts.length > 0 ||
      now < trailUntil ||
      (Boolean(image) && intro < 1);
    if (busy && visible && !s.paused) {
      raf = win.requestAnimationFrame(frame);
    }
  };

  const wake = () => {
    if (raf || !visible || settingsRef.current.paused) {
      return;
    }
    last = win.performance?.now() ?? Date.now();
    raf = win.requestAnimationFrame(frame);
  };
  wakeRef.current = wake;

  const ImgCtor = (win as typeof win & { Image?: typeof Image }).Image || Image;
  const img = new ImgCtor();
  img.crossOrigin = "anonymous";
  img.decoding = "async";
  img.onload = () => {
    image = img;
    imageTexture.image = img;
    try {
      if (samplerContext) {
        const edge = measureEdge(samplerContext, img);
        viewUniforms.uMatte.value = edge.matte;
        viewUniforms.uKey.value = edge.plain ? 1 : 0;
      }
    } catch {
      // Ignore CORS canvas readout restrictions if an external image is supplied
    }
    introStart = win.performance?.now() ?? Date.now();
    wake();
  };
  img.src = src;

  const locate = (e: PointerEvent) => {
    const rect = container.getBoundingClientRect();
    pointer.x = e.clientX - rect.left;
    pointer.y = e.clientY - rect.top;
    pointer.placed = true;
  };

  const onMove = (e: PointerEvent) => {
    locate(e);
    if (!pointer.inside) {
      pointer.inside = true;
      pointer.fresh = true;
    }
    wake();
  };

  const onLeave = () => {
    pointer.inside = false;
    wake();
  };

  const onDown = (e: PointerEvent) => {
    onMove(e);
    if (
      !settingsRef.current?.clickBurst ||
      (e.pointerType === "mouse" && e.button !== 0)
    ) {
      return;
    }
    bursts.push({
      x: pointer.x,
      y: pointer.y,
      start: win.performance?.now() ?? Date.now(),
    });
    if (bursts.length > MAX_BURSTS) {
      bursts.shift();
    }
  };

  container.addEventListener("pointermove", onMove, { passive: true });
  container.addEventListener("pointerenter", onMove, { passive: true });
  container.addEventListener("pointerdown", onDown, { passive: true });
  container.addEventListener("pointerleave", onLeave, { passive: true });
  container.addEventListener("pointercancel", onLeave, { passive: true });

  const resizeObserver =
    typeof win.ResizeObserver === "function"
      ? new win.ResizeObserver(() => {
          layout();
          wake();
        })
      : null;
  resizeObserver?.observe(container);

  const intersectionObserver =
    typeof win.IntersectionObserver === "function"
      ? new win.IntersectionObserver(([entry]) => {
          visible = Boolean(entry?.isIntersecting);
          wake();
        })
      : null;
  intersectionObserver?.observe(container);

  layout();
  wake();

  return () => {
    win.cancelAnimationFrame?.(raf);
    wakeRef.current = () => {};
    resizeObserver?.disconnect();
    intersectionObserver?.disconnect();
    img.onload = null;
    container.removeEventListener("pointermove", onMove);
    container.removeEventListener("pointerenter", onMove);
    container.removeEventListener("pointerdown", onDown);
    container.removeEventListener("pointerleave", onLeave);
    container.removeEventListener("pointercancel", onLeave);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    if (canvas.parentNode) {
      canvas.parentNode.removeChild(canvas);
    }
  };
};
