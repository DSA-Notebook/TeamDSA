import type React from "react";

export interface SpecializedElementEditorData {
  semanticId: string;
  elementType: string;
  displayName: string;
  props: Record<string, any>;
}

export interface SpecializedElementEditorProps {
  editorData: SpecializedElementEditorData;
  onApplyEdit: (
    semanticId: string,
    elementType: string,
    nextProps: Record<string, any>,
  ) => void;
}

export interface SpecializedSectionEditorProps {
  semanticId: string;
  elementType: string;
  displayName: string;
  props: Record<string, any>;
  commit: (nextProps: Record<string, any>) => void;
}

export const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "4px 6px",
  fontSize: "11px",
  borderRadius: "6px",
  border: "1px solid #cbd5e1",
  background: "#ffffff",
  color: "#0f172a",
  boxSizing: "border-box",
};

export const btnStyle: React.CSSProperties = {
  padding: "3px 8px",
  fontSize: "10px",
  fontWeight: 600,
  borderRadius: "6px",
  border: "1px solid #cbd5e1",
  background: "#f8fafc",
  color: "#1e293b",
  cursor: "pointer",
};

export const labelStyle: React.CSSProperties = {
  fontSize: "10px",
  fontWeight: 700,
  color: "#475569",
  display: "block",
  marginBottom: "3px",
};
