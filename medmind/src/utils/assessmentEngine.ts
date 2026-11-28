import {
  AnswerEvaluation,
  AssessmentBlueprint,
  AssessmentCoverageSummary,
  BlueprintConcept,
  BlueprintHierarchyPhase,
  ConceptCoverageStatus,
  ErrorSourceModule,
  SMRCategory,
  SMRQuestion,
  SMR_SEQUENCE,
  TopicMastery,
  UnifiedErrorClassification,
  UnifiedErrorRecord,
  VisualElement,
} from '../types';

export function inferHierarchyPhase(c: BlueprintConcept): BlueprintHierarchyPhase {
  if (
    c.hierarchyPhase === 'core_enumeration' ||
    c.hierarchyPhase === 'detail' ||
    c.hierarchyPhase === 'clinical_reasoning'
  ) {
    return c.hierarchyPhase;
  }
  if (
    c.category === 'detailed_reasoning' ||
    c.dimension === 'understanding' ||
    c.dimension === 'clinicalApplication'
  ) {
    return 'clinical_reasoning';
  }
  if (c.importance === 'Core') {
    return 'core_enumeration';
  }
  return 'detail';
}

export function normalizeConceptSlug(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 56);
}

export function deriveCanonicalConceptId(
  documentId: string,
  conceptLabel: string,
  explicitId?: string,
): string {
  if (explicitId && explicitId.trim()) return explicitId.trim();
  return `${documentId}__${normalizeConceptSlug(conceptLabel || 'medical_concept')}`;
}

/**
 * Validates a generated question and its rubric before presenting it to the student.
 */
export function validateGeneratedQuestion(q: Partial<SMRQuestion>): {
  valid: boolean;
  reason?: string;
} {
  if (!q.questionText || q.questionText.trim().length < 12) {
    return { valid: false, reason: 'Question prompt is empty or incomplete.' };
  }
  if (!q.rubric || !Array.isArray(q.rubric.expectedPoints) || q.rubric.expectedPoints.length === 0) {
    return { valid: false, reason: 'Question rubric lacks expected points.' };
  }
  if (!q.rubric.idealAnswer || q.rubric.idealAnswer.trim().length < 10) {
    return { valid: false, reason: 'Question rubric lacks an ideal source-grounded answer.' };
  }
  if (
    (q.format === 'Single-Best-Answer MCQ' || q.format === 'Multiple-Response') &&
    (!Array.isArray(q.mcqOptions) ||
      q.mcqOptions.length < 3 ||
      !Array.isArray(q.correctOptionIndices) ||
      q.correctOptionIndices.length === 0)
  ) {
    return { valid: false, reason: 'MCQ options or correct indices were malformed.' };
  }
  return { valid: true };
}

/**
 * Enumeration-First Minimum-Question Selection Engine:
 * Optimizes question count STRICTLY WITHIN the 3-phase hierarchy:
 *   Phase 1 — Core Enumeration Recall (mandatory across all supported categories)
 *   Phase 2 — Enumeration Details (steps, indications, contraindications, table distinctions)
 *   Phase 3 — Clinical Reasoning (Why/How, pathophysiology, comparisons, algorithm sequencing, vignettes)
 */
export function selectOptimalNextAssessmentTarget(
  blueprint: AssessmentBlueprint | undefined,
  mode: 'structured_recall' | 'challenge',
  completedCategories: Set<SMRCategory>,
): {
  category: SMRCategory;
  hierarchyPhase: BlueprintHierarchyPhase;
  targetConcepts: BlueprintConcept[];
  uncoveredPages: number[];
  targetVisualIds: string[];
  rationale: string;
} {
  if (!blueprint || blueprint.concepts.length === 0) {
    const fallbackStage =
      SMR_SEQUENCE.find((s) => s.kind === 'Enumeration' && !completedCategories.has(s.id)) ||
      SMR_SEQUENCE[SMR_SEQUENCE.length - 1];
    return {
      category: mode === 'challenge' ? 'detailed_reasoning' : fallbackStage.id,
      hierarchyPhase: mode === 'challenge' ? 'clinical_reasoning' : 'core_enumeration',
      targetConcepts: [],
      uncoveredPages: [],
      targetVisualIds: [],
      rationale:
        mode === 'challenge'
          ? 'Challenge mode: clinical vignette & higher-order synthesis.'
          : `Phase 1 (Core Enumeration): starting sequential recall with ${fallbackStage.label}.`,
    };
  }

  const needsTesting = (c: BlueprintConcept) =>
    c.status === 'not_assessed' ||
    c.status === 'missing' ||
    c.status === 'incorrect' ||
    c.status === 'partially_recalled';

  const weightOf = (c: BlueprintConcept) => {
    let w = c.isCritical ? 10 : 0;
    w += c.importance === 'Core' ? 6 : c.importance === 'Important' ? 4 : 2;
    if (c.status === 'incorrect') w += 7;
    else if (c.status === 'missing') w += 6;
    else if (c.status === 'not_assessed') w += 5;
    else if (c.status === 'partially_recalled') w += 3;
    if (c.sourceVisualId) w += 2;
    if (mode === 'challenge' && c.dimension === 'clinicalApplication') w += 4;
    return w;
  };

  const supported =
    blueprint.supportedCategories.length > 0
      ? blueprint.supportedCategories
      : SMR_SEQUENCE.map((s) => s.id);

  // PHASE 1 — CORE ENUMERATION RECALL (MANDATORY, NEVER SKIPPED)
  if (mode === 'structured_recall') {
    for (const stage of SMR_SEQUENCE) {
      if (stage.kind !== 'Enumeration') continue;
      if (!supported.includes(stage.id)) continue;
      if (completedCategories.has(stage.id)) continue;

      const stageConcepts = blueprint.concepts.filter((c) => c.category === stage.id);
      const untestedInStage = stageConcepts.filter(needsTesting);
      const candidates = untestedInStage.length > 0 ? untestedInStage : stageConcepts;
      const coreFirst = [...candidates].sort((a, b) => {
        const phaseRank = (p: BlueprintHierarchyPhase) =>
          p === 'core_enumeration' ? 3 : p === 'detail' ? 2 : 1;
        return (
          phaseRank(inferHierarchyPhase(b)) - phaseRank(inferHierarchyPhase(a)) ||
          weightOf(b) - weightOf(a)
        );
      });
      const picked = coreFirst.slice(0, 4);
      return {
        category: stage.id,
        hierarchyPhase: 'core_enumeration',
        targetConcepts: picked,
        uncoveredPages: Array.from(new Set(picked.map((c) => c.sourcePage))),
        targetVisualIds: Array.from(
          new Set(picked.map((c) => c.sourceVisualId).filter((v): v is string => Boolean(v))),
        ),
        rationale: `Phase 1 (Core Enumeration · Mandatory): ${stage.label} — covers ${picked.length} core point${picked.length === 1 ? '' : 's'} without skipping category sequence.`,
      };
    }

    // PHASE 2 — ENUMERATION DETAILS (Only after all Phase 1 mandatory enumerations are completed)
    const detailPool = blueprint.concepts.filter(
      (c) => needsTesting(c) && inferHierarchyPhase(c) === 'detail',
    );
    if (detailPool.length > 0) {
      const byCat = new Map<SMRCategory, BlueprintConcept[]>();
      for (const c of detailPool) {
        const arr = byCat.get(c.category) || [];
        arr.push(c);
        byCat.set(c.category, arr);
      }
      let bestCat: SMRCategory = detailPool[0].category;
      let bestScore = -1;
      let picked: BlueprintConcept[] = [];
      for (const [cat, list] of byCat.entries()) {
        const s = list.reduce((acc, item) => acc + weightOf(item), 0);
        if (s > bestScore) {
          bestScore = s;
          bestCat = cat;
          picked = [...list].sort((a, b) => weightOf(b) - weightOf(a)).slice(0, 4);
        }
      }
      const catLabel = SMR_SEQUENCE.find((s) => s.id === bestCat)?.label || bestCat;
      return {
        category: bestCat,
        hierarchyPhase: 'detail',
        targetConcepts: picked,
        uncoveredPages: Array.from(new Set(picked.map((c) => c.sourcePage))),
        targetVisualIds: Array.from(
          new Set(picked.map((c) => c.sourceVisualId).filter((v): v is string => Boolean(v))),
        ),
        rationale: `Phase 2 (Enumeration Details): drilling ${picked.length} ${catLabel} detail/threshold/contraindication item${picked.length === 1 ? '' : 's'}.`,
      };
    }

    // PHASE 3 — CLINICAL REASONING (Why/How, pathophysiology, comparisons, algorithm sequencing, vignettes)
    const reasoningPool = blueprint.concepts.filter(
      (c) => needsTesting(c) && inferHierarchyPhase(c) === 'clinical_reasoning',
    );
    const phase3Candidates =
      reasoningPool.length > 0 ? reasoningPool : blueprint.concepts.filter(needsTesting);
    if (phase3Candidates.length > 0) {
      const picked = [...phase3Candidates].sort((a, b) => weightOf(b) - weightOf(a)).slice(0, 3);
      return {
        category: 'detailed_reasoning',
        hierarchyPhase: 'clinical_reasoning',
        targetConcepts: picked,
        uncoveredPages: Array.from(new Set(picked.map((c) => c.sourcePage))),
        targetVisualIds: Array.from(
          new Set(picked.map((c) => c.sourceVisualId).filter((v): v is string => Boolean(v))),
        ),
        rationale: `Phase 3 (Clinical Reasoning): synthesizing Why/How, pathophysiology, algorithm sequencing, and clinical decisions across ${picked.length} concept${picked.length === 1 ? '' : 's'}.`,
      };
    }
  }

  // Challenge Mode (Integrative vignettes, comparisons, sequencing, and untested high-yield concepts)
  const challengePool = blueprint.concepts.filter(needsTesting);
  const byCategory = new Map<SMRCategory, BlueprintConcept[]>();
  for (const c of challengePool) {
    const list = byCategory.get(c.category) || [];
    list.push(c);
    byCategory.set(c.category, list);
  }

  let bestCat: SMRCategory = 'detailed_reasoning';
  let bestScore = -1;
  let bestConcepts: BlueprintConcept[] = [];

  for (const [cat, list] of byCategory.entries()) {
    const score = list.reduce((acc, c) => acc + weightOf(c), 0);
    if (score > bestScore) {
      bestScore = score;
      bestCat = cat;
      bestConcepts = [...list].sort((a, b) => weightOf(b) - weightOf(a)).slice(0, 3);
    }
  }

  if (bestConcepts.length === 0) {
    const remaining = [...blueprint.concepts]
      .sort((a, b) => a.attemptsCount - b.attemptsCount || weightOf(b) - weightOf(a))
      .slice(0, 3);
    return {
      category: 'detailed_reasoning',
      hierarchyPhase: 'clinical_reasoning',
      targetConcepts: remaining,
      uncoveredPages: Array.from(new Set(remaining.map((c) => c.sourcePage))),
      targetVisualIds: Array.from(
        new Set(remaining.map((c) => c.sourceVisualId).filter((v): v is string => Boolean(v))),
      ),
      rationale: 'Targeting lowest-attempt concepts for clinical synthesis & retention verification.',
    };
  }

  return {
    category: mode === 'challenge' ? 'detailed_reasoning' : bestCat,
    hierarchyPhase: 'clinical_reasoning',
    targetConcepts: bestConcepts,
    uncoveredPages: Array.from(new Set(bestConcepts.map((c) => c.sourcePage))),
    targetVisualIds: Array.from(
      new Set(bestConcepts.map((c) => c.sourceVisualId).filter((v): v is string => Boolean(v))),
    ),
    rationale: `Challenge Synthesis: ${bestConcepts.length} high-yield clinical concepts across pp. ${Array.from(new Set(bestConcepts.map((c) => c.sourcePage))).join(', ')}.`,
  };
}

/**
 * Updates concept-level coverage status in the AssessmentBlueprint after rubric evaluation.
 */
export function applyEvaluationToBlueprint(
  blueprint: AssessmentBlueprint,
  question: SMRQuestion,
  evaluation: AnswerEvaluation,
): AssessmentBlueprint {
  const now = evaluation.evaluatedAt || Date.now();
  const modeLabel = evaluation.mode === 'challenge' ? 'challenge' : 'recall';

  const elementMap = new Map<string, ConceptCoverageStatus>();
  for (const el of evaluation.elementResults || []) {
    if (!el.conceptId) continue;
    let mapped: ConceptCoverageStatus = 'partially_recalled';
    if (el.status === 'correct') mapped = 'correctly_recalled';
    else if (el.status === 'partially_correct') mapped = 'partially_recalled';
    else if (el.status === 'missing' || el.status === 'critical_omission') mapped = 'missing';
    else if (el.status === 'incorrect') mapped = 'incorrect';
    elementMap.set(el.conceptId, mapped);
  }

  const targetIds = new Set(question.targetConceptIds || []);
  const questionPages = new Set(question.sourcePages || []);
  const evalLowerCorrect = evaluation.correctPoints.join(' ').toLowerCase();
  const evalLowerMissing = evaluation.missingMajorPoints.join(' ').toLowerCase();
  const evalLowerIncorrect = evaluation.incorrectPoints.join(' ').toLowerCase();

  const updatedConcepts = blueprint.concepts.map((concept) => {
    const explicitStatus = elementMap.get(concept.id);
    if (explicitStatus) {
      // Never downgrade already verified concept from an unrelated omission unless directly wrong
      const nextStatus: ConceptCoverageStatus =
        concept.status === 'correctly_recalled' && explicitStatus === 'missing'
          ? 'partially_recalled'
          : explicitStatus;
      return {
        ...concept,
        status: nextStatus,
        attemptsCount: concept.attemptsCount + 1,
        lastTestedAt: now,
        lastModule: modeLabel as BlueprintConcept['lastModule'],
      };
    }

    const isTargeted =
      targetIds.has(concept.id) ||
      (targetIds.size === 0 &&
        concept.category === question.category &&
        questionPages.has(concept.sourcePage));

    if (!isTargeted) {
      return concept;
    }

    // Infer status from concept title overlap + evaluation score
    const titleTokens = concept.title
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length > 3);
    const matchesIncorrect = titleTokens.some((t) => evalLowerIncorrect.includes(t));
    const matchesMissing = titleTokens.some((t) => evalLowerMissing.includes(t));
    const matchesCorrect = titleTokens.some((t) => evalLowerCorrect.includes(t));

    let inferred: ConceptCoverageStatus = concept.status;
    if (matchesIncorrect) {
      inferred = 'incorrect';
    } else if (matchesMissing) {
      inferred = 'missing';
    } else if (matchesCorrect || evaluation.score >= 80) {
      inferred = 'correctly_recalled';
    } else if (evaluation.score >= 50) {
      inferred = 'partially_recalled';
    } else {
      inferred = 'missing';
    }

    return {
      ...concept,
      status: inferred,
      attemptsCount: concept.attemptsCount + 1,
      lastTestedAt: now,
      lastModule: modeLabel as BlueprintConcept['lastModule'],
    };
  });

  return {
    ...blueprint,
    concepts: updatedConcepts,
    updatedAt: now,
  };
}

/**
 * Deduplicates and records errors into the Unified Error History across all 5 modules.
 */
export function recordUnifiedError(
  existing: UnifiedErrorRecord[],
  input: {
    canonicalConceptId?: string;
    conceptLabel: string;
    documentId: string;
    topicId: string;
    sourceSection?: string;
    sourcePage: number;
    sourceVisualId?: string;
    sourceVisualLabel?: string;
    errorClassification: UnifiedErrorClassification;
    severity: 'critical' | 'high' | 'moderate';
    expectedAnswer: string;
    sourceModule: ErrorSourceModule;
    originalQuestion: string;
    studentAnswer: string;
    missingOrIncorrectElements: string[];
    score?: number;
    timestamp?: number;
  },
): UnifiedErrorRecord[] {
  const ts = input.timestamp || Date.now();
  const canonicalId = deriveCanonicalConceptId(
    input.documentId,
    input.conceptLabel,
    input.canonicalConceptId,
  );

  const attempt = {
    id: `err_att_${ts}_${Math.random().toString(36).slice(2, 6)}`,
    sourceModule: input.sourceModule,
    originalQuestion: input.originalQuestion,
    studentAnswer: input.studentAnswer,
    missingOrIncorrectElements: input.missingOrIncorrectElements,
    score: input.score,
    timestamp: ts,
  };

  const idx = existing.findIndex(
    (rec) =>
      rec.canonicalConceptId === canonicalId ||
      (rec.documentId === input.documentId &&
        normalizeConceptSlug(rec.conceptLabel) === normalizeConceptSlug(input.conceptLabel)),
  );

  if (idx >= 0) {
    const prev = existing[idx];
    const severityRank = { critical: 3, high: 2, moderate: 1 };
    const nextSeverity =
      severityRank[input.severity] > severityRank[prev.severity]
        ? input.severity
        : prev.severity;
    const updated: UnifiedErrorRecord = {
      ...prev,
      severity: nextSeverity,
      expectedAnswer: input.expectedAnswer || prev.expectedAnswer,
      sourcePage: input.sourcePage || prev.sourcePage,
      sourceSection: input.sourceSection || prev.sourceSection,
      sourceVisualId: input.sourceVisualId || prev.sourceVisualId,
      sourceVisualLabel: input.sourceVisualLabel || prev.sourceVisualLabel,
      occurrences: prev.occurrences + 1,
      resolved: false,
      lastSeenAt: ts,
      attempts: [attempt, ...prev.attempts].slice(0, 12),
    };
    const nextList = existing.map((item, i) => (i === idx ? updated : item));
    return nextList.sort((a, b) => b.lastSeenAt - a.lastSeenAt);
  }

  const created: UnifiedErrorRecord = {
    id: `uerr_${ts}_${Math.random().toString(36).slice(2, 6)}`,
    canonicalConceptId: canonicalId,
    conceptLabel: input.conceptLabel,
    documentId: input.documentId,
    topicId: input.topicId,
    sourceSection: input.sourceSection,
    sourcePage: input.sourcePage,
    sourceVisualId: input.sourceVisualId,
    sourceVisualLabel: input.sourceVisualLabel,
    errorClassification: input.errorClassification,
    severity: input.severity,
    expectedAnswer: input.expectedAnswer,
    occurrences: 1,
    resolved: false,
    firstSeenAt: ts,
    lastSeenAt: ts,
    attempts: [attempt],
  };

  return [created, ...existing];
}

/**
 * Computes final coverage summary, Enumeration-First phase progress, stopping criteria,
 * and targeted adaptive revision recommendations.
 * Never reports 100% mastery if mandatory enumerations, critical concepts, or unverified visuals remain.
 */
export function computeAssessmentCoverageSummary(
  blueprint: AssessmentBlueprint | undefined,
  topicQuestions: SMRQuestion[],
  topicEvaluations: AnswerEvaluation[],
  topicMastery: TopicMastery | undefined,
  dueFlashcardsCount: number,
  visualElements?: VisualElement[],
): AssessmentCoverageSummary {
  const concepts = blueprint?.concepts || [];
  const totalConcepts = concepts.length;

  const isCovered = (c: BlueprintConcept) =>
    c.status === 'correctly_recalled' || c.status === 'partially_recalled';

  const coreConcepts = concepts.filter((c) => c.importance === 'Core');
  const criticalConcepts = concepts.filter((c) => c.isCritical);
  const importantConcepts = concepts.filter((c) => c.importance === 'Important');

  const pct = (subset: BlueprintConcept[], fn: (c: BlueprintConcept) => boolean) =>
    subset.length === 0 ? 0 : Math.round((subset.filter(fn).length / subset.length) * 100);

  const counts = {
    correct: concepts.filter((c) => c.status === 'correctly_recalled').length,
    partial: concepts.filter((c) => c.status === 'partially_recalled').length,
    missing: concepts.filter((c) => c.status === 'missing').length,
    incorrect: concepts.filter((c) => c.status === 'incorrect').length,
    notAssessed: concepts.filter((c) => c.status === 'not_assessed').length,
  };

  const strongConcepts = concepts.filter((c) => c.status === 'correctly_recalled');
  const weakConcepts = concepts.filter(
    (c) =>
      c.status === 'incorrect' ||
      c.status === 'missing' ||
      c.status === 'partially_recalled',
  );
  const untestedConcepts = concepts.filter((c) => c.status === 'not_assessed');

  const coreCoveragePct = pct(coreConcepts, isCovered);
  const criticalCoveragePct = pct(criticalConcepts, (c) => c.status === 'correctly_recalled');
  const importantCoveragePct = pct(importantConcepts, isCovered);
  const overallCoveragePct = pct(concepts, isCovered);

  // Separate Enumeration vs Detail vs Clinical Reasoning phase tracking
  const completedCategorySet = new Set(
    topicQuestions
      .filter((q) => topicEvaluations.some((ev) => ev.questionId === q.id))
      .map((q) => q.category),
  );
  const supportedEnums = SMR_SEQUENCE.filter(
    (s) =>
      s.kind === 'Enumeration' &&
      (!blueprint?.supportedCategories?.length || blueprint.supportedCategories.includes(s.id)),
  );
  const mandatoryEnumerationsRemaining = supportedEnums
    .filter((s) => !completedCategorySet.has(s.id))
    .map((s) => s.id);

  const enumConcepts = concepts.filter((c) => inferHierarchyPhase(c) === 'core_enumeration');
  const detailConcepts = concepts.filter((c) => inferHierarchyPhase(c) === 'detail');
  const reasoningConcepts = concepts.filter(
    (c) => inferHierarchyPhase(c) === 'clinical_reasoning',
  );

  const enumerationCoveragePct =
    enumConcepts.length > 0
      ? pct(enumConcepts, isCovered)
      : supportedEnums.length === 0
        ? 0
        : Math.round(
            ((supportedEnums.length - mandatoryEnumerationsRemaining.length) /
              supportedEnums.length) *
              100,
          );
  const detailCoveragePct = pct(detailConcepts, isCovered);
  const reasoningCoveragePct = pct(reasoningConcepts, isCovered);

  const currentPhase: AssessmentCoverageSummary['phaseCoverage']['currentPhase'] =
    mandatoryEnumerationsRemaining.length > 0
      ? 'phase_1_enumeration'
      : detailConcepts.some((c) => !isCovered(c))
        ? 'phase_2_details'
        : reasoningConcepts.some((c) => !isCovered(c))
          ? 'phase_3_reasoning'
          : 'complete';

  const unverifiedVisualsCount = (visualElements || []).filter(
    (v) => v.needsVerification && !v.verifiedByStudent,
  ).length;

  const clinicalEvals = topicEvaluations.filter(
    (ev) => ev.dimensionTested === 'clinicalApplication',
  );
  const clinicalApplicationScore =
    clinicalEvals.length > 0
      ? Math.round(clinicalEvals.reduce((acc, ev) => acc + ev.score, 0) / clinicalEvals.length)
      : topicMastery && topicMastery.attemptsCount > 0
        ? topicMastery.clinicalApplication
        : null;

  // Stopping criteria: ALL mandatory Phase 1 enumerations tested, all critical concepts tested & covered,
  // core coverage >= 80%, important >= 70%
  const untestedCritical = criticalConcepts.filter((c) => c.status === 'not_assessed').length;
  const unresolvedCritical = criticalConcepts.filter(
    (c) => c.status === 'incorrect' || c.status === 'missing',
  ).length;
  const readyToStop =
    totalConcepts > 0 &&
    mandatoryEnumerationsRemaining.length === 0 &&
    untestedCritical === 0 &&
    unresolvedCritical === 0 &&
    coreCoveragePct >= 80 &&
    importantCoveragePct >= 70;

  let stoppingReason =
    'Generate an assessment blueprint and complete Enumeration-First recall to measure source coverage.';
  if (totalConcepts > 0) {
    if (readyToStop) {
      stoppingReason =
        'All mandatory Phase 1 enumerations and critical concepts verified; Phase 2/3 targets met.';
    } else if (mandatoryEnumerationsRemaining.length > 0) {
      const nextLabel =
        SMR_SEQUENCE.find((s) => s.id === mandatoryEnumerationsRemaining[0])?.label ||
        mandatoryEnumerationsRemaining[0];
      stoppingReason = `Phase 1 (Core Enumeration) has ${mandatoryEnumerationsRemaining.length} mandatory category remaining (next: ${nextLabel}).`;
    } else if (untestedCritical > 0) {
      stoppingReason = `${untestedCritical} critical source concept${untestedCritical === 1 ? '' : 's'} remain untested in Phase 2/3.`;
    } else if (unresolvedCritical > 0) {
      stoppingReason = `${unresolvedCritical} critical concept${unresolvedCritical === 1 ? '' : 's'} had major omissions or errors and need targeted reassessment.`;
    } else {
      stoppingReason = `Core coverage is ${coreCoveragePct}% (target 80%+). Continue minimum-question coverage across remaining gaps.`;
    }
  }

  let recommendedNext: AssessmentCoverageSummary['recommendedNext'] = {
    action: 'Generate Optimal Next Recall Question',
    rationale: 'Continue covering remaining mandatory enumerations and critical source concepts.',
    targetTab: 'recall',
    suggestedCategory:
      mandatoryEnumerationsRemaining[0] ||
      weakConcepts[0]?.category ||
      untestedConcepts[0]?.category ||
      'risk_factors',
  };

  const incorrectConcept = concepts.find((c) => c.status === 'incorrect');
  const missingConcept = concepts.find((c) => c.status === 'missing');
  const strongRecallWeakClinical =
    mandatoryEnumerationsRemaining.length === 0 &&
    (topicMastery?.remembering || 0) >= 75 &&
    (clinicalApplicationScore ?? topicMastery?.clinicalApplication ?? 0) < 65;

  if (mandatoryEnumerationsRemaining.length > 0) {
    const nextCat = mandatoryEnumerationsRemaining[0];
    const nextLabel = SMR_SEQUENCE.find((s) => s.id === nextCat)?.label || nextCat;
    recommendedNext = {
      action: `Complete Phase 1: ${nextLabel}`,
      rationale:
        'Enumeration-First Recall requires completing all core clinical categories present in the source before advancing.',
      targetTab: 'recall',
      suggestedCategory: nextCat,
    };
  } else if (incorrectConcept) {
    recommendedNext = {
      action: `Clarify "${incorrectConcept.title}" in AI Tutor (Why / How)`,
      rationale: `Conceptual error detected on p.${incorrectConcept.sourcePage}. Resolve the mechanism before retesting.`,
      targetTab: 'tutor',
    };
  } else if (strongRecallWeakClinical) {
    recommendedNext = {
      action: 'Practice Clinical Application Vignettes (Phase 3)',
      rationale:
        'Core enumerations are solid, but clinical application needs vignette, sequencing, and next-best-step verification.',
      targetTab: 'recall',
      suggestedCategory: 'detailed_reasoning',
    };
  } else if (dueFlashcardsCount >= 3) {
    recommendedNext = {
      action: `Review ${dueFlashcardsCount} Due FSRS Flashcards`,
      rationale: 'Lock in forgotten or fragile concepts before they decay.',
      targetTab: 'mastery',
      openFsrs: true,
    };
  } else if (missingConcept) {
    recommendedNext = {
      action: `Targeted Recall: ${missingConcept.title}`,
      rationale: `Address omitted concept from ${missingConcept.sourceSection} (p.${missingConcept.sourcePage}).`,
      targetTab: 'recall',
      suggestedCategory: missingConcept.category,
    };
  } else if (readyToStop) {
    recommendedNext = {
      action: 'Verify Explanation Depth in Teach AI (Student Mode)',
      rationale: 'Coverage targets met. Teach the mechanism uninterrupted to verify synthesis.',
      targetTab: 'teach',
    };
  }

  return {
    totalQuestionsAsked: topicQuestions.length,
    totalConcepts,
    coreCoveragePct,
    criticalCoveragePct,
    importantCoveragePct,
    overallCoveragePct,
    phaseCoverage: {
      enumerationCoveragePct,
      detailCoveragePct,
      reasoningCoveragePct,
      currentPhase,
      mandatoryEnumerationsRemaining,
    },
    unverifiedVisualsCount,
    counts,
    strongConcepts,
    weakConcepts,
    untestedConcepts,
    clinicalApplicationScore,
    readyToStop,
    stoppingReason,
    recommendedNext,
  };
}
