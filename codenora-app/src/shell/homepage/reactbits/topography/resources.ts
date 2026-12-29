import {
  BLUR,
  COMPOSITE,
  DOWNSAMPLE,
  FIELD,
  FULLSCREEN,
  MARKER_FRAGMENT,
  MARKER_VERTEX,
  SCULPT,
  terrainFragment,
  terrainVertex,
} from "./shaders";
import { BLOOM_LEVELS, SCULPT_SIZE } from "./types";

import type {
  FieldTargetBox,
  ProgramItem,
  RenderTargetBox,
  SculptTarget,
} from "./types";

export const compile = (
  gl: WebGL2RenderingContext,
  type: number,
  source: string,
): WebGLShader | null => {
  const shader = gl.createShader(type);
  if (!shader) {
    return null;
  }
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  return shader;
};

export const link = (
  gl: WebGL2RenderingContext,
  vertexSource: string,
  fragmentSource: string,
): ProgramItem | null => {
  const vertex = compile(gl, gl.VERTEX_SHADER, vertexSource);
  const fragment = compile(gl, gl.FRAGMENT_SHADER, fragmentSource);
  const program = gl.createProgram();
  if (!vertex || !fragment || !program) {
    return null;
  }
  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  return { program, uniforms: {} };
};

export const resolve = (
  gl: WebGL2RenderingContext,
  item: ProgramItem,
): boolean => {
  if (!gl.getProgramParameter(item.program, gl.LINK_STATUS)) {
    return false;
  }
  const total = gl.getProgramParameter(item.program, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < total; i++) {
    const info = gl.getActiveUniform(item.program, i);
    if (info) {
      item.uniforms[info.name.replace(/\[0\]$/, "")] = gl.getUniformLocation(
        item.program,
        info.name,
      );
    }
  }
  return true;
};

export interface TopographyResources {
  parallel: { COMPLETION_STATUS_KHR: number } | null;
  floatTargets: boolean;
  terrain: ProgramItem;
  fieldProgram: ProgramItem | null;
  sculptProgram: ProgramItem | null;
  downProgram: ProgramItem;
  blurProgram: ProgramItem;
  compositeProgram: ProgramItem;
  markerProgram: ProgramItem;
  vao: WebGLVertexArrayObject | null;
  format: number;
  source: RenderTargetBox;
  levels: RenderTargetBox[][];
  sculpt: SculptTarget[] | null;
  sculptIndex: number;
  blank: WebGLTexture | null;
  field: FieldTargetBox;
  current: () => ProgramItem[];
  linked: () => boolean;
  settle: () => boolean;
  createTexture: (
    width: number,
    height: number,
    internal: number,
    wrap: number,
  ) => WebGLTexture | null;
  allocate: (
    target: RenderTargetBox,
    width: number,
    height: number,
    withDepth: boolean,
  ) => void;
  reserveField: (width: number, height: number) => void;
  bind: (unit: number, texture: WebGLTexture | null) => void;
  disposeBuffers: () => void;
}

export const createTopographyResources = (
  gl: WebGL2RenderingContext,
): TopographyResources | null => {
  const parallel = gl.getExtension("KHR_parallel_shader_compile") as {
    COMPLETION_STATUS_KHR: number;
  } | null;
  const floatTargets = Boolean(gl.getExtension("EXT_color_buffer_float"));
  const terrain = link(
    gl,
    terrainVertex(floatTargets),
    terrainFragment(floatTargets),
  );
  let fieldProgram = floatTargets ? link(gl, FULLSCREEN, FIELD) : null;
  let sculptProgram = floatTargets ? link(gl, FULLSCREEN, SCULPT) : null;
  const downProgram = link(gl, FULLSCREEN, DOWNSAMPLE);
  const blurProgram = link(gl, FULLSCREEN, BLUR);
  const compositeProgram = link(gl, FULLSCREEN, COMPOSITE);
  const markerProgram = link(gl, MARKER_VERTEX, MARKER_FRAGMENT);
  if (
    !terrain ||
    !downProgram ||
    !blurProgram ||
    !compositeProgram ||
    !markerProgram
  ) {
    return null;
  }

  const current = () =>
    [
      terrain,
      fieldProgram,
      sculptProgram,
      downProgram,
      blurProgram,
      compositeProgram,
      markerProgram,
    ].filter((item): item is ProgramItem => Boolean(item));

  const linked = () =>
    !parallel ||
    current().every((item) =>
      gl.getProgramParameter(item.program, parallel.COMPLETION_STATUS_KHR),
    );

  const optional = (item: ProgramItem | null) => {
    if (!item || resolve(gl, item)) {
      return item;
    }
    gl.deleteProgram(item.program);
    return null;
  };

  const settle = () => {
    fieldProgram = optional(fieldProgram);
    sculptProgram = optional(sculptProgram);
    resources.fieldProgram = fieldProgram;
    resources.sculptProgram = sculptProgram;
    return [
      terrain,
      downProgram,
      blurProgram,
      compositeProgram,
      markerProgram,
    ].every((item) => resolve(gl, item));
  };

  const vao = gl.createVertexArray();
  const format = floatTargets ? gl.RGBA16F : gl.RGBA8;

  const createTexture = (
    width: number,
    height: number,
    internal: number,
    wrap: number,
  ) => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, internal, width, height);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    return texture;
  };

  const createTarget = (): RenderTargetBox => ({
    texture: null,
    framebuffer: gl.createFramebuffer(),
    depth: null,
    width: 0,
    height: 0,
  });

  const allocate = (
    target: RenderTargetBox,
    width: number,
    height: number,
    withDepth: boolean,
  ) => {
    if (target.texture && target.width === width && target.height === height) {
      return;
    }
    if (target.texture) {
      gl.deleteTexture(target.texture);
    }
    target.texture = createTexture(width, height, format, gl.CLAMP_TO_EDGE);
    target.width = width;
    target.height = height;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      target.texture,
      0,
    );
    if (withDepth) {
      if (!target.depth) {
        target.depth = gl.createRenderbuffer();
      }
      gl.bindRenderbuffer(gl.RENDERBUFFER, target.depth);
      gl.renderbufferStorage(
        gl.RENDERBUFFER,
        gl.DEPTH_COMPONENT24,
        width,
        height,
      );
      gl.framebufferRenderbuffer(
        gl.FRAMEBUFFER,
        gl.DEPTH_ATTACHMENT,
        gl.RENDERBUFFER,
        target.depth,
      );
    }
  };

  const source = createTarget();
  const levels = Array.from({ length: BLOOM_LEVELS }, () => [
    createTarget(),
    createTarget(),
  ]);
  const sculpt: SculptTarget[] | null = sculptProgram
    ? [0, 1].map(() => {
        const texture = createTexture(
          SCULPT_SIZE,
          SCULPT_SIZE,
          gl.RG16F,
          gl.REPEAT,
        );
        const framebuffer = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
        gl.framebufferTexture2D(
          gl.FRAMEBUFFER,
          gl.COLOR_ATTACHMENT0,
          gl.TEXTURE_2D,
          texture,
          0,
        );
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        return { texture, framebuffer };
      })
    : null;

  const blank = createTexture(1, 1, gl.RGBA8, gl.REPEAT);
  const field: FieldTargetBox = {
    texture: null,
    heights: null,
    framebuffer: gl.createFramebuffer(),
    width: 0,
    height: 0,
  };

  const reserveField = (width: number, height: number) => {
    if (field.texture && width <= field.width && height <= field.height) {
      return;
    }
    if (field.texture) {
      gl.deleteTexture(field.texture);
    }
    if (field.heights) {
      gl.deleteTexture(field.heights);
    }
    field.width = Math.max(width, Math.ceil(field.width * 1.25), 64);
    field.height = Math.max(height, Math.ceil(field.height * 1.25), 64);
    field.texture = createTexture(
      field.width,
      field.height,
      gl.RGBA16F,
      gl.CLAMP_TO_EDGE,
    );
    field.heights = createTexture(
      field.width,
      field.height,
      gl.R32F,
      gl.CLAMP_TO_EDGE,
    );
    gl.bindTexture(gl.TEXTURE_2D, field.heights);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, field.framebuffer);
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT0,
      gl.TEXTURE_2D,
      field.texture,
      0,
    );
    gl.framebufferTexture2D(
      gl.FRAMEBUFFER,
      gl.COLOR_ATTACHMENT1,
      gl.TEXTURE_2D,
      field.heights,
      0,
    );
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
  };

  const bind = (unit: number, texture: WebGLTexture | null) => {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, texture);
  };

  const disposeBuffers = () => {
    [source, ...levels.flat()].forEach((target) => {
      if (target.texture) {
        gl.deleteTexture(target.texture);
      }
      if (target.depth) {
        gl.deleteRenderbuffer(target.depth);
      }
      gl.deleteFramebuffer(target.framebuffer);
    });
    resources.sculpt?.forEach((target) => {
      gl.deleteTexture(target.texture);
      gl.deleteFramebuffer(target.framebuffer);
    });
    gl.deleteTexture(blank);
    gl.deleteVertexArray(vao);
    if (field.texture) {
      gl.deleteTexture(field.texture);
    }
    if (field.heights) {
      gl.deleteTexture(field.heights);
    }
    gl.deleteFramebuffer(field.framebuffer);
  };

  const resources: TopographyResources = {
    parallel,
    floatTargets,
    terrain,
    fieldProgram,
    sculptProgram,
    downProgram,
    blurProgram,
    compositeProgram,
    markerProgram,
    vao,
    format,
    source,
    levels,
    sculpt,
    sculptIndex: 0,
    blank,
    field,
    current,
    linked,
    settle,
    createTexture,
    allocate,
    reserveField,
    bind,
    disposeBuffers,
  };

  return resources;
};
