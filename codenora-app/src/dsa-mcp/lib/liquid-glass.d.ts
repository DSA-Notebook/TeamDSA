export interface LiquidGlassOptions {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  radius?: number;
  refraction?: number;
  bezel?: number;
  curvature?: number;
  ior?: number;
  invert?: boolean;
  chroma?: number;
  blur?: number;
  specular?: number;
  specularWidth?: number;
  lightAngle?: number;
  mapScale?: number;
  fit?: boolean;
  clip?: boolean;
  mode?: "wrap" | "backdrop";
  fallback?: string;
  sync?: boolean;
  hidden?: boolean;
}

export interface LiquidGlassController {
  update: (next?: Partial<LiquidGlassOptions>) => void;
  destroy: () => void;
}

export interface SpringOptions {
  stiffness?: number;
  damping?: number;
  mass?: number;
  precision?: number;
}

export interface SpringController {
  set: (target: number, opts?: { immediate?: boolean }) => void;
  readonly value: number;
  readonly target: number;
  stop: () => void;
}

export const engine: "blink" | "webkit" | "gecko" | "unknown";
export const reducedMotion: { readonly matches: boolean };
export const DEFAULTS: Readonly<
  Required<
    Pick<
      LiquidGlassOptions,
      | "x"
      | "y"
      | "width"
      | "height"
      | "radius"
      | "refraction"
      | "bezel"
      | "curvature"
      | "ior"
      | "invert"
      | "chroma"
      | "blur"
      | "specular"
      | "specularWidth"
      | "lightAngle"
      | "mapScale"
    >
  >
>;

export function renderLensMap(
  options?: LiquidGlassOptions,
  scale?: number,
): { canvas: HTMLCanvasElement; width: number; height: number };

export function createGlass(
  element: HTMLElement,
  options?: LiquidGlassOptions,
): LiquidGlassController;

export function createSpring(
  initial: number,
  onUpdate: (value: number, velocity: number) => void,
  options?: SpringOptions,
): SpringController;
