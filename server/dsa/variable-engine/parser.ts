import type { ExprNode } from "./ast";
import type { Token } from "./tokenizer";

// Recursive Descent Parser
// ============================================================================

export class ExpressionParser {
  private pos = 0;

  constructor(private readonly tokens: Token[]) {}

  private peek(): Token {
    return this.tokens[this.pos] ?? { type: "eof", value: "" };
  }

  private consume(): Token {
    const t = this.peek();
    this.pos += 1;
    return t;
  }

  private matchOp(...ops: string[]): string | null {
    const t = this.peek();
    if (t.type === "op" && ops.includes(t.value)) {
      this.pos += 1;
      return t.value;
    }
    return null;
  }

  public parse(): ExprNode {
    const node = this.parseTernary();
    if (this.peek().type !== "eof") {
      throw new Error(`Unexpected token '${this.peek().value}'.`);
    }
    return node;
  }

  private parseTernary(): ExprNode {
    const cond = this.parseOr();
    if (this.peek().type === "question") {
      this.consume();
      const whenTrue = this.parseTernary();
      if (this.peek().type !== "colon") {
        throw new Error("Expected ':' in ternary expression.");
      }
      this.consume();
      const whenFalse = this.parseTernary();
      return { kind: "ternary", cond, whenTrue, whenFalse };
    }
    return cond;
  }

  private parseOr(): ExprNode {
    let left = this.parseAnd();
    let op: string | null;
    while ((op = this.matchOp("||")) !== null) {
      left = { kind: "binary", op, left, right: this.parseAnd() };
    }
    return left;
  }

  private parseAnd(): ExprNode {
    let left = this.parseEquality();
    let op: string | null;
    while ((op = this.matchOp("&&")) !== null) {
      left = { kind: "binary", op, left, right: this.parseEquality() };
    }
    return left;
  }

  private parseEquality(): ExprNode {
    let left = this.parseComparison();
    let op: string | null;
    while ((op = this.matchOp("==", "!=")) !== null) {
      left = { kind: "binary", op, left, right: this.parseComparison() };
    }
    return left;
  }

  private parseComparison(): ExprNode {
    let left = this.parseAdditive();
    let op: string | null;
    while ((op = this.matchOp("<", "<=", ">", ">=")) !== null) {
      left = { kind: "binary", op, left, right: this.parseAdditive() };
    }
    return left;
  }

  private parseAdditive(): ExprNode {
    let left = this.parseMultiplicative();
    let op: string | null;
    while ((op = this.matchOp("+", "-")) !== null) {
      left = { kind: "binary", op, left, right: this.parseMultiplicative() };
    }
    return left;
  }

  private parseMultiplicative(): ExprNode {
    let left = this.parseUnary();
    let op: string | null;
    while ((op = this.matchOp("*", "/", "%")) !== null) {
      left = { kind: "binary", op, left, right: this.parseUnary() };
    }
    return left;
  }

  private parseUnary(): ExprNode {
    const op = this.matchOp("-", "+", "!");
    if (op !== null) {
      return { kind: "unary", op, arg: this.parseUnary() };
    }
    return this.parsePostfix();
  }

  private parsePostfix(): ExprNode {
    let node = this.parsePrimary();
    while (true) {
      const t = this.peek();
      if (t.type === "dot") {
        this.consume();
        const prop = this.consume();
        if (prop.type !== "ident") {
          throw new Error(`Expected property name after '.', got '${prop.value}'.`);
        }
        // Support Math.max(...), Math.abs(...), and method-style calls like nums.includes(x)
        if (this.peek().type === "lparen") {
          this.consume();
          const args: ExprNode[] = [];
          if (this.peek().type !== "rparen") {
            args.push(this.parseTernary());
            while (this.peek().type === "comma") {
              this.consume();
              args.push(this.parseTernary());
            }
          }
          if (this.peek().type !== "rparen") {
            throw new Error(`Expected ')' after arguments to '${prop.value}'.`);
          }
          this.consume();
          if (node.kind === "ident" && node.name === "Math") {
            node = { kind: "call", name: prop.value, args };
          } else {
            node = { kind: "call", name: prop.value, args: [node, ...args] };
          }
        } else {
          node = { kind: "member", object: node, property: prop.value };
        }
      } else if (t.type === "lbracket") {
        this.consume();
        const index = this.parseTernary();
        if (this.peek().type !== "rbracket") {
          throw new Error("Expected ']' to close index expression.");
        }
        this.consume();
        node = { kind: "index", object: node, index };
      } else {
        break;
      }
    }
    return node;
  }

  private parsePrimary(): ExprNode {
    const t = this.peek();
    if (t.type === "number") {
      this.consume();
      return { kind: "literal", value: Number(t.value) };
    }
    if (t.type === "string") {
      this.consume();
      return { kind: "literal", value: t.value };
    }
    if (t.type === "ident") {
      this.consume();
      if (t.value === "true") return { kind: "literal", value: true };
      if (t.value === "false") return { kind: "literal", value: false };
      if (t.value === "null") return { kind: "literal", value: null };

      if (this.peek().type === "lparen") {
        this.consume();
        const args: ExprNode[] = [];
        if (this.peek().type !== "rparen") {
          args.push(this.parseTernary());
          while (this.peek().type === "comma") {
            this.consume();
            args.push(this.parseTernary());
          }
        }
        if (this.peek().type !== "rparen") {
          throw new Error(`Expected ')' after arguments to '${t.value}'.`);
        }
        this.consume();
        return { kind: "call", name: t.value, args };
      }
      return { kind: "ident", name: t.value };
    }
    if (t.type === "lparen") {
      this.consume();
      const inner = this.parseTernary();
      if (this.peek().type !== "rparen") {
        throw new Error("Expected ')' to close grouped expression.");
      }
      this.consume();
      return inner;
    }
    throw new Error(`Unexpected token '${t.value || "EOF"}' in expression.`);
  }
}

// ============================================================================
