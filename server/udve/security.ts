/**
 * Universal DSA Visualization Engine (UDVE) — Security & Guardrails
 *
 * Provides optional token authentication, Origin allowlist checking,
 * sliding-window rate limiting, and batch/payload size limits for MCP HTTP,
 * bridge HTTP, and WebSocket access.
 *
 * Zero arbitrary code execution is allowed anywhere in the UDVE pipeline.
 */

import { timingSafeEqual } from "node:crypto";
import type { IncomingMessage } from "node:http";

import { UDVE_SECURITY_LIMITS } from "./types";
export { UDVE_SECURITY_LIMITS };

export function getConfiguredAuthToken(): string | null {
  const token =
    process.env.UDVE_MCP_TOKEN?.trim() ||
    process.env.MCP_AUTH_TOKEN?.trim() ||
    "";
  return token.length > 0 ? token : null;
}

function safeCompareTokens(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, "utf-8");
  const b = Buffer.from(expected, "utf-8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function extractAuthToken(req: IncomingMessage): string | null {
  const authHeader = req.headers.authorization;
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  const custom = req.headers["x-mcp-token"] ?? req.headers["x-udve-token"];
  if (typeof custom === "string" && custom.trim()) {
    return custom.trim();
  }
  if (Array.isArray(custom) && custom[0]?.trim()) {
    return custom[0].trim();
  }
  return null;
}

/**
 * Verifies bearer/header auth when UDVE_MCP_TOKEN or MCP_AUTH_TOKEN is configured.
 * When unset, local loopback development remains frictionless.
 */
export function verifyMcpRequestAuth(
  req: IncomingMessage,
  queryToken?: string | null,
): { authorized: boolean; reason?: string } {
  const expected = getConfiguredAuthToken();
  if (!expected) {
    return { authorized: true };
  }
  const provided = extractAuthToken(req) ?? queryToken?.trim() ?? null;
  if (!provided) {
    return {
      authorized: false,
      reason: "Missing MCP authentication token (set Authorization: Bearer <token> or X-MCP-Token).",
    };
  }
  if (!safeCompareTokens(provided, expected)) {
    return {
      authorized: false,
      reason: "Invalid MCP authentication token.",
    };
  }
  return { authorized: true };
}

export function resolveAllowedCorsOrigin(req: IncomingMessage): string {
  const origin = req.headers.origin;
  const allowlistRaw = process.env.UDVE_ALLOWED_ORIGINS?.trim();
  if (allowlistRaw) {
    const allowed = allowlistRaw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (origin && allowed.includes(origin)) {
      return origin;
    }
    return allowed[0] ?? "http://localhost:3001";
  }

  if (!origin) {
    return "http://localhost:3001";
  }

  // Allow localhost / loopback origins by default
  try {
    const parsed = new URL(origin);
    if (
      parsed.hostname === "localhost" ||
      parsed.hostname === "127.0.0.1" ||
      parsed.hostname === "[::1]"
    ) {
      return origin;
    }
  } catch {
    // Fall back safely
  }

  return "http://localhost:3001";
}

export function isWebSocketOriginAllowed(req: IncomingMessage): boolean {
  const origin = req.headers.origin;
  if (!origin) return true; // Non-browser clients / local tests
  const allowlistRaw = process.env.UDVE_ALLOWED_ORIGINS?.trim();
  if (allowlistRaw) {
    const allowed = allowlistRaw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    return allowed.includes(origin);
  }
  try {
    const parsed = new URL(origin);
    return (
      parsed.hostname === "localhost" ||
      parsed.hostname === "127.0.0.1" ||
      parsed.hostname === "[::1]"
    );
  } catch {
    return false;
  }
}

export class SlidingWindowRateLimiter {
  private buckets = new Map<string, number[]>();

  constructor(
    private readonly windowMs: number = UDVE_SECURITY_LIMITS.RATE_LIMIT_WINDOW_MS,
    private readonly maxRequests: number = UDVE_SECURITY_LIMITS.RATE_LIMIT_MAX_REQUESTS,
  ) {}

  public check(key: string): { allowed: boolean; retryAfterMs?: number } {
    const now = Date.now();
    const cutoff = now - this.windowMs;
    const timestamps = (this.buckets.get(key) ?? []).filter((t) => t > cutoff);

    if (timestamps.length >= this.maxRequests) {
      const oldest = timestamps[0] ?? now;
      this.buckets.set(key, timestamps);
      return {
        allowed: false,
        retryAfterMs: Math.max(250, oldest + this.windowMs - now),
      };
    }

    timestamps.push(now);
    this.buckets.set(key, timestamps);
    return { allowed: true };
  }

  public getClientKey(req: IncomingMessage): string {
    const addr = req.socket?.remoteAddress ?? "unknown";
    const sessionHeader = req.headers["mcp-session-id"];
    const session = Array.isArray(sessionHeader) ? sessionHeader[0] : sessionHeader;
    return session ? `${addr}:${session}` : addr;
  }
}
