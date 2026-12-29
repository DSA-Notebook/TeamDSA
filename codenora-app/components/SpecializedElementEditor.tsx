import React from "react";

import { VisualElementRegistry } from "../ai/visual-elements/element-registry";

import {
  TableElementEditor,
  ChartElementEditor,
} from "./specialized-editor/TableAndChartEditors";
import { MathElementEditor } from "./specialized-editor/MathElementEditor";
import { ScienceElementEditor } from "./specialized-editor/ScienceElementEditor";
import {
  MindMapElementEditor,
  TimelineElementEditor,
  SwimlaneElementEditor,
  ComparisonDecisionElementEditor,
  CycleElementEditor,
  RelationshipElementEditor,
  GenericElementEditor,
} from "./specialized-editor/DiagramElementEditors";
import type {
  SpecializedElementEditorData,
  SpecializedElementEditorProps,
} from "./specialized-editor/shared";

export type { SpecializedElementEditorData, SpecializedElementEditorProps };

export const SpecializedElementEditor: React.FC<SpecializedElementEditorProps> = ({
  editorData,
  onApplyEdit,
}) => {
  const { semanticId, elementType, displayName, props } = editorData;
  const def = VisualElementRegistry.get(elementType);
  const category = def?.category;
  const renderKind = def?.renderKind;

  const commit = (nextProps: Record<string, any>) => {
    onApplyEdit(semanticId, elementType, { ...props, ...nextProps });
  };

  const sectionProps = { semanticId, elementType, displayName, props, commit };

  // 1. TABLES (all 12 table_* variants)
  if (category === "tables" || renderKind === "table" || elementType.startsWith("table_")) {
    return <TableElementEditor {...sectionProps} />;
  }

  // 2. CHARTS (all 13 chart_* types)
  if (category === "charts" || renderKind === "chart" || elementType.startsWith("chart_")) {
    return <ChartElementEditor {...sectionProps} />;
  }

  // 3. MATHEMATICS
  if (category === "mathematics" || renderKind === "math" || elementType.startsWith("math_")) {
    return <MathElementEditor {...sectionProps} />;
  }

  // 4. SCIENCE
  if (category === "science" || renderKind === "science" || elementType.startsWith("science_")) {
    return <ScienceElementEditor {...sectionProps} />;
  }

  // 5. MIND MAPS & HIERARCHIES
  if (
    category === "mind_maps" ||
    category === "hierarchies" ||
    elementType.startsWith("mind_map_") ||
    elementType.startsWith("hierarchy_")
  ) {
    return <MindMapElementEditor {...sectionProps} />;
  }

  // 6. TIMELINES
  if (category === "timeline" || elementType.startsWith("timeline_")) {
    return <TimelineElementEditor {...sectionProps} />;
  }

  // 7. SWIMLANES
  if (category === "swimlanes" || elementType.startsWith("swimlane_")) {
    return <SwimlaneElementEditor {...sectionProps} />;
  }

  // 8. COMPARISON & DECISION
  if (
    category === "comparison_decision" ||
    elementType === "comparison_side_by_side" ||
    elementType === "decision_branch"
  ) {
    return <ComparisonDecisionElementEditor {...sectionProps} />;
  }

  // 9. CYCLES
  if (category === "cycles" || elementType === "cycle_diagram") {
    return <CycleElementEditor {...sectionProps} />;
  }

  // 10. RELATIONSHIPS
  if (category === "relationships" || elementType === "relationship_network") {
    return <RelationshipElementEditor {...sectionProps} />;
  }

  return <GenericElementEditor {...sectionProps} />;
};
