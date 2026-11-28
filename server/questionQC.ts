import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';
import type { ContextPage, ContextVisual } from './contextOptimizer.js';

export interface GeneratedQuestionPayload {
  format?: string;
  questionText?: string;
  arabicHint?: string;
  sourceSection?: string;
  sourcePages?: number[];
  sourceVisualId?: string;
  sourceVisualLabel?: string;
  algorithmStepItems?: string[];
  targetConceptIds?: string[];
  mcqOptions?: string[];
  correctOptionIndices?: number[];
  rubric?: {
    expectedPoints?: string[];
    criticalPoints?: string[];
    commonMisconceptions?: string[];
    idealAnswer?: string;
  };
}

export interface QCValidationOutcome {
  passed: boolean;
  validationTier: 'lightweight' | 'risk_verified';
  failureType?: 'rubric' | 'duplicate' | 'grounding' | 'clarity' | 'mcq_validity';
  reason?: string;
}

function bigrams(text: string): Set<string> {
  const clean = text.toLowerCase().replace(/[^a-z0-9\u0600-\u06FF\s]/g, ' ').replace(/\s+/g, ' ').trim();
  const words = clean.split(' ').filter((w) => w.length > 2);
  const set = new Set<string>();
  for (let i = 0; i < words.length; i++) {
    set.add(words[i]);
    if (i + 1 < words.length) {
      set.add(`${words[i]}_${words[i + 1]}`);
    }
  }
  return set;
}

export function jaccardSimilarity(a: string, b: string): number {
  const setA = bigrams(a);
  const setB = bigrams(b);
  if (setA.size === 0 || setB.size === 0) return 0;
  let inter = 0;
  for (const x of setA) {
    if (setB.has(x)) inter++;
  }
  const union = setA.size + setB.size - inter;
  return union === 0 ? 0 : inter / union;
}

const HIGH_RISK_CONTENT_RE =
  /\b(\d+\s*(?:mg|mcg|g|ml|l|meq|mmol|iu|units?|hours?|min|days?)|contraindic|dosage|dose|first[- ]line|next\s*best|urgent|emergen|shock|unstable|algorithm|sequence)\b/i;

export function isHighRiskQuestion(q: GeneratedQuestionPayload, visuals: ContextVisual[]): boolean {
  const fmt = (q.format || '').toLowerCase();
  if (
    fmt.includes('vignette') ||
    fmt.includes('next best') ||
    fmt.includes('sequencing') ||
    fmt.includes('exception') ||
    fmt.includes('single-best-answer')
  ) {
    return true;
  }
  if (q.sourceVisualId && visuals.some((v) => v.id === q.sourceVisualId && v.needsVerification)) {
    return true;
  }
  const combined = `${q.questionText || ''} ${q.rubric?.idealAnswer || ''}`;
  return HIGH_RISK_CONTENT_RE.test(combined);
}

/**
 * Tier-1 zero-latency deterministic QC check before presenting a generated question.
 */
export function runDeterministicQuestionQC(
  q: GeneratedQuestionPayload,
  params: {
    pages: ContextPage[];
    visuals: ContextVisual[];
    existingQuestions: string[];
  },
): QCValidationOutcome {
  const prompt = (q.questionText || '').trim();
  if (prompt.length < 14) {
    return { passed: false, validationTier: 'lightweight', failureType: 'clarity', reason: 'Question prompt too short or empty.' };
  }

  if (!q.rubric || !Array.isArray(q.rubric.expectedPoints) || q.rubric.expectedPoints.length === 0) {
    return { passed: false, validationTier: 'lightweight', failureType: 'rubric', reason: 'Missing rubric expectedPoints.' };
  }

  if (!q.rubric.idealAnswer || q.rubric.idealAnswer.trim().length < 12) {
    return { passed: false, validationTier: 'lightweight', failureType: 'rubric', reason: 'Missing rubric idealAnswer.' };
  }

  // Prevent near-duplicate questions against existing questions
  for (const prev of params.existingQuestions) {
    if (jaccardSimilarity(prompt, prev) >= 0.72) {
      return {
        passed: false,
        validationTier: 'lightweight',
        failureType: 'duplicate',
        reason: 'Question closely duplicates an already asked question.',
      };
    }
  }

  // Verify cited source pages exist in document bounds
  const validPageSet = new Set(params.pages.map((p) => p.pageNumber));
  if (!Array.isArray(q.sourcePages) || q.sourcePages.length === 0 || !q.sourcePages.some((pg) => validPageSet.has(pg))) {
    return {
      passed: false,
      validationTier: 'lightweight',
      failureType: 'grounding',
      reason: 'Source page citations did not map to provided source pages.',
    };
  }

  // Verify visual ID reference if present
  if (q.sourceVisualId && q.sourceVisualId.trim()) {
    const match = params.visuals.find((v) => v.id === q.sourceVisualId);
    if (!match) {
      return {
        passed: false,
        validationTier: 'lightweight',
        failureType: 'grounding',
        reason: 'Referenced sourceVisualId does not exist in topic visuals.',
      };
    }
  }

  // MCQ structural integrity check
  if (q.format === 'Single-Best-Answer MCQ' || q.format === 'Multiple-Response') {
    const opts = q.mcqOptions || [];
    const uniqueOpts = new Set(opts.map((o) => o.trim().toLowerCase()));
    const idxs = q.correctOptionIndices || [];
    if (opts.length < 3 || uniqueOpts.size < 3 || idxs.length === 0) {
      return {
        passed: false,
        validationTier: 'lightweight',
        failureType: 'mcq_validity',
        reason: 'MCQ options lacked distinct choices or valid answer indices.',
      };
    }
    if (q.format === 'Single-Best-Answer MCQ' && idxs.length !== 1) {
      return {
        passed: false,
        validationTier: 'lightweight',
        failureType: 'mcq_validity',
        reason: 'Single-Best-Answer MCQ must have exactly 1 correct index.',
      };
    }
  }

  // Sequencing integrity check
  if (q.format === 'Sequencing' && (!Array.isArray(q.algorithmStepItems) || q.algorithmStepItems.length < 3)) {
    return {
      passed: false,
      validationTier: 'lightweight',
      failureType: 'clarity',
      reason: 'Sequencing question must include at least 3 orderable steps.',
    };
  }

  return { passed: true, validationTier: 'lightweight' };
}

/**
 * Tier-2 Risk-Based Verification: only runs an AI grounding/ambiguity audit on high-risk questions
 * (dosages, contraindications, vignettes, sequencing, single-best-answer MCQs, or flagged visuals).
 */
export async function runRiskBasedVerification(params: {
  ai: GoogleGenAI;
  model: string;
  question: GeneratedQuestionPayload;
  citedSourceText: string;
  citedVisualText: string;
}): Promise<QCValidationOutcome> {
  try {
    const res = await Promise.race([
      params.ai.models.generateContent({
        model: params.model,
        contents: `Audit this generated medical question strictly against the source excerpt.
Question (${params.question.format}): ${params.question.questionText}
${params.question.mcqOptions?.length ? `Options: ${JSON.stringify(params.question.mcqOptions)} | Correct indices: ${JSON.stringify(params.question.correctOptionIndices)}` : ''}
Rubric Expected Points: ${JSON.stringify(params.question.rubric?.expectedPoints || [])}
Ideal Answer: ${params.question.rubric?.idealAnswer || ''}

Source Excerpt:
${params.citedSourceText.slice(0, 5000)}
${params.citedVisualText.slice(0, 2500)}`,
        config: {
          systemInstruction:
            'You are a strict medical assessment auditor. Check: (1) Are all expected points, dosages, and correct MCQ choices factually supported by the excerpt? (2) Is the question clear, unambiguous, and does it avoid leaking the answer in questionText? Return JSON.',
          thinkingConfig: {
            thinkingLevel:
              params.model === 'gemini-3.1-flash-lite' ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW,
          },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              isSupported: { type: Type.BOOLEAN },
              isUnambiguous: { type: Type.BOOLEAN },
              singleBestAnswerValid: { type: Type.BOOLEAN },
              issueReason: { type: Type.STRING },
            },
            required: ['isSupported', 'isUnambiguous', 'singleBestAnswerValid', 'issueReason'],
          },
        },
      }),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('QC timeout')), 6500)),
    ]);

    const audit = JSON.parse((res.text ?? '{}').trim()) as {
      isSupported?: boolean;
      isUnambiguous?: boolean;
      singleBestAnswerValid?: boolean;
      issueReason?: string;
    };

    if (audit.isSupported === false) {
      return {
        passed: false,
        validationTier: 'risk_verified',
        failureType: 'grounding',
        reason: audit.issueReason || 'Failed source grounding audit.',
      };
    }
    if (audit.isUnambiguous === false || audit.singleBestAnswerValid === false) {
      return {
        passed: false,
        validationTier: 'risk_verified',
        failureType: 'clarity',
        reason: audit.issueReason || 'Failed clarity or MCQ single-best-answer audit.',
      };
    }
    return { passed: true, validationTier: 'risk_verified' };
  } catch {
    // If optional fast audit times out, do not block valid Tier-1 deterministic questions
    return { passed: true, validationTier: 'lightweight' };
  }
}
