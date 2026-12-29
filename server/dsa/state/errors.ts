// Structured Error Class
// ============================================================================

export class DsaStateError extends Error {
  public readonly code: string;
  public readonly details?: Record<string, unknown>;

  constructor(
    code: string,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "DsaStateError";
    this.code = code;
    this.details = details;
  }
}

// ============================================================================
