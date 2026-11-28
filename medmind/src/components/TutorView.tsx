import React, { useEffect, useRef, useState } from 'react';
import {
  Send,
  ShieldCheck,
  Sparkles,
  BookOpen,
  AlertTriangle,
  Lightbulb,
  Loader2,
  BookmarkPlus,
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Brain,
  HelpCircle,
  Check,
  X,
  Volume2,
  Image as ImageIcon,
  Eye,
} from 'lucide-react';
import {
  AudioTrackItem,
  ExplanationIntent,
  ExplanationLevel,
  MedicalDocument,
  RecallContextPayload,
  SMRCategory,
  SMR_SEQUENCE,
  SuggestedFlashcard,
  TopicOutline,
  TutorLanguage,
  TutorMessage,
  TutorMode,
  UnderstandingVerificationResult,
} from '../types';
import { VoiceRecorderButton } from './VoiceRecorderButton';
import { tutorApi, type TutorAskRequestPayload } from '../services/api';

interface TutorViewProps {
  document: MedicalDocument;
  topic: TopicOutline;
  messages: TutorMessage[];
  recallContext: RecallContextPayload | null;
  onClearRecallContext: () => void;
  onReturnToRecall: (category?: SMRCategory) => void;
  onAppendMessages: (msgs: TutorMessage[]) => void;
  onUpdateMessage: (messageId: string, updater: (msg: TutorMessage) => TutorMessage) => void;
  onRecordUnderstandingVerification: (
    topic: TopicOutline,
    result: UnderstandingVerificationResult,
    concept: string,
  ) => void;
  onInspectCitation: (
    documentId: string,
    page: number,
    excerpt?: string,
    visualElementId?: string,
  ) => void;
  onSaveFlashcard: (card: SuggestedFlashcard, origin: 'error' | 'ai') => void;
  onSpeakTrack: (track: AudioTrackItem) => void;
}

const EXPLANATION_INTENTS: {
  id: ExplanationIntent;
  label: string;
  description: string;
}[] = [
  {
    id: 'why',
    label: 'Explain Why',
    description: 'Underlying pathophysiology & cause-and-effect mechanisms',
  },
  {
    id: 'how',
    label: 'Explain How',
    description: 'Step-by-step physiological or pathological stages',
  },
  {
    id: 'clinical_significance',
    label: 'Clinical Significance',
    description: 'Diagnostic/therapeutic decisions & differential distinctions',
  },
  {
    id: 'general',
    label: 'General Q&A',
    description: 'Direct source-grounded medical discussion',
  },
];

const FOLLOWUP_STARTERS: { label: string; prefix: string; intent: ExplanationIntent }[] = [
  {
    label: 'Why does this happen?',
    prefix: 'Why does ',
    intent: 'why',
  },
  {
    label: 'How does it progress step-by-step?',
    prefix: 'How does ',
    intent: 'how',
  },
  {
    label: 'What is the clinical significance?',
    prefix: 'What is the clinical significance of ',
    intent: 'clinical_significance',
  },
];

export const TutorView: React.FC<TutorViewProps> = ({
  document,
  topic,
  messages,
  recallContext,
  onClearRecallContext,
  onReturnToRecall,
  onAppendMessages,
  onUpdateMessage,
  onRecordUnderstandingVerification,
  onInspectCitation,
  onSaveFlashcard,
  onSpeakTrack,
}) => {
  const [mode, setMode] = useState<TutorMode>('strict');
  const [level, setLevel] = useState<ExplanationLevel>('standard');
  const [language, setLanguage] = useState<TutorLanguage>('en');
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [intent, setIntent] = useState<ExplanationIntent>(
    recallContext?.suggestedIntent || 'why',
  );
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [streamingMsgId, setStreamingMsgId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
  const [checkInputs, setCheckInputs] = useState<Record<string, string>>({});
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [selectedVisualId, setSelectedVisualId] = useState<string | null>(
    recallContext?.sourceVisualId || null,
  );

  const lastAutoTriggeredRef = useRef<string | null>(null);
  const streamAbortRef = useRef<AbortController | null>(null);
  const activeStreamSeqRef = useRef(0);

  useEffect(() => {
    return () => {
      streamAbortRef.current?.abort();
    };
  }, []);

  const scopedVisuals = (document.visualElements || []).filter(
    (v) => v.pageNumber >= topic.pageStart && v.pageNumber <= topic.pageEnd,
  );
  const availableVisuals =
    scopedVisuals.length > 0 ? scopedVisuals : document.visualElements || [];
  const selectedVisual = availableVisuals.find((v) => v.id === selectedVisualId) || null;

  useEffect(() => {
    if (recallContext?.sourceVisualId) {
      setSelectedVisualId(recallContext.sourceVisualId);
    }
  }, [recallContext?.sourceVisualId]);

  const askTutor = async (
    questionText: string,
    overrideIntent?: ExplanationIntent,
    activeContext?: RecallContextPayload | null,
  ) => {
    const trimmed = questionText.trim();
    if (!trimmed) return;

    // Cancel any overlapping in-flight stream so duplicate responses never occur
    streamAbortRef.current?.abort();
    const controller = new AbortController();
    streamAbortRef.current = controller;
    const reqSeq = ++activeStreamSeqRef.current;

    const chosenIntent = overrideIntent || intent;
    const ctx = activeContext !== undefined ? activeContext : recallContext;

    setErrorMsg('');
    const now = Date.now();
    const userMsg: TutorMessage = {
      id: `msg_${now}_u`,
      role: 'user',
      content: trimmed,
      mode,
      level,
      language,
      intent: chosenIntent,
      timestamp: now,
    };
    const assistantMsgId = `msg_${now + 1}_a`;
    const initialAssistantMsg: TutorMessage = {
      id: assistantMsgId,
      role: 'assistant',
      content: '',
      mode,
      level,
      language,
      intent: chosenIntent,
      sourceCitations: [],
      externalNote: '',
      memoryAid: '',
      insufficientSource: false,
      timestamp: now + 1,
    };

    onAppendMessages([userMsg, initialAssistantMsg]);
    setInput('');
    setIsLoading(true);
    setStreamingMsgId(assistantMsgId);

    const scopedPages = document.pages.filter(
      (p) => p.pageNumber >= topic.pageStart && p.pageNumber <= topic.pageEnd,
    );
    const pagesToUse = scopedPages.length > 0 ? scopedPages : document.pages;
    const scopedVisualsForRequest = availableVisuals;
    const activeVisualId = selectedVisualId || ctx?.sourceVisualId || undefined;
    const activeVisualObj =
      scopedVisualsForRequest.find((v) => v.id === activeVisualId) || null;

    let selectedVisualImage: { base64: string; mimeType: string } | undefined;
    if (activeVisualObj?.imageDataUrl) {
      const dataMatch = activeVisualObj.imageDataUrl.match(/^data:([^;]+);base64,(.+)$/);
      if (dataMatch) {
        selectedVisualImage = {
          mimeType: dataMatch[1],
          base64: dataMatch[2],
        };
      }
    }

    const requestPayload: TutorAskRequestPayload = {
      question: trimmed,
      mode,
      level,
      language,
      intent: chosenIntent,
      selectedVisualId: activeVisualId,
      selectedVisualImage,
      recallContext: ctx
        ? {
            questionText: ctx.questionText,
            studentAnswer: ctx.studentAnswer,
            targetConcept: ctx.targetConcept,
            missingPoints: ctx.missingPoints,
            incorrectPoints: ctx.incorrectPoints,
            sourcePages: ctx.sourcePages,
            sourceVisualId: ctx.sourceVisualId,
          }
        : null,
      documentId: document.id,
      topicTitle: topic.title,
      pages: pagesToUse,
      visualElements: scopedVisualsForRequest,
      history: messages.slice(-12).map((m) => ({ role: m.role, content: m.content })),
    };

    let streamedChars = 0;
    let accumulatedContent = '';
    let finalCitations: TutorMessage['sourceCitations'] = [];
    let finalExternalNote = '';

    try {
      await tutorApi.stream(requestPayload, {
        signal: controller.signal,
        onEvent: (eventName, parsed) => {
          if (activeStreamSeqRef.current !== reqSeq) return;

          if (eventName === 'chunk' && typeof parsed.text === 'string') {
            streamedChars += parsed.text.length;
            accumulatedContent += parsed.text;
            const chunkText = parsed.text;
            onUpdateMessage(assistantMsgId, (prev) => ({
              ...prev,
              content: prev.content + chunkText,
            }));
          } else if (eventName === 'meta') {
            const rawCitations = Array.isArray(parsed.sourceCitations)
              ? (parsed.sourceCitations as Array<{
                  page: number;
                  excerpt: string;
                  visualElementId?: string;
                  visualLabel?: string;
                }>)
              : [];
            finalCitations = rawCitations.map((cit) => ({
              page: cit.page,
              excerpt: cit.excerpt,
              ...(cit.visualElementId ? { visualElementId: cit.visualElementId } : {}),
              ...(cit.visualLabel ? { visualLabel: cit.visualLabel } : {}),
            }));
            finalExternalNote = typeof parsed.externalNote === 'string' ? parsed.externalNote : '';
            const rawCheck = parsed.understandingCheck as
              | {
                  question?: string;
                  concept?: string;
                  difficulty?: 'foundational' | 'clinical' | 'advanced';
                  sourcePages?: number[];
                }
              | undefined;
            const isInsufficient = Boolean(parsed.insufficientSource);
            const hasValidCheck =
              !isInsufficient &&
              Boolean(rawCheck?.question && rawCheck.question.trim().length > 5);

            onUpdateMessage(assistantMsgId, (prev) => ({
              ...prev,
              sourceCitations: finalCitations,
              externalNote: finalExternalNote,
              memoryAid: typeof parsed.memoryAid === 'string' ? parsed.memoryAid : '',
              insufficientSource: isInsufficient,
              understandingCheck: hasValidCheck
                ? {
                    question: rawCheck!.question!,
                    concept: rawCheck!.concept || topic.title,
                    difficulty: rawCheck!.difficulty || 'clinical',
                    sourcePages:
                      rawCheck!.sourcePages && rawCheck!.sourcePages.length > 0
                        ? rawCheck!.sourcePages
                        : [topic.pageStart],
                  }
                : undefined,
            }));
          } else if (eventName === 'error') {
            throw new Error(typeof parsed.error === 'string' ? parsed.error : 'Stream interrupted.');
          }
        },
      });

      if (activeStreamSeqRef.current === reqSeq && autoSpeak && accumulatedContent.trim()) {
        onSpeakTrack({
          id: `tutor_${assistantMsgId}`,
          title: `AI Tutor · ${topic.title}`,
          subtitle: EXPLANATION_INTENTS.find((i) => i.id === chosenIntent)?.label || 'Tutor Reply',
          text: finalExternalNote
            ? `${accumulatedContent}. Additional medical context: ${finalExternalNote}`
            : accumulatedContent,
          documentId: document.id,
          pageNumber: finalCitations?.[0]?.page,
        });
      }
    } catch (err) {
      if (controller.signal.aborted || activeStreamSeqRef.current !== reqSeq) {
        return;
      }

      // Fallback gracefully to /api/tutor/ask JSON if stream failed before first token
      if (streamedChars === 0) {
        try {
          const data = await tutorApi.ask(requestPayload, controller.signal);

          if (activeStreamSeqRef.current !== reqSeq) return;

          const hasValidCheck =
            !data.insufficientSource &&
            data.understandingCheck &&
            data.understandingCheck.question &&
            data.understandingCheck.question.trim().length > 5;

          const mappedCitations = (data.sourceCitations || []).map((cit) => ({
            page: cit.page,
            excerpt: cit.excerpt,
            ...(cit.visualElementId ? { visualElementId: cit.visualElementId } : {}),
            ...(cit.visualLabel ? { visualLabel: cit.visualLabel } : {}),
          }));

          onUpdateMessage(assistantMsgId, (prev) => ({
            ...prev,
            content: data.answerMarkdown,
            sourceCitations: mappedCitations,
            externalNote: data.externalNote || '',
            memoryAid: data.memoryAid || '',
            insufficientSource: Boolean(data.insufficientSource),
            understandingCheck: hasValidCheck
              ? {
                  question: data.understandingCheck!.question,
                  concept: data.understandingCheck!.concept || topic.title,
                  difficulty: data.understandingCheck!.difficulty || 'clinical',
                  sourcePages:
                    data.understandingCheck!.sourcePages?.length > 0
                      ? data.understandingCheck!.sourcePages
                      : [topic.pageStart],
                }
              : undefined,
          }));

          if (autoSpeak && data.answerMarkdown) {
            onSpeakTrack({
              id: `tutor_${assistantMsgId}`,
              title: `AI Tutor · ${topic.title}`,
              subtitle:
                EXPLANATION_INTENTS.find((i) => i.id === chosenIntent)?.label || 'Tutor Reply',
              text: data.answerMarkdown,
              documentId: document.id,
              pageNumber: mappedCitations?.[0]?.page,
            });
          }
          return;
        } catch (fallbackErr) {
          if (controller.signal.aborted || activeStreamSeqRef.current !== reqSeq) return;
          setErrorMsg(
            fallbackErr instanceof Error
              ? fallbackErr.message
              : 'Unable to reach AI Medical Tutor.',
          );
          onUpdateMessage(assistantMsgId, (prev) => ({
            ...prev,
            content:
              prev.content ||
              'Unable to complete explanation due to a temporary connection issue. Please try asking again.',
          }));
          return;
        }
      }

      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach AI Medical Tutor.');
    } finally {
      if (activeStreamSeqRef.current === reqSeq) {
        setIsLoading(false);
        setStreamingMsgId(null);
      }
    }
  };

  // Auto-launch context-aware explanation when arriving directly from a Recall gap
  useEffect(() => {
    if (!recallContext) return;
    const signature = `${recallContext.questionId}_${recallContext.targetConcept}_${recallContext.suggestedIntent}`;
    if (lastAutoTriggeredRef.current === signature) return;
    lastAutoTriggeredRef.current = signature;
    setIntent(recallContext.suggestedIntent);

    const intentLabel =
      recallContext.suggestedIntent === 'how'
        ? 'Explain step-by-step how'
        : recallContext.suggestedIntent === 'clinical_significance'
          ? 'Explain the clinical significance of'
          : 'Explain why';

    void askTutor(
      `${intentLabel}: ${recallContext.targetConcept}`,
      recallContext.suggestedIntent,
      recallContext,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recallContext]);

  const handleVerifyUnderstanding = async (msg: TutorMessage) => {
    if (!msg.understandingCheck || verifyingId) return;
    const attempt = (checkInputs[msg.id] || '').trim();
    if (!attempt) return;

    setVerifyingId(msg.id);
    setErrorMsg('');

    try {
      const scopedPages = document.pages.filter(
        (p) => p.pageNumber >= topic.pageStart && p.pageNumber <= topic.pageEnd,
      );
      const pagesToUse = scopedPages.length > 0 ? scopedPages : document.pages;

      const result = await tutorApi.verifyUnderstanding({
        checkQuestion: msg.understandingCheck.question,
        concept: msg.understandingCheck.concept,
        difficulty: msg.understandingCheck.difficulty,
        studentResponse: attempt,
        explanationSummary: msg.content,
        sourcePages: msg.understandingCheck.sourcePages,
        pages: pagesToUse,
        language,
      });

      onUpdateMessage(msg.id, (prev) => ({
        ...prev,
        understandingCheck: prev.understandingCheck
          ? {
              ...prev.understandingCheck,
              studentAttempt: attempt,
              result,
            }
          : undefined,
      }));

      onRecordUnderstandingVerification(topic, result, msg.understandingCheck.concept);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to verify understanding right now.',
      );
    } finally {
      setVerifyingId(null);
    }
  };

  const recallStageLabel = recallContext
    ? SMR_SEQUENCE.find((s) => s.id === recallContext.category)?.label || 'Recall'
    : null;

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Left Control Deck */}
      <aside className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4">
        <div>
          <p className="text-xs font-medium text-teal-700">
            Module B · Reasoning &amp; Understanding Layer
          </p>
          <h2 className="mt-1 text-lg font-semibold text-slate-900">
            Explanation &amp; Grounding Controls
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            Active topic: <span className="font-medium text-slate-700">{topic.title}</span>
          </p>
        </div>

        {/* Three Explanation Modes + General */}
        <div className="space-y-2 border-t border-slate-100 pt-4">
          <label className="block text-xs font-semibold text-slate-700">Explanation Mode</label>
          <div className="space-y-1.5">
            {EXPLANATION_INTENTS.map((item) => {
              const active = intent === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setIntent(item.id)}
                  className={`w-full rounded-lg border px-3 py-2 text-left transition-colors ${
                    active
                      ? 'border-teal-600 bg-teal-50/60'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="text-xs font-semibold text-slate-900">{item.label}</div>
                  <div className="mt-0.5 text-[11px] text-slate-500">{item.description}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Operating Mode */}
        <div className="space-y-2 border-t border-slate-100 pt-4">
          <label className="block text-xs font-semibold text-slate-700">Source Grounding</label>
          <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setMode('strict')}
              className={`flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                mode === 'strict'
                  ? 'bg-white text-teal-800 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Strict Source</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('enhanced')}
              className={`flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                mode === 'enhanced'
                  ? 'bg-white text-sky-800 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>Enhanced</span>
            </button>
          </div>
        </div>

        {/* Explanation Level */}
        <div className="space-y-2 border-t border-slate-100 pt-4">
          <label className="block text-xs font-semibold text-slate-700">Depth Level</label>
          <div className="grid grid-cols-3 gap-1 rounded-lg bg-slate-100 p-1">
            {(['simple', 'standard', 'advanced'] as ExplanationLevel[]).map((lvl) => (
              <button
                key={lvl}
                type="button"
                onClick={() => setLevel(lvl)}
                className={`rounded-md px-2.5 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                  level === lvl
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {lvl}
              </button>
            ))}
          </div>
        </div>

        {/* Language */}
        <div className="space-y-2 border-t border-slate-100 pt-4">
          <label className="block text-xs font-semibold text-slate-700">
            Explanation Language
          </label>
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                language === 'en'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLanguage('ar_en')}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                language === 'ar_en'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Arabic + EN Terms
            </button>
          </div>
        </div>

        {/* Voice Tutor Auto-Speak Toggle */}
        <div className="flex items-center justify-between border-t border-slate-100 pt-4">
          <div>
            <div className="text-xs font-semibold text-slate-700">Voice AI Tutor</div>
            <div className="text-[11px] text-slate-500">Auto-speak tutor replies aloud</div>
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
      </aside>

      {/* Main Conversation & Understanding Verification Workspace */}
      <section className="flex min-h-[640px] flex-col rounded-xl border border-slate-200 bg-white lg:col-span-8">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-6 py-3.5">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <span className="font-semibold text-slate-900">
              {EXPLANATION_INTENTS.find((i) => i.id === intent)?.label}
            </span>
            <span aria-hidden="true">·</span>
            <span>{mode === 'strict' ? 'Strict Source' : 'Enhanced Mode'}</span>
            <span aria-hidden="true">·</span>
            <span className="capitalize">{level}</span>
          </div>

          <div className="flex items-center gap-3">
            {recallContext && (
              <button
                type="button"
                onClick={() => onReturnToRecall(recallContext.category)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Return to {recallStageLabel}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onInspectCitation(document.id, topic.pageStart)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-700 hover:text-teal-900 whitespace-nowrap"
            >
              <BookOpen className="h-3.5 w-3.5" />
              <span>Open Source</span>
            </button>
          </div>
        </div>

        {/* Active Recall Gap Context Banner */}
        {recallContext && (
          <div className="border-b border-teal-200 bg-teal-50/50 px-6 py-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-teal-900">
                  <span>Recall Gap Context</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-normal text-teal-800">{recallStageLabel}</span>
                </div>
                <p className="mt-1 text-xs font-medium text-slate-900">
                  Focus Concept: {recallContext.targetConcept}
                </p>
                {recallContext.studentAnswer && (
                  <p className="mt-0.5 truncate text-xs text-slate-600">
                    Your recall attempt: “{recallContext.studentAnswer}”
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={onClearRecallContext}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-500 hover:bg-white hover:text-slate-800"
                aria-label="Clear recall context"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {(
                [
                  { id: 'why' as ExplanationIntent, label: 'Explain Why' },
                  { id: 'how' as ExplanationIntent, label: 'Explain How' },
                  { id: 'clinical_significance' as ExplanationIntent, label: 'Clinical Significance' },
                ] as const
              ).map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  disabled={isLoading}
                  onClick={() => {
                    setIntent(btn.id);
                    void askTutor(
                      `${btn.label}: ${recallContext.targetConcept}`,
                      btn.id,
                      recallContext,
                    );
                  }}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    intent === btn.id
                      ? 'bg-teal-700 text-white'
                      : 'border border-teal-200 bg-white text-teal-900 hover:bg-teal-100/50'
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-12 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-teal-700">
                <Brain className="h-5 w-5" />
              </div>
              <h3 className="mt-4 text-base font-semibold text-slate-900">
                Understand {topic.title} Deeply
              </h3>
              <p className="mt-1.5 max-w-md text-sm text-slate-500">
                Choose Explain Why, Explain How, or Clinical Significance—or launch directly from any
                missed concept in Recall &amp; Eval. Every explanation includes a quick check to
                verify true understanding.
              </p>
            </div>
          ) : (
            messages.map((msg) => {
              if (msg.role === 'user') {
                return (
                  <div key={msg.id} className="flex justify-end">
                    <div className="max-w-xl rounded-xl bg-slate-900 px-4 py-3 text-sm text-white">
                      {msg.content}
                    </div>
                  </div>
                );
              }

              const isRtl = msg.language === 'ar_en';
              const intentLabel =
                EXPLANATION_INTENTS.find((i) => i.id === msg.intent)?.label || 'Explanation';
              const check = msg.understandingCheck;
              const checkResult = check?.result;

              return (
                <div
                  key={msg.id}
                  className="space-y-4 rounded-xl border border-slate-200 bg-slate-50/40 p-5"
                >
                  {/* Metadata Line (Zero-Pill) */}
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-800">MedMind Tutor</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-teal-700">{intentLabel}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {msg.mode === 'strict' ? 'Source-Only' : 'Source + Enhanced'}
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() =>
                          onSpeakTrack({
                            id: `tutor_${msg.id}`,
                            title: `AI Tutor · ${intentLabel}`,
                            subtitle: topic.title,
                            text: msg.externalNote
                              ? `${msg.content}. Additional medical context: ${msg.externalNote}`
                              : msg.content,
                            documentId: document.id,
                            pageNumber: msg.sourceCitations?.[0]?.page,
                          })
                        }
                        className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-teal-800"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                        <span>Listen</span>
                      </button>

                      <button
                        type="button"
                        disabled={savedIds[msg.id]}
                        onClick={() => {
                          const page = msg.sourceCitations?.[0]?.page || topic.pageStart;
                          onSaveFlashcard(
                            {
                              front: `Explain: ${check?.concept || topic.title}`,
                              back: msg.content.slice(0, 320),
                              pageRef: page,
                              category: intentLabel,
                            },
                            'ai',
                          );
                          setSavedIds((prev) => ({ ...prev, [msg.id]: true }));
                        }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:text-teal-900 disabled:text-slate-400"
                      >
                        <BookmarkPlus className="h-3.5 w-3.5" />
                        <span>{savedIds[msg.id] ? 'Saved to Deck' : 'Save Concept Card'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Insufficient Source Warning */}
                  {msg.insufficientSource && (
                    <div className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                      <div>
                        <span className="font-semibold">Not covered in uploaded source: </span>
                        <span>
                          Strict Source Mode prevented adding unverified external medical claims.
                        </span>
                      </div>
                    </div>
                  )}

                  {/* Source-Grounded Explanation */}
                  <div
                    dir={isRtl ? 'rtl' : 'ltr'}
                    className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800"
                  >
                    {msg.content ? (
                      <>
                        {msg.content}
                        {streamingMsgId === msg.id && (
                          <span className="ml-1 inline-block h-4 w-1.5 animate-pulse bg-teal-600 align-middle" />
                        )}
                      </>
                    ) : streamingMsgId === msg.id ? (
                      <span className="inline-flex items-center gap-2 text-xs text-slate-500">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-teal-700" />
                        <span>Streaming source-grounded explanation...</span>
                      </span>
                    ) : null}
                  </div>

                  {/* External Medical Context (Enhanced Mode Only) */}
                  {msg.externalNote && (
                    <div className="rounded-lg border border-sky-200 bg-sky-50/70 p-3.5">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-900">
                        <Sparkles className="h-3.5 w-3.5 text-sky-700" />
                        <span>External Medical Addition (Not in Uploaded Source)</span>
                      </div>
                      <div
                        dir={isRtl ? 'rtl' : 'ltr'}
                        className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-sky-950"
                      >
                        {msg.externalNote}
                      </div>
                    </div>
                  )}

                  {/* Memory Aid */}
                  {msg.memoryAid && (
                    <div className="flex items-start gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs text-slate-700">
                      <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                      <div>
                        <span className="font-semibold text-slate-900">Memory Aid: </span>
                        <span>{msg.memoryAid}</span>
                      </div>
                    </div>
                  )}

                  {/* Clickable Page & Visual Citations */}
                  {msg.sourceCitations && msg.sourceCitations.length > 0 && (
                    <div className="border-t border-slate-200/80 pt-3">
                      <div className="mb-2 text-xs font-medium text-slate-500">
                        Verifiable Source Citations (click to inspect page or visual):
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {msg.sourceCitations.map((cit, idx) => {
                          const linkedVisual = cit.visualElementId
                            ? (document.visualElements || []).find(
                                (v) => v.id === cit.visualElementId,
                              )
                            : undefined;
                          return (
                            <button
                              key={`${cit.page}_${cit.visualElementId || ''}_${idx}`}
                              type="button"
                              onClick={() =>
                                onInspectCitation(
                                  document.id,
                                  cit.page,
                                  cit.excerpt,
                                  cit.visualElementId || undefined,
                                )
                              }
                              className="inline-flex max-w-xs items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-left text-xs text-slate-700 transition-colors hover:border-teal-500 hover:text-teal-800"
                            >
                              {linkedVisual?.imageDataUrl && (
                                <img
                                  src={linkedVisual.imageDataUrl}
                                  alt={linkedVisual.title}
                                  className="h-5 w-5 rounded border border-slate-200 object-cover shrink-0"
                                />
                              )}
                              <span className="font-mono font-semibold text-teal-700 tabular-nums shrink-0">
                                p.{cit.page}
                              </span>
                              {cit.visualLabel && (
                                <span className="font-medium text-teal-800 shrink-0">
                                  [{cit.visualLabel}]
                                </span>
                              )}
                              <span className="truncate text-slate-500">“{cit.excerpt}”</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Interactive Understanding Verification Check */}
                  {check && (
                    <div className="rounded-xl border border-slate-200 bg-white p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                          <HelpCircle className="h-4 w-4 text-teal-700" />
                          <span>Understanding Check</span>
                        </div>
                        <span className="text-slate-500 capitalize">
                          {check.difficulty} check · {check.concept}
                        </span>
                      </div>

                      <p className="mt-2 text-sm font-medium text-slate-900">{check.question}</p>

                      {!checkResult ? (
                        <div className="mt-3 space-y-2.5">
                          <textarea
                            rows={2}
                            value={checkInputs[msg.id] || ''}
                            onChange={(e) =>
                              setCheckInputs((prev) => ({ ...prev, [msg.id]: e.target.value }))
                            }
                            disabled={verifyingId === msg.id}
                            placeholder="Explain the mechanism or clinical reasoning in your own words..."
                            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none"
                          />
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-[11px] text-slate-500">
                              Evaluated on conceptual reasoning, not exact wording.
                            </span>
                            <div className="flex items-center gap-2">
                              <VoiceRecorderButton
                                compact
                                disabled={verifyingId === msg.id}
                                label="Speak Check"
                                onTranscribed={(spoken) =>
                                  setCheckInputs((prev) => ({
                                    ...prev,
                                    [msg.id]: prev[msg.id]?.trim()
                                      ? `${prev[msg.id].trim()} ${spoken}`
                                      : spoken,
                                  }))
                                }
                                onError={setErrorMsg}
                              />
                              <button
                                type="button"
                                disabled={
                                  !(checkInputs[msg.id] || '').trim() || verifyingId === msg.id
                                }
                                onClick={() => void handleVerifyUnderstanding(msg)}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                              >
                                {verifyingId === msg.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                )}
                                <span>
                                  {verifyingId === msg.id ? 'Checking...' : 'Verify Understanding'}
                                </span>
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="mt-3 space-y-3 border-t border-slate-100 pt-3">
                          <div className="text-xs text-slate-600">
                            <span className="font-medium text-slate-800">Your explanation: </span>
                            “{check.studentAttempt}”
                          </div>

                          <div
                            className={`rounded-lg border p-3 ${
                              checkResult.status === 'verified'
                                ? 'border-emerald-200 bg-emerald-50/60'
                                : checkResult.status === 'partial'
                                  ? 'border-amber-200 bg-amber-50/60'
                                  : 'border-red-200 bg-red-50/60'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5 text-xs font-semibold">
                                {checkResult.status === 'verified' ? (
                                  <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                                ) : checkResult.status === 'partial' ? (
                                  <AlertTriangle className="h-4 w-4 text-amber-700" />
                                ) : (
                                  <XCircle className="h-4 w-4 text-red-700" />
                                )}
                                <span className="text-slate-900">
                                  {checkResult.status === 'verified'
                                    ? 'Genuine Understanding Verified'
                                    : checkResult.isMemorizedOnly
                                      ? 'Memorized Phrase — Mechanism Incomplete'
                                      : 'Misconception Detected'}
                                </span>
                              </div>
                              <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                                {checkResult.understandingScore}%
                              </span>
                            </div>

                            <p className="mt-1 text-[11px] font-medium text-slate-700">
                              {checkResult.distinctionNote}
                            </p>
                            <p
                              dir={isRtl ? 'rtl' : 'ltr'}
                              className="mt-1.5 text-xs leading-relaxed text-slate-800"
                            >
                              {checkResult.feedback}
                            </p>

                            <div className="mt-3 flex flex-wrap items-center gap-2">
                              {checkResult.followUpQuestion && (
                                <button
                                  type="button"
                                  disabled={isLoading}
                                  onClick={() =>
                                    void askTutor(checkResult.followUpQuestion, 'why')
                                  }
                                  className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50"
                                >
                                  Explore Follow-Up Question
                                </button>
                              )}

                              {checkResult.shouldCreateFlashcard &&
                                checkResult.suggestedFlashcard && (
                                  <button
                                    type="button"
                                    disabled={savedIds[`chk_${msg.id}`]}
                                    onClick={() => {
                                      onSaveFlashcard(checkResult.suggestedFlashcard!, 'error');
                                      setSavedIds((prev) => ({
                                        ...prev,
                                        [`chk_${msg.id}`]: true,
                                      }));
                                    }}
                                    className="inline-flex items-center gap-1 rounded-md border border-teal-700 bg-white px-2.5 py-1 text-xs font-medium text-teal-800 hover:bg-teal-50 disabled:border-emerald-300 disabled:text-emerald-700"
                                  >
                                    {savedIds[`chk_${msg.id}`] ? (
                                      <>
                                        <Check className="h-3 w-3" />
                                        <span>Saved Misconception Card</span>
                                      </>
                                    ) : (
                                      <>
                                        <BookmarkPlus className="h-3 w-3" />
                                        <span>Save Misconception Card to FSRS</span>
                                      </>
                                    )}
                                  </button>
                                )}

                              {recallContext && checkResult.status === 'verified' && (
                                <button
                                  type="button"
                                  onClick={() => onReturnToRecall(recallContext.category)}
                                  className="ml-auto inline-flex items-center gap-1 rounded-md bg-teal-700 px-3 py-1 text-xs font-medium text-white hover:bg-teal-800"
                                >
                                  <ArrowLeft className="h-3 w-3" />
                                  <span>Return to {recallStageLabel}</span>
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}

          {isLoading && !streamingMsgId && (
            <div className="flex items-center gap-2.5 text-xs font-medium text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-teal-700" />
              <span>Building source-grounded explanation &amp; understanding check...</span>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Free-Text Follow-Up Starters & Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void askTutor(input);
          }}
          className="border-t border-slate-200 p-4"
        >
          {availableVisuals.length > 0 && (
            <div className="mb-3 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5">
              <div className="mb-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700">
                  <ImageIcon className="h-3.5 w-3.5 text-teal-700" />
                  <span>
                    {selectedVisual
                      ? `Focused Image: ${selectedVisual.studentCaption || selectedVisual.title} (p.${selectedVisual.pageNumber})`
                      : 'Ask About a Topic Visual (optional)'}
                  </span>
                </div>
                {selectedVisual && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        onInspectCitation(
                          document.id,
                          selectedVisual.pageNumber,
                          undefined,
                          selectedVisual.id,
                        )
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:underline"
                    >
                      <Eye className="h-3 w-3" />
                      <span>Preview</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedVisualId(null)}
                      className="text-[11px] font-medium text-slate-500 hover:text-slate-800"
                    >
                      Clear
                    </button>
                  </div>
                )}
              </div>

              <div className="flex gap-2 overflow-x-auto pb-1">
                {availableVisuals.map((vis) => {
                  const isSel = vis.id === selectedVisualId;
                  return (
                    <button
                      key={vis.id}
                      type="button"
                      onClick={() => setSelectedVisualId(isSel ? null : vis.id)}
                      className={`flex shrink-0 items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left transition-colors ${
                        isSel
                          ? 'border-teal-700 bg-teal-50 text-teal-950'
                          : 'border-slate-200 bg-white text-slate-700 hover:border-teal-400'
                      }`}
                    >
                      {vis.imageDataUrl ? (
                        <img
                          src={vis.imageDataUrl}
                          alt={vis.title}
                          className="h-8 w-8 rounded border border-slate-200 object-cover shrink-0"
                        />
                      ) : (
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded border border-slate-200 bg-slate-100 text-slate-400">
                          <ImageIcon className="h-3.5 w-3.5" />
                        </div>
                      )}
                      <div className="max-w-[160px]">
                        <div className="truncate text-[11px] font-semibold">
                          {vis.studentCaption || vis.title}
                        </div>
                        <div className="font-mono text-[10px] text-slate-500 tabular-nums">
                          p.{vis.pageNumber} · {vis.sourceOrigin === 'student_uploaded' ? 'Uploaded' : 'PDF'}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {selectedVisual && (
                <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-slate-200/80 pt-2">
                  {[
                    {
                      label: 'Explain this image',
                      intentVal: 'general' as ExplanationIntent,
                      prompt: `Explain this image (${selectedVisual.studentCaption || selectedVisual.title}, p.${selectedVisual.pageNumber}) clearly based on what is visible.`,
                    },
                    {
                      label: 'Explain this algorithm step by step',
                      intentVal: 'how' as ExplanationIntent,
                      prompt: `Explain this algorithm step by step (${selectedVisual.studentCaption || selectedVisual.title}, p.${selectedVisual.pageNumber}), including branch conditions.`,
                    },
                    {
                      label: 'What does this table show?',
                      intentVal: 'clinical_significance' as ExplanationIntent,
                      prompt: `What does this table show (${selectedVisual.studentCaption || selectedVisual.title}, p.${selectedVisual.pageNumber})? Highlight key rows, values, units, and exceptions.`,
                    },
                    {
                      label: 'Why is this management step necessary?',
                      intentVal: 'why' as ExplanationIntent,
                      prompt: `Why is the management step shown in ${selectedVisual.studentCaption || selectedVisual.title} (p.${selectedVisual.pageNumber}) necessary?`,
                    },
                    {
                      label: 'Clinical significance of this figure',
                      intentVal: 'clinical_significance' as ExplanationIntent,
                      prompt: `What is the clinical significance of this figure (${selectedVisual.studentCaption || selectedVisual.title}, p.${selectedVisual.pageNumber})?`,
                    },
                  ].map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      disabled={isLoading}
                      onClick={() => {
                        setIntent(item.intentVal);
                        void askTutor(item.prompt, item.intentVal);
                      }}
                      className="rounded-md border border-teal-200 bg-white px-2.5 py-1 text-[11px] font-medium text-teal-800 hover:bg-teal-50 disabled:opacity-50"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="mb-2.5 flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-medium text-slate-500">Quick follow-ups:</span>
            {FOLLOWUP_STARTERS.map((s) => (
              <button
                key={s.label}
                type="button"
                onClick={() => {
                  setIntent(s.intent);
                  setInput(s.prefix);
                }}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-teal-400 hover:text-teal-800"
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="flex items-end gap-2.5">
            <textarea
              rows={2}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void askTutor(input);
                }
              }}
              placeholder={
                language === 'ar_en'
                  ? 'اسأل ليه أو إزاي أو إيه الأهمية الإكلينيكية...'
                  : 'Ask Why, How, or What is the clinical significance of...'
              }
              className="flex-1 resize-none rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none"
            />
            <div className="flex items-center gap-2 shrink-0">
              <VoiceRecorderButton
                disabled={isLoading}
                label="Speak"
                onTranscribed={(spoken) =>
                  setInput((prev) => (prev.trim() ? `${prev.trim()} ${spoken}` : spoken))
                }
                onError={setErrorMsg}
              />
              <button
                type="submit"
                disabled={!input.trim() || isLoading}
                className="inline-flex h-11 items-center gap-2 rounded-lg bg-teal-700 px-4 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Send className="h-4 w-4" />
                <span>Ask</span>
              </button>
            </div>
          </div>
        </form>
      </section>
    </div>
  );
};
