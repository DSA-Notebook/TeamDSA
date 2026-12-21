/**
 * Client-side idempotent registration for the official `liquidglass.dev`
 * web components (`lg-button`, `lg-panel`, `lg-navbar`, `lg-menubar`,
 * `lg-menu`, `lg-segmented`, `lg-switch`, `lg-slider`, `lg-dock`, `lg-lens`).
 *
 * Ensures the library is imported and registered exactly once on the client
 * and safely skipped in SSR / jsdom environments where SVG/Canvas measurement
 * is unavailable.
 */

let registered = false;
let toastFn:
  | ((
      message: string,
      options?: {
        icon?: "check" | "info" | "alert" | "bell" | string | null;
        duration?: number;
        container?: HTMLElement;
        tone?: "light" | "clear" | "tinted";
        backdrop?: string;
      },
    ) => { close: () => void; element: HTMLElement })
  | null = null;

export function canRegisterLiquidGlass(doc?: Document): boolean {
  const targetDoc = doc ?? (typeof document !== "undefined" ? document : null);
  const win = targetDoc?.defaultView;
  if (!targetDoc || !win) return false;
  if (typeof win.customElements === "undefined") return false;
  if (
    typeof navigator !== "undefined" &&
    /jsdom/i.test(navigator.userAgent ?? "")
  ) {
    return false;
  }
  return true;
}

export async function ensureLiquidGlassRegistered(
  doc?: Document,
): Promise<boolean> {
  if (registered) return true;
  if (!canRegisterLiquidGlass(doc)) return false;

  try {
    const mod = await import("../lib/components.js");
    toastFn = mod.toast;
    registered = true;
    return true;
  } catch {
    return false;
  }
}

export function isLiquidGlassRegistered(): boolean {
  return registered;
}

export function showLiquidToast(
  message: string,
  options?: {
    icon?: "check" | "info" | "alert" | "bell" | string | null;
    duration?: number;
    container?: HTMLElement;
    tone?: "light" | "clear" | "tinted";
    backdrop?: string;
  },
): { close: () => void; element: HTMLElement } | null {
  if (toastFn) {
    return toastFn(message, { tone: "light", ...options });
  }
  // Trigger lazy load for next call
  void ensureLiquidGlassRegistered();
  return null;
}
