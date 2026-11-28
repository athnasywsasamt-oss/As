export interface ConversationMetric {
  timestamp: number;
  endpoint: string;
  modelUsed: string;
  routingTier: string;
  ttftMs: number;
  totalMs: number;
  inputTokens: number;
  outputTokens: number;
  cacheHit: boolean;
  explicitCacheHit: boolean;
  error: boolean;
}

export interface QuestionGenMetric {
  timestamp: number;
  endpoint: string;
  modelUsed: string;
  routingTier: string;
  validationTier: 'lightweight' | 'risk_verified';
  timeToFirstValidatedMs: number;
  totalPrepMs: number;
  questionsGenerated: number;
  validationFailures: number;
  duplicateRejections: number;
  groundingFailures: number;
  cacheHit: boolean;
}

export interface EvalMetric {
  timestamp: number;
  modelUsed: string;
  routingTier: string;
  totalMs: number;
  error: boolean;
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return Math.round(sorted[idx]);
}

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return Math.round(values.reduce((acc, v) => acc + v, 0) / values.length);
}

class PerfMonitor {
  private conversations: ConversationMetric[] = [];
  private questionGens: QuestionGenMetric[] = [];
  private evals: EvalMetric[] = [];
  private readonly MAX_SAMPLES = 400;

  recordConversation(m: ConversationMetric) {
    this.conversations.push(m);
    if (this.conversations.length > this.MAX_SAMPLES) {
      this.conversations.shift();
    }
  }

  recordQuestionGen(m: QuestionGenMetric) {
    this.questionGens.push(m);
    if (this.questionGens.length > this.MAX_SAMPLES) {
      this.questionGens.shift();
    }
  }

  recordEval(m: EvalMetric) {
    this.evals.push(m);
    if (this.evals.length > this.MAX_SAMPLES) {
      this.evals.shift();
    }
  }

  reset() {
    this.conversations = [];
    this.questionGens = [];
    this.evals = [];
  }

  getSummary() {
    const convOk = this.conversations.filter((c) => !c.error);
    const ttfts = convOk.map((c) => c.ttftMs);
    const convTotals = convOk.map((c) => c.totalMs);
    const convHits = this.conversations.filter((c) => c.cacheHit).length;
    const explicitHits = this.conversations.filter((c) => c.explicitCacheHit).length;

    const qFirst = this.questionGens.map((q) => q.timeToFirstValidatedMs);
    const qTotals = this.questionGens.map((q) => q.totalPrepMs);
    const totalQ = this.questionGens.reduce((acc, q) => acc + q.questionsGenerated, 0);
    const totalValFail = this.questionGens.reduce((acc, q) => acc + q.validationFailures, 0);
    const totalDupes = this.questionGens.reduce((acc, q) => acc + q.duplicateRejections, 0);
    const totalGroundFail = this.questionGens.reduce((acc, q) => acc + q.groundingFailures, 0);
    const totalQTimeSec = this.questionGens.reduce((acc, q) => acc + q.totalPrepMs, 0) / 1000;

    const evalTotals = this.evals.filter((e) => !e.error).map((e) => e.totalMs);

    return {
      conversationalAI: {
        samples: this.conversations.length,
        meanTtftMs: mean(ttfts),
        p50TtftMs: percentile(ttfts, 50),
        p95TtftMs: percentile(ttfts, 95),
        meanTotalMs: mean(convTotals),
        p95TotalMs: percentile(convTotals, 95),
        meanInputTokens: mean(convOk.map((c) => c.inputTokens)),
        meanOutputTokens: mean(convOk.map((c) => c.outputTokens)),
        cacheHitRatePct:
          this.conversations.length > 0
            ? Math.round((convHits / this.conversations.length) * 100)
            : 0,
        explicitCacheHits: explicitHits,
        errorRatePct:
          this.conversations.length > 0
            ? Math.round((this.conversations.filter((c) => c.error).length / this.conversations.length) * 100)
            : 0,
      },
      questionGeneration: {
        samples: this.questionGens.length,
        meanTimeToFirstValidatedMs: mean(qFirst),
        p95TimeToFirstValidatedMs: percentile(qFirst, 95),
        meanTotalPrepMs: mean(qTotals),
        questionsPerSecond: totalQTimeSec > 0 ? Number((totalQ / totalQTimeSec).toFixed(2)) : 0,
        validationFailureRatePct:
          totalQ + totalValFail > 0 ? Math.round((totalValFail / (totalQ + totalValFail)) * 100) : 0,
        duplicateRejectionRatePct:
          totalQ + totalDupes > 0 ? Math.round((totalDupes / (totalQ + totalDupes)) * 100) : 0,
        sourceGroundingFailureRatePct:
          totalQ + totalGroundFail > 0
            ? Math.round((totalGroundFail / (totalQ + totalGroundFail)) * 100)
            : 0,
        cacheHitRatePct:
          this.questionGens.length > 0
            ? Math.round((this.questionGens.filter((q) => q.cacheHit).length / this.questionGens.length) * 100)
            : 0,
      },
      answerEvaluation: {
        samples: this.evals.length,
        meanTotalMs: mean(evalTotals),
        p95TotalMs: percentile(evalTotals, 95),
        fastRoutedCount: this.evals.filter((e) => e.routingTier === 'fast').length,
        reasoningRoutedCount: this.evals.filter((e) => e.routingTier !== 'fast').length,
      },
      routingBreakdown: {
        byModel: [...this.conversations, ...this.questionGens, ...this.evals].reduce<Record<string, number>>(
          (acc, item) => {
            acc[item.modelUsed] = (acc[item.modelUsed] || 0) + 1;
            return acc;
          },
          {},
        ),
      },
    };
  }
}

export const perfMonitor = new PerfMonitor();
