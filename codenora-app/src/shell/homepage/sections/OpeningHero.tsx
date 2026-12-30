import React, { useEffect, useRef, useState } from "react";

import {
  IconArrowRight,
  IconPlus,
} from "../../../components/icons/PlatformIcons";
import { AnimatedHeading } from "../components/AnimatedHeading";
import {
  HOMEPAGE_MOTION_CONFIG,
  useCompactViewport,
  usePrefersReducedMotion,
  useSectionChoreography,
} from "../motion/scrollMotionEngine";
import MicroSlats from "../reactbits/MicroSlats";

import { MiniSearch } from "./AlgorithmPlayground";

export interface OpeningHeroProps {
  scrollRootRef: React.RefObject<HTMLElement | null>;
  miniStep: number;
  setMiniStep: (step: number) => void;
  resume?: () => void;
  onCreateNotebook: () => void;
  onExploreDemo: (showCode?: boolean) => void;
}

export const OpeningHero: React.FC<OpeningHeroProps> = ({
  scrollRootRef,
  miniStep,
  setMiniStep,
  resume,
  onCreateNotebook,
  onExploreDemo,
}) => {
  const sectionRef = useRef<HTMLElement>(null);
  const [entered, setEntered] = useState(true);
  const reducedMotion = usePrefersReducedMotion(sectionRef);
  const compact = useCompactViewport(sectionRef);

  const { isInView, phase, direction } = useSectionChoreography(
    sectionRef,
    scrollRootRef,
    {
      threshold: 0.08,
      trackProgress: true,
    },
  );

  useEffect(() => {
    setEntered(true);
  }, []);

  return (
    <section
      ref={sectionRef}
      aria-label="DSA Notebook opening"
      data-testid="home-opening-hero"
      data-scroll-state={phase}
      data-scroll-dir={direction}
      className={`sz-hero ${entered ? "is-entered" : ""}`}
    >
      {/* Hero-scoped React Bits MicroSlats background (paused off-screen) */}
      <div
        className={`sz-hero__backdrop ${entered ? "is-ready" : ""}`}
        aria-hidden="true"
      >
        <MicroSlats
          {...HOMEPAGE_MOTION_CONFIG.heroMicroSlats}
          slatWidth={
            compact ? 13 : HOMEPAGE_MOTION_CONFIG.heroMicroSlats.slatWidth
          }
          gap={compact ? 4.5 : HOMEPAGE_MOTION_CONFIG.heroMicroSlats.gap}
          paused={!isInView || reducedMotion}
          style={{ width: "100%", height: "100%" }}
        />
        <div className="sz-hero__backdrop-wash" />
      </div>

      {/* Main Editorial Hero Composition */}
      <div className="sz-home-inner sz-hero__content">
        <div className="sz-hero__primary-col">
          {/* 01. Primary Headline (natural flow, zero overlap) */}
          {compact || reducedMotion ? (
            <h1 className="sz-hero__headline-lead">
              ALGORITHMS AREN'T MEANT TO STAY ON PAPER.
            </h1>
          ) : (
            <AnimatedHeading
              as="h1"
              variant="shuffle"
              text="ALGORITHMS AREN'T MEANT TO STAY ON PAPER."
              active={entered}
              interactiveHover={true}
              className="sz-hero__headline-lead"
              shuffleProps={{
                duration: 0.36,
                stagger: 0.012,
                once: false,
                accentColor: "#2563EB",
              }}
            />
          )}

          {/* 03. Emphasized Hero Statement in Dedicated Reserved Flow Slot (`ParticleText`) */}
          <div className="sz-hero__particle-slot">
            {compact || reducedMotion ? (
              <strong className="mobile-particles">
                THEY SHOULD COME ALIVE.
              </strong>
            ) : (
              <div className="title-particles">
                <AnimatedHeading
                  as="div"
                  variant="particle"
                  text="THEY SHOULD COME ALIVE."
                  active={entered}
                  particleProps={{
                    align: "left",
                    color: "#172f62",
                    highlightColor: "#3885ff",
                    revealColor: "#214ec8",
                    clickBurst: false,
                    density: 3,
                    paused: !isInView || reducedMotion,
                    fontSize: "clamp(26px, 3.1vw, 42px)",
                  }}
                />
              </div>
            )}
          </div>

          {/* 04. Supporting Paragraph — guaranteed independent vertical space */}
          <p className="sz-hero__subcopy">
            Visualize data structures, trace algorithms, write code and organize
            your learning in one interactive notebook.
          </p>

          {/* 05. Primary & Secondary Actions */}
          <div className="sz-hero__actions">
            <button
              type="button"
              data-testid="home-create-notebook-btn"
              onClick={resume ?? onCreateNotebook}
              className="sz-glass-button sz-glass-button--primary sz-hero__cta-btn"
            >
              <IconPlus size={17} color="#ffffff" />
              <span>
                {resume ? "Continue last notebook" : "Start learning free"}
              </span>
            </button>

            <button
              type="button"
              data-testid="home-explore-demo-btn"
              onClick={resume ? onCreateNotebook : () => onExploreDemo()}
              className="sz-glass-button sz-hero__cta-btn"
            >
              <span>{resume ? "New notebook" : "Explore playground"}</span>
              <IconArrowRight size={15} color="#2563EB" />
            </button>
          </div>
          {!resume && (
            <small className="guest-caption">
              No account required · Saved automatically in this browser
            </small>
          )}
        </div>

        <MiniSearch
          step={miniStep}
          setStep={setMiniStep}
          onExplore={() => onExploreDemo(true)}
        />
      </div>
    </section>
  );
};
