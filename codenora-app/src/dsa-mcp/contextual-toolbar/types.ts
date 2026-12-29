import type {
  DsaHighlightStyle,
  DsaNotebookState,
} from "../../../../server/dsa/dsaStateModel";
import type { DsaActionResult } from "../useDsaMcpBridge";

export interface DsaContextualToolbarProps {
  dsaState: DsaNotebookState | null;
  canUndo: boolean;
  canRedo: boolean;
  onExecuteAction: (
    toolName: string,
    args: Record<string, unknown>,
  ) => DsaActionResult;
  onUndo: () => boolean;
  onRedo: () => boolean;
  hideHistoryButtons?: boolean;
  topOffset?: number;
  rightPanelOpen?: boolean;
  ownerDocument?: Document;
}

export type ActivePopover =
  | "none"
  | "values"
  | "rename"
  | "add_edge"
  | "connect"
  | "sim"
  | "highlight"
  | "fn"
  | "more";

export interface HighlightTargetDescriptor {
  elementId: string;
  apply: (style: DsaHighlightStyle) => void;
}

export type RunActionFn = (
  toolName: string,
  args: Record<string, unknown>,
) => boolean;

export type RunAndCloseFn = (
  toolName: string,
  args: Record<string, unknown>,
) => void;
