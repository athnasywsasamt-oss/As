import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  BookmarkPlus,
  Brain,
  Check,
  CheckCircle2,
  ClipboardCheck,
  History,
  Info,
  Lightbulb,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  Volume2,
  XCircle,
} from 'lucide-react';
import {
  AudioTrackItem,
  MedicalDocument,
  RecallContextPayload,
  SMRCategory,
  SocraticStrategy,
  StudentModeMessage,
  SuggestedFlashcard,
  TeachingEvaluation,
  TopicOutline,
  TutorLanguage,
  WorkspaceTab,
} from '../types';
import { VoiceRecorderButton } from './VoiceRecorderButton';
import { studentModeApi } from '../services/api';

interface TeachAIViewProps {
  document: MedicalDocument;
  topic: TopicOutline;
  messages: StudentModeMessage[];
  savedReports: TeachingEvaluation[];
  onAppendMessages: (msgs: StudentModeMessage[]) => void;
  onResetSession: () => void;
  onRecordTeachingEvaluation: (evaluation: TeachingEvaluation, topic: TopicOutline) => void;
  onInspectCitation: (documentId: string, page: number, highlightText?: string) => void;
  onSaveFlashcard: (card: SuggestedFlashcard, origin: 'error' | 'ai') => void;
  onOpenTutorWithContext: (ctx: RecallContextPayload) => void;
  onLaunchTargetedRecall: (category: SMRCategory) => void;
  onNavigateTab: (tab: WorkspaceTab) => void;
  onSpeakTrack: (track: AudioTrackItem) => void;
}

const STRATEGY_LABELS: Record<SocraticStrategy, string> = {
  open_ended: 'Open-Ended Probe',
  probe_skipped: 'Untouched Concept Probe',
  progressive_hint: 'Progressive Hint',
  deepen_complexity: 'Deepening Complexity',
};

export const TeachAIView: React.FC<TeachAIViewProps> = ({
  document,
  topic,
  messages,
  savedReports,
  onAppendMessages,
  onResetSession,
  onRecordTeachingEvaluation,
  onInspectCitation,
  onSaveFlashcard,
  onOpenTutorWithContext,
  onLaunchTargetedRecall,
  onNavigateTab,
  onSpeakTrack,
}) => {
  const scopedPages = useMemo(() => {
    const filtered = document.pages.filter(
      (p) => p.pageNumber >= topic.pageStart && p.pageNumber <= topic.pageEnd,
    );
    return filtered.length > 0 ? filtered : document.pages;
  }, [document.pages, topic.pageEnd, topic.pageStart]);

  const [selectedScope, setSelectedScope] = useState<'topic' | number>('topic');
  const [language, setLanguage] = useState<TutorLanguage>('en');
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [autoSendVoice, setAutoSendVoice] = useState(false);
  const [input, setInput] = useState('');
  const [isResponding, setIsResponding] = useState(false);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [savedCards, setSavedCards] = useState<Record<string, boolean>>({});
  const [revealedHints, setRevealedHints] = useState<Record<string, boolean>>({});
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [showTranscriptSnapshot, setShowTranscriptSnapshot] = useState(false);

  const activePages = useMemo(() => {
    if (selectedScope === 'topic') return scopedPages;
    const match = scopedPages.filter((p) => p.pageNumber === selectedScope);
    return match.length > 0 ? match : scopedPages;
  }, [scopedPages, selectedScope]);

  const activeVisuals = useMemo(() => {
    const activePageNums = new Set(activePages.map((p) => p.pageNumber));
    return (document.visualElements || []).filter((v) => activePageNums.has(v.pageNumber));
  }, [activePages, document.visualElements]);

  const scopeLabel =
    selectedScope === 'topic'
      ? `Full Topic (pp. ${topic.pageStart}–${topic.pageEnd})`
      : `Page ${selectedScope}`;

  const topicReports = useMemo(
    () =>
      savedReports
        .filter((r) => r.topicId === topic.id)
        .slice()
        .sort((a, b) => b.evaluatedAt - a.evaluatedAt),
    [savedReports, topic.id],
  );

  const displayedReport = useMemo(() => {
    if (selectedReportId) {
      return topicReports.find((r) => r.id === selectedReportId) || topicReports[0] || null;
    }
    return topicReports[0] || null;
  }, [selectedReportId, topicReports]);

  const studentTurns = messages.filter((m) => m.role === 'student');
  const lastAiQuestion = [...messages].reverse().find((m) => m.role === 'ai_student');

  const submitTeachingTurn = async (textOverride?: string) => {
    const text = (textOverride ?? input).trim();
    if (!text || isResponding || isEvaluating) return;

    setErrorMsg('');
    const studentMsg: StudentModeMessage = {
      id: `sm_${Date.now()}_u`,
      role: 'student',
      content: text,
      timestamp: Date.now(),
    };
    onAppendMessages([studentMsg]);
    if (!textOverride) setInput('');
    setIsResponding(true);

    try {
      const data = await studentModeApi.respond({
        topicTitle: topic.title,
        scopeLabel,
        pages: activePages,
        visualElements: activeVisuals,
        studentInput: text,
        history: messages.slice(-10).map((m) => ({
          role: m.role,
          content: m.content,
          targetGap: m.targetGap,
        })),
        language,
      });

      const combinedSpeech = `${data.acknowledgement} ${data.socraticQuestion}`.trim();
      const aiMsg: StudentModeMessage = {
        id: `sm_${Date.now()}_a`,
        role: 'ai_student',
        content: combinedSpeech,
        questionCategory: data.questionCategory || 'Why',
        questionStrategy: data.questionStrategy || 'open_ended',
        progressiveHint: data.progressiveHint || '',
        exploredUntouchedConcept: Boolean(data.exploredUntouchedConcept),
        targetGap: data.targetGap || '',
        conceptsCovered: data.conceptsCovered || [],
        difficultyLevel: data.difficultyLevel || 'intermediate',
        sourcePages:
          data.sourcePages?.length > 0 ? data.sourcePages : [activePages[0].pageNumber],
        timestamp: Date.now(),
      };

      onAppendMessages([aiMsg]);

      if (autoSpeak) {
        onSpeakTrack({
          id: `tts_${aiMsg.id}`,
          title: `AI Student · ${aiMsg.questionCategory}`,
          subtitle: topic.title,
          text: combinedSpeech,
          documentId: document.id,
          pageNumber: aiMsg.sourcePages?.[0],
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to process teaching turn.');
    } finally {
      setIsResponding(false);
    }
  };

  const handleEvaluateTeaching = async () => {
    if (studentTurns.length === 0 || isEvaluating) return;
    setErrorMsg('');
    setIsEvaluating(true);

    try {
      const data = await studentModeApi.evaluate({
        topicTitle: topic.title,
        scopeLabel,
        pages: activePages,
        visualElements: activeVisuals,
        messages: messages.map((m) => ({ role: m.role, content: m.content })),
        language,
      });

      const evaluation: TeachingEvaluation = {
        id: `te_${Date.now()}`,
        topicId: topic.id,
        scopeLabel,
        coverage: Math.min(100, Math.max(0, Math.round(data.coverage || 0))),
        accuracy: Math.min(100, Math.max(0, Math.round(data.accuracy || 0))),
        conceptualUnderstanding: Math.min(
          100,
          Math.max(0, Math.round(data.conceptualUnderstanding || 0)),
        ),
        clinicalReasoning: Math.min(100, Math.max(0, Math.round(data.clinicalReasoning || 0))),
        conceptConnection: Math.min(100, Math.max(0, Math.round(data.conceptConnection || 0))),
        depthOfExplanation: data.depthOfExplanation || 'Surface Summary',
        detailedFindings: data.detailedFindings || [],
        missingKnowledge: data.missingKnowledge || [],
        misconceptions: data.misconceptions || [],
        overallAssessment: data.overallAssessment || '',
        externalReferenceNote: data.externalReferenceNote || '',
        recommendedNextStep: data.recommendedNextStep || 'recall',
        recommendedFocus: data.recommendedFocus || '',
        targetedRecallQuestions: data.targetedRecallQuestions || [],
        factualGapFlashcards: data.factualGapFlashcards || [],
        conceptualGapFlashcards: data.conceptualGapFlashcards || [],
        transcriptSnapshot: messages,
        evaluatedAt: Date.now(),
      };

      onRecordTeachingEvaluation(evaluation, topic);
      setSelectedReportId(evaluation.id);
      setShowTranscriptSnapshot(false);

      if (autoSpeak && evaluation.overallAssessment) {
        onSpeakTrack({
          id: `tts_eval_${evaluation.id}`,
          title: 'Teaching Performance Evaluation',
          subtitle: `${evaluation.depthOfExplanation} · ${evaluation.accuracy}% accuracy`,
          text: `${evaluation.overallAssessment}. Recommended focus: ${evaluation.recommendedFocus}`,
        });
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to evaluate teaching session right now.',
      );
    } finally {
      setIsEvaluating(false);
    }
  };

  const handleVoiceTranscribed = (spoken: string) => {
    if (autoSendVoice && !input.trim()) {
      void submitTeachingTurn(spoken);
      return;
    }
    setInput((prev) => (prev.trim() ? `${prev.trim()} ${spoken}` : spoken));
  };

  const retrySession = () => {
    onResetSession();
    setInput('');
    setErrorMsg('');
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left Configuration & Saved Reports Rail */}
      <aside className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4">
        <div>
          <p className="text-xs font-medium text-teal-700">
            Module F · Voice-First Student Mode (Feynman)
          </p>
          <h2 className="mt-1 text-lg font-semibold text-slate-900">Teach the AI Student</h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            Explain the medical topic aloud or in writing. Pause, resume, or revise freely—the AI
            waits until you finish explaining before asking one adaptive Socratic question.
          </p>
        </div>

        {/* Scope Selector */}
        <div className="space-y-2 border-t border-slate-100 pt-4">
          <label className="block text-xs font-semibold text-slate-700">Teaching Scope</label>
          <select
            value={selectedScope}
            onChange={(e) => {
              const val = e.target.value;
              setSelectedScope(val === 'topic' ? 'topic' : Number(val));
            }}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-teal-600 focus:bg-white focus:outline-none"
          >
            <option value="topic">
              Full Topic: {topic.title} (pp. {topic.pageStart}–{topic.pageEnd})
            </option>
            {scopedPages.map((pg) => (
              <option key={pg.pageNumber} value={pg.pageNumber}>
                Page {pg.pageNumber}
                {pg.sectionHint ? ` · ${pg.sectionHint.slice(0, 40)}` : ''}
              </option>
            ))}
          </select>
        </div>

        {/* Dialogue Language */}
        <div className="space-y-2 border-t border-slate-100 pt-4">
          <label className="block text-xs font-semibold text-slate-700">Dialogue Language</label>
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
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
              Arabic + EN Terms
            </button>
          </div>
        </div>

        {/* Voice Turn-Taking Preferences */}
        <div className="space-y-3 border-t border-slate-100 pt-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-slate-700">Spoken AI Student</div>
              <div className="text-[11px] text-slate-500">
                Read Socratic questions &amp; report aloud
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={autoSpeak}
              onClick={() => setAutoSpeak((prev) => !prev)}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                autoSpeak
                  ? 'border-teal-700 bg-teal-50 text-teal-800'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              {autoSpeak ? 'On' : 'Off'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-slate-700">Hands-Free Turn Send</div>
              <div className="text-[11px] text-slate-500">
                {autoSendVoice
                  ? 'Auto-send when you finish speaking'
                  : 'Wait in draft so you can review or add more'}
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={autoSendVoice}
              onClick={() => setAutoSendVoice((prev) => !prev)}
              className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                autoSendVoice
                  ? 'border-teal-700 bg-teal-50 text-teal-800'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              {autoSendVoice ? 'Auto' : 'Manual'}
            </button>
          </div>
        </div>

        {/* Session Actions */}
        <div className="space-y-2 border-t border-slate-100 pt-4">
          <button
            type="button"
            disabled={studentTurns.length === 0 || isEvaluating || isResponding}
            onClick={() => void handleEvaluateTeaching()}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-50"
          >
            {isEvaluating ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ClipboardCheck className="h-3.5 w-3.5" />
            )}
            <span>
              {isEvaluating ? 'Generating Detailed Report...' : 'Finish & Evaluate Teaching'}
            </span>
          </button>

          {messages.length > 0 && (
            <button
              type="button"
              onClick={retrySession}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Retry Teaching Session</span>
            </button>
          )}
        </div>

        {/* Saved Session Reports History */}
        {topicReports.length > 0 && (
          <div className="space-y-2 border-t border-slate-100 pt-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <History className="h-3.5 w-3.5 text-teal-700" />
              <span>Saved Session Reports ({topicReports.length})</span>
            </div>
            <div className="space-y-1.5">
              {topicReports.slice(0, 5).map((rep) => {
                const isSelected = displayedReport?.id === rep.id;
                return (
                  <button
                    key={rep.id}
                    type="button"
                    onClick={() => {
                      setSelectedReportId(rep.id);
                      setShowTranscriptSnapshot(false);
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                      isSelected
                        ? 'border-teal-600 bg-teal-50/50 text-slate-900'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="truncate font-medium text-slate-900">
                        {rep.depthOfExplanation}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {new Date(rep.evaluatedAt).toLocaleDateString()} ·{' '}
                        {rep.scopeLabel || 'Topic'}
                      </div>
                    </div>
                    <span className="font-mono font-semibold text-teal-800 tabular-nums shrink-0">
                      {rep.accuracy}%
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </aside>

      {/* Main Voice-First Transcript & Comprehensive Evaluation */}
      <section className="space-y-6 lg:col-span-8">
        <div className="flex min-h-[540px] flex-col rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-6 py-3.5">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span className="font-semibold text-slate-900">Voice &amp; Text Transcript</span>
              <span aria-hidden="true">·</span>
              <span>{scopeLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{studentTurns.length} turns</span>
            </div>

            <div className="flex items-center gap-3">
              {lastAiQuestion && (
                <button
                  type="button"
                  onClick={() =>
                    onSpeakTrack({
                      id: `tts_repeat_${lastAiQuestion.id}`,
                      title: `AI Student · ${lastAiQuestion.questionCategory || 'Question'}`,
                      subtitle: topic.title,
                      text: lastAiQuestion.content,
                      documentId: document.id,
                      pageNumber: lastAiQuestion.sourcePages?.[0],
                    })
                  }
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-teal-800 whitespace-nowrap"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  <span>Repeat AI Question</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onInspectCitation(document.id, activePages[0].pageNumber)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap"
              >
                <BookOpen className="h-3.5 w-3.5" />
                <span>Reference Source</span>
              </button>
            </div>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-6">
            {messages.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center py-12 text-center">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-teal-700">
                  <Brain className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-slate-900">
                  Start Teaching: {topic.title}
                </h3>
                <p className="mt-1.5 max-w-md text-sm text-slate-500">
                  Press <strong>Speak &amp; Pause</strong> to explain uninterrupted at your own
                  pace. Pause whenever you want to gather thoughts, resume or correct yourself, and
                  send only when you’re ready for the AI student’s next question.
                </p>
              </div>
            ) : (
              messages.map((msg, idx) => {
                if (msg.role === 'student') {
                  return (
                    <div key={msg.id} className="flex flex-col items-end gap-1">
                      <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                        Your Explanation · Turn{' '}
                        {messages.slice(0, idx + 1).filter((m) => m.role === 'student').length}
                      </span>
                      <div className="max-w-xl rounded-xl bg-slate-900 px-4 py-3 text-sm leading-relaxed text-white">
                        {msg.content}
                      </div>
                    </div>
                  );
                }

                const strategyLabel = msg.questionStrategy
                  ? STRATEGY_LABELS[msg.questionStrategy]
                  : 'Socratic Question';

                return (
                  <div
                    key={msg.id}
                    className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/50 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-slate-900">AI Student</span>
                        {msg.questionCategory && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-teal-700">
                              {msg.questionCategory}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>{strategyLabel}</span>
                        {msg.difficultyLevel && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="capitalize">{msg.difficultyLevel}</span>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            onSpeakTrack({
                              id: `tts_${msg.id}`,
                              title: `AI Student · ${msg.questionCategory || 'Follow-up'}`,
                              subtitle: topic.title,
                              text: msg.content,
                              documentId: document.id,
                              pageNumber: msg.sourcePages?.[0],
                            })
                          }
                          className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-teal-800"
                        >
                          <Volume2 className="h-3.5 w-3.5" />
                          <span>Listen</span>
                        </button>

                        {msg.sourcePages && msg.sourcePages.length > 0 && (
                          <button
                            type="button"
                            onClick={() => onInspectCitation(document.id, msg.sourcePages![0])}
                            className="font-mono text-xs font-medium text-teal-700 hover:underline tabular-nums"
                          >
                            p.{msg.sourcePages[0]}
                          </button>
                        )}
                      </div>
                    </div>

                    <p
                      dir={language === 'ar_en' ? 'rtl' : 'ltr'}
                      className="text-sm leading-relaxed text-slate-800"
                    >
                      {msg.content}
                    </p>

                    {/* Optional Progressive Hint Reveal */}
                    {msg.progressiveHint && (
                      <div className="border-t border-slate-200/70 pt-2">
                        {!revealedHints[msg.id] ? (
                          <button
                            type="button"
                            onClick={() =>
                              setRevealedHints((prev) => ({ ...prev, [msg.id]: true }))
                            }
                            className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800 hover:underline"
                          >
                            <Lightbulb className="h-3.5 w-3.5" />
                            <span>Need a gentle hint?</span>
                          </button>
                        ) : (
                          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-950">
                            <Lightbulb className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700" />
                            <span>
                              <strong>Hint: </strong>
                              {msg.progressiveHint}
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    {(msg.targetGap || (msg.conceptsCovered && msg.conceptsCovered.length > 0)) && (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-200/70 pt-2 text-[11px] text-slate-500">
                        {msg.targetGap && (
                          <span>
                            {msg.exploredUntouchedConcept ? 'Exploring Skipped Topic: ' : 'Probing: '}
                            <strong className="text-slate-700">{msg.targetGap}</strong>
                          </span>
                        )}
                        {msg.conceptsCovered && msg.conceptsCovered.length > 0 && (
                          <span>Covered: {msg.conceptsCovered.slice(0, 3).join(', ')}</span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}

            {isResponding && (
              <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-teal-700" />
                <span>AI Student is reviewing your explanation &amp; preparing a question...</span>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                {errorMsg}
              </div>
            )}
          </div>

          {/* Voice-First Turn Composer (Pause / Resume / Repeat / Edit / Send) */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitTeachingTurn();
            }}
            className="border-t border-slate-200 p-4"
          >
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
              <span>
                {autoSendVoice
                  ? 'Hands-Free: finishing voice recording sends your turn automatically.'
                  : 'Wait Mode: AI waits until you pause, review/correct your transcript, and click Teach.'}
              </span>
              {input.trim() && (
                <button
                  type="button"
                  onClick={() => setInput('')}
                  className="font-medium text-slate-600 hover:text-red-700"
                >
                  Clear Draft &amp; Repeat
                </button>
              )}
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end">
              <textarea
                rows={3}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void submitTeachingTurn();
                  }
                }}
                placeholder={
                  language === 'ar_en'
                    ? 'اشرح المفهوم بصوتك (مع إمكانية الإيقاف المؤقت) أو اكتب هنا...'
                    : 'Teach aloud using Speak & Pause (you can add multiple segments or edit before sending)...'
                }
                className="flex-1 resize-none rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none"
              />
              <div className="flex flex-wrap items-center gap-2 self-end">
                <VoiceRecorderButton
                  allowPause
                  disabled={isResponding || isEvaluating}
                  label="Speak & Pause"
                  onTranscribed={handleVoiceTranscribed}
                  onError={setErrorMsg}
                />
                <button
                  type="submit"
                  disabled={!input.trim() || isResponding || isEvaluating}
                  className="inline-flex h-11 items-center gap-2 rounded-lg bg-teal-700 px-4 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <Send className="h-4 w-4" />
                  <span>Teach</span>
                </button>
              </div>
            </div>
          </form>
        </div>

        {/* Comprehensive Teaching Performance Evaluation Report */}
        {displayedReport && (
          <div className="space-y-5 rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-teal-700">
                  <span className="font-medium">Comprehensive Teaching Evaluation</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-slate-500 tabular-nums">
                    {new Date(displayedReport.evaluatedAt).toLocaleString()}
                  </span>
                </div>
                <h3 className="mt-1 text-lg font-semibold text-slate-900">
                  {displayedReport.depthOfExplanation}
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {displayedReport.transcriptSnapshot &&
                  displayedReport.transcriptSnapshot.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowTranscriptSnapshot((prev) => !prev)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <History className="h-3.5 w-3.5" />
                      <span>
                        {showTranscriptSnapshot ? 'Hide Transcript' : 'Review Transcript'}
                      </span>
                    </button>
                  )}

                <button
                  type="button"
                  onClick={() =>
                    onSpeakTrack({
                      id: `tts_eval_${displayedReport.id}`,
                      title: 'Teaching Evaluation Feedback',
                      subtitle: topic.title,
                      text: `${displayedReport.overallAssessment}. Recommended next focus: ${displayedReport.recommendedFocus}`,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Volume2 className="h-3.5 w-3.5 text-teal-700" />
                  <span>Listen to Report</span>
                </button>
              </div>
            </div>

            {showTranscriptSnapshot && displayedReport.transcriptSnapshot && (
              <div className="max-h-60 space-y-2 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/70 p-4 text-xs">
                <div className="font-semibold text-slate-800">Saved Session Transcript</div>
                {displayedReport.transcriptSnapshot.map((t) => (
                  <div key={t.id} className="leading-relaxed text-slate-700">
                    <strong className="text-slate-900">
                      {t.role === 'student' ? 'You: ' : 'AI Student: '}
                    </strong>
                    <span>{t.content}</span>
                  </div>
                ))}
              </div>
            )}

            {/* 5 Structured Mastery Metrics */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              {[
                { label: 'Coverage', val: displayedReport.coverage },
                { label: 'Accuracy', val: displayedReport.accuracy },
                { label: 'Conceptual', val: displayedReport.conceptualUnderstanding },
                { label: 'Clinical Reasoning', val: displayedReport.clinicalReasoning },
                { label: 'Concept Connection', val: displayedReport.conceptConnection ?? 0 },
              ].map((m) => (
                <div
                  key={m.label}
                  className="rounded-lg border border-slate-200 bg-slate-50/50 p-3"
                >
                  <div className="text-[11px] font-medium text-slate-500">{m.label}</div>
                  <div className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                    {m.val}%
                  </div>
                </div>
              ))}
            </div>

            <p
              dir={language === 'ar_en' ? 'rtl' : 'ltr'}
              className="text-sm leading-relaxed text-slate-700"
            >
              {displayedReport.overallAssessment}
            </p>

            {/* Clear Separation of External Medical Reference if Used */}
            {displayedReport.externalReferenceNote && (
              <div className="flex items-start gap-2.5 rounded-lg border border-sky-200 bg-sky-50/70 p-3.5 text-xs text-sky-950">
                <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-sky-700" />
                <div>
                  <div className="font-semibold text-sky-900">
                    External Medical Reference Used (Separate from Uploaded Source)
                  </div>
                  <p className="mt-1 leading-relaxed">{displayedReport.externalReferenceNote}</p>
                </div>
              </div>
            )}

            {/* Knowledge Gap Detection & Detailed Per-Error / Omission Findings */}
            {displayedReport.detailedFindings && displayedReport.detailedFindings.length > 0 && (
              <div className="space-y-3 border-t border-slate-100 pt-4">
                <div className="text-xs font-semibold text-slate-900">
                  Knowledge Gap Detection &amp; Detailed Correction Breakdown
                </div>
                <div className="space-y-3">
                  {displayedReport.detailedFindings.map((f, idx) => (
                    <div
                      key={idx}
                      className={`space-y-2.5 rounded-lg border p-4 text-xs ${
                        f.isOmission
                          ? 'border-amber-200 bg-amber-50/40'
                          : 'border-red-200 bg-red-50/35'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          {f.isOmission ? (
                            <AlertTriangle className="h-4 w-4 text-amber-600" />
                          ) : (
                            <XCircle className="h-4 w-4 text-red-600" />
                          )}
                          <span className="font-semibold text-slate-900">{f.gapType}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-slate-700">
                            {f.isOmission ? 'Omitted Detail' : 'Incorrect Statement'}
                          </span>
                          {f.usedExternalMedicalReference && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-sky-800">
                                External Reference Clarified
                              </span>
                            </>
                          )}
                        </div>

                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() =>
                              onInspectCitation(document.id, f.pageRef, f.sourceQuote)
                            }
                            className="font-mono font-semibold text-teal-800 hover:underline tabular-nums"
                          >
                            Source p.{f.pageRef}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onOpenTutorWithContext({
                                topicId: topic.id,
                                questionId: `finding_${displayedReport.id}_${idx}`,
                                category: 'detailed_reasoning',
                                questionText: f.whatWasIncorrectOrMissing,
                                studentAnswer: f.whatStudentSaid,
                                targetConcept: f.whatWasIncorrectOrMissing,
                                missingPoints: f.isOmission ? [f.whatWasIncorrectOrMissing] : [],
                                incorrectPoints: f.isOmission ? [] : [f.whatWasIncorrectOrMissing],
                                sourcePages: [f.pageRef],
                                suggestedIntent: 'why',
                              })
                            }
                            className="font-medium text-teal-800 hover:underline"
                          >
                            Ask AI Tutor
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div>
                          <span className="font-semibold text-slate-700">What You Said: </span>
                          <span className="text-slate-600">{f.whatStudentSaid}</span>
                        </div>
                        <div>
                          <span className="font-semibold text-slate-700">What Was Correct: </span>
                          <span className="text-slate-600">{f.whatWasCorrect}</span>
                        </div>
                      </div>

                      <div>
                        <span className="font-semibold text-slate-900">
                          {f.isOmission ? 'Missing Concept: ' : 'Incorrect Reasoning: '}
                        </span>
                        <span className="text-slate-800">{f.whatWasIncorrectOrMissing}</span>
                      </div>

                      <div>
                        <span className="font-semibold text-slate-900">Correct Explanation: </span>
                        <span className="text-slate-800">{f.correctExplanation}</span>
                      </div>

                      <div className="flex items-start gap-1.5 text-slate-700">
                        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal-700" />
                        <span>
                          <strong className="text-slate-900">Why It Matters: </strong>
                          {f.whyItMatters}
                        </span>
                      </div>

                      {f.sourceQuote && (
                        <div className="border-t border-slate-200/70 pt-2 text-[11px] text-slate-500">
                          Source Reference [p.{f.pageRef}]: “{f.sourceQuote}”
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Targeted Recall Questions */}
            {displayedReport.targetedRecallQuestions.length > 0 && (
              <div className="border-t border-slate-100 pt-4">
                <div className="text-xs font-semibold text-slate-900">
                  Targeted Recall Practice for Unexplained Concepts
                </div>
                <div className="mt-2.5 space-y-2">
                  {displayedReport.targetedRecallQuestions.map((rq, i) => (
                    <div
                      key={i}
                      className="flex flex-col justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/60 p-3.5 sm:flex-row sm:items-center"
                    >
                      <div className="text-xs text-slate-800">
                        <span className="font-medium text-teal-800">{rq.questionText}</span>
                        {rq.sourcePages.length > 0 && (
                          <span className="ml-2 font-mono text-slate-500 tabular-nums">
                            p.{rq.sourcePages[0]}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onLaunchTargetedRecall(rq.category)}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-teal-700 bg-white px-3 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-50 whitespace-nowrap"
                      >
                        <Brain className="h-3.5 w-3.5" />
                        <span>Practice in Recall</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Factual Error Flashcards & Understanding-Focused Conceptual Cards */}
            {(displayedReport.factualGapFlashcards.length > 0 ||
              (displayedReport.conceptualGapFlashcards?.length || 0) > 0) && (
              <div className="space-y-3 border-t border-slate-100 pt-4">
                <div className="text-xs font-semibold text-slate-900">
                  Post-Session Flashcards (Factual Errors &amp; Conceptual Understanding)
                </div>
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {[
                    ...displayedReport.factualGapFlashcards.map((fc, idx) => ({
                      fc,
                      kind: 'Factual Error Card',
                      key: `${displayedReport.id}_f_${idx}`,
                    })),
                    ...(displayedReport.conceptualGapFlashcards || []).map((fc, idx) => ({
                      fc,
                      kind: 'Understanding Card',
                      key: `${displayedReport.id}_c_${idx}`,
                    })),
                  ].map(({ fc, kind, key }) => {
                    const isSaved = savedCards[key];
                    return (
                      <div
                        key={key}
                        className="flex flex-col justify-between rounded-lg border border-slate-200 p-3.5"
                      >
                        <div>
                          <div className="flex items-center justify-between text-[11px] text-slate-500">
                            <span className="font-medium text-teal-800">{kind}</span>
                            <span className="font-mono tabular-nums">p.{fc.pageRef}</span>
                          </div>
                          <p className="mt-1 text-xs font-semibold text-slate-900">{fc.front}</p>
                          <p className="mt-1 text-xs text-slate-600">{fc.back}</p>
                        </div>
                        <button
                          type="button"
                          disabled={isSaved}
                          onClick={() => {
                            onSaveFlashcard(
                              { ...fc, category: `${kind} · ${fc.category}` },
                              'error',
                            );
                            setSavedCards((prev) => ({ ...prev, [key]: true }));
                          }}
                          className={`mt-3 inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium ${
                            isSaved
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'border border-teal-700 text-teal-800 hover:bg-teal-50'
                          }`}
                        >
                          {isSaved ? (
                            <>
                              <Check className="h-3.5 w-3.5" />
                              <span>Saved to FSRS</span>
                            </>
                          ) : (
                            <>
                              <BookmarkPlus className="h-3.5 w-3.5" />
                              <span>Save {kind}</span>
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Recommended Next Action + Retry */}
            <div className="flex flex-col justify-between gap-3 rounded-lg border border-teal-200 bg-teal-50/50 p-4 sm:flex-row sm:items-center">
              <div className="text-xs text-slate-800">
                <div className="flex items-center gap-1.5 font-semibold text-teal-900">
                  <CheckCircle2 className="h-4 w-4 text-teal-700" />
                  <span>Recommended Next Step</span>
                </div>
                <p className="mt-1">{displayedReport.recommendedFocus}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={retrySession}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Retry Session</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (displayedReport.recommendedNextStep === 'tutor') {
                      onOpenTutorWithContext({
                        topicId: topic.id,
                        questionId: `teach_next_${displayedReport.id}`,
                        category: 'detailed_reasoning',
                        questionText: displayedReport.recommendedFocus,
                        studentAnswer: '',
                        targetConcept:
                          displayedReport.detailedFindings?.[0]?.whatWasIncorrectOrMissing ||
                          displayedReport.missingKnowledge[0]?.concept ||
                          topic.title,
                        missingPoints: displayedReport.missingKnowledge.map((m) => m.concept),
                        incorrectPoints: displayedReport.misconceptions,
                        sourcePages: [
                          displayedReport.detailedFindings?.[0]?.pageRef ||
                            displayedReport.missingKnowledge[0]?.pageRef ||
                            topic.pageStart,
                        ],
                        suggestedIntent: 'why',
                      });
                    } else if (displayedReport.recommendedNextStep === 'fsrs') {
                      onNavigateTab('mastery');
                    } else {
                      onNavigateTab('recall');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap"
                >
                  <span>
                    {displayedReport.recommendedNextStep === 'tutor'
                      ? 'Review in AI Tutor'
                      : displayedReport.recommendedNextStep === 'fsrs'
                        ? 'Open FSRS Queue'
                        : 'Go to Recall & Eval'}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
