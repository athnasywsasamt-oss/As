import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BookmarkPlus,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardList,
  GitBranch,
  GraduationCap,
  Loader2,
  RefreshCw,
  RotateCcw,
  Send,
  Sparkles,
  Volume2,
  XCircle,
  Zap,
  Image as ImageIcon,
  Eye,
  EyeOff,
} from 'lucide-react';
import {
  AnswerEvaluation,
  AssessmentBlueprint,
  AudioTrackItem,
  BlueprintConcept,
  BlueprintHierarchyPhase,
  ExplanationIntent,
  MedicalDocument,
  RecallContextPayload,
  RubricElementStatus,
  SMRCategory,
  SMRQuestion,
  SMR_SEQUENCE,
  SuggestedFlashcard,
  TopicMastery,
  TopicOutline,
  TutorLanguage,
  WorkspaceTab,
} from '../types';
import type { RecallDraftState } from '../App';
import {
  computeAssessmentCoverageSummary,
  selectOptimalNextAssessmentTarget,
  validateGeneratedQuestion,
} from '../utils/assessmentEngine';
import { VoiceRecorderButton } from './VoiceRecorderButton';
import { assessmentApi, recallApi } from '../services/api';

interface RecallEvalViewProps {
  document: MedicalDocument;
  topic: TopicOutline;
  questions: SMRQuestion[];
  evaluations: AnswerEvaluation[];
  blueprint?: AssessmentBlueprint;
  recallDraft?: RecallDraftState;
  topicMastery?: TopicMastery;
  dueFlashcardsCount: number;
  initialCategory?: SMRCategory;
  onSaveBlueprint: (bp: AssessmentBlueprint) => void;
  onUpdateRecallDraft: (draft: RecallDraftState | null) => void;
  onSaveQuestion: (q: SMRQuestion) => void;
  onSaveEvaluation: (ev: AnswerEvaluation, topic: TopicOutline) => void;
  onAddFlashcard: (card: SuggestedFlashcard, topic: TopicOutline) => void;
  onInspectCitation: (documentId: string, page: number, visualElementId?: string) => void;
  onOpenTutorWithContext: (ctx: RecallContextPayload) => void;
  onNavigateTab: (tab: WorkspaceTab, openFsrs?: boolean) => void;
  onSpeakTrack: (track: AudioTrackItem) => void;
}

const DETAILED_FORMATS = [
  'Clinical Vignette',
  'Next Best Step',
  'Mechanism',
  'Sequencing',
  'Comparison',
  'Exception',
];

const CHALLENGE_FORMATS = [
  'Auto Optimal',
  'Clinical Vignette',
  'Single-Best-Answer MCQ',
  'Multiple-Response',
  'Why/How',
  'Sequencing',
  'Comparison',
  'Short-Answer',
  'Exception',
];

const ELEMENT_STATUS_DISPLAY: Record<
  RubricElementStatus,
  { label: string; textClass: string }
> = {
  correct: { label: 'Correct', textClass: 'text-emerald-700' },
  partially_correct: { label: 'Partially Correct', textClass: 'text-amber-700' },
  missing: { label: 'Missing', textClass: 'text-amber-800' },
  critical_omission: { label: 'Critical Omission', textClass: 'text-red-700' },
  incorrect: { label: 'Incorrect', textClass: 'text-red-700' },
};

export const RecallEvalView: React.FC<RecallEvalViewProps> = ({
  document,
  topic,
  questions,
  evaluations,
  blueprint,
  recallDraft,
  topicMastery,
  dueFlashcardsCount,
  initialCategory,
  onSaveBlueprint,
  onUpdateRecallDraft,
  onSaveQuestion,
  onSaveEvaluation,
  onAddFlashcard,
  onInspectCitation,
  onOpenTutorWithContext,
  onNavigateTab,
  onSpeakTrack,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<SMRCategory>(
    initialCategory || 'risk_factors',
  );
  const [preferredFormat, setPreferredFormat] = useState<string>('Clinical Vignette');
  const [challengeFormat, setChallengeFormat] = useState<string>('Auto Optimal');
  const [challengeMode, setChallengeMode] = useState(false);
  const [language, setLanguage] = useState<TutorLanguage>('en');
  const [autoSpeakFeedback, setAutoSpeakFeedback] = useState(false);
  const [currentQuestion, setCurrentQuestion] = useState<SMRQuestion | null>(null);
  const [studentAnswer, setStudentAnswer] = useState('');
  const [selectedOptionIndices, setSelectedOptionIndices] = useState<number[]>([]);
  const [orderedSteps, setOrderedSteps] = useState<string[]>([]);
  const [currentEval, setCurrentEval] = useState<AnswerEvaluation | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [isBuildingBlueprint, setIsBuildingBlueprint] = useState(false);
  const [showCoverageReport, setShowCoverageReport] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [savedCardKeys, setSavedCardKeys] = useState<Record<string, boolean>>({});
  const [showReferencedImage, setShowReferencedImage] = useState(false);

  const autoBuiltTopicsRef = useRef<Set<string>>(new Set());
  const restoredTopicRef = useRef<string>('');
  const prefetchedNextRef = useRef<{ signature: string; question: SMRQuestion } | null>(null);
  const prefetchAbortRef = useRef<AbortController | null>(null);
  const prefetchInFlightSigRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      prefetchAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (initialCategory) {
      setSelectedCategory(initialCategory);
    }
  }, [initialCategory]);

  // Restore pause/resume draft when switching to a topic
  useEffect(() => {
    if (restoredTopicRef.current === topic.id) return;
    restoredTopicRef.current = topic.id;

    if (recallDraft?.questionId) {
      const savedQ = questions.find((q) => q.id === recallDraft.questionId);
      const alreadyEvaluated = evaluations.some((ev) => ev.questionId === recallDraft.questionId);
      if (savedQ && !alreadyEvaluated) {
        setCurrentQuestion(savedQ);
        setSelectedCategory(savedQ.category);
        setChallengeMode(recallDraft.mode === 'challenge');
        setStudentAnswer(recallDraft.draftAnswer || '');
        setSelectedOptionIndices(recallDraft.selectedOptionIndices || []);
        setOrderedSteps(savedQ.algorithmStepItems ? [...savedQ.algorithmStepItems] : []);
        setCurrentEval(null);
        return;
      }
    }

    setCurrentQuestion(null);
    setCurrentEval(null);
    setStudentAnswer('');
    setSelectedOptionIndices([]);
    setOrderedSteps([]);
  }, [topic.id, recallDraft, questions, evaluations]);

  // Persist active draft continuously for pause & resume across sessions
  useEffect(() => {
    if (!currentQuestion || currentEval) return;
    onUpdateRecallDraft({
      questionId: currentQuestion.id,
      draftAnswer: studentAnswer,
      selectedOptionIndices,
      mode: challengeMode ? 'challenge' : 'structured_recall',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentQuestion?.id, studentAnswer, selectedOptionIndices, challengeMode, currentEval]);

  const scopedPages = document.pages.filter(
    (p) => p.pageNumber >= topic.pageStart && p.pageNumber <= topic.pageEnd,
  );
  const pagesToUse = scopedPages.length > 0 ? scopedPages : document.pages;
  const scopedVisuals = (document.visualElements || []).filter(
    (v) => v.pageNumber >= topic.pageStart && v.pageNumber <= topic.pageEnd,
  );

  const buildBlueprint = async (forceRefresh = false) => {
    setIsBuildingBlueprint(true);
    try {
      const bp = await assessmentApi.buildBlueprint({
        documentId: document.id,
        topicId: topic.id,
        topicTitle: topic.title,
        pages: pagesToUse,
        visualElements: scopedVisuals,
        forceRefresh,
      });
      onSaveBlueprint(bp);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to analyze source blueprint.');
    } finally {
      setIsBuildingBlueprint(false);
    }
  };

  // Auto-build internal blueprint once per topic if not yet stored
  useEffect(() => {
    if (!blueprint && !autoBuiltTopicsRef.current.has(topic.id)) {
      autoBuiltTopicsRef.current.add(topic.id);
      void buildBlueprint(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topic.id, blueprint]);

  const topicQuestions = questions.filter((q) => q.topicId === topic.id);
  const topicQuestionIds = new Set(topicQuestions.map((q) => q.id));
  const topicEvaluations = evaluations.filter((ev) => topicQuestionIds.has(ev.questionId));

  const completedCategories = new Set(
    topicQuestions
      .filter((q) => evaluations.some((ev) => ev.questionId === q.id))
      .map((q) => q.category),
  );
  const alreadyCoveredPages = Array.from(new Set(topicQuestions.flatMap((q) => q.sourcePages)));

  const optimalSelection = selectOptimalNextAssessmentTarget(
    blueprint,
    challengeMode ? 'challenge' : 'structured_recall',
    completedCategories,
  );

  const coverageSummary = computeAssessmentCoverageSummary(
    blueprint,
    topicQuestions,
    topicEvaluations,
    topicMastery,
    dueFlashcardsCount,
    scopedVisuals,
  );

  const stageMeta = SMR_SEQUENCE.find((s) => s.id === selectedCategory) || SMR_SEQUENCE[0];
  const supportedCatSet =
    blueprint && blueprint.supportedCategories.length > 0
      ? new Set(blueprint.supportedCategories)
      : null;

  const enumerationsList = SMR_SEQUENCE.filter((s) => s.kind === 'Enumeration');
  const enumerationsDoneCount = enumerationsList.filter((s) =>
    completedCategories.has(s.id),
  ).length;

  const hasMcqOptions =
    Array.isArray(currentQuestion?.mcqOptions) && currentQuestion.mcqOptions.length > 0;
  const isMultiSelectMcq = currentQuestion?.format === 'Multiple-Response';

  const toggleMcqOption = (idx: number) => {
    if (currentEval || isEvaluating) return;
    if (isMultiSelectMcq) {
      setSelectedOptionIndices((prev) =>
        prev.includes(idx) ? prev.filter((item) => item !== idx) : [...prev, idx],
      );
    } else {
      setSelectedOptionIndices([idx]);
    }
  };

  const hasSequenceSteps = orderedSteps.length > 0;

  const moveStep = (index: number, delta: -1 | 1) => {
    if (currentEval || isEvaluating) return;
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= orderedSteps.length) return;
    setOrderedSteps((prev) => {
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[nextIdx];
      copy[nextIdx] = temp;
      return copy;
    });
  };

  const buildPrefetchSignature = (
    cat: SMRCategory,
    useChallenge: boolean,
    phase: BlueprintHierarchyPhase,
    lang: TutorLanguage,
    fmt?: string,
  ) => `${topic.id}__${cat}__${useChallenge ? 'c' : 'r'}__${phase}__${lang}__${fmt || ''}`;

  const fetchValidatedQuestionPayload = async (params: {
    targetCategory: SMRCategory;
    useChallengeMode: boolean;
    resolvedHierarchyPhase: BlueprintHierarchyPhase;
    targetsToUse: BlueprintConcept[];
    coveredPagesToPass: number[];
    existing: string[];
    signal?: AbortSignal;
  }): Promise<SMRQuestion> => {
    const {
      targetCategory,
      useChallengeMode,
      resolvedHierarchyPhase,
      targetsToUse,
      coveredPagesToPass,
      existing,
      signal,
    } = params;

    const data = await recallApi.generateQuestion(
      {
        documentId: document.id,
        topicTitle: topic.title,
        category: targetCategory,
        hierarchyPhase: resolvedHierarchyPhase,
        pages: pagesToUse,
        visualElements: scopedVisuals,
        existingQuestions: existing,
        alreadyCoveredPages: coveredPagesToPass,
        targetConcepts: targetsToUse.map((c) => ({
          id: c.id,
          title: c.title,
          summary: c.summary,
          sourcePage: c.sourcePage,
          sourceSection: c.sourceSection,
          sourceVisualId: c.sourceVisualId,
          sourceVisualLabel: c.sourceVisualLabel,
          isCritical: c.isCritical,
          importance: c.importance,
        })),
        fullArticleCoverage: topic.structureKind !== 'original_section',
        challengeMode: useChallengeMode,
        language,
        preferredFormat: useChallengeMode
          ? challengeFormat
          : targetCategory === 'detailed_reasoning'
            ? preferredFormat
            : undefined,
      },
      signal,
    );

    const steps = Array.isArray(data.algorithmStepItems) ? data.algorithmStepItems : [];

    const newQ: SMRQuestion = {
      id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      topicId: topic.id,
      documentId: document.id,
      category: targetCategory,
      mode: useChallengeMode ? 'challenge' : 'structured_recall',
      format: data.format || 'Enumeration',
      questionText: data.questionText,
      arabicHint: data.arabicHint,
      sourceSection: data.sourceSection || topic.title,
      sourcePages: data.sourcePages?.length ? data.sourcePages : [topic.pageStart],
      sourceVisualId: data.sourceVisualId,
      sourceVisualLabel: data.sourceVisualLabel,
      hierarchyPhase: resolvedHierarchyPhase,
      algorithmStepItems: steps,
      targetConceptIds:
        data.targetConceptIds?.length
          ? data.targetConceptIds
          : targetsToUse.map((c) => c.id),
      mcqOptions: data.mcqOptions || [],
      correctOptionIndices: data.correctOptionIndices || [],
      rubric: data.rubric,
      createdAt: Date.now(),
    };

    const check = validateGeneratedQuestion(newQ);
    if (!check.valid) {
      throw new Error(check.reason || 'Generated question did not pass rubric validation.');
    }
    return newQ;
  };

  // Progressive background prefetch: prepare the NEXT optimal validated question silently
  useEffect(() => {
    if (!blueprint || !currentQuestion || isGenerating) return;

    const simulatedCompleted = new Set(completedCategories);
    if (!challengeMode) {
      simulatedCompleted.add(currentQuestion.category);
    }

    const nextPick = selectOptimalNextAssessmentTarget(
      blueprint,
      challengeMode ? 'challenge' : 'structured_recall',
      simulatedCompleted,
    );
    const fmtPref = challengeMode
      ? challengeFormat
      : nextPick.category === 'detailed_reasoning'
        ? preferredFormat
        : undefined;
    const sig = buildPrefetchSignature(
      nextPick.category,
      challengeMode,
      nextPick.hierarchyPhase,
      language,
      fmtPref,
    );

    if (
      prefetchedNextRef.current?.signature === sig ||
      prefetchInFlightSigRef.current === sig
    ) {
      return;
    }

    prefetchAbortRef.current?.abort();
    const controller = new AbortController();
    prefetchAbortRef.current = controller;
    prefetchInFlightSigRef.current = sig;

    const existingPrompts = [...topicQuestions.map((q) => q.questionText), currentQuestion.questionText];
    const coveredAfterCurrent = Array.from(
      new Set([...alreadyCoveredPages, ...currentQuestion.sourcePages]),
    );

    void fetchValidatedQuestionPayload({
      targetCategory: nextPick.category,
      useChallengeMode: challengeMode,
      resolvedHierarchyPhase: nextPick.hierarchyPhase,
      targetsToUse: nextPick.targetConcepts,
      coveredPagesToPass: coveredAfterCurrent.filter(
        (p) => !nextPick.uncoveredPages.includes(p),
      ),
      existing: existingPrompts,
      signal: controller.signal,
    })
      .then((prefetchedQ) => {
        if (!controller.signal.aborted) {
          prefetchedNextRef.current = { signature: sig, question: prefetchedQ };
        }
      })
      .catch(() => {
        // Silent background prefetch failure is safe; foreground button falls back seamlessly
      })
      .finally(() => {
        if (prefetchInFlightSigRef.current === sig) {
          prefetchInFlightSigRef.current = null;
        }
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    topic.id,
    blueprint?.updatedAt,
    currentQuestion?.id,
    challengeMode,
    language,
    challengeFormat,
    preferredFormat,
    isGenerating,
  ]);

  // Clear stale prefetched question when mode/topic/language changes
  useEffect(() => {
    prefetchAbortRef.current?.abort();
    prefetchedNextRef.current = null;
    prefetchInFlightSigRef.current = null;
  }, [topic.id, challengeMode, language, challengeFormat]);

  const generateQuestion = async (
    targetCategory: SMRCategory,
    useChallengeMode = challengeMode,
    explicitTargetConcepts?: BlueprintConcept[],
    explicitUncoveredPages?: number[],
    explicitHierarchyPhase?: BlueprintHierarchyPhase,
  ) => {
    const resolvedHierarchyPhase: BlueprintHierarchyPhase =
      explicitHierarchyPhase ||
      (useChallengeMode || targetCategory === 'detailed_reasoning'
        ? 'clinical_reasoning'
        : completedCategories.has(targetCategory)
          ? 'detail'
          : 'core_enumeration');

    const fmtPref = useChallengeMode
      ? challengeFormat
      : targetCategory === 'detailed_reasoning'
        ? preferredFormat
        : undefined;
    const expectedSig = buildPrefetchSignature(
      targetCategory,
      useChallengeMode,
      resolvedHierarchyPhase,
      language,
      fmtPref,
    );

    // Serve instantly from background prefetch queue if validated & non-duplicate
    const cachedNext = prefetchedNextRef.current;
    if (
      cachedNext &&
      cachedNext.signature === expectedSig &&
      !topicQuestions.some((q) => q.questionText === cachedNext.question.questionText)
    ) {
      prefetchedNextRef.current = null;
      const instantQ: SMRQuestion = {
        ...cachedNext.question,
        id: `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        createdAt: Date.now(),
      };
      setErrorMsg('');
      setCurrentEval(null);
      setStudentAnswer('');
      setSelectedOptionIndices([]);
      setShowReferencedImage(false);
      onSaveQuestion(instantQ);
      setCurrentQuestion(instantQ);
      setOrderedSteps(instantQ.algorithmStepItems || []);
      setShowCoverageReport(false);
      return;
    }

    setErrorMsg('');
    setIsGenerating(true);
    setCurrentEval(null);
    setStudentAnswer('');
    setSelectedOptionIndices([]);
    setOrderedSteps([]);
    setShowReferencedImage(false);

    try {
      const existing = topicQuestions.map((q) => q.questionText);
      const targetsToUse =
        explicitTargetConcepts ||
        (blueprint
          ? blueprint.concepts
              .filter(
                (c) =>
                  (useChallengeMode || c.category === targetCategory) &&
                  c.status !== 'correctly_recalled',
              )
              .slice(0, 4)
          : []);

      const coveredPagesToPass =
        explicitUncoveredPages && explicitUncoveredPages.length > 0
          ? alreadyCoveredPages.filter((p) => !explicitUncoveredPages.includes(p))
          : alreadyCoveredPages;

      const newQ = await fetchValidatedQuestionPayload({
        targetCategory,
        useChallengeMode,
        resolvedHierarchyPhase,
        targetsToUse,
        coveredPagesToPass,
        existing,
      });

      onSaveQuestion(newQ);
      setCurrentQuestion(newQ);
      setOrderedSteps(newQ.algorithmStepItems || []);
      setShowCoverageReport(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Question generation failed.');
    } finally {
      setIsGenerating(false);
    }
  };

  const generateOptimalNext = () => {
    const pick = selectOptimalNextAssessmentTarget(
      blueprint,
      challengeMode ? 'challenge' : 'structured_recall',
      completedCategories,
    );
    setSelectedCategory(pick.category);
    void generateQuestion(
      pick.category,
      challengeMode,
      pick.targetConcepts,
      pick.uncoveredPages,
      pick.hierarchyPhase,
    );
  };

  const resolvedSubmissionText = (() => {
    const parts: string[] = [];
    if (hasMcqOptions && selectedOptionIndices.length > 0 && currentQuestion?.mcqOptions) {
      const chosen = selectedOptionIndices
        .sort((a, b) => a - b)
        .map((idx) => `Option ${idx + 1}: ${currentQuestion.mcqOptions![idx]}`);
      parts.push(`Selected Option(s): ${chosen.join(' | ')}`);
    }
    if (hasSequenceSteps && orderedSteps.length > 0) {
      parts.push(
        `Proposed Algorithm Sequence:\n${orderedSteps.map((s, idx) => `${idx + 1}. ${s}`).join('\n')}`,
      );
    }
    if (studentAnswer.trim()) {
      parts.push(studentAnswer.trim());
    }
    return parts.join('\n');
  })();

  const submitEvaluation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentQuestion || !resolvedSubmissionText.trim() || isEvaluating) return;

    setErrorMsg('');
    setIsEvaluating(true);

    try {
      const linkedConcepts =
        blueprint?.concepts.filter((c) =>
          (currentQuestion.targetConceptIds || []).includes(c.id),
        ) || [];

      const data = await recallApi.evaluateAnswer({
        question: currentQuestion,
        studentAnswer: resolvedSubmissionText,
        pages: pagesToUse,
        visualElements: scopedVisuals,
        targetConcepts: linkedConcepts.map((c) => ({
          id: c.id,
          title: c.title,
          sourcePage: c.sourcePage,
        })),
        language,
      });

      const evaluation: AnswerEvaluation = {
        id: `ev_${Date.now()}`,
        questionId: currentQuestion.id,
        mode: currentQuestion.mode || (challengeMode ? 'challenge' : 'structured_recall'),
        studentAnswer: resolvedSubmissionText,
        score: Math.min(100, Math.max(0, Math.round(data.score))),
        classification: data.classification,
        correctPoints: data.correctPoints || [],
        missingMajorPoints: data.missingMajorPoints || [],
        missingMinorPoints: data.missingMinorPoints || [],
        incorrectPoints: data.incorrectPoints || [],
        elementResults: data.elementResults || [],
        misconceptionExplanation: data.misconceptionExplanation || '',
        idealAnswer: data.idealAnswer || currentQuestion.rubric.idealAnswer,
        sourcePages: data.sourcePages?.length ? data.sourcePages : currentQuestion.sourcePages,
        dimensionTested:
          data.dimensionTested === 'understanding' ||
          data.dimensionTested === 'clinicalApplication'
            ? data.dimensionTested
            : 'remembering',
        suggestedFlashcards: (data.suggestedFlashcards || []).map((fc) => ({
          ...fc,
          sourceSection: fc.sourceSection || currentQuestion.sourceSection,
        })),
        evaluatedAt: Date.now(),
      };

      setCurrentEval(evaluation);
      onSaveEvaluation(evaluation, topic);
      onUpdateRecallDraft(null);

      if (autoSpeakFeedback) {
        const spokenSummary = [
          `Score ${evaluation.score} percent, classified as ${evaluation.classification}.`,
          evaluation.missingMajorPoints.length > 0
            ? `Key missing points: ${evaluation.missingMajorPoints.join('; ')}.`
            : 'No critical omissions.',
          evaluation.misconceptionExplanation || '',
          `Ideal answer: ${evaluation.idealAnswer}`,
        ]
          .filter(Boolean)
          .join(' ');
        onSpeakTrack({
          id: `eval_${evaluation.id}`,
          title: `Recall Feedback · ${evaluation.score}%`,
          subtitle: stageMeta.label,
          text: spokenSummary,
          documentId: document.id,
          pageNumber: evaluation.sourcePages[0],
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Evaluation failed.');
    } finally {
      setIsEvaluating(false);
    }
  };

  const getClassificationStyle = (c: AnswerEvaluation['classification']) => {
    if (c === 'Complete Understanding') {
      return 'border-emerald-200 bg-emerald-50 text-emerald-900';
    }
    if (c === 'Partial Understanding' || c === 'Superficial Recall') {
      return 'border-amber-200 bg-amber-50 text-amber-900';
    }
    return 'border-red-200 bg-red-50 text-red-900';
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left Rail: Assessment Blueprint Coverage & Enumeration-First Pipeline */}
      <aside className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4">
        <div>
          <p className="text-xs font-medium text-teal-700">
            Module C · Minimum-Question Assessment Engine
          </p>
          <h2 className="mt-1 text-lg font-semibold text-slate-900">
            Source Coverage Pipeline
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            Prioritizes critical &amp; core untested concepts in the fewest effective questions
            without skipping source sections.
          </p>
        </div>

        {/* Blueprint Status Summary (Enumeration-First 3-Phase Progress) */}
        <div className="space-y-2 border-y border-slate-100 py-3 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Phase 1 · Core Enumerations</span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {blueprint
                ? `${coverageSummary.phaseCoverage.enumerationCoveragePct}% (${enumerationsDoneCount}/7 stages)`
                : isBuildingBlueprint
                  ? 'Analyzing...'
                  : '—'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Phase 2 · Enumeration Details</span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {blueprint ? `${coverageSummary.phaseCoverage.detailCoveragePct}%` : '—'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Phase 3 · Clinical Reasoning</span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {blueprint ? `${coverageSummary.phaseCoverage.reasoningCoveragePct}%` : '—'}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-600">Critical Concepts Verified</span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {blueprint ? `${coverageSummary.criticalCoveragePct}%` : '—'}
            </span>
          </div>
          {coverageSummary.unverifiedVisualsCount > 0 && (
            <div className="flex items-center justify-between text-amber-800">
              <span>Unverified Source Visuals</span>
              <button
                type="button"
                onClick={() => {
                  const firstUnverified = scopedVisuals.find(
                    (v) => v.needsVerification && !v.verifiedByStudent,
                  );
                  if (firstUnverified) {
                    onInspectCitation(document.id, firstUnverified.pageNumber, firstUnverified.id);
                  }
                }}
                className="font-mono font-semibold underline tabular-nums"
              >
                {coverageSummary.unverifiedVisualsCount} inspect
              </button>
            </div>
          )}
          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() => setShowCoverageReport((prev) => !prev)}
              className="inline-flex items-center gap-1 font-medium text-teal-700 hover:underline"
            >
              <ClipboardList className="h-3.5 w-3.5" />
              <span>{showCoverageReport ? 'Hide Coverage Report' : 'View Coverage Report'}</span>
            </button>
            <button
              type="button"
              disabled={isBuildingBlueprint}
              onClick={() => void buildBlueprint()}
              className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800 disabled:opacity-40"
              title="Refresh internal assessment blueprint from source"
            >
              <RefreshCw className={`h-3 w-3 ${isBuildingBlueprint ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        <nav className="space-y-1.5" aria-label="SMR Stages">
          {SMR_SEQUENCE.map((stage) => {
            const isActive = !challengeMode && stage.id === selectedCategory;
            const isDone = completedCategories.has(stage.id);
            const isUnsupported = supportedCatSet ? !supportedCatSet.has(stage.id) : false;
            return (
              <button
                key={stage.id}
                type="button"
                onClick={() => {
                  setChallengeMode(false);
                  setSelectedCategory(stage.id);
                  setCurrentQuestion(null);
                  setCurrentEval(null);
                  setStudentAnswer('');
                  setSelectedOptionIndices([]);
                  onUpdateRecallDraft(null);
                }}
                className={`flex w-full items-start justify-between gap-2 rounded-lg border px-3 py-2.5 text-left transition-colors ${
                  isActive
                    ? 'border-teal-600 bg-teal-50/50'
                    : isUnsupported
                      ? 'border-slate-100 bg-slate-50/40 opacity-65 hover:opacity-100'
                      : 'border-slate-200/80 bg-white hover:bg-slate-50'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-400 tabular-nums">
                      0{stage.stage}
                    </span>
                    <span className="truncate text-xs font-semibold text-slate-900">
                      {stage.label}
                    </span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    {stage.kind}
                    {isUnsupported ? ' · Minimal source evidence' : ''}
                  </div>
                </div>
                {isDone && (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                )}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-100 pt-3">
          <button
            type="button"
            disabled={isGenerating}
            onClick={() => {
              setChallengeMode(true);
              setSelectedCategory('detailed_reasoning');
              const pick = selectOptimalNextAssessmentTarget(
                blueprint,
                'challenge',
                completedCategories,
              );
              void generateQuestion(
                pick.category,
                true,
                pick.targetConcepts,
                pick.uncoveredPages,
                pick.hierarchyPhase,
              );
            }}
            className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2.5 text-left text-xs font-semibold transition-colors ${
              challengeMode
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-slate-50 text-slate-900 hover:bg-slate-100'
            }`}
          >
            <span className="flex items-center gap-2">
              <Zap className="h-3.5 w-3.5 shrink-0" />
              <span>Challenge Yourself</span>
            </span>
            <span className="text-[11px] font-normal opacity-80">MCQ &amp; Vignettes</span>
          </button>
          <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
            Integrative non-redundant vignettes, MCQs, Why/How, sequencing, and differential
            contrasts across untested concepts.
          </p>
        </div>

        {/* Language Cue Option */}
        <div className="border-t border-slate-100 pt-3">
          <label className="block text-xs font-semibold text-slate-700">Feedback Language</label>
          <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                language === 'en' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLanguage('ar_en')}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                language === 'ar_en' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Arabic + EN
            </button>
          </div>
        </div>

        {/* Spoken Feedback Toggle */}
        <div className="flex items-center justify-between border-t border-slate-100 pt-3">
          <div>
            <div className="text-xs font-semibold text-slate-700">Spoken Feedback</div>
            <div className="text-[11px] text-slate-500">Read rubric results aloud</div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={autoSpeakFeedback}
            onClick={() => setAutoSpeakFeedback((prev) => !prev)}
            className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
              autoSpeakFeedback
                ? 'border-teal-700 bg-teal-50 text-teal-800'
                : 'border-slate-200 bg-white text-slate-600'
            }`}
          >
            {autoSpeakFeedback ? 'On' : 'Off'}
          </button>
        </div>
      </aside>

      {/* Main Active Recall, Minimum-Question Engine & Rubric Evaluation Area */}
      <section className="space-y-6 lg:col-span-8">
        <div className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                <span className="font-mono font-semibold text-teal-700 tabular-nums">
                  {challengeMode ? 'Challenge Mode' : `Stage ${stageMeta.stage}/8`}
                </span>
                <span aria-hidden="true">·</span>
                <span>{challengeMode ? 'Integrative Minimum-Set' : stageMeta.kind}</span>
                <span aria-hidden="true">·</span>
                <span>{topic.title}</span>
              </div>
              <h2 className="mt-1 text-xl font-semibold text-slate-900">
                {challengeMode ? 'Challenge Yourself' : stageMeta.label}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {challengeMode
                  ? 'Tests understanding, application, and remaining critical blueprint gaps without duplicating Structured Recall.'
                  : stageMeta.description}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isGenerating}
                onClick={generateOptimalNext}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap"
              >
                {isGenerating ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                <span>Optimal Next Question</span>
              </button>

              <button
                type="button"
                disabled={isGenerating}
                onClick={() => void generateQuestion(selectedCategory, challengeMode)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
              >
                <RotateCcw className="h-3.5 w-3.5 text-slate-600" />
                <span>{currentQuestion ? 'New in Stage' : 'Generate Stage Q'}</span>
              </button>
            </div>
          </div>

          {/* Minimum-Question Selection Engine Rationale */}
          {blueprint && (
            <div className="mt-3 space-y-2 border-b border-slate-100 pb-3 text-xs text-slate-600">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  <strong className="font-semibold text-slate-800">Next Selection Focus:</strong>{' '}
                  {optimalSelection.rationale}
                </span>
                {coverageSummary.readyToStop && (
                  <span className="font-semibold text-emerald-700">
                    Target Coverage Reached
                  </span>
                )}
              </div>
              {scopedVisuals.some(
                (v) =>
                  v.processingStatus !== 'unreadable_reference' &&
                  !blueprint.concepts.some((c) => c.sourceVisualId === v.id),
              ) && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-teal-200 bg-teal-50/60 px-3 py-2 text-teal-900">
                  <span>
                    Newly attached topic images are ready to include in your assessment blueprint.
                  </span>
                  <button
                    type="button"
                    disabled={isBuildingBlueprint}
                    onClick={() => void buildBlueprint()}
                    className="inline-flex items-center gap-1 rounded-md border border-teal-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-teal-800 hover:bg-teal-50 disabled:opacity-50"
                  >
                    <RefreshCw className={`h-3 w-3 ${isBuildingBlueprint ? 'animate-spin' : ''}`} />
                    <span>{isBuildingBlueprint ? 'Updating...' : 'Include New Visuals'}</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {challengeMode && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-slate-500">Challenge format:</span>
              {CHALLENGE_FORMATS.map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setChallengeFormat(fmt)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    challengeFormat === fmt
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {fmt}
                </button>
              ))}
            </div>
          )}

          {!challengeMode && selectedCategory === 'detailed_reasoning' && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-slate-500">Reasoning format:</span>
              {DETAILED_FORMATS.map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setPreferredFormat(fmt)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    preferredFormat === fmt
                      ? 'bg-slate-900 text-white'
                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {fmt}
                </button>
              ))}
            </div>
          )}

          {errorMsg && (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
              {errorMsg}
            </div>
          )}

          {!currentQuestion ? (
            <div className="py-12 text-center">
              <h3 className="text-base font-semibold text-slate-900">
                Ready for Minimum-Question Active Recall
              </h3>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
                {blueprint
                  ? `${coverageSummary.untestedConcepts.length} of ${coverageSummary.totalConcepts} source concepts remain untested. Start with Optimal Next Question to cover critical points first.`
                  : 'Generate a source-grounded question. Submit your recall before the rubric and ideal answer are revealed.'}
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={generateOptimalNext}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {isGenerating ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <ArrowRight className="h-4 w-4" />
                  )}
                  <span>Start Optimal Next Question</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-5 space-y-5">
              {/* Question Prompt */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-slate-800">
                      Format: {currentQuestion.format}
                    </span>
                    {currentQuestion.hierarchyPhase && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-teal-800">
                          {currentQuestion.hierarchyPhase === 'core_enumeration'
                            ? 'Phase 1: Core Enumeration'
                            : currentQuestion.hierarchyPhase === 'detail'
                              ? 'Phase 2: Enumeration Details'
                              : 'Phase 3: Clinical Reasoning'}
                        </span>
                      </>
                    )}
                    {currentQuestion.sourceSection && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-slate-700">
                          Section: {currentQuestion.sourceSection}
                        </span>
                      </>
                    )}
                    {currentQuestion.mode === 'challenge' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-teal-800">Challenge Yourself</span>
                      </>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span>Source Evidence:</span>
                    {currentQuestion.sourceVisualLabel && (
                      <button
                        type="button"
                        onClick={() =>
                          onInspectCitation(
                            document.id,
                            currentQuestion.sourcePages[0] || topic.pageStart,
                            currentQuestion.sourceVisualId,
                          )
                        }
                        className="inline-flex items-center gap-1 font-medium text-teal-800 underline-offset-2 hover:underline"
                      >
                        <GitBranch className="h-3 w-3" />
                        <span>{currentQuestion.sourceVisualLabel}</span>
                      </button>
                    )}
                    {currentQuestion.sourcePages.map((pg) => (
                      <button
                        key={pg}
                        type="button"
                        onClick={() =>
                          onInspectCitation(document.id, pg, currentQuestion.sourceVisualId)
                        }
                        className="font-mono font-semibold text-teal-700 underline-offset-2 hover:underline tabular-nums"
                      >
                        p.{pg}
                      </button>
                    ))}
                  </div>
                </div>

                <p className="mt-2.5 text-base font-medium leading-relaxed text-slate-900">
                  {currentQuestion.questionText}
                </p>

                {currentQuestion.sourceVisualId &&
                  scopedVisuals.find((v) => v.id === currentQuestion.sourceVisualId)
                    ?.needsVerification &&
                  !scopedVisuals.find((v) => v.id === currentQuestion.sourceVisualId)
                    ?.verifiedByStudent && (
                    <div className="mt-2 flex items-center gap-1.5 text-xs text-amber-800">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                      <span>
                        Linked visual flagged for verification — inspect original figure/table to
                        confirm branches or values.
                      </span>
                    </div>
                  )}

                {(() => {
                  const linkedVisual = currentQuestion.sourceVisualId
                    ? scopedVisuals.find((v) => v.id === currentQuestion.sourceVisualId) ||
                      (document.visualElements || []).find(
                        (v) => v.id === currentQuestion.sourceVisualId,
                      )
                    : undefined;
                  if (!linkedVisual?.imageDataUrl) return null;
                  return (
                    <div className="mt-3 rounded-lg border border-slate-200 bg-white p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                          <ImageIcon className="h-3.5 w-3.5 text-teal-700" />
                          <span>
                            {linkedVisual.studentCaption || linkedVisual.title} (p.
                            {linkedVisual.pageNumber})
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => setShowReferencedImage((prev) => !prev)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline"
                          >
                            {showReferencedImage ? (
                              <>
                                <EyeOff className="h-3.5 w-3.5" />
                                <span>Hide Image</span>
                              </>
                            ) : (
                              <>
                                <Eye className="h-3.5 w-3.5" />
                                <span>Show Referenced Image</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onInspectCitation(
                                document.id,
                                linkedVisual.pageNumber,
                                linkedVisual.id,
                              )
                            }
                            className="text-xs font-medium text-slate-600 hover:text-teal-800 hover:underline"
                          >
                            Inspect Full
                          </button>
                        </div>
                      </div>
                      {showReferencedImage && (
                        <div className="mt-2.5 border-t border-slate-100 pt-2.5">
                          <img
                            src={linkedVisual.imageDataUrl}
                            alt={linkedVisual.studentCaption || linkedVisual.title}
                            className="max-h-72 w-auto rounded-md border border-slate-200 bg-slate-50 object-contain"
                          />
                        </div>
                      )}
                    </div>
                  );
                })()}

                {currentQuestion.arabicHint && (
                  <p dir="rtl" className="mt-2 text-xs text-slate-600">
                    تلميح: {currentQuestion.arabicHint}
                  </p>
                )}

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-3">
                  <button
                    type="button"
                    onClick={() =>
                      onSpeakTrack({
                        id: `q_${currentQuestion.id}`,
                        title: `${stageMeta.label} Question`,
                        subtitle: topic.title,
                        text: currentQuestion.questionText,
                        documentId: document.id,
                        pageNumber: currentQuestion.sourcePages[0],
                      })
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-teal-800"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>Listen to Question</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onOpenTutorWithContext({
                        topicId: topic.id,
                        questionId: currentQuestion.id,
                        category: currentQuestion.category,
                        questionText: currentQuestion.questionText,
                        studentAnswer: resolvedSubmissionText,
                        targetConcept: currentQuestion.questionText,
                        missingPoints: currentEval?.missingMajorPoints || [],
                        incorrectPoints: currentEval?.incorrectPoints || [],
                        sourcePages: currentQuestion.sourcePages,
                        sourceVisualId: currentQuestion.sourceVisualId,
                        sourceVisualLabel: currentQuestion.sourceVisualLabel,
                        suggestedIntent: 'why',
                      })
                    }
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 hover:text-teal-900"
                  >
                    <GraduationCap className="h-3.5 w-3.5" />
                    <span>Understand Concept in AI Tutor</span>
                  </button>
                </div>
              </div>

              {/* Active Attempt Form (MCQ Options + Optional Reasoning / Free-Text Recall) */}
              <form onSubmit={submitEvaluation} className="space-y-3">
                {hasMcqOptions && currentQuestion.mcqOptions && (
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-slate-700">
                      {isMultiSelectMcq
                        ? 'Select all correct options:'
                        : 'Select the single best option:'}
                    </div>
                    <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
                      {currentQuestion.mcqOptions.map((opt, idx) => {
                        const isSelected = selectedOptionIndices.includes(idx);
                        const isCorrectOpt =
                          Boolean(currentEval) &&
                          (currentQuestion.correctOptionIndices || []).includes(idx);
                        return (
                          <button
                            key={idx}
                            type="button"
                            disabled={Boolean(currentEval) || isEvaluating}
                            onClick={() => toggleMcqOption(idx)}
                            className={`flex w-full items-start gap-3 px-4 py-3 text-left text-sm transition-colors ${
                              currentEval && isCorrectOpt
                                ? 'bg-emerald-50/70 text-emerald-950'
                                : currentEval && isSelected && !isCorrectOpt
                                  ? 'bg-red-50/70 text-red-950'
                                  : isSelected
                                    ? 'bg-teal-50/70 text-slate-900'
                                    : 'hover:bg-slate-50 text-slate-800'
                            }`}
                          >
                            <span
                              className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center border font-mono text-xs font-semibold ${
                                isMultiSelectMcq ? 'rounded' : 'rounded-full'
                              } ${
                                isSelected
                                  ? 'border-teal-700 bg-teal-700 text-white'
                                  : 'border-slate-300 text-slate-500'
                              }`}
                            >
                              {isSelected ? '✓' : String.fromCharCode(65 + idx)}
                            </span>
                            <span className="leading-relaxed">{opt}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {hasSequenceSteps && (
                  <div className="space-y-2">
                    <div className="text-xs font-semibold text-slate-700">
                      Order the Clinical Algorithm Steps (top = first, bottom = last):
                    </div>
                    <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
                      {orderedSteps.map((stepText, idx) => (
                        <div
                          key={`${stepText}_${idx}`}
                          className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm text-slate-800"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="font-mono text-xs font-semibold text-teal-700 tabular-nums shrink-0">
                              {idx + 1}.
                            </span>
                            <span className="leading-snug">{stepText}</span>
                          </div>
                          {!currentEval && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={idx === 0 || isEvaluating}
                                onClick={() => moveStep(idx, -1)}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 disabled:opacity-35"
                                aria-label={`Move step ${idx + 1} up`}
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === orderedSteps.length - 1 || isEvaluating}
                                onClick={() => moveStep(idx, 1)}
                                className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 disabled:opacity-35"
                                aria-label={`Move step ${idx + 1} down`}
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <label className="block text-xs font-semibold text-slate-700">
                  {hasMcqOptions
                    ? 'Optional Brief Rationale (why your choice fits and why alternatives fail)'
                    : hasSequenceSteps
                      ? 'Optional Branch Criteria / Clinical Justification'
                      : 'Your Free-Text Recall Attempt (auto-saved if you pause)'}
                </label>
                <textarea
                  rows={hasMcqOptions || hasSequenceSteps ? 2 : 5}
                  value={studentAnswer}
                  onChange={(e) => setStudentAnswer(e.target.value)}
                  disabled={Boolean(currentEval) || isEvaluating}
                  placeholder={
                    hasMcqOptions || hasSequenceSteps
                      ? 'Optionally explain your clinical reasoning or branch conditions...'
                      : 'Write everything you recall from memory (bullet points or prose, English or Arabic medical terms)...'
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-4 py-3 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none disabled:bg-slate-50"
                />

                {!currentEval && (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs text-slate-500">
                      Speak or type from memory. Medically equivalent synonyms are credited.
                    </span>
                    <div className="flex items-center gap-2">
                      <VoiceRecorderButton
                        disabled={isEvaluating}
                        label="Speak Answer"
                        onTranscribed={(spoken) =>
                          setStudentAnswer((prev) =>
                            prev.trim() ? `${prev.trim()} ${spoken}` : spoken,
                          )
                        }
                        onError={setErrorMsg}
                      />
                      <button
                        type="submit"
                        disabled={!resolvedSubmissionText.trim() || isEvaluating}
                        className="inline-flex h-11 items-center gap-2 rounded-lg bg-teal-700 px-4 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                      >
                        {isEvaluating ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Send className="h-4 w-4" />
                        )}
                        <span>{isEvaluating ? 'Grading Against Rubric...' : 'Evaluate My Answer'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </form>
            </div>
          )}
        </div>

        {/* Module D: Concept-Level Rubric Evaluation Report */}
        {currentEval && currentQuestion && (
          <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
              <div>
                <p className="text-xs font-medium text-teal-700">
                  Module D · Concept-Level Rubric Evaluation
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-3">
                  <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                    {currentEval.score}%
                  </span>
                  <span
                    className={`rounded-md border px-2.5 py-1 text-xs font-semibold ${getClassificationStyle(
                      currentEval.classification,
                    )}`}
                  >
                    {currentEval.classification}
                  </span>
                  <span className="text-xs text-slate-500">
                    Dimension:{' '}
                    <span className="font-medium text-slate-700">
                      {currentEval.dimensionTested === 'clinicalApplication'
                        ? 'Clinical Application'
                        : currentEval.dimensionTested === 'understanding'
                          ? 'Understanding'
                          : 'Remembering'}
                    </span>
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const spokenSummary = [
                      `Score ${currentEval.score} percent, ${currentEval.classification}.`,
                      currentEval.missingMajorPoints.length > 0
                        ? `Missing critical points: ${currentEval.missingMajorPoints.join('; ')}.`
                        : '',
                      currentEval.misconceptionExplanation || '',
                      `Ideal answer: ${currentEval.idealAnswer}`,
                    ]
                      .filter(Boolean)
                      .join(' ');
                    onSpeakTrack({
                      id: `eval_${currentEval.id}`,
                      title: `Recall Feedback · ${currentEval.score}%`,
                      subtitle: stageMeta.label,
                      text: spokenSummary,
                      documentId: document.id,
                      pageNumber: currentEval.sourcePages[0],
                    });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Volume2 className="h-3.5 w-3.5 text-teal-700" />
                  <span>Listen</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target =
                      currentEval.incorrectPoints[0] ||
                      currentEval.missingMajorPoints[0] ||
                      currentEval.missingMinorPoints[0] ||
                      currentQuestion.questionText;
                    const suggestedIntent: ExplanationIntent =
                      currentEval.incorrectPoints.length > 0 ? 'why' : 'clinical_significance';
                    onOpenTutorWithContext({
                      topicId: topic.id,
                      questionId: currentQuestion.id,
                      category: currentQuestion.category,
                      questionText: currentQuestion.questionText,
                      studentAnswer: currentEval.studentAnswer,
                      targetConcept: target,
                      missingPoints: [
                        ...currentEval.missingMajorPoints,
                        ...currentEval.missingMinorPoints,
                      ],
                      incorrectPoints: currentEval.incorrectPoints,
                      sourcePages: currentEval.sourcePages,
                      sourceVisualId: currentQuestion.sourceVisualId,
                      sourceVisualLabel: currentQuestion.sourceVisualLabel,
                      suggestedIntent,
                    });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-teal-700 bg-teal-50/70 px-3.5 py-2 text-xs font-medium text-teal-800 hover:bg-teal-100/70 whitespace-nowrap shrink-0"
                >
                  <GraduationCap className="h-3.5 w-3.5" />
                  <span>Understand Gaps in AI Tutor</span>
                </button>
                <button
                  type="button"
                  onClick={generateOptimalNext}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <span>Optimal Next Question</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Concept-by-Concept Element Breakdown */}
            {currentEval.elementResults && currentEval.elementResults.length > 0 && (
              <div className="space-y-2 border-b border-slate-100 pb-4">
                <div className="text-xs font-semibold text-slate-900">
                  Element-by-Element Rubric Verification
                </div>
                <div className="divide-y divide-slate-100">
                  {currentEval.elementResults.map((el, idx) => {
                    const meta =
                      ELEMENT_STATUS_DISPLAY[el.status] ||
                      ELEMENT_STATUS_DISPLAY.partially_correct;
                    return (
                      <div
                        key={idx}
                        className="flex flex-col justify-between gap-2 py-2.5 text-xs sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`font-semibold ${meta.textClass}`}>
                              {meta.label}
                            </span>
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <span className="font-medium text-slate-900">{el.element}</span>
                            {el.sourcePage && (
                              <>
                                <span aria-hidden="true" className="text-slate-300">
                                  ·
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onInspectCitation(document.id, el.sourcePage!)}
                                  className="font-mono text-teal-700 hover:underline tabular-nums"
                                >
                                  p.{el.sourcePage}
                                </button>
                              </>
                            )}
                          </div>
                          {el.note && <p className="mt-0.5 text-slate-600">{el.note}</p>}
                        </div>
                        {el.status !== 'correct' && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenTutorWithContext({
                                topicId: topic.id,
                                questionId: currentQuestion.id,
                                category: currentQuestion.category,
                                questionText: currentQuestion.questionText,
                                studentAnswer: currentEval.studentAnswer,
                                targetConcept: el.element,
                                missingPoints: [el.element],
                                incorrectPoints: el.status === 'incorrect' ? [el.element] : [],
                                sourcePages: el.sourcePage
                                  ? [el.sourcePage]
                                  : currentEval.sourcePages,
                                suggestedIntent: 'why',
                              })
                            }
                            className="shrink-0 font-medium text-teal-700 hover:underline"
                          >
                            Clarify
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Diagnostic Breakdown Grid */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {/* Correct Points */}
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-900">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  <span>Correct Points Identified ({currentEval.correctPoints.length})</span>
                </div>
                <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-emerald-950">
                  {currentEval.correctPoints.length === 0 ? (
                    <li className="text-slate-500">No rubric points matched yet.</li>
                  ) : (
                    currentEval.correctPoints.map((pt, i) => <li key={i}>• {pt}</li>)
                  )}
                </ul>
              </div>

              {/* Major Omissions */}
              <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-4">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                  <AlertTriangle className="h-4 w-4 text-amber-600" />
                  <span>
                    Critical / Major Omissions ({currentEval.missingMajorPoints.length})
                  </span>
                </div>
                <ul className="mt-2.5 space-y-2 text-xs leading-relaxed text-amber-950">
                  {currentEval.missingMajorPoints.length === 0 ? (
                    <li className="text-emerald-800">No critical omissions detected.</li>
                  ) : (
                    currentEval.missingMajorPoints.map((pt, i) => (
                      <li key={i} className="flex items-start justify-between gap-2">
                        <span>• {pt}</span>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenTutorWithContext({
                              topicId: topic.id,
                              questionId: currentQuestion.id,
                              category: currentQuestion.category,
                              questionText: currentQuestion.questionText,
                              studentAnswer: currentEval.studentAnswer,
                              targetConcept: pt,
                              missingPoints: [pt],
                              incorrectPoints: currentEval.incorrectPoints,
                              sourcePages: currentEval.sourcePages,
                              suggestedIntent: 'why',
                            })
                          }
                          className="shrink-0 font-medium text-teal-800 underline-offset-2 hover:underline"
                        >
                          Why?
                        </button>
                      </li>
                    ))
                  )}
                </ul>
                {currentEval.missingMinorPoints.length > 0 && (
                  <div className="mt-3 border-t border-amber-200/70 pt-2.5">
                    <div className="text-[11px] font-semibold text-amber-800">
                      Minor Details Missed:
                    </div>
                    <ul className="mt-1 space-y-1.5 text-xs text-amber-900">
                      {currentEval.missingMinorPoints.map((pt, i) => (
                        <li key={i} className="flex items-start justify-between gap-2">
                          <span>• {pt}</span>
                          <button
                            type="button"
                            onClick={() =>
                              onOpenTutorWithContext({
                                topicId: topic.id,
                                questionId: currentQuestion.id,
                                category: currentQuestion.category,
                                questionText: currentQuestion.questionText,
                                studentAnswer: currentEval.studentAnswer,
                                targetConcept: pt,
                                missingPoints: [pt],
                                incorrectPoints: [],
                                sourcePages: currentEval.sourcePages,
                                suggestedIntent: 'clinical_significance',
                              })
                            }
                            className="shrink-0 font-medium text-teal-800 underline-offset-2 hover:underline"
                          >
                            Significance?
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>

            {/* Incorrect Points & Misconception Analysis */}
            {(currentEval.incorrectPoints.length > 0 || currentEval.misconceptionExplanation) && (
              <div className="rounded-lg border border-red-200 bg-red-50/50 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-red-900">
                    <XCircle className="h-4 w-4 text-red-600" />
                    <span>Incorrect Statements &amp; Misconception Correction</span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onOpenTutorWithContext({
                        topicId: topic.id,
                        questionId: currentQuestion.id,
                        category: currentQuestion.category,
                        questionText: currentQuestion.questionText,
                        studentAnswer: currentEval.studentAnswer,
                        targetConcept:
                          currentEval.incorrectPoints[0] || currentEval.misconceptionExplanation,
                        missingPoints: currentEval.missingMajorPoints,
                        incorrectPoints: currentEval.incorrectPoints,
                        sourcePages: currentEval.sourcePages,
                        suggestedIntent: 'how',
                      })
                    }
                    className="inline-flex items-center gap-1 text-xs font-medium text-red-900 underline-offset-2 hover:underline shrink-0"
                  >
                    <GraduationCap className="h-3.5 w-3.5" />
                    <span>Clarify in AI Tutor</span>
                  </button>
                </div>
                {currentEval.incorrectPoints.length > 0 && (
                  <ul className="mt-2 space-y-1.5 text-xs text-red-950">
                    {currentEval.incorrectPoints.map((pt, i) => (
                      <li key={i} className="flex items-start justify-between gap-2">
                        <span>• {pt}</span>
                        <button
                          type="button"
                          onClick={() =>
                            onOpenTutorWithContext({
                              topicId: topic.id,
                              questionId: currentQuestion.id,
                              category: currentQuestion.category,
                              questionText: currentQuestion.questionText,
                              studentAnswer: currentEval.studentAnswer,
                              targetConcept: pt,
                              missingPoints: [],
                              incorrectPoints: [pt],
                              sourcePages: currentEval.sourcePages,
                              suggestedIntent: 'why',
                            })
                          }
                          className="shrink-0 font-medium text-red-900 underline-offset-2 hover:underline"
                        >
                          Fix Concept
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                {currentEval.misconceptionExplanation && (
                  <p
                    dir={language === 'ar_en' ? 'rtl' : 'ltr'}
                    className="mt-2 text-xs leading-relaxed text-slate-800"
                  >
                    {currentEval.misconceptionExplanation}
                  </p>
                )}
              </div>
            )}

            {/* Ideal Source-Grounded Answer */}
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-900">
                    Ideal Source-Grounded Answer
                  </span>
                  {currentQuestion.sourceSection && (
                    <>
                      <span className="text-xs text-slate-400" aria-hidden="true">
                        ·
                      </span>
                      <span className="text-xs text-slate-600">
                        Section: {currentQuestion.sourceSection}
                      </span>
                    </>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {currentEval.sourcePages.map((pg) => (
                    <button
                      key={pg}
                      type="button"
                      onClick={() => onInspectCitation(document.id, pg)}
                      className="inline-flex items-center gap-1 font-mono text-xs font-medium text-teal-700 hover:underline tabular-nums"
                    >
                      <BookOpen className="h-3 w-3" />
                      <span>Verify p.{pg}</span>
                    </button>
                  ))}
                </div>
              </div>
              <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                {currentEval.idealAnswer}
              </p>
            </div>

            {/* Convert Errors to FSRS Flashcards */}
            {currentEval.suggestedFlashcards.length > 0 && (
              <div className="border-t border-slate-100 pt-4">
                <div className="text-xs font-semibold text-slate-900">
                  Convert Missed Concepts into FSRS Flashcards
                </div>
                <div className="mt-2.5 grid grid-cols-1 gap-3 md:grid-cols-2">
                  {currentEval.suggestedFlashcards.map((fc, idx) => {
                    const key = `${currentEval.id}_${idx}`;
                    const isSaved = savedCardKeys[key];
                    return (
                      <div
                        key={key}
                        className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-3.5"
                      >
                        <div>
                          <div className="flex items-center justify-between text-[11px] text-slate-500">
                            <span>{fc.category}</span>
                            <span className="font-mono tabular-nums">p.{fc.pageRef}</span>
                          </div>
                          <p className="mt-1 text-xs font-semibold text-slate-900">{fc.front}</p>
                          <p className="mt-1 text-xs text-slate-600">{fc.back}</p>
                        </div>
                        <button
                          type="button"
                          disabled={isSaved}
                          onClick={() => {
                            onAddFlashcard(fc, topic);
                            setSavedCardKeys((prev) => ({ ...prev, [key]: true }));
                          }}
                          className={`mt-3 inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                            isSaved
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'border border-teal-700 text-teal-800 hover:bg-teal-50'
                          }`}
                        >
                          {isSaved ? (
                            <>
                              <Check className="h-3.5 w-3.5" />
                              <span>Added to FSRS Queue</span>
                            </>
                          ) : (
                            <>
                              <BookmarkPlus className="h-3.5 w-3.5" />
                              <span>Add Error Card to FSRS</span>
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Final Assessment Coverage & Adaptive Stopping Report */}
        {(showCoverageReport || currentEval) && blueprint && (
          <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <p className="text-xs font-medium text-teal-700">
                  Final Assessment Coverage Report · Minimum-Question Engine
                </p>
                <h3 className="mt-0.5 text-base font-semibold text-slate-900">
                  {topic.title} — Concept Mastery Status
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-slate-600 tabular-nums">
                <span>Questions: {coverageSummary.totalQuestionsAsked}</span>
                <span aria-hidden="true">·</span>
                <span>Enum: {coverageSummary.phaseCoverage.enumerationCoveragePct}%</span>
                <span aria-hidden="true">·</span>
                <span>Details: {coverageSummary.phaseCoverage.detailCoveragePct}%</span>
                <span aria-hidden="true">·</span>
                <span>Reasoning: {coverageSummary.phaseCoverage.reasoningCoveragePct}%</span>
                <span aria-hidden="true">·</span>
                <span>Critical: {coverageSummary.criticalCoveragePct}%</span>
                <span aria-hidden="true">·</span>
                <span>
                  Clinical App:{' '}
                  {coverageSummary.clinicalApplicationScore !== null
                    ? `${coverageSummary.clinicalApplicationScore}%`
                    : '—'}
                </span>
              </div>
            </div>

            <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
              <div className="space-y-1 text-xs">
                <div className="font-semibold text-slate-900">
                  Stopping Criteria:{' '}
                  <span
                    className={
                      coverageSummary.readyToStop ? 'text-emerald-700' : 'text-amber-700'
                    }
                  >
                    {coverageSummary.readyToStop ? 'Ready to Advance' : 'Continue Assessment'}
                  </span>
                </div>
                <p className="text-slate-600">{coverageSummary.stoppingReason}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  const rec = coverageSummary.recommendedNext;
                  if (rec.targetTab === 'recall') {
                    generateOptimalNext();
                  } else {
                    onNavigateTab(rec.targetTab, rec.openFsrs);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap shrink-0"
              >
                <span>{coverageSummary.recommendedNext.action}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-5 md:grid-cols-3 text-xs">
              <div>
                <div className="font-semibold text-emerald-800">
                  Strong Concepts ({coverageSummary.strongConcepts.length})
                </div>
                <ul className="mt-2 divide-y divide-slate-100">
                  {coverageSummary.strongConcepts.length === 0 ? (
                    <li className="py-1.5 text-slate-400">None verified yet.</li>
                  ) : (
                    coverageSummary.strongConcepts.slice(0, 6).map((c) => (
                      <li key={c.id} className="flex items-center justify-between gap-2 py-1.5">
                        <span className="truncate text-slate-700">{c.title}</span>
                        <button
                          type="button"
                          onClick={() => onInspectCitation(document.id, c.sourcePage)}
                          className="shrink-0 font-mono text-teal-700 hover:underline tabular-nums"
                        >
                          p.{c.sourcePage}
                        </button>
                      </li>
                    ))
                  )}
                </ul>
              </div>

              <div>
                <div className="font-semibold text-amber-800">
                  Weak / Missed Concepts ({coverageSummary.weakConcepts.length})
                </div>
                <ul className="mt-2 divide-y divide-slate-100">
                  {coverageSummary.weakConcepts.length === 0 ? (
                    <li className="py-1.5 text-slate-400">No weak concepts logged.</li>
                  ) : (
                    coverageSummary.weakConcepts.slice(0, 6).map((c) => (
                      <li key={c.id} className="flex items-center justify-between gap-2 py-1.5">
                        <span className="truncate text-slate-700">
                          {c.isCritical ? '[Critical] ' : ''}
                          {c.title}
                        </span>
                        <button
                          type="button"
                          onClick={() => onInspectCitation(document.id, c.sourcePage)}
                          className="shrink-0 font-mono text-teal-700 hover:underline tabular-nums"
                        >
                          p.{c.sourcePage}
                        </button>
                      </li>
                    ))
                  )}
                </ul>
              </div>

              <div>
                <div className="font-semibold text-slate-800">
                  Remaining Untested ({coverageSummary.untestedConcepts.length})
                </div>
                <ul className="mt-2 divide-y divide-slate-100">
                  {coverageSummary.untestedConcepts.length === 0 ? (
                    <li className="py-1.5 text-emerald-700">All blueprint concepts tested.</li>
                  ) : (
                    coverageSummary.untestedConcepts.slice(0, 6).map((c) => (
                      <li key={c.id} className="flex items-center justify-between gap-2 py-1.5">
                        <span className="truncate text-slate-600">
                          {c.isCritical ? '[Critical] ' : ''}
                          {c.title}
                        </span>
                        <button
                          type="button"
                          onClick={() => onInspectCitation(document.id, c.sourcePage)}
                          className="shrink-0 font-mono text-teal-700 hover:underline tabular-nums"
                        >
                          p.{c.sourcePage}
                        </button>
                      </li>
                    ))
                  )}
                </ul>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
