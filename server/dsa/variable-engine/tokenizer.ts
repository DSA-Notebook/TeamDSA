/**
 * Trims whitespace and strips a single leading `=` (so spreadsheet-style
 * `= sum(nums)` works identically to `sum(nums)`), while preserving `==`.
 */
export function normalizeVariableExpression(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("=") && !trimmed.startsWith("==")) {
    return trimmed.slice(1).trim();
  }
  return trimmed;
}

// ============================================================================
// Tokenizer
// ============================================================================

export type TokenType =
  | "number"
  | "string"
  | "ident"
  | "op"
  | "lparen"
  | "rparen"
  | "lbracket"
  | "rbracket"
  | "dot"
  | "comma"
  | "question"
  | "colon"
  | "eof";

export interface Token {
  type: TokenType;
  value: string;
}

export function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const len = expr.length;

  while (i < len) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (/[0-9]/.test(ch) || (ch === "." && i + 1 < len && /[0-9]/.test(expr[i + 1]))) {
      let num = "";
      let dotSeen = false;
      while (i < len && (/[0-9]/.test(expr[i]) || (expr[i] === "." && !dotSeen))) {
        if (expr[i] === ".") dotSeen = true;
        num += expr[i];
        i += 1;
      }
      tokens.push({ type: "number", value: num });
      continue;
    }
    if (ch === '"' || ch === "'") {
      const quote = ch;
      i += 1;
      let str = "";
      while (i < len && expr[i] !== quote) {
        if (expr[i] === "\\" && i + 1 < len) {
          i += 1;
          str += expr[i];
        } else {
          str += expr[i];
        }
        i += 1;
      }
      if (i >= len) {
        throw new Error("Unterminated string literal.");
      }
      i += 1;
      tokens.push({ type: "string", value: str });
      continue;
    }
    if (/[a-zA-Z_$]/.test(ch)) {
      let ident = "";
      while (i < len && /[a-zA-Z0-9_$]/.test(expr[i])) {
        ident += expr[i];
        i += 1;
      }
      tokens.push({ type: "ident", value: ident });
      continue;
    }

    const two = expr.slice(i, i + 2);
    if (
      two === "<=" ||
      two === ">=" ||
      two === "==" ||
      two === "!=" ||
      two === "&&" ||
      two === "||"
    ) {
      tokens.push({ type: "op", value: two });
      i += 2;
      continue;
    }

    if ("+-*/%<>!".includes(ch)) {
      tokens.push({ type: "op", value: ch });
      i += 1;
      continue;
    }
    if (ch === "(") {
      tokens.push({ type: "lparen", value: ch });
      i += 1;
      continue;
    }
    if (ch === ")") {
      tokens.push({ type: "rparen", value: ch });
      i += 1;
      continue;
    }
    if (ch === "[") {
      tokens.push({ type: "lbracket", value: ch });
      i += 1;
      continue;
    }
    if (ch === "]") {
      tokens.push({ type: "rbracket", value: ch });
      i += 1;
      continue;
    }
    if (ch === ".") {
      tokens.push({ type: "dot", value: ch });
      i += 1;
      continue;
    }
    if (ch === ",") {
      tokens.push({ type: "comma", value: ch });
      i += 1;
      continue;
    }
    if (ch === "?") {
      tokens.push({ type: "question", value: ch });
      i += 1;
      continue;
    }
    if (ch === ":") {
      tokens.push({ type: "colon", value: ch });
      i += 1;
      continue;
    }

    throw new Error(`Unexpected character '${ch}' in expression.`);
  }

  tokens.push({ type: "eof", value: "" });
  return tokens;
}

// ============================================================================
