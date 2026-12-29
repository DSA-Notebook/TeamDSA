import { FAR, FOV, FREQUENCY, HEIGHT, MAX_CELLS, NEAR, ORBIT } from "./types";

import type {
  CameraState,
  ResolvedSettings,
  TopographyFootprint,
  TopographyGridLayout,
  TopographySimState,
  TopographyViewState,
} from "./types";

export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export const smoother = (x: number) => {
  const t = clamp(x, 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};

export const lattice = (x: number, y: number) => {
  let h =
    (Math.imul(x + 1073741824, 2654435761) +
      Math.imul(y + 1073741824, 2246822519)) >>>
    0;
  h = Math.imul(h ^ (h >>> 15), 739982445) >>> 0;
  h = Math.imul(h ^ (h >>> 12), 695872825) >>> 0;
  return (h ^ (h >>> 15)) >>> 0;
};

export const corner = (cx: number, cy: number, fx: number, fy: number) => {
  const h = lattice(cx, cy);
  return ((h & 65535) / 32767.5 - 1) * fx + ((h >>> 16) / 32767.5 - 1) * fy;
};

export const noise = (x: number, y: number) => {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
  const uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = corner(ix, iy, fx, fy);
  const b = corner(ix + 1, iy, fx - 1, fy);
  const d = corner(ix, iy + 1, fx, fy - 1);
  const e = corner(ix + 1, iy + 1, fx - 1, fy - 1);
  const top = a + (b - a) * ux;
  return top + (d + (e - d) * ux - top) * uy;
};

export const relief = (
  tx: number,
  tz: number,
  frequency: number,
  morphX: number,
  morphZ: number,
) => {
  let px = tx * frequency;
  let pz = tz * frequency;
  const wx = noise(px * 0.42 + morphX, pz * 0.42 + morphZ);
  const wz = noise(px * 0.42 - morphZ + 5.2, pz * 0.42 - morphX + 1.3);
  px += wx * 0.8;
  pz += wz * 0.8;
  let n = noise(px, pz) * 0.55;
  const qx = 1.6 * px - 1.2 * pz + 7.1;
  const qz = 1.2 * px + 1.6 * pz + 3.7;
  n += noise(qx, qz) * 0.15;
  n += noise(1.6 * qx - 1.2 * qz + 1.9, 1.2 * qx + 1.6 * qz + 8.3) * 0.04;
  const s = Math.log(1 + Math.exp(7 * (3 * n + 0.05))) / 7;
  return s * s * 1.4 + 0.1 * n;
};

export const fineDetail = (tx: number, tz: number, frequency: number) => {
  const px = tx * frequency * 5 + 13.1;
  const pz = tz * frequency * 5 + 4.7;
  return (
    noise(px, pz) * 0.6 +
    noise(1.6 * px - 1.2 * pz + 2.3, 1.2 * px + 1.6 * pz + 6.1) * 0.3
  );
};

export const toRgb = (hex: string): [number, number, number] => {
  let h = String(hex || "#ffffff")
    .replace("#", "")
    .trim();
  if (h.length === 3 || h.length === 4) {
    h = h
      .slice(0, 3)
      .split("")
      .map((c) => c + c)
      .join("");
  }
  const num = parseInt(h.slice(0, 6), 16);
  if (Number.isNaN(num)) {
    return [1, 1, 1];
  }
  return [
    ((num >> 16) & 255) / 255,
    ((num >> 8) & 255) / 255,
    (num & 255) / 255,
  ];
};

export const orient = (yaw: number, pitch: number) => {
  const cp = Math.cos(pitch);
  const f: [number, number, number] = [
    Math.sin(yaw) * cp,
    -Math.sin(pitch),
    Math.cos(yaw) * cp,
  ];
  const r: [number, number, number] = [Math.cos(yaw), 0, -Math.sin(yaw)];
  const u: [number, number, number] = [
    f[1] * r[2] - f[2] * r[1],
    f[2] * r[0] - f[0] * r[2],
    f[0] * r[1] - f[1] * r[0],
  ];
  return { f, r, u };
};

export const lens = (aspect: number) => clamp(0.4877 / aspect, FOV, 0.6);

export const viewProjection = (
  { eye, f, r, u }: CameraState,
  aspect: number,
  out: Float32Array,
) => {
  const t = 1 / lens(aspect);
  const nf = 1 / (NEAR - FAR);
  const view = [
    r[0],
    u[0],
    -f[0],
    0,
    r[1],
    u[1],
    -f[1],
    0,
    r[2],
    u[2],
    -f[2],
    0,
    -(r[0] * eye[0] + r[1] * eye[1] + r[2] * eye[2]),
    -(u[0] * eye[0] + u[1] * eye[1] + u[2] * eye[2]),
    f[0] * eye[0] + f[1] * eye[1] + f[2] * eye[2],
    1,
  ];
  const projection = [
    t / aspect,
    0,
    0,
    0,
    0,
    t,
    0,
    0,
    0,
    0,
    (FAR + NEAR) * nf,
    -1,
    0,
    0,
    2 * FAR * NEAR * nf,
    0,
  ];
  for (let c = 0; c < 4; c++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) {
        sum += projection[k * 4 + row] * view[c * 4 + k];
      }
      out[c * 4 + row] = sum;
    }
  }
  return out;
};

export const computeCamera = (state: TopographySimState): CameraState => {
  const pitch = Math.min(
    (state.tilt * Math.PI) / 180 + state.pitch,
    Math.PI / 2 - 1e-4,
  );
  const frame = orient(state.yaw, pitch);
  const lift = state.elevation * HEIGHT * state.rise * 0.18;
  const clearance = state.elevation * HEIGHT * state.rise * 1.3 + 0.9;
  const distance = Math.max(ORBIT, (clearance - lift) / Math.sin(pitch));
  return {
    ...frame,
    distance,
    eye: [
      -frame.f[0] * distance,
      lift - frame.f[1] * distance,
      -frame.f[2] * distance,
    ],
  };
};

export const rayDirection = (
  view: TopographyViewState,
  cam: CameraState,
  nx: number,
  ny: number,
): [number, number, number] => {
  const aspect = view.width / view.height;
  const t = lens(aspect);
  const d: [number, number, number] = [
    cam.f[0] + cam.r[0] * nx * t * aspect + cam.u[0] * ny * t,
    cam.f[1] + cam.r[1] * nx * t * aspect + cam.u[1] * ny * t,
    cam.f[2] + cam.r[2] * nx * t * aspect + cam.u[2] * ny * t,
  ];
  const length = Math.hypot(d[0], d[1], d[2]) || 1;
  return [d[0] / length, d[1] / length, d[2] / length];
};

export const along = (cam: CameraState, d: [number, number, number]) =>
  d[0] * cam.f[0] + d[1] * cam.f[1] + d[2] * cam.f[2];

export const groundDepth = (
  view: TopographyViewState,
  cam: CameraState,
  ny: number,
) => {
  const d = rayDirection(view, cam, 0, ny);
  if (d[1] > -1e-3) {
    return Infinity;
  }
  return (cam.eye[1] / -d[1]) * along(cam, d);
};

export const nearRange = (
  view: TopographyViewState,
  cam: CameraState,
  s: ResolvedSettings,
): [number, number, number] => [
  groundDepth(view, cam, -1) * 0.9,
  cam.distance,
  s.foreground,
];

export const settleAt = (
  cam: CameraState,
  near: [number, number, number],
  x: number,
  z: number,
) => {
  const depth =
    (x - cam.eye[0]) * cam.f[0] -
    cam.eye[1] * cam.f[1] +
    (z - cam.eye[2]) * cam.f[2];
  return (
    near[2] +
    (1 - near[2]) *
      smoother((depth - near[0]) / Math.max(near[1] - near[0], 1e-3))
  );
};

export const pickTerrain = (
  view: TopographyViewState,
  state: TopographySimState,
  cam: CameraState,
  s: ResolvedSettings,
  nx: number,
  ny: number,
) => {
  const d = rayDirection(view, cam, nx, ny);
  const height = state.elevation * HEIGHT * state.rise;
  const frequency = FREQUENCY / state.scale;
  const near = nearRange(view, cam, s);
  const above = (distance: number) => {
    const x = cam.eye[0] + d[0] * distance;
    const z = cam.eye[2] + d[2] * distance;
    const ground = relief(
      state.travelX + x,
      state.travelZ + z,
      frequency,
      state.morph * 0.37,
      state.morph * 0.23,
    );
    return (
      cam.eye[1] +
      d[1] * distance -
      ground * height * settleAt(cam, near, x, z)
    );
  };
  let distance = NEAR;
  let gap = above(distance);
  for (let i = 0; i < 180 && distance < FAR * 0.5; i++) {
    const next = distance + Math.max(0.02, gap * 0.4);
    const value = above(next);
    if (value < 0) {
      let lo = distance;
      let hi = next;
      for (let k = 0; k < 10; k++) {
        const mid = (lo + hi) * 0.5;
        if (above(mid) < 0) {
          hi = mid;
        } else {
          lo = mid;
        }
      }
      return {
        x: state.travelX + cam.eye[0] + d[0] * hi,
        y: cam.eye[1] + d[1] * hi,
        z: state.travelZ + cam.eye[2] + d[2] * hi,
        depth: hi * along(cam, d),
      };
    }
    distance = next;
    gap = value;
  }
  return null;
};

export const computeFootprint = (
  view: TopographyViewState,
  state: TopographySimState,
  cam: CameraState,
  s: ResolvedSettings,
  fadeEnd: number,
): TopographyFootprint => {
  const ceiling =
    state.elevation * HEIGHT * state.rise * 1.7 + 0.2 + s.mouseStrength;
  const box: TopographyFootprint = {
    minX: Infinity,
    maxX: -Infinity,
    minZ: Infinity,
    maxZ: -Infinity,
    near: Infinity,
  };
  const add = (d: [number, number, number], distance: number) => {
    const x = cam.eye[0] + d[0] * distance;
    const z = cam.eye[2] + d[2] * distance;
    box.minX = Math.min(box.minX, x);
    box.maxX = Math.max(box.maxX, x);
    box.minZ = Math.min(box.minZ, z);
    box.maxZ = Math.max(box.maxZ, z);
  };
  for (const nx of [-1.08, 0, 1.08]) {
    for (const ny of [-1.08, 1.08]) {
      const d = rayDirection(view, cam, nx, ny);
      const forward = Math.max(along(cam, d), 1e-3);
      let near = NEAR;
      let far = (fadeEnd * 1.05) / forward;
      if (d[1] < -1e-4) {
        near = Math.max(NEAR, (cam.eye[1] - ceiling) / -d[1]);
        far = Math.min(far, cam.eye[1] / -d[1]);
      }
      near = Math.min(near, far);
      add(d, near);
      add(d, far);
      box.near = Math.min(box.near, near * forward);
    }
  }
  return box;
};

export const computeGrid = (
  state: TopographySimState,
  box: TopographyFootprint,
  cell: number,
): TopographyGridLayout => {
  const camX = Math.floor(state.travelX / cell);
  const camZ = Math.floor(state.travelZ / cell);
  const fracX = state.travelX - camX * cell;
  const fracZ = state.travelZ - camZ * cell;
  const k0 = Math.floor((box.minX + fracX) / cell) - 2;
  const m0 = Math.floor((box.minZ + fracZ) / cell) - 2;
  const columns = clamp(
    Math.ceil((box.maxX + fracX) / cell) + 2 - k0,
    1,
    4000,
  );
  const rows = clamp(
    Math.ceil((box.maxZ + fracZ) / cell) + 2 - m0,
    1,
    Math.floor((MAX_CELLS * 1.5) / columns),
  );
  return { cell, camX, camZ, fracX, fracZ, k0, m0, columns, rows };
};
