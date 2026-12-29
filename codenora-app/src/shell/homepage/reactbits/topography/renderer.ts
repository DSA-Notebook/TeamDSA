import {
  clamp,
  computeCamera,
  computeFootprint,
  computeGrid,
  groundDepth,
  lens,
  nearRange,
  smoother,
  toRgb,
  viewProjection,
} from "./math";
import {
  BLOOM_LEVELS,
  FREQUENCY,
  HEIGHT,
  MARKER_SPACING,
  MAX_CELLS,
  SCULPT_SIZE,
  SUN,
} from "./types";

import type { TopographyResources } from "./resources";
import type {
  ResolvedSettings,
  TopographyGlitchState,
  TopographyPulse,
  TopographySimState,
  TopographyViewState,
} from "./types";

export interface TopographyRenderContext {
  gl: WebGL2RenderingContext;
  canvas: HTMLCanvasElement;
  res: TopographyResources;
  view: TopographyViewState;
  state: TopographySimState;
  matrix: Float32Array;
  pulseData: Float32Array;
  glitchData: Float32Array;
  glitchState: TopographyGlitchState;
  pulses: TopographyPulse[];
}

export const renderTopographyFrame = (
  ctx: TopographyRenderContext,
  s: ResolvedSettings,
) => {
  const {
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
  } = ctx;
  const {
    terrain,
    fieldProgram,
    downProgram,
    blurProgram,
    compositeProgram,
    markerProgram,
    vao,
    source,
    levels,
    sculpt,
    blank,
    field,
    allocate,
    reserveField,
    bind,
  } = res;

  const cam = computeCamera(state);
  viewProjection(cam, view.width / view.height, matrix);

  const bottom = groundDepth(view, cam, -1);
  const top = Math.min(groundDepth(view, cam, 1), cam.distance * 3.2);
  const horizon = Math.max(top, bottom * 1.6, cam.distance * 1.4);
  const fadeEnd = horizon + (bottom * 1.8 - horizon) * s.fog;
  const fadeStart = fadeEnd * 0.7 + (bottom * 0.7 - fadeEnd * 0.7) * s.fog;
  const box = computeFootprint(view, state, cam, s, fadeEnd);

  const cellKey = `${view.width}x${view.height}@${view.ratio}|${Math.round(
    state.tilt / 4,
  )}|${Math.round(state.elevation * 5)}|${s.fog}`;
  if (cellKey !== view.cellKey) {
    view.cellKey = cellKey;
    const focal =
      (view.height * view.ratio * 0.5) / lens(view.width / view.height);
    let cell = clamp((14 * Math.max(box.near, 0.5)) / focal, 0.02, 0.4);
    const cells =
      ((box.maxX - box.minX) * (box.maxZ - box.minZ)) / (cell * cell);
    if (cells > MAX_CELLS) {
      cell *= Math.sqrt(cells / MAX_CELLS);
    }
    view.cell = cell;
  }

  const rgb = toRgb(s.color);
  const height = state.elevation * HEIGHT * state.rise;
  const layout = computeGrid(state, box, view.cell);
  const near = nearRange(view, cam, s);
  const dots = s.markers >= 0 ? computeGrid(state, box, MARKER_SPACING) : null;
  const touch = state.hit && s.mouseInteraction ? state.presence : 0;
  const heatStrength = touch * (0.35 + 0.5 * s.mouseStrength);
  const focusScale = s.depthOfField * view.height * 0.016;
  const reveal = smoother(state.intro / 0.35);
  const hitX = state.hit ? state.hit.x : 0;
  const hitZ = state.hit ? state.hit.z : 0;

  pulseData.fill(0);
  pulses.forEach((p, i) => {
    pulseData.set(
      [p.x, p.z, p.age * 4.2, Math.exp(-p.age * 1.1) * smoother(p.age / 0.08)],
      i * 4,
    );
  });

  gl.bindVertexArray(vao);
  if (fieldProgram) {
    const w = layout.columns + 7;
    const h2 = layout.rows + 7;
    reserveField(w, h2);
    gl.bindFramebuffer(gl.FRAMEBUFFER, field.framebuffer);
    gl.viewport(0, 0, w, h2);
    gl.useProgram(fieldProgram.program);
    const f = fieldProgram.uniforms;
    bind(0, sculpt ? sculpt[res.sculptIndex].texture : blank);
    gl.uniform1i(f.uSculpt, 0);
    gl.uniform1f(f.uSculptOn, sculpt ? 1 : 0);
    gl.uniform1f(f.uFrequency, FREQUENCY / state.scale);
    gl.uniform2f(f.uMorph, state.morph * 0.37, state.morph * 0.23);
    gl.uniform4fv(f.uPulses, pulseData);
    gl.uniform2i(
      f.uBase,
      layout.k0 - 2 + layout.camX,
      layout.m0 - 2 + layout.camZ,
    );
    gl.uniform1f(f.uCell, layout.cell);
    gl.uniform1f(f.uDetail, s.detail);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  const drawTerrain = (
    pixel: number,
    w: number,
    targetHeight: number,
    stride: number,
  ) => {
    gl.viewport(0, 0, w, targetHeight);
    gl.useProgram(terrain.program);
    const u = terrain.uniforms;
    bind(0, fieldProgram ? field.texture : blank);
    gl.uniform1i(u.uField, 0);
    bind(1, fieldProgram ? field.heights : blank);
    gl.uniform1i(u.uHeightField, 1);
    gl.uniform1f(u.uFrequency, FREQUENCY / state.scale);
    gl.uniform2f(u.uMorph, state.morph * 0.37, state.morph * 0.23);
    gl.uniform4fv(u.uPulses, pulseData);
    gl.uniform2i(u.uOrigin, layout.k0, layout.m0);
    gl.uniform2i(u.uCamCell, layout.camX, layout.camZ);
    gl.uniform2f(u.uCamFrac, layout.fracX, layout.fracZ);
    gl.uniform1f(u.uCell, layout.cell);
    gl.uniform1i(u.uStride, stride);
    gl.uniform1f(u.uHeight, height);
    gl.uniform3fv(u.uEye, cam.eye);
    gl.uniform3fv(u.uForward, cam.f);
    gl.uniform3fv(u.uNear, near);
    gl.uniform1f(u.uRefDepth, cam.distance);
    gl.uniformMatrix4fv(u.uViewProj, false, matrix);
    gl.uniform1f(u.uDetail, s.detail);
    gl.uniform1f(u.uLines, s.lineCount);
    gl.uniform1f(u.uLineWidth, s.lineWidth * pixel);
    gl.uniform1f(u.uMajor, s.majorLines ? 1 : 0);
    gl.uniform3fv(u.uColor, rgb);
    gl.uniform1f(u.uBrightness, s.brightness);
    gl.uniform2f(u.uFade, fadeStart, fadeEnd);
    gl.uniform3f(
      u.uFocus,
      state.focus,
      focusScale * pixel,
      view.height * 0.03 * pixel,
    );
    gl.uniform4f(u.uHeat, hitX, hitZ, 0.9 * s.mouseRadius, heatStrength);
    gl.uniform4f(
      u.uLamp,
      hitX,
      state.hit ? state.hit.y + 1.4 : 0,
      hitZ,
      heatStrength,
    );
    gl.uniform4f(u.uTrace, state.level, state.trace, hitX, hitZ);
    gl.uniform3fv(u.uSun, SUN);
    gl.uniform1f(u.uReveal, reveal);
    gl.uniform1f(u.uLightMode, s.lightMode ? 1 : 0);
    gl.uniform1f(u.uOpacity, s.opacity);
    gl.uniform4fv(u.uGlitch, glitchData);
    gl.uniform1f(u.uGlitchSeed, glitchState.seed);
    gl.uniform1f(u.uPixel, pixel);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LESS);
    gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);
    gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.drawArraysInstanced(
      gl.TRIANGLE_STRIP,
      0,
      2 * (Math.ceil(layout.columns / stride) + 1),
      Math.ceil(layout.rows / stride),
    );

    if (dots) {
      gl.useProgram(markerProgram.program);
      const m = markerProgram.uniforms;
      bind(2, sculpt ? sculpt[res.sculptIndex].texture : blank);
      gl.uniform1i(m.uSculpt, 2);
      gl.uniform1f(m.uSculptOn, sculpt ? 1 : 0);
      gl.uniform1f(m.uFrequency, FREQUENCY / state.scale);
      gl.uniform2f(m.uMorph, state.morph * 0.37, state.morph * 0.23);
      gl.uniform4fv(m.uPulses, pulseData);
      gl.uniform3fv(m.uEye, cam.eye);
      gl.uniform3fv(m.uForward, cam.f);
      gl.uniform3fv(m.uNear, near);
      gl.uniform2i(m.uOrigin, dots.k0, dots.m0);
      gl.uniform2i(m.uCamCell, dots.camX, dots.camZ);
      gl.uniform2f(m.uCamFrac, dots.fracX, dots.fracZ);
      gl.uniform1f(m.uSpacing, dots.cell);
      gl.uniform1i(m.uColumns, dots.columns + 1);
      gl.uniform1f(m.uHeight, height);
      gl.uniformMatrix4fv(m.uViewProj, false, matrix);
      gl.uniform2f(m.uView, w, targetHeight);
      gl.uniform1f(m.uSize, 4 * pixel);
      gl.uniform1f(m.uRefDepth, cam.distance);
      gl.uniform4f(m.uHeat, hitX, hitZ, 1.2 * s.mouseRadius, heatStrength);
      gl.uniform1f(m.uTime, state.clock);
      gl.uniform4fv(m.uGlitch, glitchData);
      gl.uniform1f(m.uPixel, pixel);
      gl.uniform3fv(m.uColor, rgb);
      gl.uniform2f(m.uFade, fadeStart, fadeEnd);
      gl.uniform1f(m.uReveal, reveal);
      gl.uniform1f(m.uBrightness, s.brightness);
      gl.uniform1f(m.uLightMode, s.lightMode ? 1 : 0);
      gl.uniform1f(m.uOpacity, s.opacity);
      gl.uniform1f(m.uStyle, s.markers);
      gl.depthFunc(gl.LEQUAL);
      gl.depthMask(false);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArraysInstanced(
        gl.TRIANGLE_STRIP,
        0,
        4,
        (dots.columns + 1) * (dots.rows + 1),
      );
      gl.disable(gl.BLEND);
      gl.depthMask(true);
    }
    gl.disable(gl.DEPTH_TEST);
  };

  const bloom = s.glow > 0.001;
  if (bloom) {
    const bw = Math.max(1, Math.round(view.width / 2));
    const bh = Math.max(1, Math.round(view.height / 2));
    allocate(source, bw, bh, true);
    levels.forEach((pair, index) => {
      const lw = Math.max(1, Math.round(view.width / 2 ** (index + 2)));
      const lh = Math.max(1, Math.round(view.height / 2 ** (index + 2)));
      allocate(pair[0], lw, lh, false);
      allocate(pair[1], lw, lh, false);
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, source.framebuffer);
    drawTerrain(0.5, bw, bh, 2);
    let from = source;
    levels.forEach(([front, back]) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, front.framebuffer);
      gl.viewport(0, 0, front.width, front.height);
      gl.useProgram(downProgram.program);
      bind(0, from.texture);
      gl.uniform1i(downProgram.uniforms.uSource, 0);
      gl.uniform2f(downProgram.uniforms.uTarget, front.width, front.height);
      gl.uniform2f(
        downProgram.uniforms.uTexel,
        1 / from.width,
        1 / from.height,
      );
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.useProgram(blurProgram.program);
      gl.uniform1i(blurProgram.uniforms.uSource, 0);
      gl.uniform2f(blurProgram.uniforms.uTarget, back.width, back.height);
      gl.bindFramebuffer(gl.FRAMEBUFFER, back.framebuffer);
      bind(0, front.texture);
      gl.uniform2f(blurProgram.uniforms.uStep, 1 / front.width, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.bindFramebuffer(gl.FRAMEBUFFER, front.framebuffer);
      bind(0, back.texture);
      gl.uniform2f(blurProgram.uniforms.uStep, 0, 1 / back.height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      from = front;
    });
  }

  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  drawTerrain(view.ratio, canvas.width, canvas.height, 1);

  if (bloom) {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.useProgram(compositeProgram.program);
    const c = compositeProgram.uniforms;
    levels.forEach(([front], index) => {
      bind(index, front.texture);
      gl.uniform1i(c[`uBloom${index}`], index);
    });
    gl.uniform2f(c.uView, canvas.width, canvas.height);
    gl.uniform1f(c.uGlow, s.glow * reveal);
    gl.uniform1f(c.uLightMode, s.lightMode ? 1 : 0);
    gl.enable(gl.BLEND);
    if (s.lightMode) {
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    } else {
      gl.blendFunc(gl.ONE, gl.ONE);
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.disable(gl.BLEND);
  }
  for (let unit = BLOOM_LEVELS; unit >= 0; unit--) {
    bind(unit, null);
  }
};

export const updateTopographySculpt = (
  gl: WebGL2RenderingContext,
  res: TopographyResources,
  state: TopographySimState,
  s: ResolvedSettings,
  dt: number,
) => {
  const { sculpt, sculptProgram, bind } = res;
  if (!sculpt || !sculptProgram) {
    return false;
  }
  const brush =
    s.mouseInteraction && s.hoverEffect === "lift" && state.presence > 0.001
      ? state.hit
      : null;
  const burst = state.burst;
  if (!brush && !burst && state.sculptLife <= 0) {
    return false;
  }
  const from = state.brushFrom || brush;
  const read = sculpt[res.sculptIndex];
  const write = sculpt[1 - res.sculptIndex];
  gl.bindFramebuffer(gl.FRAMEBUFFER, write.framebuffer);
  gl.viewport(0, 0, SCULPT_SIZE, SCULPT_SIZE);
  gl.useProgram(sculptProgram.program);
  const u = sculptProgram.uniforms;
  bind(0, read.texture);
  gl.uniform1i(u.uPrevious, 0);
  if (brush && from) {
    gl.uniform4f(u.uSegment, from.x, from.z, brush.x, brush.z);
  } else {
    gl.uniform4f(u.uSegment, 0, 0, 0, 0);
  }
  gl.uniform4f(
    u.uBrush,
    1.1 * s.mouseRadius,
    0.9 * s.mouseStrength,
    1 - Math.exp(-dt * 7),
    brush ? state.presence : 0,
  );
  if (burst) {
    const before = smoother(burst.age / 0.7);
    burst.age += dt;
    const amount =
      (smoother(burst.age / 0.7) - before) *
      0.9 *
      Math.max(s.mouseStrength, 0.3);
    gl.uniform4f(u.uBurst, burst.x, burst.z, 1.6 * s.mouseRadius, amount);
    if (burst.age >= 0.7) {
      state.burst = null;
    }
  } else {
    gl.uniform4f(u.uBurst, 0, 0, 1, 0);
  }
  const tau = 0.25 + 3 * s.trail * s.trail;
  gl.uniform2f(u.uDecay, Math.exp(-dt / tau), Math.exp(-dt / 0.7));
  gl.disable(gl.BLEND);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  res.sculptIndex = 1 - res.sculptIndex;
  state.brushFrom = brush ? { x: brush.x, z: brush.z } : null;
  if (brush || burst) {
    state.sculptLife = tau * 6;
  } else {
    state.sculptLife -= dt;
  }
  return true;
};
