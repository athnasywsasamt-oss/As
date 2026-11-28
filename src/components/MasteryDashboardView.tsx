import React, { useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  BookmarkPlus,
  BookOpen,
  Brain,
  CheckCircle2,
  GraduationCap,
  Target,
  TrendingUp,
} from 'lucide-react';
import {
  AdaptiveRecommendation,
  AnswerEvaluation,
  AssessmentBlueprint,
  ErrorSourceModule,
  Flashcard,
  MedicalDocument,
  RecallContextPayload,
  SMRQuestion,
  TopicMastery,
  UnifiedErrorRecord,
  WorkspaceTab,
} from '../types';
import { computeAssessmentCoverageSummary } from '../utils/assessmentEngine';

interface MasteryDashboardViewProps {
  masteryList: TopicMastery[];
  evaluations: AnswerEvaluation[];
  questions: SMRQuestion[];
  flashcards: Flashcard[];
  blueprints: Record<string, AssessmentBlueprint>;
  errorHistory: UnifiedErrorRecord[];
  documents: MedicalDocument[];
  onConvertErrorToFlashcard: (errRecord: UnifiedErrorRecord) => void;
  onResolveError: (errorId: string) => void;
  onInspectCitation: (documentId: string, page: number, visualElementId?: string) => void;
  onOpenTutorWithContext: (ctx: RecallContextPayload) => void;
  onLaunchRecommendation: (
    tab: WorkspaceTab,
    category?: AdaptiveRecommendation['suggestedCategory'],
    openFsrs?: boolean,
  ) => void;
}

interface RecommendationResult extends AdaptiveRecommendation {
  openFsrs?: boolean;
}

const MODULE_LABELS: Record<ErrorSourceModule, string> = {
  tutor_check: 'AI Tutor Check',
  structured_recall: 'Structured Recall',
  challenge: 'Challenge Yourself',
  student_mode: 'Teach AI',
  fsrs_review: 'FSRS Lapse',
};

function buildDeterministicRecommendation(
  mastery: TopicMastery | undefined,
  dueCount: number,
  unresolvedErrors: UnifiedErrorRecord[],
): RecommendationResult {
  const criticalErr = unresolvedErrors.find((e) => e.severity === 'critical');
  if (criticalErr) {
    return {
      priorityAction: `Resolve Critical Gap: ${criticalErr.conceptLabel}`,
      rationale: `Detected ${criticalErr.occurrences} time${criticalErr.occurrences === 1 ? '' : 's'} (${criticalErr.errorClassification}). Clarify in AI Tutor or drill Recall before moving on.`,
      targetTab: 'tutor',
      weakestDimension: criticalErr.errorClassification,
      drillFocus: `Source p.${criticalErr.sourcePage}`,
    };
  }

  if (!mastery) {
    return {
      priorityAction: 'Complete your first Structured Recall attempt',
      rationale: 'No mastery telemetry recorded yet. Start with Risk Factors enumeration.',
      targetTab: 'recall',
      suggestedCategory: 'risk_factors',
      weakestDimension: 'Baseline Assessment',
      drillFocus: 'Enumeration recall',
    };
  }

  const dimensions = [
    {
      key: 'remembering',
      label: 'Remembering (Enumerations)',
      val: mastery.remembering,
      tab: 'recall' as WorkspaceTab,
      cat: 'risk_factors' as const,
      action: 'Drill Structured Enumerations',
      focus: 'Complete core lists without major omissions',
    },
    {
      key: 'understanding',
      label: 'Understanding (Mechanisms)',
      val: mastery.understanding,
      tab: 'tutor' as WorkspaceTab,
      cat: undefined,
      action: 'Review Pathophysiology in AI Tutor',
      focus: 'Clarify why clinical findings occur',
    },
    {
      key: 'clinicalApplication',
      label: 'Clinical Application (Next-Best-Step)',
      val: mastery.clinicalApplication,
      tab: 'recall' as WorkspaceTab,
      cat: 'detailed_reasoning' as const,
      action: 'Practice Clinical Vignettes & Next-Best-Step',
      focus: 'Apply contraindications and acute sequencing',
    },
    {
      key: 'longTermRetention',
      label: 'Long-Term Retention (FSRS)',
      val: mastery.longTermRetention,
      tab: 'mastery' as WorkspaceTab,
      cat: undefined,
      openFsrs: true,
      action: 'Clear Today’s FSRS Revision Queue',
      focus: `Review ${dueCount} due spaced-repetition cards`,
    },
  ];

  if (dueCount >= 4 && mastery.longTermRetention < 65) {
    return {
      priorityAction: `Clear ${dueCount} Due FSRS Flashcards for ${mastery.topicTitle}`,
      rationale: `Retention stability (${mastery.longTermRetention}%) is dropping while ${dueCount} cards are due today.`,
      targetTab: 'mastery',
      openFsrs: true,
      weakestDimension: 'Long-Term Retention',
      drillFocus: 'Spaced recall reinforcement',
    };
  }

  dimensions.sort((a, b) => a.val - b.val);
  const weakest = dimensions[0];
  const strongest = dimensions[dimensions.length - 1];

  return {
    priorityAction: `${weakest.action} — ${mastery.topicTitle}`,
    rationale: `${strongest.label} is ${strongest.val}%, whereas ${weakest.label} is your lowest dimension at ${weakest.val}%.`,
    targetTab: weakest.tab,
    suggestedCategory: weakest.cat,
    openFsrs: 'openFsrs' in weakest ? Boolean(weakest.openFsrs) : false,
    weakestDimension: weakest.label,
    drillFocus: weakest.focus,
  };
}

export const MasteryDashboardView: React.FC<MasteryDashboardViewProps> = ({
  masteryList,
  evaluations,
  questions,
  flashcards,
  blueprints,
  errorHistory,
  documents,
  onConvertErrorToFlashcard,
  onResolveError,
  onInspectCitation,
  onOpenTutorWithContext,
  onLaunchRecommendation,
}) => {
  const [errorFilter, setErrorFilter] = useState<'active' | 'all' | 'resolved'>('active');

  const now = Date.now();
  const dueCount = flashcards.filter((c) => c.nextReview <= now).length;
  const unresolvedErrors = errorHistory.filter((e) => !e.resolved);
  const primaryMastery = masteryList[0];
  const recommendation = buildDeterministicRecommendation(
    primaryMastery,
    dueCount,
    unresolvedErrors,
  );

  const avgScore =
    evaluations.length > 0
      ? Math.round(evaluations.reduce((acc, ev) => acc + ev.score, 0) / evaluations.length)
      : null;

  const filteredErrors = errorHistory.filter((er) => {
    if (errorFilter === 'active') return !er.resolved;
    if (errorFilter === 'resolved') return er.resolved;
    return true;
  });

  return (
    <div className="space-y-8">
      {/* Deterministic Proactive Learning Engine */}
      <section className="rounded-xl border border-teal-200 bg-white p-6">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="max-w-2xl">
            <div className="flex items-center gap-2 text-xs font-medium text-teal-700">
              <Target className="h-4 w-4" />
              <span>Module G · Adaptive Learning Engine Recommendation</span>
            </div>
            <h1 className="mt-1.5 text-xl font-semibold text-slate-900">
              {recommendation.priorityAction}
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              {recommendation.rationale}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-500">
              <span>
                Focus Dimension:{' '}
                <strong className="font-semibold text-slate-800">
                  {recommendation.weakestDimension}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>Target: {recommendation.drillFocus}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              onLaunchRecommendation(
                recommendation.targetTab,
                recommendation.suggestedCategory,
                recommendation.openFsrs,
              )
            }
            className="inline-flex items-center gap-2 self-start rounded-lg bg-teal-700 px-5 py-3 text-sm font-medium text-white transition-colors hover:bg-teal-800 lg:self-center whitespace-nowrap shrink-0"
          >
            <span>Start Recommended Activity</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>

      {/* Top KPI Row */}
      <section className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs text-slate-500">Evaluated Attempts</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {evaluations.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">Rubric-graded responses</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs text-slate-500">Mean Rubric Accuracy</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {avgScore !== null ? `${avgScore}%` : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-500">Partial-credit weighted</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs text-slate-500">Active Error Gaps</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {unresolvedErrors.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {dueCount} FSRS cards due today
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="text-xs text-slate-500">Tracked Topics</div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {masteryList.length}
          </div>
          <div className="mt-1 text-xs text-slate-500">Coverage + 4D mastery</div>
        </div>
      </section>

      {/* 4-Dimension Topic Mastery & Coverage Awareness */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Brain className="h-4 w-4 text-teal-700" />
            <h2 className="text-lg font-semibold text-slate-900">
              4-Dimension Topic Mastery &amp; Source Coverage
            </h2>
          </div>
          <span className="text-xs text-slate-500">
            Mastery distinguishes tested performance from untested blueprint concepts
          </span>
        </div>

        <div className="grid grid-cols-1 gap-5">
          {masteryList.map((m) => {
            const bp = blueprints[m.topicId];
            const topicQs = questions.filter((q) => q.topicId === m.topicId);
            const topicQIds = new Set(topicQs.map((q) => q.id));
            const topicEvs = evaluations.filter((ev) => topicQIds.has(ev.questionId));
            const topicDue = flashcards.filter(
              (f) => f.topicId === m.topicId && f.nextReview <= now,
            ).length;
            const coverage = bp
              ? computeAssessmentCoverageSummary(bp, topicQs, topicEvs, m, topicDue)
              : null;

            // Coverage-aware cap: never show 100% overall mastery while critical/important concepts remain untested
            const rawAvg = Math.round(
              (m.remembering + m.understanding + m.clinicalApplication + m.longTermRetention) / 4,
            );
            const effectiveMastery =
              coverage && coverage.untestedConcepts.length > 0
                ? Math.min(94, Math.round(rawAvg * 0.65 + coverage.overallCoveragePct * 0.35))
                : rawAvg;

            const dims = [
              { label: '1. Remembering (Enumerations)', val: m.remembering },
              { label: '2. Understanding (Mechanisms)', val: m.understanding },
              { label: '3. Clinical Application (Vignettes)', val: m.clinicalApplication },
              { label: '4. Long-Term Retention (FSRS)', val: m.longTermRetention },
            ];

            return (
              <div key={m.topicId} className="rounded-xl border border-slate-200 bg-white p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3.5">
                  <div>
                    <h3 className="text-base font-semibold text-slate-900">{m.topicTitle}</h3>
                    {coverage && (
                      <div className="mt-1 flex flex-wrap items-center gap-2 font-mono text-xs text-slate-500 tabular-nums">
                        <span>Core Coverage: {coverage.coreCoveragePct}%</span>
                        <span aria-hidden="true">·</span>
                        <span>Critical Verified: {coverage.criticalCoveragePct}%</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          Untested Concepts: {coverage.untestedConcepts.length}/{coverage.totalConcepts}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-3 font-mono text-xs text-slate-600 tabular-nums">
                    <span>Effective Mastery: {effectiveMastery}%</span>
                    <span aria-hidden="true">·</span>
                    <span>{m.attemptsCount} attempts</span>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {dims.map((d) => {
                    const barColor =
                      d.val >= 75
                        ? 'bg-emerald-600'
                        : d.val >= 50
                          ? 'bg-amber-500'
                          : 'bg-red-500';
                    const statusLabel =
                      d.val >= 75 ? 'Strong' : d.val >= 50 ? 'Developing' : 'Needs Focus';
                    return (
                      <div key={d.label} className="space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-slate-700">{d.label}</span>
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            {d.val}%
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={`h-full rounded-full transition-all ${barColor}`}
                            style={{ width: `${d.val}%` }}
                          />
                        </div>
                        <div className="text-[11px] text-slate-500">{statusLabel}</div>
                      </div>
                    );
                  })}
                </div>

                {/* Repeated Errors, Conceptual vs Factual Gaps & Confused Conditions */}
                {(m.repeatedErrors.length > 0 ||
                  (m.conceptualErrors?.length || 0) > 0 ||
                  m.confusedConditions.length > 0) && (
                  <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 md:grid-cols-2">
                    <div className="space-y-3">
                      {(m.conceptualErrors?.length || 0) > 0 && (
                        <div>
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-red-900">
                            <Brain className="h-3.5 w-3.5 text-red-600" />
                            <span>Conceptual Reasoning Gaps</span>
                          </div>
                          <ul className="mt-1 space-y-1 text-xs text-slate-600">
                            {m.conceptualErrors!.slice(0, 3).map((err, i) => (
                              <li key={i}>• {err}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {m.repeatedErrors.length > 0 && (
                        <div>
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                            <AlertCircle className="h-3.5 w-3.5 text-amber-600" />
                            <span>Factual Recall Omissions &amp; Recurring Errors</span>
                          </div>
                          <ul className="mt-1 space-y-1 text-xs text-slate-600">
                            {m.repeatedErrors.slice(0, 3).map((err, i) => (
                              <li key={i}>• {err}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                    {m.confusedConditions.length > 0 && (
                      <div>
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                          <Activity className="h-3.5 w-3.5 text-teal-700" />
                          <span>Similar Conditions to Distinguish</span>
                        </div>
                        <ul className="mt-1.5 space-y-1 text-xs text-slate-600">
                          {m.confusedConditions.slice(0, 4).map((c, i) => (
                            <li key={i}>• {c}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Unified Cross-Module Error History */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col justify-between gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-amber-600" />
              <h2 className="text-base font-semibold text-slate-900">
                Unified Error History &amp; Knowledge Gap Log
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Canonical deduplicated errors aggregated across AI Tutor, Structured Recall,
              Challenge Yourself, Teach AI, and FSRS lapses.
            </p>
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(
              [
                { id: 'active', label: `Active (${unresolvedErrors.length})` },
                { id: 'all', label: `All (${errorHistory.length})` },
                {
                  id: 'resolved',
                  label: `Resolved (${errorHistory.length - unresolvedErrors.length})`,
                },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setErrorFilter(tab.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  errorFilter === tab.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-slate-100">
          {filteredErrors.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              {errorFilter === 'active'
                ? 'No unresolved knowledge gaps recorded yet.'
                : 'No errors match this filter.'}
            </div>
          ) : (
            filteredErrors.map((err) => {
              const docTitle =
                documents.find((d) => d.id === err.documentId)?.title || 'Uploaded Source';
              const latestAttempt = err.attempts[0];
              const distinctModules = Array.from(
                new Set(err.attempts.map((a) => MODULE_LABELS[a.sourceModule])),
              );
              const linkedCardExists = Boolean(
                err.convertedFlashcardId &&
                  flashcards.some((f) => f.id === err.convertedFlashcardId),
              );

              return (
                <div key={err.id} className="py-4 first:pt-4 last:pb-0">
                  <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-start">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span
                          className={`font-semibold ${
                            err.severity === 'critical'
                              ? 'text-red-700'
                              : err.severity === 'high'
                                ? 'text-amber-700'
                                : 'text-slate-700'
                          }`}
                        >
                          {err.severity === 'critical'
                            ? 'Critical'
                            : err.severity === 'high'
                              ? 'High Priority'
                              : 'Moderate'}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="font-medium text-slate-700">
                          {err.errorClassification}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="font-mono text-slate-500 tabular-nums">
                          {err.occurrences} occurrence{err.occurrences === 1 ? '' : 's'}
                        </span>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="text-slate-500">{distinctModules.join(', ')}</span>
                      </div>

                      <h3 className="text-sm font-semibold text-slate-900">{err.conceptLabel}</h3>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span>{docTitle}</span>
                        {err.sourceSection && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{err.sourceSection}</span>
                          </>
                        )}
                        {err.sourceVisualLabel && (
                          <>
                            <span aria-hidden="true">·</span>
                            <button
                              type="button"
                              onClick={() =>
                                onInspectCitation(
                                  err.documentId,
                                  err.sourcePage,
                                  err.sourceVisualId,
                                )
                              }
                              className="font-medium text-teal-800 hover:underline"
                            >
                              {err.sourceVisualLabel}
                            </button>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <button
                          type="button"
                          onClick={() =>
                            onInspectCitation(err.documentId, err.sourcePage, err.sourceVisualId)
                          }
                          className="inline-flex items-center gap-1 font-mono font-medium text-teal-700 hover:underline tabular-nums"
                        >
                          <BookOpen className="h-3 w-3" />
                          <span>Verify p.{err.sourcePage}</span>
                        </button>
                      </div>

                      {latestAttempt && (
                        <div className="mt-2 space-y-1 border-t border-slate-100 pt-2 text-xs text-slate-600">
                          <div>
                            <span className="font-medium text-slate-700">Last Question:</span>{' '}
                            {latestAttempt.originalQuestion}
                          </div>
                          <div>
                            <span className="font-medium text-slate-700">Expected Answer:</span>{' '}
                            {err.expectedAnswer}
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenTutorWithContext({
                            topicId: err.topicId,
                            questionId: latestAttempt?.id || err.id,
                            category: 'detailed_reasoning',
                            questionText: latestAttempt?.originalQuestion || err.conceptLabel,
                            studentAnswer: latestAttempt?.studentAnswer || '',
                            targetConcept: err.conceptLabel,
                            missingPoints: [err.expectedAnswer],
                            incorrectPoints: latestAttempt?.missingOrIncorrectElements || [],
                            sourcePages: [err.sourcePage],
                            sourceVisualId: err.sourceVisualId,
                            sourceVisualLabel: err.sourceVisualLabel,
                            suggestedIntent: 'why',
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-teal-600 hover:text-teal-800 whitespace-nowrap"
                      >
                        <GraduationCap className="h-3.5 w-3.5" />
                        <span>Clarify in Tutor</span>
                      </button>

                      <button
                        type="button"
                        disabled={linkedCardExists}
                        onClick={() => onConvertErrorToFlashcard(err)}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap ${
                          linkedCardExists
                            ? 'border border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border border-teal-700 text-teal-800 hover:bg-teal-50'
                        }`}
                      >
                        {linkedCardExists ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>In FSRS Deck</span>
                          </>
                        ) : (
                          <>
                            <BookmarkPlus className="h-3.5 w-3.5" />
                            <span>Convert to FSRS</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onResolveError(err.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 whitespace-nowrap"
                      >
                        {err.resolved ? 'Reopen' : 'Mark Resolved'}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Recent Evaluation History */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-teal-700" />
          <h2 className="text-base font-semibold text-slate-900">Recent Recall Evaluations</h2>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 pr-4 font-medium">Question</th>
                <th className="px-3 py-2.5 font-medium">Mode</th>
                <th className="px-3 py-2.5 font-medium">Dimension</th>
                <th className="px-3 py-2.5 font-medium">Classification</th>
                <th className="py-2.5 pl-3 text-right font-medium">Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {evaluations.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    Complete a Structured Recall question in the Recall &amp; Eval tab to see your
                    graded history.
                  </td>
                </tr>
              ) : (
                evaluations
                  .slice()
                  .reverse()
                  .map((ev) => {
                    const q = questions.find((item) => item.id === ev.questionId);
                    return (
                      <tr key={ev.id} className="hover:bg-slate-50/70">
                        <td className="max-w-md py-3 pr-4 font-medium text-slate-900">
                          {q?.questionText || 'Structured Recall Question'}
                        </td>
                        <td className="px-3 py-3 text-slate-600 whitespace-nowrap">
                          {ev.mode === 'challenge' || q?.mode === 'challenge'
                            ? 'Challenge Yourself'
                            : 'Structured Recall'}
                        </td>
                        <td className="px-3 py-3 text-slate-600 whitespace-nowrap">
                          {ev.dimensionTested === 'clinicalApplication'
                            ? 'Clinical Application'
                            : ev.dimensionTested === 'understanding'
                              ? 'Understanding'
                              : 'Remembering'}
                        </td>
                        <td className="px-3 py-3 text-slate-700 whitespace-nowrap">
                          {ev.classification}
                        </td>
                        <td className="py-3 pl-3 text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                          {ev.score}%
                        </td>
                      </tr>
                    );
                  })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
