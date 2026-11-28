import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  FileText,
  FolderGit2,
  ImagePlus,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import {
  AnswerEvaluation,
  DocumentPage,
  Flashcard,
  MedicalDocument,
  MedicalSystemId,
  SMRQuestion,
  TopicMastery,
  TopicOutline,
  VisualElement,
  WorkspaceTab,
} from '../types';
import { MEDICAL_SYSTEMS, getMedicalSystemById } from '../data/medicalSystems';
import { extractPdfPages } from '../utils/pdfExtractor';
import { buildPreservedSourceOutline } from '../utils/sourceStructure';
import { VisualAttachmentModal } from './VisualAttachmentModal';
import { topicsApi } from '../services/api';

interface LibraryViewProps {
  documents: MedicalDocument[];
  activeDocumentId: string;
  activeTopicId: string;
  selectedSystemId: MedicalSystemId | null;
  flashcards: Flashcard[];
  evaluations: AnswerEvaluation[];
  questions: SMRQuestion[];
  masteryList: TopicMastery[];
  onSelectSystem: (systemId: MedicalSystemId | null) => void;
  onSelectTopic: (documentId: string, topicId: string) => void;
  onAddDocument: (doc: MedicalDocument) => void;
  onUpdateDocumentTopics: (documentId: string, topics: TopicOutline[]) => void;
  onUpdateDocumentMeta: (
    documentId: string,
    updates: {
      title?: string;
      subject?: string;
      primarySystemId?: MedicalSystemId;
      systemIds?: MedicalSystemId[];
    },
  ) => void;
  onReplaceDocumentContent: (
    documentId: string,
    payload: {
      title?: string;
      fileName: string;
      totalPages: number;
      pages: DocumentPage[];
      topics: TopicOutline[];
      visualElements?: VisualElement[];
      visualExtractionIncomplete?: boolean;
    },
  ) => void;
  onAddVisualElements: (documentId: string, visuals: VisualElement[]) => void;
  onDeleteDocument: (documentId: string) => void;
  onInspectPage: (documentId: string, page: number, visualElementId?: string) => void;
  onListenTopic: (document: MedicalDocument, topic: TopicOutline) => void;
  onNavigateTab: (tab: WorkspaceTab, openFsrs?: boolean) => void;
  onResetDemo: () => void;
}

type SystemFilter = 'all' | 'with_articles' | 'empty';
type ArticleFilter = 'all' | 'due' | 'studied' | 'not_started';
type ArticleSort = 'newest' | 'oldest' | 'title_asc' | 'most_due' | 'lowest_progress';

interface ArticleMetrics {
  progressPercent: number | null;
  dueReviews: number;
  completedEvaluations: number;
  totalFlashcards: number;
}

function formatUploadDate(epochMs: number): string {
  return new Date(epochMs).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  documents,
  activeDocumentId,
  activeTopicId,
  selectedSystemId,
  flashcards,
  evaluations,
  questions,
  masteryList,
  onSelectSystem,
  onSelectTopic,
  onAddDocument,
  onUpdateDocumentTopics,
  onUpdateDocumentMeta,
  onReplaceDocumentContent,
  onAddVisualElements,
  onDeleteDocument,
  onInspectPage,
  onListenTopic,
  onNavigateTab,
  onResetDemo,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const [replacingDocId, setReplacingDocId] = useState<string | null>(null);

  // Directory filters & search
  const [directorySearch, setDirectorySearch] = useState('');
  const [systemFilter, setSystemFilter] = useState<SystemFilter>('all');

  // System page search, filter, sort
  const [articleSearch, setArticleSearch] = useState('');
  const [articleFilter, setArticleFilter] = useState<ArticleFilter>('all');
  const [articleSort, setArticleSort] = useState<ArticleSort>('newest');

  // Processing & feedback states
  const [isProcessing, setIsProcessing] = useState(false);
  const [groupingDocId, setGroupingDocId] = useState<string | null>(null);
  const [progressText, setProgressText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [expandedOutlines, setExpandedOutlines] = useState<Record<string, boolean>>({});
  const [confirmDeleteDocId, setConfirmDeleteDocId] = useState<string | null>(null);

  // Write / Paste Article + Visuals Modal
  const [showPasteModal, setShowPasteModal] = useState(false);
  const [customFormat, setCustomFormat] = useState<'written' | 'pasted'>('written');
  const [customTitle, setCustomTitle] = useState('');
  const [customSubject, setCustomSubject] = useState('');
  const [customSystemId, setCustomSystemId] = useState<MedicalSystemId>('cardiovascular');
  const [customText, setCustomText] = useState('');
  const [draftVisuals, setDraftVisuals] = useState<VisualElement[]>([]);
  const [showDraftImageModal, setShowDraftImageModal] = useState(false);

  // Add Image to Existing Topic Modal
  const [imageTargetDoc, setImageTargetDoc] = useState<MedicalDocument | null>(null);

  // Rename Article Modal
  const [renameTargetDoc, setRenameTargetDoc] = useState<MedicalDocument | null>(null);
  const [renameTitle, setRenameTitle] = useState('');
  const [renameSubject, setRenameSubject] = useState('');

  // Manage Systems Modal (Multi-system explicit linking)
  const [systemsTargetDoc, setSystemsTargetDoc] = useState<MedicalDocument | null>(null);
  const [draftPrimarySystemId, setDraftPrimarySystemId] =
    useState<MedicalSystemId>('cardiovascular');
  const [draftSystemIds, setDraftSystemIds] = useState<MedicalSystemId[]>([]);

  const now = Date.now();
  const activeDoc = documents.find((d) => d.id === activeDocumentId) || documents[0];
  const activeTopic =
    activeDoc?.topics.find((t) => t.id === activeTopicId) || activeDoc?.topics[0];
  const currentSystem = selectedSystemId ? getMedicalSystemById(selectedSystemId) : null;

  // Compute learning metrics per article (single source of truth, never duplicated across systems)
  const articleMetricsMap = useMemo(() => {
    const map = new Map<string, ArticleMetrics>();
    const questionToDoc = new Map<string, string>();
    for (const q of questions) {
      questionToDoc.set(q.id, q.documentId);
    }

    for (const doc of documents) {
      const docCards = flashcards.filter((f) => f.documentId === doc.id);
      const dueReviews = docCards.filter((f) => f.nextReview <= now).length;
      const completedEvaluations = evaluations.filter(
        (ev) => questionToDoc.get(ev.questionId) === doc.id,
      ).length;

      const docMastery = masteryList.filter(
        (m) => m.documentId === doc.id && m.attemptsCount > 0,
      );
      let progressPercent: number | null = null;
      if (docMastery.length > 0) {
        const sum = docMastery.reduce(
          (acc, m) =>
            acc +
            (m.remembering + m.understanding + m.clinicalApplication + m.longTermRetention) / 4,
          0,
        );
        progressPercent = Math.round(sum / docMastery.length);
      }

      map.set(doc.id, {
        progressPercent,
        dueReviews,
        completedEvaluations,
        totalFlashcards: docCards.length,
      });
    }
    return map;
  }, [documents, flashcards, evaluations, questions, masteryList, now]);

  // Helper to get docs belonging to a system
  const getSystemDocuments = (sysId: MedicalSystemId) =>
    documents.filter((d) => (d.systemIds || [d.primarySystemId]).includes(sysId));

  const storePreservedDocument = (params: {
    title: string;
    subject: string;
    fileName: string;
    sourceFormat: 'pdf' | 'written' | 'pasted';
    systemId: MedicalSystemId;
    pages: DocumentPage[];
    totalPages: number;
    visualElements?: VisualElement[];
    visualExtractionIncomplete?: boolean;
  }) => {
    const docId = `doc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const preservedOutline = buildPreservedSourceOutline(
      docId,
      params.title,
      params.subject,
      params.pages,
    );

    const newDoc: MedicalDocument = {
      id: docId,
      title: params.title,
      subject: params.subject || getMedicalSystemById(params.systemId).name,
      fileName: params.fileName,
      sourceFormat: params.sourceFormat,
      primarySystemId: params.systemId,
      systemIds: [params.systemId],
      totalPages: params.totalPages,
      pages: params.pages,
      topics: preservedOutline,
      visualElements: params.visualElements,
      visualExtractionIncomplete: params.visualExtractionIncomplete,
      createdAt: Date.now(),
    };

    onAddDocument(newDoc);
    onSelectTopic(newDoc.id, preservedOutline[0].id);
    setExpandedOutlines((prev) => ({ ...prev, [newDoc.id]: true }));
  };

  // Upload PDF directly into the currently selected system
  const handleFileUpload = async (file: File, targetSystemId: MedicalSystemId) => {
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setErrorMsg('Please upload a PDF file (.pdf).');
      return;
    }
    setErrorMsg('');
    setIsProcessing(true);
    setProgressText('Extracting pages, figures, tables, & preserving original headings...');

    try {
      const { pages, totalPages, visualElements, visualExtractionIncomplete } =
        await extractPdfPages(file, (prog) => {
          setProgressText(prog.status);
        });

      const cleanTitle = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ');
      const sys = getMedicalSystemById(targetSystemId);
      storePreservedDocument({
        title: cleanTitle,
        subject: sys.name,
        fileName: file.name,
        sourceFormat: 'pdf',
        systemId: targetSystemId,
        pages,
        totalPages,
        visualElements,
        visualExtractionIncomplete,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'PDF processing failed.');
    } finally {
      setIsProcessing(false);
      setProgressText('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // Replace an existing article's PDF file in-place (keeps system memberships & ID)
  const handleReplacePdf = async (file: File, targetDocId: string) => {
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setErrorMsg('Please upload a PDF file (.pdf) to replace this article.');
      return;
    }
    const existing = documents.find((d) => d.id === targetDocId);
    if (!existing) return;

    setErrorMsg('');
    setIsProcessing(true);
    setProgressText(`Replacing "${existing.title}" & preserving new headings...`);

    try {
      const { pages, totalPages, visualElements, visualExtractionIncomplete } =
        await extractPdfPages(file, (prog) => {
          setProgressText(prog.status);
        });

      const preservedOutline = buildPreservedSourceOutline(
        existing.id,
        existing.title,
        existing.subject,
        pages,
      );

      onReplaceDocumentContent(existing.id, {
        fileName: file.name,
        totalPages,
        pages,
        topics: preservedOutline,
        visualElements,
        visualExtractionIncomplete,
      });
      setExpandedOutlines((prev) => ({ ...prev, [existing.id]: true }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Article replacement failed.');
    } finally {
      setIsProcessing(false);
      setReplacingDocId(null);
      setProgressText('');
      if (replaceInputRef.current) replaceInputRef.current.value = '';
    }
  };

  const buildCustomDraftPages = (rawInput: string): DocumentPage[] => {
    const raw = rawInput.trim();
    if (!raw) {
      return [
        {
          pageNumber: 1,
          text: customTitle.trim() || 'Visual Reference Topic',
          sectionHint: customTitle.trim() || 'Topic Content',
        },
      ];
    }
    const chunks: string[] = [];
    let cursor = 0;
    while (cursor < raw.length) {
      let end = Math.min(raw.length, cursor + 2200);
      if (end < raw.length) {
        const breakIdx = raw.lastIndexOf('\n', end);
        if (breakIdx > cursor + 1000) end = breakIdx;
      }
      chunks.push(raw.slice(cursor, end).trim());
      cursor = end;
    }

    return chunks.map((text, idx) => ({
      pageNumber: idx + 1,
      text,
      sectionHint: text.split('\n')[0]?.slice(0, 75),
    }));
  };

  const handleCreateFromPaste = (e: React.FormEvent) => {
    e.preventDefault();
    if (!customTitle.trim() || (!customText.trim() && draftVisuals.length === 0)) return;
    setErrorMsg('');
    setShowPasteModal(false);

    const pages = buildCustomDraftPages(customText);
    const sys = getMedicalSystemById(customSystemId);
    storePreservedDocument({
      title: customTitle.trim(),
      subject: customSubject.trim() || sys.name,
      fileName: `${customTitle.trim().replace(/\s+/g, '_')}.txt`,
      sourceFormat: customFormat,
      systemId: customSystemId,
      pages,
      totalPages: pages.length,
      visualElements: draftVisuals.length > 0 ? draftVisuals : undefined,
    });

    setCustomTitle('');
    setCustomSubject('');
    setCustomText('');
    setDraftVisuals([]);
  };

  // Explicit, student-initiated optional topic grouping only (never automatic)
  const handleOptionalGroupByTopics = async (doc: MedicalDocument) => {
    setErrorMsg('');
    setGroupingDocId(doc.id);
    try {
      const data = await topicsApi.analyze({
        documentId: doc.id,
        title: doc.title,
        subject: doc.subject,
        pages: doc.pages,
      });
      const existingOriginal = doc.topics.filter((t) => t.structureKind !== 'ai_grouped');
      const optionalGroupings: TopicOutline[] = (data.topics || []).map((t, idx) => ({
        ...t,
        id: `ai_group_${doc.id}_${idx + 1}`,
        structureKind: 'ai_grouped',
      }));
      onUpdateDocumentTopics(doc.id, [...existingOriginal, ...optionalGroupings]);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Optional topic grouping failed.');
    } finally {
      setGroupingDocId(null);
    }
  };

  const launchModuleOnArticle = (
    doc: MedicalDocument,
    tab: WorkspaceTab,
    openFsrs = false,
  ) => {
    const fullUnit =
      doc.topics.find((t) => t.structureKind === 'full_article') || doc.topics[0];
    if (doc.id !== activeDoc?.id && fullUnit) {
      onSelectTopic(doc.id, fullUnit.id);
    }
    onNavigateTab(tab, openFsrs);
  };

  const openRenameModal = (doc: MedicalDocument) => {
    setRenameTargetDoc(doc);
    setRenameTitle(doc.title);
    setRenameSubject(doc.subject);
  };

  const submitRename = (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameTargetDoc || !renameTitle.trim()) return;
    onUpdateDocumentMeta(renameTargetDoc.id, {
      title: renameTitle.trim(),
      subject: renameSubject.trim() || renameTargetDoc.subject,
    });
    setRenameTargetDoc(null);
  };

  const openSystemsModal = (doc: MedicalDocument) => {
    const existing = doc.systemIds?.length ? doc.systemIds : [doc.primarySystemId];
    setSystemsTargetDoc(doc);
    setDraftPrimarySystemId(doc.primarySystemId);
    setDraftSystemIds(existing);
  };

  const toggleDraftSystem = (sysId: MedicalSystemId) => {
    setDraftSystemIds((prev) => {
      if (prev.includes(sysId)) {
        if (prev.length === 1) return prev; // Must belong to at least one system
        const next = prev.filter((id) => id !== sysId);
        if (draftPrimarySystemId === sysId) {
          setDraftPrimarySystemId(next[0]);
        }
        return next;
      }
      return [...prev, sysId];
    });
  };

  const submitSystemMemberships = (e: React.FormEvent) => {
    e.preventDefault();
    if (!systemsTargetDoc || draftSystemIds.length === 0) return;
    const ensuredSystemIds = draftSystemIds.includes(draftPrimarySystemId)
      ? draftSystemIds
      : [draftPrimarySystemId, ...draftSystemIds];
    onUpdateDocumentMeta(systemsTargetDoc.id, {
      primarySystemId: draftPrimarySystemId,
      systemIds: ensuredSystemIds,
    });
    setSystemsTargetDoc(null);
  };

  // Search across uploaded content when on the Directory view
  const directorySearchMatches = useMemo(() => {
    const q = directorySearch.trim().toLowerCase();
    if (!q) return [];
    return documents.flatMap((doc) =>
      doc.pages
        .filter(
          (p) =>
            p.text.toLowerCase().includes(q) ||
            doc.title.toLowerCase().includes(q),
        )
        .slice(0, 3)
        .map((p) => {
          const idx = p.text.toLowerCase().indexOf(q);
          const start = Math.max(0, idx - 60);
          const snippet =
            idx >= 0
              ? p.text.slice(start, start + 170).replace(/\s+/g, ' ')
              : p.text.slice(0, 170).replace(/\s+/g, ' ');
          return { doc, page: p.pageNumber, snippet };
        }),
    );
  }, [directorySearch, documents]);

  // Filtered systems for Directory
  const filteredSystems = useMemo(() => {
    const q = directorySearch.trim().toLowerCase();
    return MEDICAL_SYSTEMS.filter((sys) => {
      const sysDocs = getSystemDocuments(sys.id);
      if (systemFilter === 'with_articles' && sysDocs.length === 0) return false;
      if (systemFilter === 'empty' && sysDocs.length > 0) return false;
      if (!q) return true;
      const matchesSystem =
        sys.name.toLowerCase().includes(q) ||
        sys.description.toLowerCase().includes(q) ||
        String(sys.number).padStart(2, '0').includes(q);
      const matchesArticleTitle = sysDocs.some((d) =>
        d.title.toLowerCase().includes(q),
      );
      return matchesSystem || matchesArticleTitle;
    });
  }, [directorySearch, systemFilter, documents]);

  const systemsWithArticlesCount = MEDICAL_SYSTEMS.filter(
    (s) => getSystemDocuments(s.id).length > 0,
  ).length;

  // Filtered & sorted articles inside the currently opened System Page
  const systemArticles = useMemo(() => {
    if (!currentSystem) return [];
    const baseDocs = documents.filter((d) =>
      (d.systemIds || [d.primarySystemId]).includes(currentSystem.id),
    );
    const q = articleSearch.trim().toLowerCase();

    const filtered = baseDocs.filter((doc) => {
      const metrics = articleMetricsMap.get(doc.id);
      if (articleFilter === 'due' && (!metrics || metrics.dueReviews === 0)) {
        return false;
      }
      if (
        articleFilter === 'studied' &&
        (!metrics || (metrics.progressPercent === null && metrics.completedEvaluations === 0))
      ) {
        return false;
      }
      if (
        articleFilter === 'not_started' &&
        metrics &&
        (metrics.progressPercent !== null || metrics.completedEvaluations > 0)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        doc.title.toLowerCase().includes(q) ||
        doc.fileName.toLowerCase().includes(q) ||
        doc.subject.toLowerCase().includes(q) ||
        doc.pages.some((p) => p.text.toLowerCase().includes(q))
      );
    });

    return [...filtered].sort((a, b) => {
      const mA = articleMetricsMap.get(a.id);
      const mB = articleMetricsMap.get(b.id);
      if (articleSort === 'oldest') return a.createdAt - b.createdAt;
      if (articleSort === 'title_asc') return a.title.localeCompare(b.title);
      if (articleSort === 'most_due') {
        return (mB?.dueReviews || 0) - (mA?.dueReviews || 0);
      }
      if (articleSort === 'lowest_progress') {
        return (mA?.progressPercent ?? -1) - (mB?.progressPercent ?? -1);
      }
      return b.createdAt - a.createdAt;
    });
  }, [
    currentSystem,
    documents,
    articleSearch,
    articleFilter,
    articleSort,
    articleMetricsMap,
  ]);

  // Shared hidden file inputs
  const hiddenFileInputs = (
    <>
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,application/pdf"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          const targetSys = currentSystem?.id || 'general_medicine';
          if (file) void handleFileUpload(file, targetSys);
        }}
      />
      <input
        ref={replaceInputRef}
        type="file"
        accept=".pdf,application/pdf"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file && replacingDocId) {
            void handleReplacePdf(file, replacingDocId);
          }
        }}
      />
    </>
  );

  return (
    <div className="space-y-8">
      {hiddenFileInputs}

      {isProcessing && progressText && (
        <div className="flex items-center gap-2.5 rounded-lg border border-teal-200 bg-teal-50/70 px-4 py-3 text-xs font-medium text-teal-900">
          <Loader2 className="h-4 w-4 animate-spin text-teal-700" />
          <span>{progressText}</span>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-center justify-between gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
            <span>{errorMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setErrorMsg('')}
            className="text-red-700 hover:text-red-900"
            aria-label="Dismiss error"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* ===================================================================
          VIEW 1: MEDICAL SYSTEMS DIRECTORY (23 PREDEFINED SYSTEMS)
         =================================================================== */}
      {!currentSystem ? (
        <>
          {/* Top Overview & Active Article Quick Resume */}
          <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
              <p className="text-xs font-medium text-teal-700">
                Module A · System-Based Medical Library
              </p>
              <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900">
                Organize &amp; study your sources by medical system
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600">
                Open any of the 23 predefined medical systems and specialties to upload your PDFs,
                preserve exact headings and page citations, and launch AI Tutor, Teach AI, Recall,
                and FSRS directly on your chosen article.
              </p>

              <div className="mt-5 flex flex-wrap items-center gap-3 text-xs text-slate-600">
                <span>
                  <strong className="font-mono text-slate-900 tabular-nums">23</strong> Medical
                  Systems
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  <strong className="font-mono text-slate-900 tabular-nums">
                    {documents.length}
                  </strong>{' '}
                  {documents.length === 1 ? 'Uploaded Article' : 'Uploaded Articles'}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  <strong className="font-mono text-slate-900 tabular-nums">
                    {systemsWithArticlesCount}
                  </strong>{' '}
                  Active Systems
                </span>

                <button
                  type="button"
                  onClick={onResetDemo}
                  className="ml-auto text-xs font-medium text-slate-500 underline-offset-4 hover:text-slate-800 hover:underline whitespace-nowrap shrink-0"
                >
                  Reset Sample Data
                </button>
              </div>
            </div>

            {/* Active Study Scope Summary */}
            <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5">
              {activeDoc && activeTopic ? (
                <>
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                      <span>
                        {getMedicalSystemById(activeDoc.primarySystemId).name}
                      </span>
                      <span className="font-mono tabular-nums">
                        pp. {activeTopic.pageStart}–{activeTopic.pageEnd}
                      </span>
                    </div>
                    <h2 className="mt-1.5 text-lg font-semibold text-slate-900">
                      {activeDoc.title}
                    </h2>
                    <p className="mt-1 text-xs text-slate-500">
                      Active scope:{' '}
                      <span className="font-medium text-slate-700">{activeTopic.title}</span>
                    </p>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                    <button
                      type="button"
                      onClick={() => onNavigateTab('tutor')}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0"
                    >
                      <span>AI Tutor</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigateTab('teach')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-teal-700 bg-teal-50/60 px-3 py-2 text-xs font-medium text-teal-800 transition-colors hover:bg-teal-100/70 whitespace-nowrap shrink-0"
                    >
                      <span>Teach AI</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigateTab('recall')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      <span>Recall &amp; Challenge</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onListenTopic(activeDoc, activeTopic)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-teal-600 hover:text-teal-800 whitespace-nowrap shrink-0"
                    >
                      <Volume2 className="h-3.5 w-3.5 text-teal-700" />
                      <span>Listen</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onInspectPage(activeDoc.id, activeTopic.pageStart)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      <span>Read</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setImageTargetDoc(activeDoc)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50/50 px-3 py-2 text-xs font-medium text-teal-800 transition-colors hover:bg-teal-100/70 whitespace-nowrap shrink-0"
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      <span>Add Image</span>
                    </button>
                  </div>
                </>
              ) : (
                <div className="py-4">
                  <h2 className="text-base font-semibold text-slate-900">No Active Article</h2>
                  <p className="mt-1 text-sm text-slate-500">
                    Select any medical system below to upload your first medical article.
                  </p>
                </div>
              )}
            </div>
          </section>

          {/* Search Systems & Content Toolbar */}
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
                {(
                  [
                    { id: 'all', label: 'All Systems (23)' },
                    { id: 'with_articles', label: `With Articles (${systemsWithArticlesCount})` },
                    { id: 'empty', label: `Empty (${23 - systemsWithArticlesCount})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSystemFilter(tab.id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      systemFilter === tab.id
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full lg:w-96">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={directorySearch}
                  onChange={(e) => setDirectorySearch(e.target.value)}
                  placeholder="Search medical system, article title, or page text..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {directorySearch.trim() && directorySearchMatches.length > 0 && (
              <div className="mt-4 divide-y divide-slate-100 border-t border-slate-100">
                {directorySearchMatches.map((m, idx) => (
                  <div
                    key={`${m.doc.id}_${m.page}_${idx}`}
                    className="flex flex-col justify-between gap-2 py-3 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-medium text-slate-800">{m.doc.title}</span>
                        <span aria-hidden="true">·</span>
                        <span>{getMedicalSystemById(m.doc.primarySystemId).name}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-teal-700 tabular-nums">Page {m.page}</span>
                      </div>
                      <p className="mt-1 truncate text-sm text-slate-600">…{m.snippet}…</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onSelectSystem(m.doc.primarySystemId)}
                        className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Open System
                      </button>
                      <button
                        type="button"
                        onClick={() => onInspectPage(m.doc.id, m.page)}
                        className="rounded-md border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-teal-800 hover:bg-slate-50"
                      >
                        Inspect Page
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 23 Predefined Medical Systems Grid */}
          <section className="space-y-4">
            <div className="flex items-baseline justify-between">
              <h2 className="text-lg font-semibold text-slate-900">
                Medical Systems &amp; Specialties
              </h2>
              <span className="font-mono text-xs text-slate-500 tabular-nums">
                {filteredSystems.length} shown
              </span>
            </div>

            {filteredSystems.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
                <p className="text-sm font-medium text-slate-700">
                  No medical systems match your current filter.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setDirectorySearch('');
                    setSystemFilter('all');
                  }}
                  className="mt-3 rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Show All 23 Systems
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {filteredSystems.map((sys) => {
                  const sysDocs = getSystemDocuments(sys.id);
                  const sysDueCount = sysDocs.reduce(
                    (acc, d) => acc + (articleMetricsMap.get(d.id)?.dueReviews || 0),
                    0,
                  );
                  const sysEvalCount = sysDocs.reduce(
                    (acc, d) => acc + (articleMetricsMap.get(d.id)?.completedEvaluations || 0),
                    0,
                  );
                  const containsActiveDoc =
                    activeDoc &&
                    (activeDoc.systemIds || [activeDoc.primarySystemId]).includes(sys.id);

                  return (
                    <button
                      key={sys.id}
                      type="button"
                      onClick={() => {
                        setArticleSearch('');
                        setArticleFilter('all');
                        onSelectSystem(sys.id);
                      }}
                      className={`group flex flex-col justify-between rounded-xl border bg-white p-5 text-left transition-colors hover:border-teal-600 ${
                        containsActiveDoc ? 'border-teal-600' : 'border-slate-200'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                          <span className="font-mono font-semibold text-teal-700 tabular-nums">
                            {String(sys.number).padStart(2, '0')}
                          </span>
                          <span>{sys.group}</span>
                        </div>
                        <h3 className="mt-1.5 text-base font-semibold text-slate-900 group-hover:text-teal-800">
                          {sys.name}
                        </h3>
                        <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600">
                          {sys.description}
                        </p>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                        <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
                          <span
                            className={
                              sysDocs.length > 0 ? 'font-semibold text-slate-900' : 'text-slate-400'
                            }
                          >
                            {sysDocs.length}{' '}
                            {sysDocs.length === 1 ? 'article' : 'articles'}
                          </span>
                          {sysDueCount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-amber-700">{sysDueCount} due</span>
                            </>
                          )}
                          {sysEvalCount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-teal-700">{sysEvalCount} evals</span>
                            </>
                          )}
                        </div>
                        <span className="inline-flex items-center gap-1 font-medium text-teal-700">
                          <span>Open</span>
                          <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </>
      ) : (
        /* ===================================================================
           VIEW 2: DEDICATED MEDICAL SYSTEM PAGE
           =================================================================== */
        <>
          {/* Breadcrumb & Quick System Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onSelectSystem(null)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>All Medical Systems (23)</span>
            </button>

            <div className="flex items-center gap-2">
              <label htmlFor="system-switcher" className="text-xs font-medium text-slate-500">
                Switch System:
              </label>
              <select
                id="system-switcher"
                value={currentSystem.id}
                onChange={(e) => {
                  setArticleSearch('');
                  setArticleFilter('all');
                  onSelectSystem(e.target.value as MedicalSystemId);
                }}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus:border-teal-600 focus:outline-none"
              >
                {MEDICAL_SYSTEMS.map((sys) => (
                  <option key={sys.id} value={sys.id}>
                    {String(sys.number).padStart(2, '0')}. {sys.name} (
                    {getSystemDocuments(sys.id).length})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Dedicated System Header */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
              <div className="max-w-2xl">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-mono font-semibold text-teal-700 tabular-nums">
                    System {String(currentSystem.number).padStart(2, '0')} of 23
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{currentSystem.group}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">
                    {getSystemDocuments(currentSystem.id).length}{' '}
                    {getSystemDocuments(currentSystem.id).length === 1
                      ? 'article'
                      : 'articles'}
                  </span>
                </div>
                <h1 className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900">
                  {currentSystem.name}
                </h1>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  {currentSystem.description}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap"
                >
                  {isProcessing ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4" />
                  )}
                  <span>Add Article (PDF)</span>
                </button>

                <button
                  type="button"
                  disabled={isProcessing}
                  onClick={() => {
                    setCustomSystemId(currentSystem.id);
                    setCustomSubject(currentSystem.name);
                    setDraftVisuals([]);
                    setShowPasteModal(true);
                  }}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap"
                >
                  <Plus className="h-4 w-4" />
                  <span>Write / Paste Topic</span>
                </button>
              </div>
            </div>
          </section>

          {/* Article Search, Filtering & Sorting */}
          <section className="rounded-xl border border-slate-200 bg-white p-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
                {(
                  [
                    { id: 'all', label: 'All Articles' },
                    { id: 'due', label: 'Due Reviews' },
                    { id: 'studied', label: 'In Progress' },
                    { id: 'not_started', label: 'Not Started' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setArticleFilter(tab.id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      articleFilter === tab.id
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={articleSearch}
                    onChange={(e) => setArticleSearch(e.target.value)}
                    placeholder={`Search in ${currentSystem.name}...`}
                    className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:bg-white focus:outline-none"
                  />
                </div>

                <select
                  aria-label="Sort articles"
                  value={articleSort}
                  onChange={(e) => setArticleSort(e.target.value as ArticleSort)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 focus:border-teal-600 focus:outline-none"
                >
                  <option value="newest">Newest Uploaded</option>
                  <option value="oldest">Oldest Uploaded</option>
                  <option value="title_asc">Title A–Z</option>
                  <option value="most_due">Most Due Reviews</option>
                  <option value="lowest_progress">Lowest Progress</option>
                </select>
              </div>
            </div>
          </section>

          {/* Uploaded Articles List inside this System */}
          {systemArticles.length === 0 ? (
            <section className="rounded-xl border border-slate-200 bg-white p-12 text-center">
              <FileText className="mx-auto h-9 w-9 text-slate-400" />
              <h2 className="mt-3 text-base font-semibold text-slate-900">
                {getSystemDocuments(currentSystem.id).length === 0
                  ? `No articles in ${currentSystem.name} yet`
                  : 'No articles match your search or filter'}
              </h2>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
                {getSystemDocuments(currentSystem.id).length === 0
                  ? `Upload your own medical PDFs or paste lecture notes into ${currentSystem.name}. Original headings and page citations are preserved verbatim.`
                  : 'Clear the search box or switch the filter above to view all articles in this system.'}
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-2.5">
                {getSystemDocuments(currentSystem.id).length === 0 ? (
                  <>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-xs font-medium text-white hover:bg-teal-800"
                    >
                      <Upload className="h-4 w-4" />
                      <span>Upload First PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setCustomSystemId(currentSystem.id);
                        setCustomSubject(currentSystem.name);
                        setDraftVisuals([]);
                        setShowPasteModal(true);
                      }}
                      className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Plus className="h-4 w-4" />
                      <span>Write / Paste Topic</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setArticleSearch('');
                      setArticleFilter('all');
                    }}
                    className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Reset Filters
                  </button>
                )}
              </div>
            </section>
          ) : (
            <section className="space-y-4">
              {systemArticles.map((doc) => {
                const isDocActive = doc.id === activeDoc?.id;
                const metrics = articleMetricsMap.get(doc.id) || {
                  progressPercent: null,
                  dueReviews: 0,
                  completedEvaluations: 0,
                  totalFlashcards: 0,
                };
                const isOutlineOpen = Boolean(expandedOutlines[doc.id] || isDocActive);
                const hasAiGrouped = doc.topics.some((t) => t.structureKind === 'ai_grouped');
                const linkedSystems = (doc.systemIds || [doc.primarySystemId]).filter(
                  (id) => id !== currentSystem.id,
                );
                const fullArticleUnit =
                  doc.topics.find((t) => t.structureKind === 'full_article') || doc.topics[0];

                return (
                  <article
                    key={doc.id}
                    className={`rounded-xl border bg-white p-6 transition-colors ${
                      isDocActive ? 'border-teal-600' : 'border-slate-200'
                    }`}
                  >
                    {/* Header Row: Metadata + Title + Management Controls */}
                    <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span>Uploaded {formatUploadDate(doc.createdAt)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{doc.totalPages} pages</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">
                            {metrics.progressPercent !== null
                              ? `${metrics.progressPercent}% mastery`
                              : 'Not studied yet'}
                          </span>
                          {metrics.dueReviews > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono font-medium text-amber-700 tabular-nums">
                                {metrics.dueReviews} due
                              </span>
                            </>
                          )}
                          {metrics.completedEvaluations > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono text-teal-700 tabular-nums">
                                {metrics.completedEvaluations}{' '}
                                {metrics.completedEvaluations === 1 ? 'eval' : 'evals'}
                              </span>
                            </>
                          )}
                          {doc.visualElements && doc.visualElements.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <button
                                type="button"
                                onClick={() =>
                                  onInspectPage(
                                    doc.id,
                                    doc.visualElements![0].pageNumber,
                                    doc.visualElements![0].id,
                                  )
                                }
                                className="font-mono font-medium text-teal-700 hover:underline tabular-nums"
                              >
                                {doc.visualElements.length}{' '}
                                {doc.visualElements.length === 1 ? 'visual' : 'visuals'}
                              </button>
                            </>
                          )}
                          {doc.visualElements?.some(
                            (v) => v.needsVerification && !v.verifiedByStudent,
                          ) && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono font-medium text-amber-700 tabular-nums">
                                {
                                  doc.visualElements.filter(
                                    (v) => v.needsVerification && !v.verifiedByStudent,
                                  ).length
                                }{' '}
                                needs verification
                              </span>
                            </>
                          )}
                          {doc.visualExtractionIncomplete && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-amber-700">
                                Incomplete visuals
                              </span>
                            </>
                          )}
                          {doc.isSample && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-teal-700">Sample Source</span>
                            </>
                          )}
                        </div>

                        <h2 className="mt-1.5 text-lg font-semibold text-slate-900">{doc.title}</h2>

                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono text-slate-400">{doc.fileName}</span>
                          {linkedSystems.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>
                                Also in:{' '}
                                {linkedSystems
                                  .map((id) => getMedicalSystemById(id).name)
                                  .join(', ')}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Explicit Article Management Buttons */}
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setImageTargetDoc(doc)}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50/50 px-2.5 text-xs font-medium text-teal-800 hover:bg-teal-100/70"
                        >
                          <ImagePlus className="h-3.5 w-3.5" />
                          <span>Add Image</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openRenameModal(doc)}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>Rename</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setReplacingDocId(doc.id);
                            replaceInputRef.current?.click();
                          }}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>Replace</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => openSystemsModal(doc)}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <FolderGit2 className="h-3.5 w-3.5" />
                          <span>Systems</span>
                        </button>

                        {confirmDeleteDocId === doc.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                onDeleteDocument(doc.id);
                                setConfirmDeleteDocId(null);
                              }}
                              className="inline-flex h-8 items-center rounded-lg bg-red-600 px-2.5 text-xs font-medium text-white hover:bg-red-700"
                            >
                              Confirm Delete
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteDocId(null)}
                              className="inline-flex h-8 items-center rounded-lg border border-slate-200 px-2 text-xs font-medium text-slate-600 hover:bg-slate-50"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteDocId(doc.id)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                            aria-label={`Delete ${doc.title}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Direct Learning Module Launchers */}
                    <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                      <button
                        type="button"
                        onClick={() => launchModuleOnArticle(doc, 'tutor')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap"
                      >
                        <span>AI Tutor</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => launchModuleOnArticle(doc, 'teach')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-teal-700 bg-teal-50/60 px-3 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-100/70 whitespace-nowrap"
                      >
                        <span>Teach AI</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => launchModuleOnArticle(doc, 'recall')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        <span>Recall &amp; Challenge</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => launchModuleOnArticle(doc, 'mastery', true)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        <span>FSRS &amp; Mastery</span>
                      </button>
                      {fullArticleUnit && (
                        <button
                          type="button"
                          onClick={() => onListenTopic(doc, fullArticleUnit)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-teal-600 hover:text-teal-800 whitespace-nowrap"
                        >
                          <Volume2 className="h-3.5 w-3.5 text-teal-700" />
                          <span>Listen</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onInspectPage(doc.id, 1)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        <BookOpen className="h-3.5 w-3.5" />
                        <span>Inspect Pages</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          setExpandedOutlines((prev) => ({
                            ...prev,
                            [doc.id]: !isOutlineOpen,
                          }))
                        }
                        className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
                      >
                        <span>
                          {isOutlineOpen ? 'Hide Sections' : `Original Sections (${doc.topics.length})`}
                        </span>
                        {isOutlineOpen ? (
                          <ChevronUp className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>

                    {/* Preserved Original Outline (Hairline rows — zero nested cards) */}
                    {isOutlineOpen && (
                      <div className="mt-4 border-t border-slate-100 pt-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
                          <span className="text-xs font-medium text-slate-500">
                            Original Source Outline (Preserved Sequence)
                          </span>
                          {!hasAiGrouped && (
                            <button
                              type="button"
                              disabled={groupingDocId === doc.id}
                              onClick={() => void handleOptionalGroupByTopics(doc)}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-teal-800 disabled:opacity-50"
                            >
                              {groupingDocId === doc.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Sparkles className="h-3 w-3" />
                              )}
                              <span>Optional: Group Topics (AI)</span>
                            </button>
                          )}
                        </div>

                        <div className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
                          {doc.topics.map((unit) => {
                            const isSelected = unit.id === activeTopic?.id;
                            const kindLabel =
                              unit.structureKind === 'ai_grouped'
                                ? 'Optional AI Grouping'
                                : unit.structureKind === 'original_section'
                                  ? 'Original Section'
                                  : 'Full Original Article';

                            return (
                              <div
                                key={unit.id}
                                className={`flex flex-col justify-between gap-2 py-2.5 sm:flex-row sm:items-center ${
                                  isSelected ? 'bg-teal-50/40 px-2' : 'px-1'
                                }`}
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    {isSelected && (
                                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-teal-700" />
                                    )}
                                    <span
                                      className={`truncate text-xs text-slate-900 ${
                                        unit.sectionLevel === 2
                                          ? 'pl-3 font-medium'
                                          : 'font-semibold'
                                      }`}
                                    >
                                      {unit.title}
                                    </span>
                                  </div>
                                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                                    <span className="text-teal-800">{kindLabel}</span>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono tabular-nums">
                                      pp. {unit.pageStart}–{unit.pageEnd}
                                    </span>
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => onSelectTopic(doc.id, unit.id)}
                                  className={`shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                                    isSelected
                                      ? 'bg-teal-700 text-white'
                                      : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                  }`}
                                >
                                  {isSelected
                                    ? 'Active Scope'
                                    : unit.structureKind === 'original_section'
                                      ? 'Study Section'
                                      : 'Study Full Article'}
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </section>
          )}
        </>
      )}

      {/* ===================================================================
          MODAL 1: WRITE / PASTE TOPIC WITH UNIVERSAL IMAGE ATTACHMENT
         =================================================================== */}
      {showPasteModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2 className="text-lg font-semibold text-slate-900">
              Write or Paste Medical Topic
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Write directly inside MedMind or paste structured notes, and optionally attach
              algorithms, tables, or clinical images into specific paragraphs.
            </p>

            <form onSubmit={handleCreateFromPaste} className="mt-4 space-y-4">
              <div className="inline-flex rounded-lg bg-slate-100 p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setCustomFormat('written')}
                  className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                    customFormat === 'written'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Write Directly
                </button>
                <button
                  type="button"
                  onClick={() => setCustomFormat('pasted')}
                  className={`rounded-md px-3 py-1.5 font-medium transition-colors ${
                    customFormat === 'pasted'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Paste Content
                </button>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Article / Topic Title
                  </label>
                  <input
                    type="text"
                    required
                    value={customTitle}
                    onChange={(e) => setCustomTitle(e.target.value)}
                    placeholder="e.g., Diabetic Ketoacidosis"
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">
                    Medical System
                  </label>
                  <select
                    value={customSystemId}
                    onChange={(e) => setCustomSystemId(e.target.value as MedicalSystemId)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                  >
                    {MEDICAL_SYSTEMS.map((sys) => (
                      <option key={sys.id} value={sys.id}>
                        {String(sys.number).padStart(2, '0')}. {sys.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Written Content (separate paragraphs with blank lines for inline image placement)
                </label>
                <textarea
                  rows={8}
                  value={customText}
                  onChange={(e) => setCustomText(e.target.value)}
                  placeholder="Write or paste original headings, paragraphs, diagnostics, and management..."
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>

              {/* Attach Images During Topic Creation */}
              <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-slate-800">
                      Topic Images &amp; Visuals ({draftVisuals.length})
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Attach algorithms, tables, radiological images, or diagrams directly to this
                      topic before saving.
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowDraftImageModal(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-teal-700 bg-white px-3 py-1.5 text-xs font-medium text-teal-800 hover:bg-teal-50"
                  >
                    <ImagePlus className="h-3.5 w-3.5" />
                    <span>Add Images</span>
                  </button>
                </div>

                {draftVisuals.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2.5 border-t border-slate-200 pt-3">
                    {draftVisuals.map((vis) => (
                      <div
                        key={vis.id}
                        className="flex items-center gap-2 rounded-md border border-slate-200 bg-white p-1.5 pr-2 text-xs"
                      >
                        {vis.imageDataUrl && (
                          <img
                            src={vis.imageDataUrl}
                            alt={vis.studentCaption || vis.title}
                            className="h-9 w-9 rounded object-cover"
                          />
                        )}
                        <div className="max-w-[150px]">
                          <div className="truncate font-medium text-slate-800">
                            {vis.studentCaption || vis.title}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            Page {vis.pageNumber} ·{' '}
                            {typeof vis.placementAfterParagraphIndex === 'number' &&
                            vis.placementAfterParagraphIndex >= 0
                              ? `After Para ${vis.placementAfterParagraphIndex + 1}`
                              : 'Section top'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftVisuals((prev) => prev.filter((v) => v.id !== vis.id))
                          }
                          className="text-slate-400 hover:text-red-600"
                          aria-label="Remove staged image"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowPasteModal(false);
                    setDraftVisuals([]);
                  }}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!customTitle.trim() || (!customText.trim() && draftVisuals.length === 0)}
                  className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50"
                >
                  Create Topic ({draftVisuals.length} {draftVisuals.length === 1 ? 'image' : 'images'})
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showDraftImageModal && (
        <VisualAttachmentModal
          isOpen
          documentTitle={customTitle.trim() || 'New Medical Topic'}
          pages={buildCustomDraftPages(customText)}
          existingVisuals={draftVisuals}
          onClose={() => setShowDraftImageModal(false)}
          onAttachVisuals={(newVisuals) => {
            setDraftVisuals((prev) => [...prev, ...newVisuals]);
            setShowDraftImageModal(false);
          }}
        />
      )}

      {imageTargetDoc && (
        <VisualAttachmentModal
          isOpen
          documentTitle={imageTargetDoc.title}
          pages={imageTargetDoc.pages}
          topics={imageTargetDoc.topics}
          existingVisuals={imageTargetDoc.visualElements || []}
          onClose={() => setImageTargetDoc(null)}
          onAttachVisuals={(newVisuals) => {
            onAddVisualElements(imageTargetDoc.id, newVisuals);
            setImageTargetDoc(null);
          }}
        />
      )}

      {/* ===================================================================
          MODAL 2: RENAME ARTICLE
         =================================================================== */}
      {renameTargetDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2 className="text-base font-semibold text-slate-900">Rename Medical Article</h2>
            <p className="mt-1 text-xs text-slate-500">
              Updates the article label in your library without modifying original page content or
              learning history.
            </p>
            <form onSubmit={submitRename} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700">Article Title</label>
                <input
                  type="text"
                  required
                  value={renameTitle}
                  onChange={(e) => setRenameTitle(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Reference / Subtitle
                </label>
                <input
                  type="text"
                  value={renameSubject}
                  onChange={(e) => setRenameSubject(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRenameTargetDoc(null)}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800"
                >
                  Save Name
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===================================================================
          MODAL 3: MANAGE SYSTEM MEMBERSHIPS (NO DUPLICATION OF FILE OR HISTORY)
         =================================================================== */}
      {systemsTargetDoc && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2 className="text-base font-semibold text-slate-900">
              Manage Medical Systems · {systemsTargetDoc.title}
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              Select the primary system and optionally link this article to additional systems.
              Linking shares the exact same source file, FSRS cards, and evaluation history without
              duplication.
            </p>

            <form onSubmit={submitSystemMemberships} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700">
                  Primary Medical System
                </label>
                <select
                  value={draftPrimarySystemId}
                  onChange={(e) => {
                    const nextPrimary = e.target.value as MedicalSystemId;
                    setDraftPrimarySystemId(nextPrimary);
                    if (!draftSystemIds.includes(nextPrimary)) {
                      setDraftSystemIds((prev) => [nextPrimary, ...prev]);
                    }
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                >
                  {MEDICAL_SYSTEMS.map((sys) => (
                    <option key={sys.id} value={sys.id}>
                      {String(sys.number).padStart(2, '0')}. {sys.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="text-xs font-medium text-slate-700">
                  Visible in Selected Systems ({draftSystemIds.length})
                </div>
                <div className="mt-2 grid max-h-64 grid-cols-1 gap-1.5 overflow-y-auto border-y border-slate-100 py-3 sm:grid-cols-2">
                  {MEDICAL_SYSTEMS.map((sys) => {
                    const checked = draftSystemIds.includes(sys.id);
                    const isPrimary = draftPrimarySystemId === sys.id;
                    return (
                      <button
                        key={sys.id}
                        type="button"
                        onClick={() => toggleDraftSystem(sys.id)}
                        className={`flex items-center justify-between gap-2 rounded-md border px-2.5 py-2 text-left text-xs transition-colors ${
                          checked
                            ? 'border-teal-600 bg-teal-50/60 text-slate-900'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        <span className="truncate">
                          <span className="mr-1.5 font-mono text-slate-400 tabular-nums">
                            {String(sys.number).padStart(2, '0')}
                          </span>
                          <span className="font-medium">{sys.name}</span>
                          {isPrimary && (
                            <span className="ml-1.5 text-[11px] text-teal-700">(Primary)</span>
                          )}
                        </span>
                        {checked && <Check className="h-3.5 w-3.5 shrink-0 text-teal-700" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSystemsTargetDoc(null)}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800"
                >
                  Save System Links
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
