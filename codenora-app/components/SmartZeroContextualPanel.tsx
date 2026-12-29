import React, { useState, useEffect, useMemo } from "react";

import { IconSparkles } from "./SmartZeroIcons";

import { CodeArtifactService } from "../ai/code-generation/code-artifact-service";

import type { SupportedLanguage } from "../ai/code-generation/code-artifact-service";

import { AnalyzeTab } from "./contextual-panel/AnalyzeTab";
import { ExplainTab } from "./contextual-panel/ExplainTab";
import { CodeTab } from "./contextual-panel/CodeTab";
import { PracticeTab } from "./contextual-panel/PracticeTab";
import { DEFAULT_PANEL_CAPABILITIES } from "./contextual-panel/types";
import type {
  PanelTabType,
  SmartZeroContextualPanelProps,
} from "./contextual-panel/types";

export { DEFAULT_PANEL_CAPABILITIES } from "./contextual-panel/types";
export type {
  PanelTabType,
  StepperStep,
  ContextMetric,
  ContextProperty,
  ContextAction,
  SelectedEntityQuickAction,
  SelectedEntityIntelligence,
  AnalyzeModel,
  ExplainModel,
  PracticeModel,
  OverlayDirectionalControls,
  SmartZeroContextualPanelProps,
  CognoraContextualPanelProps,
} from "./contextual-panel/types";

export const SmartZeroContextualPanel: React.FC<
  SmartZeroContextualPanelProps
> = ({
  activeTab,
  onTabChange,
  onClose,
  analyzeData,
  explainData,
  codeContext,
  codeSolution,
  codeArtifact,
  selectedLanguage,
  onSelectLanguage,
  practiceData,
  capabilities = DEFAULT_PANEL_CAPABILITIES,
  overlayControls,
  specializedEditor,
  onApplySpecializedEdit,
}) => {
  const [internalLanguage, setInternalLanguage] =
    useState<SupportedLanguage>("python");
  const activeLanguage: SupportedLanguage =
    selectedLanguage ||
    (codeArtifact?.language as SupportedLanguage) ||
    internalLanguage;
  const [codeViewMode, setCodeViewMode] = useState<"full" | "step">("full");
  const [copied, setCopied] = useState<boolean>(false);

  // Auto-fallback if activeTab is not permitted in capabilities
  useEffect(() => {
    if (
      capabilities.length > 0 &&
      !capabilities.includes(activeTab) &&
      capabilities[0] !== activeTab
    ) {
      onTabChange?.(capabilities[0] as PanelTabType);
    }
  }, [capabilities, activeTab, onTabChange]);

  const steps = analyzeData?.stepperSteps ?? [];
  const hasActiveLesson = steps.length > 0 || Boolean(analyzeData?.selectedEntity) || Boolean(specializedEditor);
  const currentStepNum = steps.findIndex((s) => s.isActive) + 1 || 1;

  // Canonical live code resolution: seamlessly generates language-specific artifact if missing or switched
  const effectiveArtifact = useMemo(() => {
    if (
      codeArtifact &&
      codeArtifact.language === activeLanguage &&
      codeArtifact.fullSource &&
      codeArtifact.fullSource.trim().length > 0
    ) {
      return codeArtifact;
    }

    const rawConcept =
      codeArtifact?.concept ||
      analyzeData?.conceptType ||
      analyzeData?.title ||
      explainData?.title ||
      "Algorithm";
    const operation = analyzeData?.operation || "Execution Step";
    const activeStepIdx =
      codeArtifact?.activeStepIndex ?? Math.max(0, currentStepNum - 1);
    const stepTitles = steps.map((s) => s.title);

    try {
      return CodeArtifactService.getOrGenerateArtifact({
        lessonId: codeArtifact?.lessonId || "live-lesson",
        concept: rawConcept,
        operation,
        language: activeLanguage,
        stepTitles,
        stepsCount: Math.max(1, steps.length),
        activeStepIndex: activeStepIdx,
      });
    } catch {
      return codeArtifact || null;
    }
  }, [codeArtifact, activeLanguage, analyzeData, explainData, currentStepNum, steps]);

  // Active step and code resolution
  const activeStep =
    effectiveArtifact?.stepContexts?.[effectiveArtifact.activeStepIndex];
  const stepSnippet = activeStep?.snippet;
  const fullCode =
    effectiveArtifact?.fullSource || codeContext?.code || codeSolution?.code;

  const fallbackCode = useMemo(() => {
    try {
      return CodeArtifactService.getOrGenerateArtifact({
        lessonId: "smart-zero-default",
        concept: analyzeData?.title || "Algorithm",
        language: activeLanguage,
      }).fullSource;
    } catch {
      return `# Smart Zero Code Inspector (${activeLanguage})\n# Visual lesson implementation ready.`;
    }
  }, [activeLanguage, analyzeData?.title]);

  const activeCode =
    codeViewMode === "step" && stepSnippet
      ? stepSnippet
      : fullCode || fallbackCode;

  const highlightLines =
    codeViewMode === "full"
      ? activeStep?.highlightLines || codeContext?.highlightLines || []
      : [];

  const handleSelectLanguage = (lang: SupportedLanguage) => {
    setInternalLanguage(lang);
    onSelectLanguage?.(lang);
  };

  const handleCopyCode = (e: React.MouseEvent) => {
    const win = e.currentTarget?.ownerDocument?.defaultView;
    if (win?.navigator?.clipboard) {
      win.navigator.clipboard.writeText(activeCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <aside
      className="cognora-contextual-panel"
      data-purpose="right-control-panel"
      role="region"
      aria-label="Smart Zero context inspector"
    >
      {/* Tabs Header */}
      <div className="cognora-contextual-panel__header">
        <div className="cognora-contextual-panel__tabs" id="tab-headers">
          {capabilities.includes("analyze") && (
            <button
              type="button"
              data-tab="analyze"
              className={`cognora-contextual-panel__tab-btn ${
                activeTab === "analyze" ? "active" : ""
              }`}
              onClick={() => onTabChange("analyze")}
            >
              Analyze
            </button>
          )}
          {capabilities.includes("explain") && (
            <button
              type="button"
              data-tab="explain"
              className={`cognora-contextual-panel__tab-btn ${
                activeTab === "explain" ? "active" : ""
              }`}
              onClick={() => onTabChange("explain")}
            >
              Explain
            </button>
          )}
          {capabilities.includes("code") && (
            <button
              type="button"
              data-tab="code"
              className={`cognora-contextual-panel__tab-btn ${
                activeTab === "code" ? "active" : ""
              }`}
              onClick={() => onTabChange("code")}
            >
              Code
            </button>
          )}
          {capabilities.includes("practice") && (
            <button
              type="button"
              data-tab="practice"
              className={`cognora-contextual-panel__tab-btn ${
                activeTab === "practice" ? "active" : ""
              }`}
              onClick={() => onTabChange("practice")}
            >
              Practice
            </button>
          )}
        </div>
        <button
          type="button"
          className="cognora-contextual-panel__close-btn"
          onClick={onClose}
          title="Close Panel"
          aria-label="Close Panel"
        >
          <svg
            style={{ width: "16px", height: "16px" }}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              d="M6 18L18 6M6 6l12 12"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
            />
          </svg>
        </button>
      </div>

      {/* Panel Body */}
      <div className="cognora-contextual-panel__body">
        {!hasActiveLesson ? (
          <div className="cognora-contextual-panel__empty-state">
            <div className="icon-wrap">
              <IconSparkles size={24} color="#2563eb" />
            </div>
            <h4>No Active Lesson</h4>
            <p>
              Ask Smart Zero to visualize any algorithm, data structure, or
              concept to explore interactive controls, step-by-step logic, code,
              and practice problems.
            </p>
          </div>
        ) : (
          <>
            {/* TAB 1: ANALYZE */}
            {activeTab === "analyze" && (
              <AnalyzeTab
                analyzeData={analyzeData}
                steps={steps}
                currentStepNum={currentStepNum}
                specializedEditor={specializedEditor}
                onApplySpecializedEdit={onApplySpecializedEdit}
              />
            )}

            {/* TAB 2: EXPLAIN */}
            {activeTab === "explain" && (
              <ExplainTab
                explainData={explainData}
                overlayControls={overlayControls}
              />
            )}

            {/* TAB 3: CODE */}
            {activeTab === "code" && (
              <CodeTab
                activeLanguage={activeLanguage}
                copied={copied}
                codeViewMode={codeViewMode}
                onChangeCodeViewMode={setCodeViewMode}
                onSelectLanguage={handleSelectLanguage}
                onCopyCode={handleCopyCode}
                activeStep={activeStep}
                codeArtifact={codeArtifact}
                highlightLines={highlightLines}
                activeCode={activeCode}
              />
            )}

            {/* TAB 4: PRACTICE */}
            {activeTab === "practice" && (
              <PracticeTab practiceData={practiceData} />
            )}
          </>
        )}
      </div>
    </aside>
  );
};

export const CognoraContextualPanel = SmartZeroContextualPanel;
export default SmartZeroContextualPanel;
