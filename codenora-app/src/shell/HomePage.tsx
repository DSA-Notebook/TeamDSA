import React, { Suspense, useCallback, useRef, useState } from "react";

import { SZ_GLASS } from "../platform/constants/liquidGlass";

import "./homepage/landing.scss";
import "./homepage/gettingStarted.scss";

import { StudioPreview, Templates } from "./homepage/sections/StudySections";

import {
  useHomepageAtmosphereSync,
  usePrefersReducedMotion,
} from "./homepage/motion/scrollMotionEngine";
import { OpeningHero } from "./homepage/sections/OpeningHero";
import { ProductEmergenceSection } from "./homepage/sections/ProductEmergenceSection";
import { ProductExperienceSection } from "./homepage/sections/ProductExperienceSection";
import { WorkspaceSection } from "./homepage/sections/WorkspaceSection";

import type { Starter } from "./homepage/data/notebookStarters";

import type {
  GuestSampleItem,
  LearningDomainSpec,
} from "./homepage/data/homepageContent";
import type { NotebookRecord } from "../platform/storage/notebookStore";

const IntelligenceSection = React.lazy(() =>
  import("./homepage/sections/IntelligenceSection").then((m) => ({
    default: m.IntelligenceSection,
  })),
);

const FinalInvitationSection = React.lazy(() =>
  import("./homepage/sections/FinalInvitationSection").then((m) => ({
    default: m.FinalInvitationSection,
  })),
);

export interface HomePageProps {
  path?: string;
  landingRequest?: number;
  missingNotebook?: boolean;
  activeNotebookId?: string;
  onNavigate?: (path: string) => void;
  onShowWelcome?: () => void;
  onStart?: (starter: Starter) => void;
  notebooks: NotebookRecord[];
  onCreateNotebook: () => void;
  onOpenNotebook: (notebookId: string) => void;
  onRenameNotebook: (notebookId: string, newTitle: string) => void;
  onDeleteNotebook: (notebookId: string) => void;
  onShareNotebook: (
    notebook: NotebookRecord,
  ) => Promise<string | null> | string | null;
  onDownloadNotebook: (notebook: NotebookRecord) => void;
  onEnterTeacher: () => void;
  onEnterStudent: () => void;
  onEnterPersonal?: () => void;
  onExploreClassroom?: () => void;
  onOpenSignIn?: () => void;
  onAbout?: () => void;
  userName?: string | null;
  userRole?: "teacher" | "student" | "personal" | "admin" | null;
  userToken?: string | null;
}

export const HomePage: React.FC<HomePageProps> = ({
  path = "/",
  activeNotebookId,
  onNavigate,
  landingRequest,
  missingNotebook,
  onShowWelcome,
  onStart,
  notebooks,
  onCreateNotebook,
  onOpenNotebook,
  onRenameNotebook,
  onDeleteNotebook,
  onShareNotebook,
  onDownloadNotebook,
  onEnterTeacher,
  onEnterStudent,
  onEnterPersonal,
  onExploreClassroom,
  onOpenSignIn,
  onAbout,
  userName,
  userRole,
  userToken,
}) => {
  const scrollRootRef = useRef<HTMLDivElement>(null);
  const demoSectionRef = useRef<HTMLElement>(null);
  const experiencesSectionRef = useRef<HTMLElement>(null);
  const intelligenceSectionRef = useRef<HTMLElement>(null);

  const reducedMotion = usePrefersReducedMotion(scrollRootRef);
  useHomepageAtmosphereSync(scrollRootRef, intelligenceSectionRef);

  const [miniStep, setMiniStep] = useState(0);
  const [demoRequest, setDemoRequest] = useState<{
    step: number;
    showCode: boolean;
  }>();
  const resume =
    notebooks.find((n) => n.id === activeNotebookId) ?? notebooks[0];
  const [selectedIntelDomain, setSelectedIntelDomain] = useState<
    LearningDomainSpec["id"] | undefined
  >(undefined);

  const scrollToElement = useCallback(
    (el: HTMLElement | null) => {
      if (!el || typeof el.scrollIntoView !== "function") {
        return;
      }
      el.scrollIntoView({
        behavior: reducedMotion ? "auto" : "smooth",
        block: "start",
      });
    },
    [reducedMotion],
  );

  const [intelligenceReady, setIntelligenceReady] = useState(false);
  const ready = useCallback(() => setIntelligenceReady(true), []);
  const start = onStart ?? (() => onCreateNotebook());
  const waitForLayout =
    !intelligenceReady && ["/classroom", "/gallery"].includes(path);
  React.useLayoutEffect(() => {
    if (waitForLayout) {
      return;
    }
    const root = scrollRootRef.current;
    if (!root) {
      return;
    }
    const destinations: Record<string, string> = {
      "/features": "features",
      "/classroom": "sz-product-experiences",
      "/gallery": "sz-visual-intelligence",
      "/playground": "sz-product-demo",
      "/templates": "templates",
    };
    const target = destinations[path];
    const section = target && root.querySelector<HTMLElement>(`#${target}`);
    const top = section
      ? root.scrollTop +
        section.getBoundingClientRect().top -
        root.getBoundingClientRect().top
      : 0;
    if (root.scrollTo) {
      root.scrollTo({ top, behavior: "instant" });
    } else {
      root.scrollTop = top;
    }
  }, [path, waitForLayout, landingRequest]);

  const handleExploreDemo = useCallback(
    (showCode = false) => {
      setDemoRequest({ step: miniStep, showCode });
      scrollToElement(demoSectionRef.current);
    },
    [scrollToElement, miniStep],
  );

  const handleExploreClassroom = useCallback(() => {
    if (onExploreClassroom) {
      onExploreClassroom();
      return;
    }
    if (userRole === "teacher" || userRole === "admin") {
      onEnterTeacher();
      return;
    }
    onEnterStudent();
  }, [onExploreClassroom, userRole, onEnterTeacher, onEnterStudent]);

  const handleOpenSampleDemo = useCallback(
    (sample: GuestSampleItem) => {
      if (onNavigate) {
        onNavigate(
          {
            demo: "/playground",
            experiences: "/features",
            intelligence: "/gallery",
          }[sample.targetSection],
        );
        return;
      }
      if (sample.targetSection === "demo") {
        handleExploreDemo();
      } else if (sample.targetSection === "experiences") {
        scrollToElement(experiencesSectionRef.current);
      } else if (sample.targetSection === "intelligence") {
        if (sample.domainId) {
          setSelectedIntelDomain(sample.domainId);
        }
        scrollToElement(intelligenceSectionRef.current);
      }
    },
    [handleExploreDemo, scrollToElement, onNavigate],
  );

  return (
    <div
      ref={scrollRootRef}
      data-testid="smart-zero-homepage"
      className="sz-home-root sz-glass-scrollbar"
      style={{
        fontFamily: SZ_GLASS.fontSans,
        color: SZ_GLASS.textPrimary,
      }}
    >
      {path === "/library" ? (
        <WorkspaceSection
          missingNotebook={missingNotebook}
          scrollRootRef={scrollRootRef}
          notebooks={notebooks}
          onCreateNotebook={onCreateNotebook}
          onOpenNotebook={onOpenNotebook}
          onRenameNotebook={onRenameNotebook}
          onDeleteNotebook={onDeleteNotebook}
          onShareNotebook={onShareNotebook}
          onDownloadNotebook={onDownloadNotebook}
          onEnterTeacher={onEnterTeacher}
          onEnterStudent={onEnterStudent}
          onEnterPersonal={onEnterPersonal}
          onOpenSignIn={onOpenSignIn}
          onOpenSampleDemo={handleOpenSampleDemo}
          userName={userName}
          userRole={userRole}
          userToken={userToken}
        />
      ) : (
        <>
          {/* 01. Opening Hero (Scoped MicroSlats + TechText) */}
          <OpeningHero
            scrollRootRef={scrollRootRef}
            onCreateNotebook={onCreateNotebook}
            miniStep={miniStep}
            setMiniStep={setMiniStep}
            resume={resume ? () => onOpenNotebook(resume.id) : undefined}
            onExploreDemo={handleExploreDemo}
          />

          {resume && (
            <section
              className="sz-home-inner recent-strip"
              aria-label="Recent notebooks"
            >
              <strong>Recently opened</strong>
              {notebooks.slice(0, 3).map((n) => (
                <button key={n.id} onClick={() => onOpenNotebook(n.id)}>
                  {n.title}
                </button>
              ))}
              <a href="/library">View library →</a>
            </section>
          )}
          {/* 02. The Product Emerges (Interactive algorithm trace + ShapeGrid) */}
          <ProductEmergenceSection
            scrollRootRef={scrollRootRef}
            sectionDomRef={demoSectionRef}
            onStart={start}
            demoRequest={demoRequest}
          />

          <StudioPreview scrollRootRef={scrollRootRef} onStart={start} />
          <Templates onStart={start} onShowWelcome={onShowWelcome} />
          {/* 04. Visual Intelligence Section (Lazy Loaded dark chapter + DitherVeil + Glyph backdrop) */}
          <Suspense
            fallback={
              <div
                aria-hidden="true"
                style={{
                  minHeight: "420px",
                  background: "#070d1f",
                }}
              />
            }
          >
            <IntelligenceSection
              onReady={ready}
              scrollRootRef={scrollRootRef}
              sectionDomRef={intelligenceSectionRef}
              selectedDomainId={
                path === "/gallery" ? "algorithms" : selectedIntelDomain
              }
            />
          </Suspense>

          <ProductExperienceSection
            classroom={path === "/classroom"}
            scrollRootRef={scrollRootRef}
            sectionDomRef={experiencesSectionRef}
            onCreateNotebook={onCreateNotebook}
            onExploreClassroom={handleExploreClassroom}
          />

          {/* 06. Final Invitation & Minimal Footer (Scoped Topography + StrokeText) */}
          <Suspense
            fallback={
              <div
                aria-hidden="true"
                style={{
                  minHeight: "320px",
                  background: "#f4f8ff",
                }}
              />
            }
          >
            <FinalInvitationSection
              scrollRootRef={scrollRootRef}
              onCreateNotebook={onCreateNotebook}
              onEnterTeacher={onEnterTeacher}
              onEnterStudent={onEnterStudent}
              returning={!!resume}
              onAbout={onAbout}
            />
          </Suspense>
        </>
      )}
    </div>
  );
};
