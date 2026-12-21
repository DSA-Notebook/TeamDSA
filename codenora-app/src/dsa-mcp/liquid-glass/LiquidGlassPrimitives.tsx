/**
 * DSA Notebook — Reusable React Liquid Glass Design-System Components
 *
 * Powered directly by the bundled official `liquidglass.dev` web components
 * (`<lg-button>`, `<lg-panel>`, `<lg-navbar>`, `<lg-menubar>`, `<lg-menu>`,
 * `<lg-segmented>`, `<lg-lens>`) and `createSpring` physics engine.
 *
 * Every custom element that rearranges its light-DOM children (`replaceChildren`)
 * is mounted imperatively inside a ref host so React reconciliation never
 * collides with custom-element DOM ownership.
 */

import React, { useEffect, useRef, useState } from "react";
import { createSpring, type SpringController } from "../lib/liquid-glass.js";
import { ensureLiquidGlassRegistered } from "./registerLiquidGlass";
import { useLiquidGlass } from "../useLiquidGlass";
import { useAnimatedPresence } from "./useAnimatedPresence";

/* ────────────────────────────────────────────────────────────────────────── */
/* Shared Types                                                               */
/* ────────────────────────────────────────────────────────────────────────── */

export interface LiquidGlassMenuItem {
  id: string;
  label: string;
  shortcut?: string;
  danger?: boolean;
  selected?: boolean;
  separatorBefore?: boolean;
  disabled?: boolean;
  badge?: string;
  testId?: string;
  onSelect?: () => void;
}

/* ────────────────────────────────────────────────────────────────────────── */
/* 1. LiquidGlassPanel — Official <lg-panel> behind React content             */
/* ────────────────────────────────────────────────────────────────────────── */

export interface LiquidGlassPanelProps {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  radius?: number | "capsule";
  tone?: "light" | "clear";
  blur?: number;
  refraction?: number;
  bezel?: number;
  chroma?: number;
  specular?: number;
  specularWidth?: number;
  backdropSelector?: string;
  testId?: string;
  ariaLabel?: string;
  as?: "div" | "aside" | "header" | "section" | "article";
  onPointerDown?: React.PointerEventHandler<HTMLElement>;
}

export const LiquidGlassPanel: React.FC<LiquidGlassPanelProps> = ({
  children,
  className = "",
  style,
  radius = 28,
  tone = "light",
  blur = 1.6,
  refraction = 16,
  bezel = 0.35,
  chroma = 0.1,
  specular = 0.55,
  specularWidth = 1.8,
  backdropSelector,
  testId,
  ariaLabel,
  as = "div",
  onPointerDown,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [lgReady, setLgReady] = useState(false);

  useEffect(() => {
    let active = true;
    void ensureLiquidGlassRegistered(hostRef.current?.ownerDocument).then(
      (ok) => {
        if (!active || !ok || !hostRef.current) return;
        const doc = hostRef.current.ownerDocument;
        const panel = doc.createElement("lg-panel");
        panel.setAttribute("tone", tone);
        panel.setAttribute("radius", String(radius));
        panel.setAttribute("blur", String(blur));
        panel.setAttribute("refraction", String(refraction));
        panel.setAttribute("bezel", String(bezel));
        panel.setAttribute("chroma", String(chroma));
        panel.setAttribute("specular", String(specular));
        panel.setAttribute("specular-width", String(specularWidth));
        if (backdropSelector) {
          panel.setAttribute("backdrop", backdropSelector);
        }
        hostRef.current.replaceChildren(panel);
        setLgReady(true);
      },
    );
    return () => {
      active = false;
      hostRef.current?.replaceChildren();
    };
  }, [
    radius,
    tone,
    blur,
    refraction,
    bezel,
    chroma,
    specular,
    specularWidth,
    backdropSelector,
  ]);

  const Tag = as;
  const computedRadius = radius === "capsule" ? "9999px" : `${radius}px`;

  return (
    <Tag
      data-testid={testId}
      aria-label={ariaLabel}
      className={`dsa-lg-panel-shell ${className}`}
      data-lg-mounted={lgReady ? "true" : "false"}
      onPointerDown={onPointerDown}
      style={{
        borderRadius: computedRadius,
        ...style,
      }}
    >
      <div
        ref={hostRef}
        className="dsa-lg-panel-host"
        aria-hidden="true"
        style={{ borderRadius: computedRadius, overflow: "hidden" }}
      />
      <div className="dsa-lg-panel-content">{children}</div>
    </Tag>
  );
};

/* ────────────────────────────────────────────────────────────────────────── */
/* 2. LiquidGlassButton — Official <lg-button> with spring squish             */
/* ────────────────────────────────────────────────────────────────────────── */

export interface LiquidGlassButtonProps {
  label?: string;
  iconSvg?: string;
  ariaLabel?: string;
  title?: string;
  tone?: "light" | "clear" | "tinted";
  circular?: boolean;
  size?: number;
  compact?: boolean;
  disabled?: boolean;
  radius?: number | "capsule";
  refraction?: number;
  chroma?: number;
  specular?: number;
  backdropSelector?: string;
  testId?: string;
  className?: string;
  style?: React.CSSProperties;
  onClick?: () => void;
}

export const LiquidGlassButton: React.FC<LiquidGlassButtonProps> = ({
  label,
  iconSvg,
  ariaLabel,
  title,
  tone = "light",
  circular = false,
  size = 36,
  compact = false,
  disabled = false,
  radius = "capsule",
  refraction = 14,
  chroma = 0.12,
  specular = 0.6,
  backdropSelector,
  testId,
  className = "",
  style,
  onClick,
}) => {
  const hostRef = useRef<HTMLSpanElement | null>(null);
  const btnElRef = useRef<HTMLElement | null>(null);
  const onClickRef = useRef(onClick);
  onClickRef.current = onClick;

  useEffect(() => {
    let active = true;
    const host = hostRef.current;
    if (!host) return;

    void ensureLiquidGlassRegistered(host.ownerDocument).then((ok) => {
      if (!active || !hostRef.current) return;
      const doc = hostRef.current.ownerDocument;
      if (!ok) {
        // Clean native fallback in jsdom/SSR tests
        const fb = doc.createElement("button");
        fb.type = "button";
        fb.disabled = disabled;
        if (ariaLabel) fb.setAttribute("aria-label", ariaLabel);
        if (title) fb.title = title;
        if (testId) fb.setAttribute("data-testid", testId);
        fb.className = `dsa-glass-btn ${circular ? "" : "dsa-glass-btn--label"}`;
        fb.style.borderRadius = circular ? "50%" : "9999px";
        if (circular) {
          fb.style.width = `${size}px`;
          fb.style.height = `${size}px`;
        } else {
          fb.style.padding = compact ? "0 14px" : "0 18px";
          fb.style.height = compact ? "32px" : "40px";
        }
        fb.innerHTML = `${iconSvg ?? ""}${label ? `<span>${label}</span>` : ""}`;
        fb.addEventListener("click", () => onClickRef.current?.());
        hostRef.current.replaceChildren(fb);
        btnElRef.current = fb;
        return;
      }

      const lg = doc.createElement("lg-button");
      lg.setAttribute("tone", tone);
      lg.setAttribute("radius", circular ? String(size / 2) : String(radius));
      lg.setAttribute("refraction", String(refraction));
      lg.setAttribute("chroma", String(chroma));
      lg.setAttribute("specular", String(specular));
      if (backdropSelector) lg.setAttribute("backdrop", backdropSelector);
      if (disabled) lg.setAttribute("disabled", "");
      if (ariaLabel) lg.setAttribute("aria-label", ariaLabel);
      if (title) lg.title = title;
      if (circular) {
        lg.classList.add("dsa-lg-circle");
        lg.style.setProperty("--lg-circle-size", `${size}px`);
      } else if (compact) {
        lg.classList.add("dsa-lg-compact");
      }
      lg.innerHTML = `${iconSvg ?? ""}${label ? `<span>${label}</span>` : ""}`;
      hostRef.current.replaceChildren(lg);
      const innerBtn = lg.querySelector("button");
      if (innerBtn) {
        if (testId) innerBtn.setAttribute("data-testid", testId);
        innerBtn.addEventListener("click", () => onClickRef.current?.());
      }
      btnElRef.current = lg;
    });

    return () => {
      active = false;
      hostRef.current?.replaceChildren();
      btnElRef.current = null;
    };
  }, [
    tone,
    circular,
    size,
    compact,
    radius,
    refraction,
    chroma,
    specular,
    backdropSelector,
    iconSvg,
    label,
    ariaLabel,
    title,
    testId,
    disabled,
  ]);

  return (
    <span
      ref={hostRef}
      className={className}
      style={{ display: "inline-flex", alignItems: "center", ...style }}
    />
  );
};

/* ────────────────────────────────────────────────────────────────────────── */
/* 3. LiquidGlassNavbar — Official <lg-navbar> with sliding pill indicator    */
/* ────────────────────────────────────────────────────────────────────────── */

export interface LiquidGlassNavItem {
  id: string;
  label: string;
  href?: string;
}

export interface LiquidGlassNavbarProps {
  items: readonly LiquidGlassNavItem[];
  activeId: string;
  onSelect: (id: string) => void;
  tone?: "light" | "clear";
  backdropSelector?: string;
  ariaLabel?: string;
  className?: string;
}

export const LiquidGlassNavbar: React.FC<LiquidGlassNavbarProps> = ({
  items,
  activeId,
  onSelect,
  tone = "light",
  backdropSelector,
  ariaLabel = "Primary navigation",
  className = "",
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  useEffect(() => {
    let active = true;
    const host = hostRef.current;
    if (!host) return;

    void ensureLiquidGlassRegistered(host.ownerDocument).then((ok) => {
      if (!active || !hostRef.current) return;
      const doc = hostRef.current.ownerDocument;
      const tagName = ok ? "lg-navbar" : "nav";
      const nav = doc.createElement(tagName);
      if (ok) {
        nav.setAttribute("tone", tone);
        if (backdropSelector) nav.setAttribute("backdrop", backdropSelector);
      }
      nav.setAttribute("aria-label", ariaLabel);
      items.forEach((item) => {
        const btn = doc.createElement("button");
        btn.type = "button";
        btn.textContent = item.label;
        if (item.id === activeId) btn.setAttribute("aria-current", "page");
        btn.addEventListener("click", () => onSelectRef.current(item.id));
        nav.appendChild(btn);
      });
      hostRef.current.replaceChildren(nav);
    });

    return () => {
      active = false;
      hostRef.current?.replaceChildren();
    };
  }, [items, activeId, tone, backdropSelector, ariaLabel]);

  return <div ref={hostRef} className={className} style={{ display: "inline-flex" }} />;
};

/* ────────────────────────────────────────────────────────────────────────── */
/* 4. LiquidGlassMenubar & Menu — Official <lg-menubar> + <lg-menu>           */
/* ────────────────────────────────────────────────────────────────────────── */

export interface LiquidGlassMenuDef {
  id: string;
  label: string;
  items: readonly LiquidGlassMenuItem[];
}

export interface LiquidGlassMenubarProps {
  menus: readonly LiquidGlassMenuDef[];
  onSelect: (menuId: string, itemId: string) => void;
  tone?: "light" | "clear";
  backdropSelector?: string;
  className?: string;
}

export const LiquidGlassMenubar: React.FC<LiquidGlassMenubarProps> = ({
  menus,
  onSelect,
  tone = "light",
  backdropSelector,
  className = "",
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;

  useEffect(() => {
    let active = true;
    const host = hostRef.current;
    if (!host) return;

    void ensureLiquidGlassRegistered(host.ownerDocument).then((ok) => {
      if (!active || !hostRef.current || !ok) return;
      const doc = hostRef.current.ownerDocument;
      const bar = doc.createElement("lg-menubar");
      bar.setAttribute("tone", tone);
      if (backdropSelector) bar.setAttribute("backdrop", backdropSelector);

      menus.forEach((menuDef) => {
        const menu = doc.createElement("lg-menu");
        menu.setAttribute("label", menuDef.label);
        menu.setAttribute("radius", "18");
        if (backdropSelector) menu.setAttribute("backdrop", backdropSelector);

        menuDef.items.forEach((it) => {
          if (it.separatorBefore) {
            menu.appendChild(doc.createElement("hr"));
          }
          const btn = doc.createElement("button");
          btn.type = "button";
          btn.value = it.id;
          btn.textContent = it.label;
          if (it.shortcut) btn.setAttribute("data-shortcut", it.shortcut);
          if (it.danger) btn.setAttribute("data-danger", "true");
          if (it.disabled) btn.disabled = true;
          menu.appendChild(btn);
        });

        menu.addEventListener("select", (e: Event) => {
          const detail = (e as CustomEvent<{ value?: string }>).detail;
          if (detail?.value) {
            onSelectRef.current(menuDef.id, detail.value);
          }
        });
        bar.appendChild(menu);
      });

      hostRef.current.replaceChildren(bar);
    });

    return () => {
      active = false;
      hostRef.current?.replaceChildren();
    };
  }, [menus, tone, backdropSelector]);

  return <div ref={hostRef} className={className} style={{ display: "inline-flex" }} />;
};

/* ────────────────────────────────────────────────────────────────────────── */
/* 5. LiquidGlassDropdown — Sliding glass highlight menu for React triggers   */
/* ────────────────────────────────────────────────────────────────────────── */

export interface LiquidGlassDropdownProps {
  isOpen: boolean;
  onClose: () => void;
  items: readonly LiquidGlassMenuItem[];
  heading?: string;
  align?: "left" | "right";
  style?: React.CSSProperties;
  testId?: string;
  ownerDocument?: Document;
}

export const LiquidGlassDropdown: React.FC<LiquidGlassDropdownProps> = ({
  isOpen,
  onClose,
  items,
  heading,
  align = "left",
  style,
  testId,
  ownerDocument,
}) => {
  const { shouldRender, state: presenceState } = useAnimatedPresence(isOpen, 165);
  const panelGlassRef = useLiquidGlass<HTMLDivElement>(
    "canvasCard",
    { radius: 20, refraction: 20, bezel: 0.38, chroma: 0.16, specular: 0.82, specularWidth: 2, blur: 0.6 },
    shouldRender,
  );
  const highlightRef = useRef<HTMLDivElement | null>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const springYRef = useRef<SpringController | null>(null);
  const [hoveredIdx, setHoveredIdx] = useState<number>(-1);
  const activeShownRef = useRef(false);

  useEffect(() => {
    if (!isOpen) {
      activeShownRef.current = false;
      setHoveredIdx(-1);
      return;
    }
    springYRef.current = createSpring(
      0,
      (y, vel) => {
        const hl = highlightRef.current;
        if (!hl) return;
        const stretch = Math.min(4, Math.abs(vel) * 0.008);
        hl.style.transform = `translate3d(0, ${(y - stretch * 0.2).toFixed(2)}px, 0) scaleY(${(1 + stretch * 0.02).toFixed(3)})`;
      },
      { stiffness: 520, damping: 36 },
    );
    return () => {
      springYRef.current?.stop();
      springYRef.current = null;
    };
  }, [isOpen]);

  // Move sliding glass pill highlight smoothly with spring physics
  const moveHighlight = (idx: number) => {
    setHoveredIdx(idx);
    const hl = highlightRef.current;
    const btn = itemRefs.current[idx];
    if (!hl || !btn) {
      if (hl) hl.style.opacity = "0";
      activeShownRef.current = false;
      return;
    }
    hl.style.height = `${btn.offsetHeight}px`;
    hl.style.opacity = "1";
    springYRef.current?.set(btn.offsetTop, {
      immediate: !activeShownRef.current,
    });
    activeShownRef.current = true;
  };

  // Keyboard navigation (ArrowDown / ArrowUp / Escape)
  useEffect(() => {
    if (!isOpen) return;
    const doc = ownerDocument ?? panelGlassRef.current?.ownerDocument;
    if (!doc) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        const enabled = items
          .map((it, idx) => (it.disabled ? -1 : idx))
          .filter((i) => i >= 0);
        if (!enabled.length) return;
        e.preventDefault();
        const pos = enabled.indexOf(hoveredIdx);
        const nextIdx =
          e.key === "ArrowDown"
            ? enabled[(pos + 1) % enabled.length]
            : enabled[(pos - 1 + enabled.length) % enabled.length];
        moveHighlight(nextIdx);
        itemRefs.current[nextIdx]?.focus();
      }
    };
    doc.addEventListener("keydown", onKey);
    return () => doc.removeEventListener("keydown", onKey);
  }, [isOpen, hoveredIdx, items, onClose, ownerDocument, panelGlassRef]);

  if (!shouldRender) return null;

  return (
    <div
      ref={panelGlassRef}
      role="menu"
      data-testid={testId}
      data-state={presenceState}
      className="dsa-lg-dropdown-panel"
      onPointerLeave={() => moveHighlight(-1)}
      style={{
        top: "calc(100% + 10px)",
        ...(align === "right" ? { right: 0 } : { left: 0 }),
        ...style,
      }}
    >
      <div
        ref={highlightRef}
        className="dsa-lg-dropdown-highlight"
        aria-hidden="true"
      />
      {heading && <div className="dsa-lg-dropdown-label">{heading}</div>}
      {items.map((item, idx) => (
        <React.Fragment key={item.id}>
          {item.separatorBefore && (
            <div className="dsa-lg-dropdown-sep" role="separator" />
          )}
          <button
            ref={(node) => {
              itemRefs.current[idx] = node;
            }}
            type="button"
            role="menuitem"
            data-testid={item.testId ?? `lg-menu-item-${item.id}`}
            disabled={item.disabled}
            className={`dsa-lg-dropdown-item${item.selected || hoveredIdx === idx ? " is-active" : ""}${item.danger ? " is-danger" : ""}`}
            onPointerEnter={() => moveHighlight(idx)}
            onFocus={() => moveHighlight(idx)}
            onClick={() => {
              item.onSelect?.();
              onClose();
            }}
          >
            <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
              {item.label}
            </span>
            {item.shortcut && (
              <kbd
                style={{
                  fontFamily: "var(--dsa-font-mono)",
                  fontSize: "10.5px",
                  opacity: 0.55,
                }}
              >
                {item.shortcut}
              </kbd>
            )}
            {item.badge && (
              <span
                style={{
                  fontSize: "10.5px",
                  color: "var(--lg-accent)",
                  fontWeight: 600,
                }}
              >
                {item.badge}
              </span>
            )}
          </button>
        </React.Fragment>
      ))}
    </div>
  );
};

/* ────────────────────────────────────────────────────────────────────────── */
/* 6. LiquidGlassContextMenu — Pointer-anchored floating glass menu           */
/* ────────────────────────────────────────────────────────────────────────── */

export interface LiquidGlassContextMenuProps {
  position: { x: number; y: number } | null;
  items: readonly LiquidGlassMenuItem[];
  onClose: () => void;
  ownerDocument?: Document;
}

export const LiquidGlassContextMenu: React.FC<LiquidGlassContextMenuProps> = ({
  position,
  items,
  onClose,
  ownerDocument,
}) => {
  useEffect(() => {
    if (!position) return;
    const doc = ownerDocument ?? (typeof document !== "undefined" ? document : null);
    if (!doc) return;
    const close = () => onClose();
    doc.addEventListener("pointerdown", close);
    return () => doc.removeEventListener("pointerdown", close);
  }, [position, onClose, ownerDocument]);

  if (!position) return null;

  return (
    <div
      style={{
        position: "fixed",
        left: `${position.x}px`,
        top: `${position.y}px`,
        zIndex: 960,
      }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <LiquidGlassDropdown
        isOpen={true}
        onClose={onClose}
        items={items}
        ownerDocument={ownerDocument}
        style={{ top: 0, left: 0 }}
        testId="lg-context-menu"
      />
    </div>
  );
};

/* ────────────────────────────────────────────────────────────────────────── */
/* 7. LiquidGlassLens — Official <lg-lens> dome magnifier over content        */
/* ────────────────────────────────────────────────────────────────────────── */

export interface LiquidGlassLensProps {
  width?: number;
  height?: number;
  radius?: number;
  refraction?: number;
  chroma?: number;
  specular?: number;
  contentHtml: string;
  className?: string;
  style?: React.CSSProperties;
}

export const LiquidGlassLens: React.FC<LiquidGlassLensProps> = ({
  width = 160,
  height = 110,
  radius = 55,
  refraction = 26,
  chroma = 0.16,
  specular = 0.55,
  contentHtml,
  className = "",
  style,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    const host = hostRef.current;
    if (!host) return;

    void ensureLiquidGlassRegistered(host.ownerDocument).then((ok) => {
      if (!active || !hostRef.current) return;
      const doc = hostRef.current.ownerDocument;
      if (!ok) {
        hostRef.current.innerHTML = contentHtml;
        return;
      }
      const lens = doc.createElement("lg-lens");
      lens.setAttribute("width", String(width));
      lens.setAttribute("height", String(height));
      lens.setAttribute("radius", String(radius));
      lens.setAttribute("refraction", String(refraction));
      lens.setAttribute("chroma", String(chroma));
      lens.setAttribute("specular", String(specular));
      lens.style.display = "block";
      lens.style.width = "100%";
      lens.style.height = "100%";
      lens.innerHTML = contentHtml;
      hostRef.current.replaceChildren(lens);
    });

    return () => {
      active = false;
      hostRef.current?.replaceChildren();
    };
  }, [width, height, radius, refraction, chroma, specular, contentHtml]);

  return (
    <div
      ref={hostRef}
      className={className}
      style={{
        position: "relative",
        overflow: "hidden",
        borderRadius: "24px",
        ...style,
      }}
    />
  );
};
