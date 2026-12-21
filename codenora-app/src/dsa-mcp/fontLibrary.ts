/**
 * DSA Notebook — Premium Typography Library & On-Demand Font Loader
 *
 * Provides 25 curated font families grouped into 4 categories, an 8-step
 * typography scale, and lazy Google Fonts injection using the caller's
 * `ownerDocument` (never bare global `document`).
 */

export type FontCategory =
  | "Modern Sans Serif"
  | "Professional & Technical"
  | "Serif & Editorial"
  | "Monospace";

export interface FontFamilyOption {
  name: string;
  category: FontCategory;
  fallback: string;
  googleSpec: string;
}

export const FONT_CATEGORIES: readonly FontCategory[] = [
  "Modern Sans Serif",
  "Professional & Technical",
  "Serif & Editorial",
  "Monospace",
] as const;

export const PREMIUM_FONT_LIBRARY: readonly FontFamilyOption[] = [
  // Modern Sans Serif (10)
  {
    name: "Inter",
    category: "Modern Sans Serif",
    fallback: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    googleSpec: "Inter:ital,wght@0,400;0,500;0,600;0,700;1,400;1,600",
  },
  {
    name: "Geist",
    category: "Modern Sans Serif",
    fallback: '"Inter", -apple-system, BlinkMacSystemFont, sans-serif',
    googleSpec: "Geist:wght@400;500;600;700",
  },
  {
    name: "Manrope",
    category: "Modern Sans Serif",
    fallback: '"Inter", sans-serif',
    googleSpec: "Manrope:wght@400;500;600;700",
  },
  {
    name: "Plus Jakarta Sans",
    category: "Modern Sans Serif",
    fallback: '"Inter", sans-serif',
    googleSpec: "Plus+Jakarta+Sans:ital,wght@0,400;0,500;0,600;0,700;1,400",
  },
  {
    name: "DM Sans",
    category: "Modern Sans Serif",
    fallback: '"Inter", sans-serif',
    googleSpec: "DM+Sans:ital,wght@0,400;0,500;0,600;0,700;1,400",
  },
  {
    name: "Sora",
    category: "Modern Sans Serif",
    fallback: '"Inter", sans-serif',
    googleSpec: "Sora:wght@400;500;600;700",
  },
  {
    name: "Outfit",
    category: "Modern Sans Serif",
    fallback: '"Inter", sans-serif',
    googleSpec: "Outfit:wght@400;500;600;700",
  },
  {
    name: "Urbanist",
    category: "Modern Sans Serif",
    fallback: '"Inter", sans-serif',
    googleSpec: "Urbanist:ital,wght@0,400;0,500;0,600;0,700;1,400",
  },
  {
    name: "Space Grotesk",
    category: "Modern Sans Serif",
    fallback: '"Inter", sans-serif',
    googleSpec: "Space+Grotesk:wght@400;500;600;700",
  },
  {
    name: "IBM Plex Sans",
    category: "Modern Sans Serif",
    fallback: '"Inter", sans-serif',
    googleSpec: "IBM+Plex+Sans:ital,wght@0,400;0,500;0,600;0,700;1,400",
  },

  // Professional & Technical (8)
  {
    name: "Roboto",
    category: "Professional & Technical",
    fallback: '"Inter", sans-serif',
    googleSpec: "Roboto:ital,wght@0,400;0,500;0,700;1,400",
  },
  {
    name: "Source Sans 3",
    category: "Professional & Technical",
    fallback: '"Inter", sans-serif',
    googleSpec: "Source+Sans+3:ital,wght@0,400;0,500;0,600;0,700;1,400",
  },
  {
    name: "Public Sans",
    category: "Professional & Technical",
    fallback: '"Inter", sans-serif',
    googleSpec: "Public+Sans:ital,wght@0,400;0,500;0,600;0,700;1,400",
  },
  {
    name: "Work Sans",
    category: "Professional & Technical",
    fallback: '"Inter", sans-serif',
    googleSpec: "Work+Sans:ital,wght@0,400;0,500;0,600;0,700;1,400",
  },
  {
    name: "Noto Sans",
    category: "Professional & Technical",
    fallback: '"Inter", sans-serif',
    googleSpec: "Noto+Sans:ital,wght@0,400;0,500;0,600;0,700;1,400",
  },
  {
    name: "Lato",
    category: "Professional & Technical",
    fallback: '"Inter", sans-serif',
    googleSpec: "Lato:ital,wght@0,400;0,700;1,400",
  },
  {
    name: "Nunito Sans",
    category: "Professional & Technical",
    fallback: '"Inter", sans-serif',
    googleSpec: "Nunito+Sans:ital,wght@0,400;0,500;0,600;0,700;1,400",
  },
  {
    name: "Figtree",
    category: "Professional & Technical",
    fallback: '"Inter", sans-serif',
    googleSpec: "Figtree:ital,wght@0,400;0,500;0,600;0,700;1,400",
  },

  // Serif & Editorial (4)
  {
    name: "Playfair Display",
    category: "Serif & Editorial",
    fallback: "Georgia, serif",
    googleSpec: "Playfair+Display:ital,wght@0,400;0,600;0,700;1,400",
  },
  {
    name: "Lora",
    category: "Serif & Editorial",
    fallback: "Georgia, serif",
    googleSpec: "Lora:ital,wght@0,400;0,500;0,600;0,700;1,400",
  },
  {
    name: "Merriweather",
    category: "Serif & Editorial",
    fallback: "Georgia, serif",
    googleSpec: "Merriweather:ital,wght@0,400;0,700;1,400",
  },
  {
    name: "DM Serif Display",
    category: "Serif & Editorial",
    fallback: "Georgia, serif",
    googleSpec: "DM+Serif+Display:ital@0;1",
  },

  // Monospace (3)
  {
    name: "JetBrains Mono",
    category: "Monospace",
    fallback: '"Fira Code", Menlo, monospace',
    googleSpec: "JetBrains+Mono:ital,wght@0,400;0,500;0,600;0,700;1,400",
  },
  {
    name: "IBM Plex Mono",
    category: "Monospace",
    fallback: '"JetBrains Mono", Menlo, monospace',
    googleSpec: "IBM+Plex+Mono:ital,wght@0,400;0,500;0,600;0,700;1,400",
  },
  {
    name: "Space Mono",
    category: "Monospace",
    fallback: '"JetBrains Mono", Menlo, monospace',
    googleSpec: "Space+Mono:ital,wght@0,400;0,700;1,400",
  },
] as const;

export const DEFAULT_CANVAS_FONT_NAME = "Inter";

export interface TypographyScaleStep {
  label: string;
  size: number;
}

export const TYPOGRAPHY_SCALE: readonly TypographyScaleStep[] = [
  { label: "Large heading", size: 32 },
  { label: "Section heading", size: 24 },
  { label: "Subheading", size: 20 },
  { label: "Component title", size: 16 },
  { label: "Body text", size: 14 },
  { label: "Secondary text", size: 12 },
  { label: "Labels", size: 11 },
  { label: "Small metadata", size: 10 },
] as const;

export const FONT_WEIGHT_OPTIONS = [
  { label: "Regular", value: 400 },
  { label: "Medium", value: 500 },
  { label: "Semibold", value: 600 },
  { label: "Bold", value: 700 },
] as const;

export const LINE_HEIGHT_OPTIONS = [1.1, 1.25, 1.4, 1.6, 1.8] as const;
export const LETTER_SPACING_OPTIONS = [-0.5, 0, 0.25, 0.5, 1] as const;

export function getFontCssStack(fontName: string): string {
  const entry = PREMIUM_FONT_LIBRARY.find((f) => f.name === fontName);
  if (!entry) {
    return '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  }
  return `"${entry.name}", ${entry.fallback}`;
}

const loadedFontsByDoc = new WeakMap<Document, Set<string>>();

/**
 * Lazily injects a single Google Fonts stylesheet link for the requested font
 * into the given `ownerDocument`. Safe to call repeatedly and in SSR/jsdom.
 */
export function ensureFontLoaded(
  fontName: string,
  ownerDocument?: Document,
): void {
  if (!ownerDocument?.head) {
    return;
  }
  const entry = PREMIUM_FONT_LIBRARY.find((f) => f.name === fontName);
  if (!entry) {
    return;
  }
  let loaded = loadedFontsByDoc.get(ownerDocument);
  if (!loaded) {
    loaded = new Set<string>();
    loadedFontsByDoc.set(ownerDocument, loaded);
  }
  if (loaded.has(entry.name)) {
    return;
  }
  const linkId = `dsa-font-${entry.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  if (ownerDocument.getElementById(linkId)) {
    loaded.add(entry.name);
    return;
  }
  const link = ownerDocument.createElement("link");
  link.id = linkId;
  link.rel = "stylesheet";
  link.href = `https://fonts.googleapis.com/css2?family=${entry.googleSpec}&display=swap`;
  ownerDocument.head.appendChild(link);
  loaded.add(entry.name);
}

/**
 * Preloads the entire font preview catalog lazily when the user actually opens
 * the font picker dropdown so each font renders in its real typeface without
 * penalizing initial page load.
 */
export function ensureCatalogPreviewsLoaded(ownerDocument?: Document): void {
  if (!ownerDocument?.head) {
    return;
  }
  const linkId = "dsa-font-catalog-all";
  if (ownerDocument.getElementById(linkId)) {
    return;
  }
  const families = PREMIUM_FONT_LIBRARY.map(
    (f) => `family=${f.googleSpec}`,
  ).join("&");
  const link = ownerDocument.createElement("link");
  link.id = linkId;
  link.rel = "stylesheet";
  link.href = `https://fonts.googleapis.com/css2?${families}&display=swap`;
  ownerDocument.head.appendChild(link);
}
