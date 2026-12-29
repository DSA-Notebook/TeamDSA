import type { DsaPrimitiveValue } from "../dsaStateModel";

// AST Types
// ============================================================================

export type ExprNode =
  | { kind: "literal"; value: DsaPrimitiveValue }
  | { kind: "ident"; name: string }
  | { kind: "unary"; op: string; arg: ExprNode }
  | { kind: "binary"; op: string; left: ExprNode; right: ExprNode }
  | { kind: "ternary"; cond: ExprNode; whenTrue: ExprNode; whenFalse: ExprNode }
  | { kind: "member"; object: ExprNode; property: string }
  | { kind: "index"; object: ExprNode; index: ExprNode }
  | { kind: "call"; name: string; args: ExprNode[] };

// ============================================================================
