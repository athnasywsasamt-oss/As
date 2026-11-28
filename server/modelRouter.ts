import { ThinkingLevel } from '@google/genai';

export type RoutingTier = 'fast' | 'balanced' | 'reasoning' | 'multimodal';

export interface RoutedModelPlan {
  tier: RoutingTier;
  primaryModel: string;
  primaryThinking: ThinkingLevel;
  fallbackModel: string;
  fallbackThinking: ThinkingLevel;
  timeoutMs: number;
  reason: string;
}

/**
 * Env-configurable model routing registry so models can be tuned without code changes.
 * Only selects active, supported models per Google GenAI guidelines.
 */
export function getModelRegistry() {
  return {
    fast: process.env.MEDMIND_MODEL_FAST || 'gemini-3.1-flash-lite',
    balanced: process.env.MEDMIND_MODEL_BALANCED || 'gemini-4-hydrogen',
    reasoning: process.env.MEDMIND_MODEL_REASONING || 'gemini-4-hydrogen',
    multimodal: process.env.MEDMIND_MODEL_MULTIMODAL || 'gemini-4-hydrogen',
  };
}

const COMPLEX_CLINICAL_TERMS_RE =
  /\b(pathophys|mechanis|why|how|compare|contrast|differenti|contraindic|algorithm|management|decision|unstable|hemodynamic|threshold|complicat|prognosis|vignette|escalation|dosage|sequence)\b/i;

const SIMPLE_FACTUAL_RE =
  /^(what\s+is|define|definition\s+of|list|name|when\s+is|summarize|short\s+summary)\b/i;

export function routeTutorTask(params: {
  question: string;
  intent: string;
  level: string;
  hasRecallContext: boolean;
  hasVisualImage: boolean;
  visualElementsCount: number;
}): RoutedModelPlan {
  const reg = getModelRegistry();

  if (params.hasVisualImage) {
    return {
      tier: 'multimodal',
      primaryModel: reg.multimodal,
      primaryThinking: ThinkingLevel.LOW,
      fallbackModel: reg.fast,
      fallbackThinking: ThinkingLevel.MINIMAL,
      timeoutMs: 12000,
      reason: 'Direct multimodal pixel inspection required',
    };
  }

  const q = params.question.trim();
  const isComplexIntent =
    params.intent === 'why' ||
    params.intent === 'how' ||
    params.intent === 'clinical_significance';
  const isSimpleLookup =
    !params.hasRecallContext &&
    params.level !== 'advanced' &&
    q.length <= 130 &&
    (params.intent === 'general' || SIMPLE_FACTUAL_RE.test(q)) &&
    !COMPLEX_CLINICAL_TERMS_RE.test(q);

  if (isSimpleLookup) {
    return {
      tier: 'fast',
      primaryModel: reg.fast,
      primaryThinking: ThinkingLevel.MINIMAL,
      fallbackModel: reg.balanced,
      fallbackThinking: ThinkingLevel.LOW,
      timeoutMs: 7500,
      reason: 'Direct definition / factual lookup',
    };
  }

  if (params.level === 'advanced' || (isComplexIntent && params.hasRecallContext)) {
    return {
      tier: 'reasoning',
      primaryModel: reg.reasoning,
      primaryThinking: ThinkingLevel.LOW,
      fallbackModel: reg.fast,
      fallbackThinking: ThinkingLevel.MINIMAL,
      timeoutMs: 11000,
      reason: 'Complex mechanistic reasoning or misconception remediation',
    };
  }

  return {
    tier: 'balanced',
    primaryModel: reg.balanced,
    primaryThinking: ThinkingLevel.LOW,
    fallbackModel: reg.fast,
    fallbackThinking: ThinkingLevel.MINIMAL,
    timeoutMs: 9500,
    reason: 'Standard source-grounded explanation',
  };
}

export function routeQuestionGeneration(params: {
  hierarchyPhase: 'core_enumeration' | 'detail' | 'clinical_reasoning';
  challengeMode: boolean;
  preferredFormat?: string;
  hasVisuals: boolean;
}): RoutedModelPlan {
  const reg = getModelRegistry();
  const fmt = (params.preferredFormat || '').toLowerCase();
  const isComplexFormat =
    params.challengeMode ||
    params.hierarchyPhase === 'clinical_reasoning' ||
    fmt.includes('vignette') ||
    fmt.includes('next best') ||
    fmt.includes('sequencing') ||
    fmt.includes('mechanism') ||
    fmt.includes('comparison') ||
    fmt.includes('exception');

  // Straightforward Phase 1 enumerations & short-answer formatting run significantly faster on Fast model
  if (
    !isComplexFormat &&
    params.hierarchyPhase === 'core_enumeration' &&
    !params.hasVisuals
  ) {
    return {
      tier: 'fast',
      primaryModel: reg.fast,
      primaryThinking: ThinkingLevel.MINIMAL,
      fallbackModel: reg.balanced,
      fallbackThinking: ThinkingLevel.LOW,
      timeoutMs: 8500,
      reason: 'Phase 1 core enumeration generation',
    };
  }

  return {
    tier: 'reasoning',
    primaryModel: reg.reasoning,
    primaryThinking: ThinkingLevel.LOW,
    fallbackModel: reg.fast,
    fallbackThinking: ThinkingLevel.MINIMAL,
    timeoutMs: 11500,
    reason: isComplexFormat
      ? 'Clinical reasoning / vignette / sequencing synthesis'
      : 'Detail & multimodal visual question synthesis',
  };
}

export function routeAnswerEvaluation(params: {
  format: string;
  studentAnswer: string;
  hasMcqOptions: boolean;
  language: string;
  category: string;
}): RoutedModelPlan {
  const reg = getModelRegistry();
  const ansLen = params.studentAnswer.trim().length;
  const fmt = (params.format || '').toLowerCase();

  const isStraightforward =
    params.language !== 'ar_en' &&
    ((params.hasMcqOptions && ansLen < 120) ||
      ((fmt === 'enumeration' || fmt === 'direct recall' || fmt === 'short-answer') &&
        ansLen <= 320 &&
        params.category !== 'detailed_reasoning'));

  if (isStraightforward) {
    return {
      tier: 'fast',
      primaryModel: reg.fast,
      primaryThinking: ThinkingLevel.MINIMAL,
      fallbackModel: reg.balanced,
      fallbackThinking: ThinkingLevel.LOW,
      timeoutMs: 7500,
      reason: 'Straightforward rubric / MCQ evaluation',
    };
  }

  return {
    tier: 'reasoning',
    primaryModel: reg.reasoning,
    primaryThinking: ThinkingLevel.LOW,
    fallbackModel: reg.fast,
    fallbackThinking: ThinkingLevel.MINIMAL,
    timeoutMs: 10500,
    reason: 'Nuanced clinical reasoning / bilingual / sequencing evaluation',
  };
}

export function routeFlashcardGeneration(hasVisuals: boolean, focusArea?: string): RoutedModelPlan {
  const reg = getModelRegistry();
  if (!hasVisuals && !focusArea) {
    return {
      tier: 'fast',
      primaryModel: reg.fast,
      primaryThinking: ThinkingLevel.MINIMAL,
      fallbackModel: reg.balanced,
      fallbackThinking: ThinkingLevel.LOW,
      timeoutMs: 8000,
      reason: 'Routine atomic flashcard synthesis',
    };
  }
  return {
    tier: 'balanced',
    primaryModel: reg.balanced,
    primaryThinking: ThinkingLevel.LOW,
    fallbackModel: reg.fast,
    fallbackThinking: ThinkingLevel.MINIMAL,
    timeoutMs: 10000,
    reason: 'Focused / visual-linked flashcard synthesis',
  };
}
