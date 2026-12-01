# Security, Tenant Isolation & Voice Consent Policy

## 1. Secrets & Credentials
- Never commit `.env`, Discord bot tokens, OAuth client secrets, session secrets, or AI API keys.
- All configuration templates live in `.env.example` with empty/placeholder values only.

## 2. API Security Baseline (Active in Phase 1)
- HTTP hardening via `helmet` and disabled `X-Powered-By` header.
- Strict CORS origin allow-listing (`CORS_ORIGIN`).
- Payload size limiting (`64kb` max JSON body).
- Automated rate limiting (`express-rate-limit`) globally on `/api/*` and stricter limits on `POST /api/support/inquiries`.
- Schema validation via `zod` rejecting malformed queries and payloads cleanly with `400 Bad Request`.

## 3. Tenant Isolation & RBAC (Phases 2, 6, 7)
- Every server configuration, moderation log, ticket, and analytics metric is scoped strictly to its `guildId`.
- Customer endpoints verify Discord `Manage Guild` or `Administrator` membership before returning or updating any setting.
- Administrator endpoints require an explicit server-verified `ADMIN` role.

## 4. Voice AI Consent & Privacy (Phase 5)
- **No secret recording:** Joining a voice channel posts a visible listening notice in Discord.
- **No default recording storage:** Audio buffers live transiently in RAM for STT transcription and are discarded immediately.
- **Immediate controls:** `/voice stop`, mute, and disconnect halt listening or speech immediately.
