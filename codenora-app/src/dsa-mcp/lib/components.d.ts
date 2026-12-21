export {
  createGlass,
  createSpring,
  renderLensMap,
  engine,
  DEFAULTS,
  type LiquidGlassOptions,
  type LiquidGlassController,
  type SpringOptions,
  type SpringController,
} from "./liquid-glass.js";

export interface ToastOptions {
  icon?: "check" | "info" | "alert" | "bell" | string | null;
  duration?: number;
  container?: HTMLElement;
  tone?: "light" | "clear" | "tinted";
  backdrop?: string;
}

export function toast(
  message: string,
  options?: ToastOptions,
): { close: () => void; element: HTMLElement };

export const LgSwitch: typeof HTMLElement;
export const LgSlider: typeof HTMLElement;
export const LgSegmented: typeof HTMLElement;
export const LgButton: typeof HTMLElement;
export const LgPanel: typeof HTMLElement;
export const LgNavbar: typeof HTMLElement;
export const LgMenubar: typeof HTMLElement;
export const LgMenu: typeof HTMLElement;
export const LgToast: typeof HTMLElement;
export const LgDock: typeof HTMLElement;
export const LgLens: typeof HTMLElement;
export const Surface: new (...args: unknown[]) => unknown;
