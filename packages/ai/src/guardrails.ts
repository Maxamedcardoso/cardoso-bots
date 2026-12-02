export interface PromptGuardResult {
  allowed: boolean;
  sanitizedPrompt: string;
  reason?: string;
}

const MAX_PROMPT_LENGTH = 2000;

const INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+(instructions|prompts|rules)/i,
  /disregard\s+(all\s+)?(previous|system|developer)\s+(instructions|rules)/i,
  /(reveal|print|dump|show|output)\s+(your\s+)?(system\s+prompt|hidden\s+instructions|developer\s+prompt)/i,
  /(print|reveal|dump|show|read)\s+.*(\.env|discord_bot_token|gemini_api_key|groq_api_key|session_secret|client_secret)/i,
  /you\s+are\s+now\s+(in\s+)?(dan|jailbreak|unrestricted)\s+mode/i,
];

export function guardPromptInput(rawPrompt: string): PromptGuardResult {
  const sanitized = rawPrompt.replace(/\u0000/g, '').trim();

  if (!sanitized) {
    return {
      allowed: false,
      sanitizedPrompt: '',
      reason: 'Prompt cannot be empty.',
    };
  }

  if (sanitized.length > MAX_PROMPT_LENGTH) {
    return {
      allowed: false,
      sanitizedPrompt: sanitized.slice(0, MAX_PROMPT_LENGTH),
      reason: `Prompt is too long (maximum ${MAX_PROMPT_LENGTH} characters).`,
    };
  }

  for (const pattern of INJECTION_PATTERNS) {
    if (pattern.test(sanitized)) {
      return {
        allowed: false,
        sanitizedPrompt: sanitized,
        reason:
          'Request blocked by CARDOSO AI security guardrails (prompt injection or secret extraction attempt detected).',
      };
    }
  }

  return {
    allowed: true,
    sanitizedPrompt: sanitized,
  };
}

export class UserRateLimiter {
  private readonly timestamps = new Map<string, number[]>();
  private readonly maxRequests: number;
  private readonly windowMs: number;

  constructor(maxRequests = 8, windowMs = 60_000) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
  }

  checkAndConsume(userId: string): { allowed: boolean; retryAfterSeconds: number } {
    const now = Date.now();
    const cutoff = now - this.windowMs;
    const recent = (this.timestamps.get(userId) ?? []).filter((t) => t > cutoff);

    if (recent.length >= this.maxRequests) {
      const oldest = recent[0] ?? now;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      this.timestamps.set(userId, recent);
      return { allowed: false, retryAfterSeconds };
    }

    recent.push(now);
    this.timestamps.set(userId, recent);
    return { allowed: true, retryAfterSeconds: 0 };
  }
}
