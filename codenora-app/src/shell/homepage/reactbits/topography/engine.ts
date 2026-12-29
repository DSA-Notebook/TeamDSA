import { resolveDomOwnership } from "../../../../platform/utils/domOwnership";
import {
  clamp,
  computeCamera,
  fineDetail,
  pickTerrain,
  relief,
  smoother,
} from "./math";
import { renderTopographyFrame, updateTopographySculpt } from "./renderer";
import { createTopographyResources } from "./resources";
import { FREQUENCY, INTRO_SECONDS, MAX_PULSES, ORBIT } from "./types";

import type { MutableRefObject } from "react";
import type {
  ResolvedSettings,
  TopographyGlitchState,
  TopographyPulse,
  TopographySimState,
  TopographyViewState,
} from "./types";

export interface TopographyEngineOptions {
  container: HTMLDivElement;
  canvas: HTMLCanvasElement;
  settingsRef: MutableRefObject<ResolvedSettings>;
  wakeRef: MutableRefObject<(() => void) | null>;
  releaseRef: MutableRefObject<number>;
  setWebglUnavailable: (unavailable: boolean) => void;
  onContextRestored: () => void;
}

export const mountTopographyEngine = ({
  container,
  canvas,
  settingsRef,
  wakeRef,
  releaseRef,
  setWebglUnavailable,
  onContextRestored,
}: TopographyEngineOptions): (() => void) | undefined => {
  const { doc, win } = resolveDomOwnership(container);
  if (!win) {
    return undefined;
  }

  const ratio = Math.min(
    settingsRef.current.dpr || win.devicePixelRatio || 1,
    2,
  );
  let gl: WebGL2RenderingContext | null = null;
  try {
    gl = canvas.getContext("webgl2", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: ratio < 1.5,
      depth: true,
      stencil: false,
      powerPreference: "high-performance",
    });
  } catch {
    gl = null;
  }

  if (!gl) {
    setWebglUnavailable(true);
    return undefined;
  }

  setWebglUnavailable(false);
  win.cancelAnimationFrame?.(releaseRef.current);
  releaseRef.current = 0;

  const res = createTopographyResources(gl);
  if (!res) {
    setWebglUnavailable(true);
    return undefined;
  }

  if (!res.parallel && !res.settle()) {
    res.current().forEach((item) => gl!.deleteProgram(item.program));
    setWebglUnavailable(true);
    return undefined;
  }

  const onContextLost = (event: Event) => event.preventDefault();
  canvas.addEventListener("webglcontextlost", onContextLost);
  canvas.addEventListener("webglcontextrestored", onContextRestored);

  const reduce =
    win.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  const matrix = new Float32Array(16);
  const pulseData = new Float32Array(MAX_PULSES * 4);
  const glitchData = new Float32Array(12);
  const glitchState: TopographyGlitchState = {
    until: 0,
    next: 1.5,
    roll: 0,
    seed: 0,
  };
  let entropy = 7919;
  const random = () => {
    entropy = (entropy * 16807) % 2147483647;
    return (entropy - 1) / 2147483646;
  };
  const pulses: TopographyPulse[] = [];
  const pointer = { x: 0, y: 0, inside: false };
  const view: TopographyViewState = {
    width: 1,
    height: 1,
    ratio: 1,
    cell: 0.05,
    cellKey: "",
  };
  const state: TopographySimState = {
    intro: settingsRef.current.intro && !reduce ? 0 : 1,
    rise: 1,
    travelX: 0,
    travelZ: 0,
    morph: 0,
    yaw: 0,
    pitch: 0,
    yawVelocity: 0,
    pitchVelocity: 0,
    presence: 0,
    focus: ORBIT,
    hit: null,
    brushFrom: null,
    sculptLife: 0,
    burst: null,
    level: 0,
    trace: 0,
    clock: 0,
    tilt: settingsRef.current.tilt,
    elevation: settingsRef.current.elevation,
    scale: settingsRef.current.scale,
  };
  state.rise = smoother(state.intro);
  let raf = 0;
  let last = 0;
  let visible = true;
  let quiet = 0;
  let ready = !res.parallel;
  let disposed = false;

  const renderCtx = {
    gl,
    canvas,
    res,
    view,
    state,
    matrix,
    pulseData,
    glitchData,
    glitchState,
    pulses,
  };

  const render = () => {
    if (!ready || !gl) {
      return;
    }
    renderTopographyFrame(renderCtx, settingsRef.current);
  };

  let sizedDpr = settingsRef.current.dpr;

  const resize = () => {
    const s = settingsRef.current;
    sizedDpr = s.dpr;
    view.width = Math.max(1, container.clientWidth);
    view.height = Math.max(1, container.clientHeight);
    view.ratio = Math.min(s.dpr || win.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(view.width * view.ratio));
    canvas.height = Math.max(1, Math.round(view.height * view.ratio));
    render();
    wake();
  };

  const frame = (now: number) => {
    raf = 0;
    const s = settingsRef.current;
    if (!visible || doc.hidden || s.paused) {
      return;
    }
    if (!ready) {
      if (gl!.isContextLost()) {
        return;
      }
      if (!res.linked()) {
        raf = win.requestAnimationFrame(frame);
        return;
      }
      if (!res.settle()) {
        dispose();
        return;
      }
      if (!res.sculptProgram && res.sculpt) {
        res.sculpt.forEach((target) => {
          gl!.deleteTexture(target.texture);
          gl!.deleteFramebuffer(target.framebuffer);
        });
        res.sculpt = null;
      }
      ready = true;
      render();
    }
    if (s.dpr !== sizedDpr) {
      resize();
    }
    const dt = last ? clamp((now - last) / 1000, 0, 1 / 20) : 1 / 60;
    last = now;

    if (!s.intro || reduce) {
      state.intro = 1;
    } else if (state.intro < 1) {
      state.intro = Math.min(1, state.intro + dt / INTRO_SECONDS);
    }
    state.rise = smoother(state.intro);
    const ease = reduce ? 1 : 1 - Math.exp(-dt / 0.4);
    state.tilt += (s.tilt - state.tilt) * ease;
    state.elevation += (s.elevation - state.elevation) * ease;
    state.scale = s.scale;

    state.clock += dt;
    const glitching = reduce ? 0 : s.glitch;
    if (glitching > 0) {
      if (
        state.clock >= glitchState.next &&
        state.clock >= glitchState.until
      ) {
        glitchState.until =
          state.clock + 0.1 + random() * 0.22 * (0.5 + glitching);
        glitchState.next =
          glitchState.until + (9 - 7.4 * glitching) * (0.45 + random() * 1.1);
        glitchState.roll = 0;
      }
      if (state.clock < glitchState.until) {
        if (state.clock >= glitchState.roll) {
          glitchData.fill(0);
          const count = 1 + Math.floor(random() * 3);
          for (let i = 0; i < count; i++) {
            const band = 3 + random() * random() * view.height * 0.14;
            const y = random() * view.height;
            const shift = (random() - 0.5) * 2 * (10 + 46 * glitching);
            glitchData.set(
              [y, y + band, shift, 1 + random() * 3 * glitching],
              i * 4,
            );
          }
          glitchState.seed = random();
          glitchState.roll = state.clock + 0.04 + random() * 0.05;
        }
      } else {
        glitchData.fill(0);
      }
    } else {
      glitchData.fill(0);
    }

    if (!reduce) {
      state.travelX += s.direction[0] * s.speed * 0.8 * dt;
      state.travelZ += s.direction[1] * s.speed * 0.8 * dt;
      state.morph += s.morph * 0.12 * dt;
    }

    const engaged = pointer.inside && s.mouseInteraction;
    state.presence +=
      ((engaged ? 1 : 0) - state.presence) *
      (1 - Math.exp(-dt / (engaged ? 0.18 : 0.45)));

    const nx = (pointer.x / view.width) * 2 - 1;
    const ny = 1 - (pointer.y / view.height) * 2;
    const lean = reduce || !engaged ? 0 : s.parallax;
    const targetYaw = nx * lean * 0.09;
    const targetPitch = -ny * lean * 0.045;
    state.yawVelocity +=
      (38 * (targetYaw - state.yaw) - 11 * state.yawVelocity) * dt;
    state.pitchVelocity +=
      (38 * (targetPitch - state.pitch) - 11 * state.pitchVelocity) * dt;
    state.yaw += state.yawVelocity * dt;
    state.pitch += state.pitchVelocity * dt;

    const cam = computeCamera(state);
    if (engaged) {
      state.hit = pickTerrain(view, state, cam, s, nx, ny);
      if (state.hit && state.brushFrom) {
        const jump = Math.hypot(
          state.hit.x - state.brushFrom.x,
          state.hit.z - state.brushFrom.z,
        );
        if (jump > 3 * s.mouseRadius) {
          state.brushFrom = null;
        }
      }
    } else if (state.presence < 0.002) {
      state.hit = null;
      state.brushFrom = null;
    }

    const tracing =
      state.hit && s.mouseInteraction && s.hoverEffect === "trace"
        ? state.presence
        : 0;
    if (state.hit) {
      const frequency = FREQUENCY / state.scale;
      const target =
        relief(
          state.hit.x,
          state.hit.z,
          frequency,
          state.morph * 0.37,
          state.morph * 0.23,
        ) +
        s.detail * 0.1 * fineDetail(state.hit.x, state.hit.z, frequency);
      state.level =
        state.trace < 0.01
          ? target
          : state.level + (target - state.level) * (1 - Math.exp(-dt / 0.09));
    }
    state.trace += (tracing - state.trace) * (1 - Math.exp(-dt / 0.2));

    const focusTarget =
      state.hit && s.depthOfField > 0 ? state.hit.depth : cam.distance;
    state.focus += (focusTarget - state.focus) * (1 - Math.exp(-dt / 0.35));

    for (let i = pulses.length - 1; i >= 0; i--) {
      pulses[i].age += dt;
      if (pulses[i].age > 4) {
        pulses.splice(i, 1);
      }
    }

    const sculpting = updateTopographySculpt(gl!, res, state, s, dt);
    render();

    const settling =
      Math.abs(s.tilt - state.tilt) > 0.01 ||
      Math.abs(s.elevation - state.elevation) > 1e-4 ||
      Math.abs(state.yaw - targetYaw) > 1e-4 ||
      Math.abs(state.pitch - targetPitch) > 1e-4 ||
      Math.abs(state.yawVelocity) > 1e-4 ||
      Math.abs(state.pitchVelocity) > 1e-4 ||
      Math.abs(focusTarget - state.focus) > 1e-3 ||
      Math.abs(tracing - state.trace) > 1e-3;
    const busy =
      (!reduce &&
        (s.speed !== 0 || s.morph !== 0 || s.glitch > 0 || s.markers >= 0)) ||
      state.intro < 1 ||
      pulses.length > 0 ||
      sculpting ||
      settling ||
      (state.presence > 0.001 && state.presence < 0.999);
    quiet = busy ? 0 : quiet + dt;
    if (quiet < 0.5 && !s.paused && visible) {
      raf = win.requestAnimationFrame(frame);
    }
  };

  function wake() {
    quiet = 0;
    if (!raf && visible && !doc.hidden && !settingsRef.current.paused) {
      last = 0;
      raf = win.requestAnimationFrame(frame);
    }
  }

  const locate = (event: PointerEvent) => {
    const rect = container.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    return {
      x,
      y,
      inside: x >= 0 && y >= 0 && x <= rect.width && y <= rect.height,
    };
  };

  const onPointerMove = (event: PointerEvent) => {
    const { x, y, inside } = locate(event);
    const was = pointer.inside;
    pointer.inside = inside;
    if (inside) {
      pointer.x = x;
      pointer.y = y;
    }
    if (inside || was) {
      wake();
    }
  };

  const onPointerDown = (event: PointerEvent) => {
    const s = settingsRef.current;
    const { x, y, inside } = locate(event);
    if (!inside) {
      return;
    }
    pointer.x = x;
    pointer.y = y;
    pointer.inside = true;
    wake();
    if (s.glitch > 0 && !reduce) {
      glitchState.until = state.clock + 0.16;
      glitchState.roll = 0;
    }
    if (
      !s.mouseInteraction ||
      (s.clickEffect !== "pulse" && s.clickEffect !== "peak")
    ) {
      return;
    }
    const hit = pickTerrain(
      view,
      state,
      computeCamera(state),
      s,
      (x / view.width) * 2 - 1,
      1 - (y / view.height) * 2,
    );
    if (!hit) {
      return;
    }
    if (s.clickEffect === "peak" && res.sculpt) {
      state.burst = { x: hit.x, z: hit.z, age: 0 };
    } else if (s.clickEffect === "pulse") {
      if (pulses.length >= MAX_PULSES) {
        pulses.shift();
      }
      pulses.push({ x: hit.x, z: hit.z, age: 0 });
    }
  };

  const onPointerUp = (event: PointerEvent) => {
    if (event.pointerType !== "touch") {
      return;
    }
    pointer.inside = false;
    wake();
  };

  const onPointerLeave = () => {
    pointer.inside = false;
    wake();
  };

  const onVisibility = () => wake();

  const resizeObserver =
    typeof win.ResizeObserver === "function"
      ? new win.ResizeObserver(resize)
      : null;
  resizeObserver?.observe(container);

  const intersection =
    typeof win.IntersectionObserver === "function"
      ? new win.IntersectionObserver((entries) => {
          visible = entries.some((entry) => entry.isIntersecting);
          if (visible) {
            wake();
          }
        })
      : null;
  intersection?.observe(container);

  win.addEventListener("pointermove", onPointerMove, { passive: true });
  win.addEventListener("pointerdown", onPointerDown, { passive: true });
  win.addEventListener("pointerup", onPointerUp, { passive: true });
  win.addEventListener("pointercancel", onPointerUp, { passive: true });
  doc.documentElement?.addEventListener("pointerleave", onPointerLeave);
  doc.addEventListener("visibilitychange", onVisibility);

  const release = () => {
    if (!gl || gl.isContextLost()) {
      return;
    }
    if (!ready && !res.linked()) {
      win.requestAnimationFrame(release);
      return;
    }
    res.current().forEach((item) => gl!.deleteProgram(item.program));
  };

  const dispose = () => {
    if (disposed || !gl) {
      return;
    }
    disposed = true;
    win.cancelAnimationFrame?.(raf);
    wakeRef.current = null;
    resizeObserver?.disconnect();
    intersection?.disconnect();
    win.removeEventListener("pointermove", onPointerMove);
    win.removeEventListener("pointerdown", onPointerDown);
    win.removeEventListener("pointerup", onPointerUp);
    win.removeEventListener("pointercancel", onPointerUp);
    doc.documentElement?.removeEventListener("pointerleave", onPointerLeave);
    doc.removeEventListener("visibilitychange", onVisibility);
    canvas.removeEventListener("webglcontextlost", onContextLost);
    canvas.removeEventListener("webglcontextrestored", onContextRestored);
    res.disposeBuffers();
    release();
  };

  resize();
  wakeRef.current = wake;

  return () => {
    dispose();
    const free = () => {
      releaseRef.current = 0;
      if (!canvas.isConnected && gl && !gl.isContextLost()) {
        gl.getExtension("WEBGL_lose_context")?.loseContext();
      }
    };
    if (canvas.isConnected) {
      releaseRef.current = win.requestAnimationFrame(free);
    } else {
      free();
    }
  };
};
