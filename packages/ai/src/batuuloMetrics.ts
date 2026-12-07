import type { BatuuloLanguageMode } from './language.js';
import type { BatuuloConversationDomain, BatuuloEmotionalTone } from './batuulo.js';

export interface BatuuloTurnMetricInput {
  guildId: string;
  userId: string;
  languageMode: BatuuloLanguageMode;
  domain: BatuuloConversationDomain;
  emotionalTone: BatuuloEmotionalTone;
  latencyMs: number;
  firstPassGrammarOk: boolean;
  finalGrammarOk: boolean;
  repaired: boolean;
  contextClear: boolean;
  draftRepetitive: boolean;
  finalRepetitive: boolean;
  repetitionScore: number;
  nowMs?: number;
}

export interface BatuuloFeedbackInput {
  guildId: string;
  userId: string;
  rating: number; // 1..5
  comment?: string;
  nowMs?: number;
}

export interface BatuuloQualitySnapshot {
  scope: string;
  totalTurns: number;
  uniqueUsers: number;
  returningUsers: number;
  returnUsageRate: number;
  firstPassSomaliQualityRate: number;
  finalSomaliQualityRate: number;
  repairRate: number;
  contextUnderstandingRate: number;
  draftRepetitionRate: number;
  finalRepetitionRate: number;
  avgRepetitionScore: number;
  avgLatencyMs: number;
  p95LatencyMs: number;
  avgSatisfactionScore: number;
  feedbackCount: number;
  avgUserRating: number | null;
  languageBreakdown: Record<BatuuloLanguageMode, number>;
  updatedAt: string;
}

interface StoredTurnRecord {
  guildId: string;
  userKey: string;
  languageMode: BatuuloLanguageMode;
  latencyMs: number;
  firstPassGrammarOk: boolean;
  finalGrammarOk: boolean;
  repaired: boolean;
  contextClear: boolean;
  draftRepetitive: boolean;
  finalRepetitive: boolean;
  repetitionScore: number;
  satisfactionScore: number;
  timestampMs: number;
}

interface StoredFeedbackRecord {
  guildId: string;
  userKey: string;
  rating: number;
  comment: string | null;
  timestampMs: number;
}

interface UserSessionTracker {
  turns: number;
  sessions: number;
  lastSeenMs: number;
}

const MAX_TURN_RECORDS = 2000;
const MAX_FEEDBACK_RECORDS = 500;
const RETURN_SESSION_GAP_MS = 20 * 60 * 1000; // 20 min gap counts as a voluntary return visit

/**
 * Computes a healthy, non-manipulative per-turn conversation quality & satisfaction heuristic (0..1)
 * combining language fluency, context clarity, non-repetition, response speed, and respectful interaction.
 */
function computeTurnSatisfactionScore(input: BatuuloTurnMetricInput): number {
  let score = 0;
  if (input.finalGrammarOk) score += 0.35;
  if (input.contextClear) score += 0.25;
  if (!input.finalRepetitive) score += 0.2;
  if (input.latencyMs <= 3500) score += 0.1;
  else if (input.latencyMs <= 7000) score += 0.05;

  // Healthy conversational comfort bonus (respects pauses/boundaries equally without pushing dependency)
  if (
    input.emotionalTone === 'happy' ||
    input.emotionalTone === 'excited' ||
    input.emotionalTone === 'romantic' ||
    input.emotionalTone === 'playful' ||
    input.emotionalTone === 'shy' ||
    input.emotionalTone === 'boundary_pause' ||
    input.emotionalTone === 'neutral'
  ) {
    score += 0.1;
  } else if (input.emotionalTone !== 'angry' && input.emotionalTone !== 'confused') {
    score += 0.05;
  }

  return Number(Math.min(1, Math.max(0, score)).toFixed(3));
}

function roundRatio(num: number, den: number): number {
  if (den <= 0) return 1;
  return Number((num / den).toFixed(4));
}

function roundZeroDefault(num: number, den: number): number {
  if (den <= 0) return 0;
  return Number((num / den).toFixed(4));
}

/**
 * Privacy-first quality, repetition, latency, return-usage, and user satisfaction tracker for Batuulo.
 * Never stores private message text — only aggregated numeric quality signals and explicit user ratings.
 */
export class BatuuloQualityTracker {
  private readonly turns: StoredTurnRecord[] = [];
  private readonly feedbacks: StoredFeedbackRecord[] = [];
  private readonly userSessions = new Map<string, UserSessionTracker>();

  recordTurn(input: BatuuloTurnMetricInput): void {
    const nowMs = input.nowMs ?? Date.now();
    const userKey = `${input.guildId}:${input.userId}`;

    const prev = this.userSessions.get(userKey);
    if (!prev) {
      this.userSessions.set(userKey, { turns: 1, sessions: 1, lastSeenMs: nowMs });
    } else {
      const isNewSession = nowMs - prev.lastSeenMs >= RETURN_SESSION_GAP_MS;
      prev.turns += 1;
      if (isNewSession) prev.sessions += 1;
      prev.lastSeenMs = nowMs;
    }

    this.turns.push({
      guildId: input.guildId,
      userKey,
      languageMode: input.languageMode,
      latencyMs: Math.max(0, Math.round(input.latencyMs)),
      firstPassGrammarOk: input.firstPassGrammarOk,
      finalGrammarOk: input.finalGrammarOk,
      repaired: input.repaired,
      contextClear: input.contextClear,
      draftRepetitive: input.draftRepetitive,
      finalRepetitive: input.finalRepetitive,
      repetitionScore: Math.max(0, Math.min(1, input.repetitionScore)),
      satisfactionScore: computeTurnSatisfactionScore(input),
      timestampMs: nowMs,
    });

    if (this.turns.length > MAX_TURN_RECORDS) {
      this.turns.splice(0, this.turns.length - MAX_TURN_RECORDS);
    }
  }

  recordFeedback(input: BatuuloFeedbackInput): { rating: number; comment: string | null } {
    const clampedRating = Math.max(1, Math.min(5, Math.round(input.rating)));
    const cleanComment = input.comment?.trim().slice(0, 200) || null;
    this.feedbacks.push({
      guildId: input.guildId,
      userKey: `${input.guildId}:${input.userId}`,
      rating: clampedRating,
      comment: cleanComment,
      timestampMs: input.nowMs ?? Date.now(),
    });
    if (this.feedbacks.length > MAX_FEEDBACK_RECORDS) {
      this.feedbacks.splice(0, this.feedbacks.length - MAX_FEEDBACK_RECORDS);
    }
    return { rating: clampedRating, comment: cleanComment };
  }

  getSnapshot(guildId?: string): BatuuloQualitySnapshot {
    const filteredTurns = guildId
      ? this.turns.filter((t) => t.guildId === guildId)
      : this.turns;
    const filteredFeedbacks = guildId
      ? this.feedbacks.filter((f) => f.guildId === guildId)
      : this.feedbacks;

    const totalTurns = filteredTurns.length;
    const userSet = new Set(filteredTurns.map((t) => t.userKey));
    const uniqueUsers = userSet.size;

    let returningUsers = 0;
    for (const uk of userSet) {
      const stats = this.userSessions.get(uk);
      if (stats && (stats.sessions >= 2 || stats.turns >= 3)) {
        returningUsers += 1;
      }
    }

    const somaliTurns = filteredTurns.filter((t) => t.languageMode === 'so' || t.languageMode === 'mixed');
    const firstPassSomaliOk = somaliTurns.filter((t) => t.firstPassGrammarOk).length;
    const finalSomaliOk = somaliTurns.filter((t) => t.finalGrammarOk).length;

    const repairedCount = filteredTurns.filter((t) => t.repaired).length;
    const contextClearCount = filteredTurns.filter((t) => t.contextClear).length;
    const draftRepCount = filteredTurns.filter((t) => t.draftRepetitive).length;
    const finalRepCount = filteredTurns.filter((t) => t.finalRepetitive).length;

    const totalRepScore = filteredTurns.reduce((acc, t) => acc + t.repetitionScore, 0);
    const totalLatency = filteredTurns.reduce((acc, t) => acc + t.latencyMs, 0);
    const totalSat = filteredTurns.reduce((acc, t) => acc + t.satisfactionScore, 0);

    const sortedLatencies = filteredTurns.map((t) => t.latencyMs).sort((a, b) => a - b);
    const p95Idx =
      sortedLatencies.length > 0
        ? Math.min(sortedLatencies.length - 1, Math.floor(sortedLatencies.length * 0.95))
        : -1;
    const p95LatencyMs = p95Idx >= 0 ? sortedLatencies[p95Idx]! : 0;

    const languageBreakdown: Record<BatuuloLanguageMode, number> = { so: 0, en: 0, mixed: 0 };
    for (const t of filteredTurns) {
      languageBreakdown[t.languageMode] += 1;
    }

    const feedbackCount = filteredFeedbacks.length;
    const avgUserRating =
      feedbackCount > 0
        ? Number(
            (
              filteredFeedbacks.reduce((acc, f) => acc + f.rating, 0) / feedbackCount
            ).toFixed(2)
          )
        : null;

    return {
      scope: guildId ?? 'global',
      totalTurns,
      uniqueUsers,
      returningUsers,
      returnUsageRate: roundZeroDefault(returningUsers, uniqueUsers),
      firstPassSomaliQualityRate: roundRatio(firstPassSomaliOk, somaliTurns.length),
      finalSomaliQualityRate: roundRatio(finalSomaliOk, somaliTurns.length),
      repairRate: roundZeroDefault(repairedCount, totalTurns),
      contextUnderstandingRate: roundRatio(contextClearCount, totalTurns),
      draftRepetitionRate: roundZeroDefault(draftRepCount, totalTurns),
      finalRepetitionRate: roundZeroDefault(finalRepCount, totalTurns),
      avgRepetitionScore: roundZeroDefault(totalRepScore, totalTurns),
      avgLatencyMs: totalTurns > 0 ? Math.round(totalLatency / totalTurns) : 0,
      p95LatencyMs,
      avgSatisfactionScore: roundZeroDefault(totalSat, totalTurns),
      feedbackCount,
      avgUserRating,
      languageBreakdown,
      updatedAt: new Date().toISOString(),
    };
  }
}
