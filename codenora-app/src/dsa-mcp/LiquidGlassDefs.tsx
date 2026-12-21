/**
 * SVG Optical Refraction Filter Definitions for Liquid Glass Surfaces
 *
 * Provides subtle edge magnification and chromatic micro-refraction through
 * procedural displacement so transparent floating glass bars bend the dotted
 * grid and canvas content underneath instead of looking like frosted cards.
 */

import React from "react";

export const LiquidGlassDefs: React.FC = () => (
  <svg
    width="0"
    height="0"
    aria-hidden="true"
    focusable="false"
    style={{
      position: "absolute",
      width: 0,
      height: 0,
      overflow: "hidden",
      pointerEvents: "none",
    }}
  >
    <defs>
      <filter
        id="dsa-liquid-refract"
        x="-4%"
        y="-4%"
        width="108%"
        height="108%"
        colorInterpolationFilters="sRGB"
      >
        {/* Subtle low-frequency lens warp for authentic liquid glass refraction */}
        <feTurbulence
          type="fractalNoise"
          baseFrequency="0.012 0.025"
          numOctaves="2"
          seed="7"
          result="lensNoise"
        />
        <feGaussianBlur in="lensNoise" stdDeviation="3" result="softLens" />
        <feDisplacementMap
          in="SourceGraphic"
          in2="softLens"
          scale="4.5"
          xChannelSelector="R"
          yChannelSelector="G"
          result="displaced"
        />
      </filter>
    </defs>
  </svg>
);
