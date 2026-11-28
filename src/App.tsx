import { useEffect, useState } from 'react';
import { BookOpen } from 'lucide-react';
import {
  AnswerEvaluation,
  AssessmentBlueprint,
  AudioTrackItem,
  DocumentPage,
  Flashcard,
  FSRSRating,
  MedicalDocument,
  MedicalSystemId,
  PlaybackSpeed,
  RecallContextPayload,
  SMRCategory,
  SMRQuestion,
  SourceInspectorTarget,
  StudentModeMessage,
  SuggestedFlashcard,
  TeachingEvaluation,
  TopicMastery,
  TopicOutline,
  TutorMessage,
  UnderstandingVerificationResult,
  UnifiedErrorRecord,
  VisualElement,
  WorkspaceTab,
} from './types';
import {
  ESOPHAGEAL_DOC_ID,
  ESOPHAGEAL_PERFORATION_DOCUMENT,
  SAMPLE_DOC_ID,
  SAMPLE_FLASHCARDS,
  SAMPLE_INITIAL_MASTERY,
  SAMPLE_MEDICAL_DOCUMENT,
  SAMPLE_TOPIC_ID,
} from './data/sampleDocument';
import { getMedicalSystemById } from './data/medicalSystems';
import { createNewFlashcard, scheduleFSRS } from './utils/fsrs';
import {
  applyEvaluationToBlueprint,
  deriveCanonicalConceptId,
  normalizeConceptSlug,
  recordUnifiedError,
} from './utils/assessmentEngine';
import {
  deleteImageFromVault,
  loadAllImagesFromVault,
  saveImageToVault,
} from './utils/imageStore';
import { SourceInspectorDrawer } from './components/SourceInspectorDrawer';
import { LibraryView } from './components/LibraryView';
import { TutorView } from './components/TutorView';
import { TeachAIView } from './components/TeachAIView';
import { RecallEvalView } from './components/RecallEvalView';
import { MemoryFSRSView } from './components/MemoryFSRSView';
import { MasteryDashboardView } from './components/MasteryDashboardView';
import { AudioPlayerBar } from './components/AudioPlayerBar';
import { documentsApi } from './services/api';

const STORAGE_KEY = 'medmind_workspace_v1';
const SEEDED_ESOPHAGEAL_KEY = 'medmind_seeded_esophageal_git_v1';

export interface RecallDraftState {
  questionId?: string;
  draftAnswer: string;
  selectedOptionIndices?: number[];
  mode: 'structured_recall' | 'challenge';
}

interface PersistedWorkspace {
  documents: MedicalDocument[];
  activeDocumentId: string;
  activeTopicId: string;
  tutorThreads: Record<string, TutorMessage[]>;
  studentSessions: Record<string, StudentModeMessage[]>;
  teachingReports: TeachingEvaluation[];
  questions: SMRQuestion[];
  evaluations: AnswerEvaluation[];
  flashcards: Flashcard[];
  masteryList: TopicMastery[];
  blueprints: Record<string, AssessmentBlueprint>;
  errorHistory: UnifiedErrorRecord[];
  recallDrafts: Record<string, RecallDraftState>;
}

function getDefaultWorkspace(): PersistedWorkspace {
  try {
    localStorage.setItem(SEEDED_ESOPHAGEAL_KEY, '1');
  } catch {
    // Ignore storage quota issues
  }
  return {
    documents: [SAMPLE_MEDICAL_DOCUMENT, ESOPHAGEAL_PERFORATION_DOCUMENT],
    activeDocumentId: SAMPLE_DOC_ID,
    activeTopicId: SAMPLE_TOPIC_ID,
    tutorThreads: {},
    studentSessions: {},
    teachingReports: [],
    questions: [],
    evaluations: [],
    flashcards: SAMPLE_FLASHCARDS,
    masteryList: SAMPLE_INITIAL_MASTERY,
    blueprints: {},
    errorHistory: [],
    recallDrafts: {},
  };
}

function loadWorkspace(): PersistedWorkspace {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultWorkspace();
    const parsed = JSON.parse(raw) as Partial<PersistedWorkspace> & {
      teachingEvaluations?: Record<string, TeachingEvaluation>;
    };
    if (!Array.isArray(parsed.documents)) {
      return getDefaultWorkspace();
    }
    const migratedDocs = parsed.documents.map((doc) => {
      const defaultPrimary: MedicalSystemId =
        doc.id === SAMPLE_DOC_ID
          ? 'cardiovascular'
          : doc.id === ESOPHAGEAL_DOC_ID
            ? 'gastrointestinal'
            : 'general_medicine';
      const primarySystemId = doc.primarySystemId || defaultPrimary;
      const systemIds =
        Array.isArray(doc.systemIds) && doc.systemIds.length > 0
          ? doc.systemIds.includes(primarySystemId)
            ? doc.systemIds
            : [primarySystemId, ...doc.systemIds]
          : [primarySystemId];

      const defaultVisuals =
        doc.id === SAMPLE_DOC_ID
          ? SAMPLE_MEDICAL_DOCUMENT.visualElements
          : doc.id === ESOPHAGEAL_DOC_ID
            ? ESOPHAGEAL_PERFORATION_DOCUMENT.visualElements
            : undefined;
      const mergedVisuals =
        Array.isArray(doc.visualElements) && doc.visualElements.length > 0
          ? doc.visualElements
          : defaultVisuals;

      if (
        doc.id === SAMPLE_DOC_ID &&
        !doc.topics.some((t) => Boolean(t.structureKind))
      ) {
        return {
          ...doc,
          primarySystemId,
          systemIds,
          pages: SAMPLE_MEDICAL_DOCUMENT.pages,
          topics: SAMPLE_MEDICAL_DOCUMENT.topics,
          visualElements: mergedVisuals,
        };
      }
      return {
        ...doc,
        primarySystemId,
        systemIds,
        ...(mergedVisuals ? { visualElements: mergedVisuals } : {}),
      };
    });

    // One-time seed of Esophageal Perforation in GIT for existing workspaces
    const alreadySeeded = localStorage.getItem(SEEDED_ESOPHAGEAL_KEY) === '1';
    const hasEsophageal = migratedDocs.some(
      (d) =>
        d.id === ESOPHAGEAL_DOC_ID ||
        d.title.trim().toLowerCase() === 'esophageal perforation',
    );
    if (!alreadySeeded && !hasEsophageal) {
      migratedDocs.push(ESOPHAGEAL_PERFORATION_DOCUMENT);
    }
    if (!alreadySeeded) {
      localStorage.setItem(SEEDED_ESOPHAGEAL_KEY, '1');
    }

    const migratedReports = Array.isArray(parsed.teachingReports)
      ? parsed.teachingReports
      : parsed.teachingEvaluations
        ? Object.values(parsed.teachingEvaluations)
        : [];
    return {
      documents: migratedDocs,
      activeDocumentId: parsed.activeDocumentId || migratedDocs[0]?.id || '',
      activeTopicId: parsed.activeTopicId || migratedDocs[0]?.topics[0]?.id || '',
      tutorThreads: parsed.tutorThreads || {},
      studentSessions: parsed.studentSessions || {},
      teachingReports: migratedReports,
      questions: parsed.questions || [],
      evaluations: parsed.evaluations || [],
      flashcards: parsed.flashcards || [],
      masteryList: parsed.masteryList || [],
      blueprints: parsed.blueprints || {},
      errorHistory: parsed.errorHistory || [],
      recallDrafts: parsed.recallDrafts || {},
    };
  } catch {
    return getDefaultWorkspace();
  }
}

const NAV_TABS: { id: WorkspaceTab; label: string }[] = [
  { id: 'library', label: 'Library' },
  { id: 'tutor', label: 'AI Tutor' },
  { id: 'teach', label: 'Teach AI' },
  { id: 'recall', label: 'Recall & Eval' },
  { id: 'mastery', label: 'Mastery & FSRS' },
];

export default function App() {
  const [workspace, setWorkspace] = useState<PersistedWorkspace>(() => loadWorkspace());
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('library');
  const [selectedLibrarySystemId, setSelectedLibrarySystemId] =
    useState<MedicalSystemId | null>(null);
  const [masterySubTab, setMasterySubTab] = useState<'overview' | 'fsrs'>('overview');
  const [recallInitialCategory, setRecallInitialCategory] = useState<SMRCategory | undefined>(
    undefined,
  );
  const [recallContext, setRecallContext] = useState<RecallContextPayload | null>(null);
  const [inspectorTarget, setInspectorTarget] = useState<SourceInspectorTarget | null>(null);
  const [isInspectorOpen, setIsInspectorOpen] = useState(false);

  // Module E: Global Persistent Audio Learning Player
  const [audioTracks, setAudioTracks] = useState<AudioTrackItem[]>([]);
  const [activeTrackIndex, setActiveTrackIndex] = useState(0);
  const [playbackSpeed, setPlaybackSpeed] = useState<PlaybackSpeed>(1);
  const [audioPlaySignal, setAudioPlaySignal] = useState(0);

  // Hydrate persistent binary images from IndexedDB on initial mount
  useEffect(() => {
    let cancelled = false;
    void loadAllImagesFromVault().then((vaultMap) => {
      if (cancelled || Object.keys(vaultMap).length === 0) return;
      setWorkspace((prev) => {
        let changed = false;
        const nextDocs = prev.documents.map((doc) => {
          if (!doc.visualElements?.length) return doc;
          let docChanged = false;
          const nextVisuals = doc.visualElements.map((v) => {
            if (!v.imageDataUrl && vaultMap[v.id]) {
              docChanged = true;
              changed = true;
              return { ...v, imageDataUrl: vaultMap[v.id] };
            }
            return v;
          });
          return docChanged ? { ...doc, visualElements: nextVisuals } : doc;
        });
        return changed ? { ...prev, documents: nextDocs } : prev;
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(workspace));
    } catch {
      // Fallback: strip heavy raster previews from localStorage while IndexedDB retains original uploaded/extracted images
      try {
        const compacted: PersistedWorkspace = {
          ...workspace,
          documents: workspace.documents.map((doc) =>
            doc.isSample || !doc.visualElements?.length
              ? doc
              : {
                  ...doc,
                  visualElements: doc.visualElements.map((v) => ({
                    ...v,
                    imageDataUrl: undefined,
                  })),
                },
          ),
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(compacted));
      } catch {
        // Ignore storage quota issues gracefully
      }
    }
  }, [workspace]);

  const activeDocument =
    workspace.documents.find((d) => d.id === workspace.activeDocumentId) ||
    workspace.documents[0] ||
    null;

  const activeTopic = activeDocument
    ? activeDocument.topics.find((t) => t.id === workspace.activeTopicId) ||
      activeDocument.topics[0] ||
      null
    : null;

  const handleSpeakTrack = (track: AudioTrackItem) => {
    setAudioTracks([track]);
    setActiveTrackIndex(0);
    setAudioPlaySignal((n) => n + 1);
  };

  const handleListenTopic = (doc: MedicalDocument, topic: TopicOutline) => {
    const scoped = doc.pages.filter(
      (p) => p.pageNumber >= topic.pageStart && p.pageNumber <= topic.pageEnd,
    );
    const pagesToRead = scoped.length > 0 ? scoped : doc.pages;
    const tracks: AudioTrackItem[] = pagesToRead.map((p) => ({
      id: `doc_${doc.id}_p${p.pageNumber}`,
      title: `${topic.title} · Page ${p.pageNumber}`,
      subtitle: p.sectionHint || doc.title,
      text: p.text,
      pageNumber: p.pageNumber,
      documentId: doc.id,
    }));
    setAudioTracks(tracks);
    setActiveTrackIndex(0);
    setAudioPlaySignal((n) => n + 1);
  };

  const handleSelectTopic = (documentId: string, topicId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      activeDocumentId: documentId,
      activeTopicId: topicId,
    }));
  };

  const prewarmDocumentBackground = (
    documentId: string,
    topic: TopicOutline | undefined,
    pages: DocumentPage[],
    visualElements?: VisualElement[],
  ) => {
    if (!topic || pages.length === 0) return;
    const scopedPages = pages.filter(
      (p) => p.pageNumber >= topic.pageStart && p.pageNumber <= topic.pageEnd,
    );
    const pagesToSend = scopedPages.length > 0 ? scopedPages : pages;
    const visualsToSend = (visualElements || []).map((v) => ({
      ...v,
      imageDataUrl: undefined,
    }));
    void documentsApi
      .prewarm({
        documentId,
        topicId: topic.id,
        topicTitle: topic.title,
        pages: pagesToSend,
        visualElements: visualsToSend,
      })
      .catch(() => undefined);
  };

  const handleAddDocument = (doc: MedicalDocument) => {
    for (const v of doc.visualElements || []) {
      if (v.imageDataUrl) {
        void saveImageToVault(v.id, v.imageDataUrl);
      }
    }
    setWorkspace((prev) => {
      const newMasteryEntries: TopicMastery[] = doc.topics.map((t) => ({
        topicId: t.id,
        documentId: doc.id,
        topicTitle: t.title,
        remembering: 0,
        understanding: 0,
        clinicalApplication: 0,
        longTermRetention: 0,
        attemptsCount: 0,
        correctStreak: 0,
        repeatedErrors: [],
        confusedConditions: [],
        lastStudiedAt: Date.now(),
      }));
      return {
        ...prev,
        documents: [doc, ...prev.documents],
        activeDocumentId: doc.id,
        activeTopicId: doc.topics[0]?.id || '',
        masteryList: [...newMasteryEntries, ...prev.masteryList],
      };
    });
    prewarmDocumentBackground(doc.id, doc.topics[0], doc.pages, doc.visualElements);
  };

  const handleUpdateDocumentTopics = (documentId: string, topics: TopicOutline[]) => {
    setWorkspace((prev) => {
      const existingMasteryIds = new Set(prev.masteryList.map((m) => m.topicId));
      const newMasteryEntries: TopicMastery[] = topics
        .filter((t) => !existingMasteryIds.has(t.id))
        .map((t) => ({
          topicId: t.id,
          documentId,
          topicTitle: t.title,
          remembering: 0,
          understanding: 0,
          clinicalApplication: 0,
          longTermRetention: 0,
          attemptsCount: 0,
          correctStreak: 0,
          repeatedErrors: [],
          confusedConditions: [],
          lastStudiedAt: Date.now(),
        }));

      const nextDocs = prev.documents.map((d) =>
        d.id === documentId ? { ...d, topics } : d,
      );

      const nextActiveTopicId =
        prev.activeDocumentId === documentId &&
        !topics.some((t) => t.id === prev.activeTopicId)
          ? topics[0]?.id || prev.activeTopicId
          : prev.activeTopicId;

      return {
        ...prev,
        documents: nextDocs,
        activeTopicId: nextActiveTopicId,
        masteryList: [...newMasteryEntries, ...prev.masteryList],
      };
    });
  };

  const handleUpdateDocumentMeta = (
    documentId: string,
    updates: {
      title?: string;
      subject?: string;
      primarySystemId?: MedicalSystemId;
      systemIds?: MedicalSystemId[];
    },
  ) => {
    setWorkspace((prev) => {
      const nextDocs = prev.documents.map((doc) => {
        if (doc.id !== documentId) return doc;
        const nextTitle = updates.title ?? doc.title;
        const nextTopics = updates.title
          ? doc.topics.map((t) =>
              t.structureKind === 'full_article' ? { ...t, title: nextTitle } : t,
            )
          : doc.topics;
        return {
          ...doc,
          title: nextTitle,
          subject: updates.subject ?? doc.subject,
          primarySystemId: updates.primarySystemId ?? doc.primarySystemId,
          systemIds: updates.systemIds ?? doc.systemIds,
          topics: nextTopics,
          updatedAt: Date.now(),
        };
      });

      const nextMastery = updates.title
        ? prev.masteryList.map((m) => {
            if (m.documentId !== documentId) return m;
            const doc = nextDocs.find((d) => d.id === documentId);
            const fullTopic = doc?.topics.find((t) => t.structureKind === 'full_article');
            if (fullTopic && m.topicId === fullTopic.id) {
              return { ...m, topicTitle: updates.title! };
            }
            return m;
          })
        : prev.masteryList;

      return {
        ...prev,
        documents: nextDocs,
        masteryList: nextMastery,
      };
    });
  };

  const handleReplaceDocumentContent = (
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
  ) => {
    for (const v of payload.visualElements || []) {
      if (v.imageDataUrl) {
        void saveImageToVault(v.id, v.imageDataUrl);
      }
    }
    setWorkspace((prev) => {
      const nextDocs = prev.documents.map((doc) =>
        doc.id === documentId
          ? {
              ...doc,
              title: payload.title ?? doc.title,
              fileName: payload.fileName,
              totalPages: payload.totalPages,
              pages: payload.pages,
              topics: payload.topics,
              visualElements: payload.visualElements,
              visualExtractionIncomplete: payload.visualExtractionIncomplete,
              updatedAt: Date.now(),
            }
          : doc,
      );

      const nextActiveTopicId =
        prev.activeDocumentId === documentId
          ? payload.topics[0]?.id || prev.activeTopicId
          : prev.activeTopicId;

      return {
        ...prev,
        documents: nextDocs,
        activeTopicId: nextActiveTopicId,
      };
    });
    prewarmDocumentBackground(
      documentId,
      payload.topics[0],
      payload.pages,
      payload.visualElements,
    );
  };

  const handleDeleteDocument = (documentId: string) => {
    setWorkspace((prev) => {
      const deletedDoc = prev.documents.find((d) => d.id === documentId);
      const deletedTopicIds = new Set((deletedDoc?.topics || []).map((t) => t.id));
      const remaining = prev.documents.filter((d) => d.id !== documentId);
      const nextActiveDoc =
        prev.activeDocumentId === documentId
          ? remaining[0]
          : remaining.find((d) => d.id === prev.activeDocumentId) || remaining[0];
      const deletedQuestionIds = new Set(
        prev.questions.filter((q) => q.documentId === documentId).map((q) => q.id),
      );

      const nextBlueprints = { ...prev.blueprints };
      const nextDrafts = { ...prev.recallDrafts };
      deletedTopicIds.forEach((tid) => {
        delete nextBlueprints[tid];
        delete nextDrafts[tid];
      });

      return {
        ...prev,
        documents: remaining,
        activeDocumentId: nextActiveDoc?.id || '',
        activeTopicId: nextActiveDoc?.topics[0]?.id || '',
        questions: prev.questions.filter((q) => q.documentId !== documentId),
        evaluations: prev.evaluations.filter((ev) => !deletedQuestionIds.has(ev.questionId)),
        flashcards: prev.flashcards.filter((f) => f.documentId !== documentId),
        masteryList: prev.masteryList.filter((m) => m.documentId !== documentId),
        blueprints: nextBlueprints,
        errorHistory: prev.errorHistory.filter((er) => er.documentId !== documentId),
        recallDrafts: nextDrafts,
      };
    });
  };

  const handleInspectPage = (
    documentId: string,
    page: number,
    highlightText?: string,
    visualElementId?: string,
  ) => {
    setInspectorTarget({ documentId, page, highlightText, visualElementId });
    setIsInspectorOpen(true);
  };

  const handleAddVisualElements = (documentId: string, newVisuals: VisualElement[]) => {
    if (newVisuals.length === 0) return;
    for (const v of newVisuals) {
      if (v.imageDataUrl) {
        void saveImageToVault(v.id, v.imageDataUrl);
      }
    }
    setWorkspace((prev) => ({
      ...prev,
      documents: prev.documents.map((doc) => {
        if (doc.id !== documentId) return doc;
        const existing = doc.visualElements || [];
        const existingHashes = new Set(existing.map((e) => e.contentHash).filter(Boolean));
        const dedupedNew = newVisuals.filter(
          (v) => !v.contentHash || !existingHashes.has(v.contentHash),
        );
        return {
          ...doc,
          visualElements: [...existing, ...dedupedNew],
          updatedAt: Date.now(),
        };
      }),
    }));
    const targetDoc = workspace.documents.find((d) => d.id === documentId);
    if (targetDoc && targetDoc.topics[0]) {
      prewarmDocumentBackground(
        documentId,
        targetDoc.topics[0],
        targetDoc.pages,
        [...(targetDoc.visualElements || []), ...newVisuals],
      );
    }
  };

  const handleUpdateVisualElement = (
    documentId: string,
    visualId: string,
    updates: Partial<VisualElement>,
  ) => {
    if (updates.imageDataUrl) {
      void saveImageToVault(visualId, updates.imageDataUrl);
    }
    setWorkspace((prev) => ({
      ...prev,
      documents: prev.documents.map((doc) => {
        if (doc.id !== documentId || !doc.visualElements) return doc;
        return {
          ...doc,
          visualElements: doc.visualElements.map((v) =>
            v.id === visualId ? { ...v, ...updates } : v,
          ),
          updatedAt: Date.now(),
        };
      }),
    }));
  };

  const handleReplaceVisualElement = (
    documentId: string,
    visualId: string,
    replacement: VisualElement,
  ) => {
    if (replacement.imageDataUrl) {
      void saveImageToVault(visualId, replacement.imageDataUrl);
    }
    setWorkspace((prev) => ({
      ...prev,
      documents: prev.documents.map((doc) => {
        if (doc.id !== documentId || !doc.visualElements) return doc;
        return {
          ...doc,
          visualElements: doc.visualElements.map((v) =>
            v.id === visualId ? { ...replacement, id: visualId } : v,
          ),
          updatedAt: Date.now(),
        };
      }),
    }));
  };

  const handleDeleteVisualElement = (documentId: string, visualId: string) => {
    void deleteImageFromVault(visualId);
    setWorkspace((prev) => ({
      ...prev,
      documents: prev.documents.map((doc) => {
        if (doc.id !== documentId || !doc.visualElements) return doc;
        return {
          ...doc,
          visualElements: doc.visualElements.filter((v) => v.id !== visualId),
          updatedAt: Date.now(),
        };
      }),
    }));
  };

  const handleReorderVisualElement = (
    documentId: string,
    visualId: string,
    direction: 'up' | 'down',
  ) => {
    setWorkspace((prev) => ({
      ...prev,
      documents: prev.documents.map((doc) => {
        if (doc.id !== documentId || !doc.visualElements) return doc;
        const target = doc.visualElements.find((v) => v.id === visualId);
        if (!target) return doc;
        const pageVisuals = doc.visualElements
          .filter((v) => v.pageNumber === target.pageNumber)
          .sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0));
        const idx = pageVisuals.findIndex((v) => v.id === visualId);
        const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
        if (idx < 0 || swapIdx < 0 || swapIdx >= pageVisuals.length) return doc;

        const reordered = [...pageVisuals];
        const [moved] = reordered.splice(idx, 1);
        reordered.splice(swapIdx, 0, moved);
        const orderMap = new Map(reordered.map((v, i) => [v.id, i]));

        return {
          ...doc,
          visualElements: doc.visualElements.map((v) =>
            orderMap.has(v.id) ? { ...v, orderIndex: orderMap.get(v.id)! } : v,
          ),
          updatedAt: Date.now(),
        };
      }),
    }));
  };

  const handleUpdateDocumentPages = (
    documentId: string,
    pages: DocumentPage[],
    topics: TopicOutline[],
  ) => {
    setWorkspace((prev) => ({
      ...prev,
      documents: prev.documents.map((doc) =>
        doc.id === documentId
          ? {
              ...doc,
              pages,
              totalPages: pages.length,
              topics,
              updatedAt: Date.now(),
            }
          : doc,
      ),
    }));
  };

  const handleToggleVerifyVisual = (documentId: string, visualId: string) => {
    setWorkspace((prev) => {
      let nextVerifiedState = false;
      const nextDocs = prev.documents.map((doc) => {
        if (doc.id !== documentId || !doc.visualElements) return doc;
        return {
          ...doc,
          visualElements: doc.visualElements.map((v) => {
            if (v.id !== visualId) return v;
            nextVerifiedState = !v.verifiedByStudent;
            return {
              ...v,
              verifiedByStudent: nextVerifiedState,
            };
          }),
          updatedAt: Date.now(),
        };
      });

      const nextBlueprints: Record<string, AssessmentBlueprint> = {};
      for (const [tid, bp] of Object.entries(prev.blueprints)) {
        if (bp.documentId !== documentId) {
          nextBlueprints[tid] = bp;
          continue;
        }
        nextBlueprints[tid] = {
          ...bp,
          concepts: bp.concepts.map((c) =>
            c.sourceVisualId === visualId
              ? { ...c, needsVisualVerification: !nextVerifiedState }
              : c,
          ),
          updatedAt: Date.now(),
        };
      }

      return {
        ...prev,
        documents: nextDocs,
        blueprints: nextBlueprints,
      };
    });
  };

  const handleAppendTutorMessages = (msgs: TutorMessage[]) => {
    if (!activeTopic) return;
    const key = activeTopic.id;
    setWorkspace((prev) => ({
      ...prev,
      tutorThreads: {
        ...prev.tutorThreads,
        [key]: [...(prev.tutorThreads[key] || []), ...msgs],
      },
    }));
  };

  const handleUpdateTutorMessage = (
    messageId: string,
    updater: (msg: TutorMessage) => TutorMessage,
  ) => {
    if (!activeTopic) return;
    const key = activeTopic.id;
    setWorkspace((prev) => ({
      ...prev,
      tutorThreads: {
        ...prev.tutorThreads,
        [key]: (prev.tutorThreads[key] || []).map((m) =>
          m.id === messageId ? updater(m) : m,
        ),
      },
    }));
  };

  const handleAppendStudentMessages = (msgs: StudentModeMessage[]) => {
    if (!activeTopic) return;
    const key = activeTopic.id;
    setWorkspace((prev) => ({
      ...prev,
      studentSessions: {
        ...prev.studentSessions,
        [key]: [...(prev.studentSessions[key] || []), ...msgs],
      },
    }));
  };

  const handleResetStudentSession = () => {
    if (!activeTopic) return;
    const key = activeTopic.id;
    setWorkspace((prev) => {
      const nextSessions = { ...prev.studentSessions };
      delete nextSessions[key];
      return {
        ...prev,
        studentSessions: nextSessions,
      };
    });
  };

  const handleRecordTeachingEvaluation = (
    evaluation: TeachingEvaluation,
    topic: TopicOutline,
  ) => {
    setWorkspace((prev) => {
      const existingIdx = prev.masteryList.findIndex((m) => m.topicId === topic.id);
      const current: TopicMastery =
        existingIdx >= 0
          ? prev.masteryList[existingIdx]
          : {
              topicId: topic.id,
              documentId: topic.documentId,
              topicTitle: topic.title,
              remembering: 50,
              understanding: 50,
              clinicalApplication: 50,
              longTermRetention: 50,
              attemptsCount: 0,
              correctStreak: 0,
              repeatedErrors: [],
              conceptualErrors: [],
              factualErrors: [],
              confusedConditions: [],
              lastStudiedAt: Date.now(),
            };

      const nextUnderstanding = Math.min(
        100,
        Math.max(
          0,
          Math.round(current.understanding * 0.5 + evaluation.conceptualUnderstanding * 0.5),
        ),
      );
      const nextClinical = Math.min(
        100,
        Math.max(
          0,
          Math.round(current.clinicalApplication * 0.5 + evaluation.clinicalReasoning * 0.5),
        ),
      );

      const conceptualGaps = (evaluation.detailedFindings || [])
        .filter(
          (f) =>
            f.gapType === 'Conceptual Misunderstanding' ||
            f.gapType === 'Incorrect Pathophysiological Reasoning',
        )
        .map((f) => f.whatWasIncorrectOrMissing);

      const confusedGaps = (evaluation.detailedFindings || [])
        .filter((f) => f.gapType === 'Confusion Between Similar Conditions')
        .map((f) => f.whatWasIncorrectOrMissing);

      const omissionGaps = (evaluation.detailedFindings || [])
        .filter((f) => f.isOmission)
        .map((f) => f.whatWasIncorrectOrMissing);

      const conceptualErrors = Array.from(
        new Set([...conceptualGaps, ...evaluation.misconceptions, ...(current.conceptualErrors || [])]),
      ).slice(0, 6);

      const confusedConditions = Array.from(
        new Set([...confusedGaps, ...(current.confusedConditions || [])]),
      ).slice(0, 6);

      const repeatedErrors = Array.from(
        new Set([
          ...omissionGaps,
          ...evaluation.missingKnowledge.slice(0, 3).map((mk) => mk.concept),
          ...current.repeatedErrors,
        ]),
      ).slice(0, 6);

      const updated: TopicMastery = {
        ...current,
        understanding: nextUnderstanding,
        clinicalApplication: nextClinical,
        conceptualErrors,
        confusedConditions,
        repeatedErrors,
        attemptsCount: current.attemptsCount + 1,
        lastStudiedAt: Date.now(),
      };

      let nextErrorHistory = prev.errorHistory;
      for (const finding of evaluation.detailedFindings || []) {
        const label = finding.whatWasIncorrectOrMissing?.trim();
        if (!label) continue;
        const errClass =
          finding.gapType === 'Confusion Between Similar Conditions'
            ? 'Differential Confusion'
            : finding.gapType === 'Conceptual Misunderstanding' ||
                finding.gapType === 'Incorrect Pathophysiological Reasoning'
              ? 'Conceptual Misunderstanding'
              : finding.gapType === 'Clinical Reasoning Weakness'
                ? 'Incomplete Clinical Reasoning'
                : 'Forgotten Fact';

        nextErrorHistory = recordUnifiedError(nextErrorHistory, {
          conceptLabel: label.slice(0, 90),
          documentId: topic.documentId,
          topicId: topic.id,
          sourceSection: evaluation.scopeLabel || topic.title,
          sourcePage: finding.pageRef || topic.pageStart,
          errorClassification: errClass,
          severity: finding.isOmission ? 'high' : 'critical',
          expectedAnswer: finding.correctExplanation,
          sourceModule: 'student_mode',
          originalQuestion: evaluation.scopeLabel || `Teach ${topic.title}`,
          studentAnswer: finding.whatStudentSaid || '(omitted during explanation)',
          missingOrIncorrectElements: [label],
          score: evaluation.accuracy,
          timestamp: evaluation.evaluatedAt,
        });
      }

      const nextMasteryList =
        existingIdx >= 0
          ? prev.masteryList.map((m, idx) => (idx === existingIdx ? updated : m))
          : [updated, ...prev.masteryList];

      return {
        ...prev,
        teachingReports: [evaluation, ...prev.teachingReports].slice(0, 30),
        masteryList: nextMasteryList,
        errorHistory: nextErrorHistory,
      };
    });
  };

  const handleRecordUnderstandingVerification = (
    topic: TopicOutline,
    result: UnderstandingVerificationResult,
    concept: string,
  ) => {
    setWorkspace((prev) => {
      const existingIdx = prev.masteryList.findIndex((m) => m.topicId === topic.id);
      const current: TopicMastery =
        existingIdx >= 0
          ? prev.masteryList[existingIdx]
          : {
              topicId: topic.id,
              documentId: topic.documentId,
              topicTitle: topic.title,
              remembering: 50,
              understanding: 50,
              clinicalApplication: 50,
              longTermRetention: 50,
              attemptsCount: 0,
              correctStreak: 0,
              repeatedErrors: [],
              conceptualErrors: [],
              factualErrors: [],
              confusedConditions: [],
              lastStudiedAt: Date.now(),
            };

      const nextUnderstanding = Math.min(
        100,
        Math.max(
          0,
          Math.round(current.understanding * 0.5 + result.understandingScore * 0.5),
        ),
      );

      const conceptualErrors =
        result.errorType === 'conceptual_reasoning'
          ? Array.from(new Set([concept, ...(current.conceptualErrors || [])])).slice(0, 6)
          : current.conceptualErrors || [];

      const factualErrors =
        result.errorType === 'factual_recall'
          ? Array.from(new Set([concept, ...(current.factualErrors || [])])).slice(0, 6)
          : current.factualErrors || [];

      const updated: TopicMastery = {
        ...current,
        understanding: nextUnderstanding,
        conceptualErrors,
        factualErrors,
        lastStudiedAt: Date.now(),
      };

      const nextMasteryList =
        existingIdx >= 0
          ? prev.masteryList.map((m, idx) => (idx === existingIdx ? updated : m))
          : [updated, ...prev.masteryList];

      let nextErrorHistory = prev.errorHistory;
      if (result.status !== 'verified') {
        nextErrorHistory = recordUnifiedError(nextErrorHistory, {
          conceptLabel: concept,
          documentId: topic.documentId,
          topicId: topic.id,
          sourceSection: topic.title,
          sourcePage: result.suggestedFlashcard?.pageRef || topic.pageStart,
          errorClassification:
            result.errorType === 'conceptual_reasoning'
              ? 'Conceptual Misunderstanding'
              : 'Forgotten Fact',
          severity: result.status === 'misconception' ? 'critical' : 'high',
          expectedAnswer: result.distinctionNote || result.feedback,
          sourceModule: 'tutor_check',
          originalQuestion: result.followUpQuestion || `Verify understanding: ${concept}`,
          studentAnswer: result.feedback,
          missingOrIncorrectElements: [concept],
          score: result.understandingScore,
        });
      }

      return {
        ...prev,
        masteryList: nextMasteryList,
        errorHistory: nextErrorHistory,
      };
    });
  };

  const handleSaveBlueprint = (bp: AssessmentBlueprint) => {
    setWorkspace((prev) => ({
      ...prev,
      blueprints: {
        ...prev.blueprints,
        [bp.topicId]: bp,
      },
    }));
  };

  const handleUpdateRecallDraft = (topicId: string, draft: RecallDraftState | null) => {
    setWorkspace((prev) => {
      const nextDrafts = { ...prev.recallDrafts };
      if (!draft) {
        delete nextDrafts[topicId];
      } else {
        nextDrafts[topicId] = draft;
      }
      return {
        ...prev,
        recallDrafts: nextDrafts,
      };
    });
  };

  const handleSaveQuestion = (q: SMRQuestion) => {
    setWorkspace((prev) => ({
      ...prev,
      questions: [...prev.questions, q],
    }));
  };

  const handleSaveEvaluation = (ev: AnswerEvaluation, topic: TopicOutline) => {
    setWorkspace((prev) => {
      const existingIdx = prev.masteryList.findIndex((m) => m.topicId === topic.id);
      const current: TopicMastery =
        existingIdx >= 0
          ? prev.masteryList[existingIdx]
          : {
              topicId: topic.id,
              documentId: topic.documentId,
              topicTitle: topic.title,
              remembering: 50,
              understanding: 50,
              clinicalApplication: 50,
              longTermRetention: 50,
              attemptsCount: 0,
              correctStreak: 0,
              repeatedErrors: [],
              confusedConditions: [],
              lastStudiedAt: Date.now(),
            };

      const blend = (prevVal: number, newScore: number, hasPrior: boolean) =>
        hasPrior ? Math.round(prevVal * 0.55 + newScore * 0.45) : newScore;

      const hadAttempts = current.attemptsCount > 0;
      const updatedMastery: TopicMastery = {
        ...current,
        remembering:
          ev.dimensionTested === 'remembering'
            ? blend(current.remembering, ev.score, hadAttempts)
            : current.remembering,
        understanding:
          ev.dimensionTested === 'understanding'
            ? blend(current.understanding, ev.score, hadAttempts)
            : current.understanding,
        clinicalApplication:
          ev.dimensionTested === 'clinicalApplication'
            ? blend(current.clinicalApplication, ev.score, hadAttempts)
            : current.clinicalApplication,
        attemptsCount: current.attemptsCount + 1,
        correctStreak: ev.score >= 75 ? current.correctStreak + 1 : 0,
        repeatedErrors: Array.from(
          new Set([
            ...ev.missingMajorPoints.slice(0, 2),
            ...ev.incorrectPoints.slice(0, 2),
            ...current.repeatedErrors,
          ]),
        ).slice(0, 6),
        lastStudiedAt: Date.now(),
      };

      const nextMasteryList =
        existingIdx >= 0
          ? prev.masteryList.map((m, idx) => (idx === existingIdx ? updatedMastery : m))
          : [updatedMastery, ...prev.masteryList];

      const linkedQuestion = prev.questions.find((q) => q.id === ev.questionId);
      const existingBp = prev.blueprints[topic.id];
      const nextBlueprints =
        existingBp && linkedQuestion
          ? {
              ...prev.blueprints,
              [topic.id]: applyEvaluationToBlueprint(existingBp, linkedQuestion, ev),
            }
          : prev.blueprints;

      let nextErrorHistory = prev.errorHistory;
      const sourceModule =
        ev.mode === 'challenge' || linkedQuestion?.mode === 'challenge'
          ? 'challenge'
          : 'structured_recall';

      if (ev.elementResults && ev.elementResults.length > 0) {
        for (const el of ev.elementResults) {
          if (el.status === 'correct') continue;
          const isIncorrect = el.status === 'incorrect';
          const isCrit = el.status === 'critical_omission';
          nextErrorHistory = recordUnifiedError(nextErrorHistory, {
            canonicalConceptId: el.conceptId || undefined,
            conceptLabel: el.element,
            documentId: topic.documentId,
            topicId: topic.id,
            sourceSection: linkedQuestion?.sourceSection || topic.title,
            sourcePage: el.sourcePage || ev.sourcePages[0] || topic.pageStart,
            sourceVisualId: linkedQuestion?.sourceVisualId,
            sourceVisualLabel: linkedQuestion?.sourceVisualLabel,
            errorClassification: isIncorrect
              ? ev.dimensionTested === 'clinicalApplication'
                ? 'Incomplete Clinical Reasoning'
                : 'Conceptual Misunderstanding'
              : isCrit
                ? 'Critical Omission'
                : 'Forgotten Fact',
            severity: isCrit || isIncorrect ? 'critical' : el.status === 'missing' ? 'high' : 'moderate',
            expectedAnswer: el.note || ev.idealAnswer,
            sourceModule,
            originalQuestion: linkedQuestion?.questionText || topic.title,
            studentAnswer: ev.studentAnswer,
            missingOrIncorrectElements: [el.element],
            score: ev.score,
            timestamp: ev.evaluatedAt,
          });
        }
      } else if (ev.incorrectPoints.length > 0 || ev.missingMajorPoints.length > 0) {
        const gaps = [
          ...ev.incorrectPoints.map((pt) => ({ pt, kind: 'incorrect' as const })),
          ...ev.missingMajorPoints.map((pt) => ({ pt, kind: 'missing' as const })),
        ].slice(0, 4);

        for (const g of gaps) {
          nextErrorHistory = recordUnifiedError(nextErrorHistory, {
            conceptLabel: g.pt,
            documentId: topic.documentId,
            topicId: topic.id,
            sourceSection: linkedQuestion?.sourceSection || topic.title,
            sourcePage: ev.sourcePages[0] || topic.pageStart,
            sourceVisualId: linkedQuestion?.sourceVisualId,
            sourceVisualLabel: linkedQuestion?.sourceVisualLabel,
            errorClassification:
              g.kind === 'incorrect'
                ? ev.dimensionTested === 'clinicalApplication'
                  ? 'Incomplete Clinical Reasoning'
                  : 'Conceptual Misunderstanding'
                : 'Critical Omission',
            severity: g.kind === 'incorrect' ? 'critical' : 'high',
            expectedAnswer: ev.idealAnswer,
            sourceModule,
            originalQuestion: linkedQuestion?.questionText || topic.title,
            studentAnswer: ev.studentAnswer,
            missingOrIncorrectElements: [g.pt],
            score: ev.score,
            timestamp: ev.evaluatedAt,
          });
        }
      }

      return {
        ...prev,
        evaluations: [...prev.evaluations, ev],
        masteryList: nextMasteryList,
        blueprints: nextBlueprints,
        errorHistory: nextErrorHistory,
      };
    });
  };

  const handleAddErrorFlashcard = (card: SuggestedFlashcard, topic: TopicOutline) => {
    setWorkspace((prev) => {
      const exists = prev.flashcards.some(
        (f) => f.front.toLowerCase() === card.front.toLowerCase(),
      );
      if (exists) return prev;
      const canonicalConceptId = deriveCanonicalConceptId(
        topic.documentId,
        card.front,
        card.canonicalConceptId,
      );
      const matchingError = prev.errorHistory.find(
        (er) =>
          er.canonicalConceptId === canonicalConceptId ||
          (er.documentId === topic.documentId &&
            normalizeConceptSlug(er.conceptLabel) === normalizeConceptSlug(card.front)),
      );
      const created = createNewFlashcard({
        topicId: topic.id,
        documentId: topic.documentId,
        topicTitle: topic.title,
        front: card.front,
        back: card.back,
        sourcePage: card.pageRef || topic.pageStart,
        sourceSection:
          card.sourceSection ||
          (topic.structureKind === 'original_section' ? topic.title : undefined),
        sourceVisualId: card.sourceVisualId,
        sourceVisualLabel: card.sourceVisualLabel,
        canonicalConceptId,
        errorRecordId: matchingError?.id,
        category: card.category || 'Error Review',
        origin: 'error',
      });
      return {
        ...prev,
        flashcards: [created, ...prev.flashcards],
        errorHistory: matchingError
          ? prev.errorHistory.map((er) =>
              er.id === matchingError.id ? { ...er, convertedFlashcardId: created.id } : er,
            )
          : prev.errorHistory,
      };
    });
  };

  const handleConvertErrorToFlashcard = (errRecord: UnifiedErrorRecord) => {
    setWorkspace((prev) => {
      const doc = prev.documents.find((d) => d.id === errRecord.documentId);
      const topic = doc?.topics.find((t) => t.id === errRecord.topicId) || doc?.topics[0];
      const frontText = `Recall & explain: ${errRecord.conceptLabel}`;
      const exists = prev.flashcards.find(
        (f) =>
          f.errorRecordId === errRecord.id ||
          (f.canonicalConceptId && f.canonicalConceptId === errRecord.canonicalConceptId) ||
          f.front.toLowerCase() === frontText.toLowerCase(),
      );
      if (exists) {
        return {
          ...prev,
          errorHistory: prev.errorHistory.map((er) =>
            er.id === errRecord.id ? { ...er, convertedFlashcardId: exists.id } : er,
          ),
        };
      }
      const created = createNewFlashcard({
        topicId: errRecord.topicId,
        documentId: errRecord.documentId,
        topicTitle: topic?.title || errRecord.sourceSection || 'Medical Source',
        front: frontText,
        back: errRecord.expectedAnswer,
        sourcePage: errRecord.sourcePage || 1,
        sourceSection: errRecord.sourceSection,
        sourceVisualId: errRecord.sourceVisualId,
        sourceVisualLabel: errRecord.sourceVisualLabel,
        canonicalConceptId: errRecord.canonicalConceptId,
        errorRecordId: errRecord.id,
        category: errRecord.errorClassification,
        origin: 'error',
      });
      return {
        ...prev,
        flashcards: [created, ...prev.flashcards],
        errorHistory: prev.errorHistory.map((er) =>
          er.id === errRecord.id ? { ...er, convertedFlashcardId: created.id } : er,
        ),
      };
    });
  };

  const handleResolveError = (errorId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      errorHistory: prev.errorHistory.map((er) =>
        er.id === errorId ? { ...er, resolved: !er.resolved } : er,
      ),
    }));
  };

  const handleEditFlashcard = (
    cardId: string,
    updates: { front: string; back: string; sourcePage: number },
  ) => {
    setWorkspace((prev) => ({
      ...prev,
      flashcards: prev.flashcards.map((c) =>
        c.id === cardId
          ? {
              ...c,
              front: updates.front,
              back: updates.back,
              sourcePage: updates.sourcePage,
            }
          : c,
      ),
    }));
  };

  const handleAddFlashcardsBatch = (
    cards: Array<{
      front: string;
      back: string;
      pageRef: number;
      sourceSection?: string;
      sourceVisualId?: string;
      sourceVisualLabel?: string;
      canonicalConceptId?: string;
      category: string;
    }>,
    origin: 'error' | 'ai' | 'manual',
  ) => {
    if (!activeDocument || !activeTopic) return;
    setWorkspace((prev) => {
      const existingSet = new Set(prev.flashcards.map((f) => f.front.toLowerCase()));
      const newOnes = cards
        .filter((c) => !existingSet.has(c.front.toLowerCase()))
        .map((c) =>
          createNewFlashcard({
            topicId: activeTopic.id,
            documentId: activeDocument.id,
            topicTitle: activeTopic.title,
            front: c.front,
            back: c.back,
            sourcePage: c.pageRef || activeTopic.pageStart,
            sourceSection:
              c.sourceSection ||
              (activeTopic.structureKind === 'original_section' ? activeTopic.title : undefined),
            sourceVisualId: c.sourceVisualId,
            sourceVisualLabel: c.sourceVisualLabel,
            canonicalConceptId: c.canonicalConceptId,
            category: c.category,
            origin,
          }),
        );
      return {
        ...prev,
        flashcards: [...newOnes, ...prev.flashcards],
      };
    });
  };

  const handleRateFlashcard = (cardId: string, rating: FSRSRating) => {
    setWorkspace((prev) => {
      const updatedCards = prev.flashcards.map((c) =>
        c.id === cardId ? scheduleFSRS(c, rating) : c,
      );
      const ratedCard = updatedCards.find((c) => c.id === cardId);

      // Update Long-Term Retention dimension cleanly based on FSRS recall outcome
      const nextMasteryList = ratedCard
        ? prev.masteryList.map((m) => {
            if (m.topicId !== ratedCard.topicId) return m;
            const delta = rating === 1 ? -8 : rating === 2 ? 2 : rating === 3 ? 6 : 10;
            return {
              ...m,
              longTermRetention: Math.min(100, Math.max(10, m.longTermRetention + delta)),
              lastStudiedAt: Date.now(),
            };
          })
        : prev.masteryList;

      let nextErrorHistory = prev.errorHistory;
      if (ratedCard && rating === 1) {
        nextErrorHistory = recordUnifiedError(nextErrorHistory, {
          canonicalConceptId: ratedCard.canonicalConceptId,
          conceptLabel: ratedCard.front,
          documentId: ratedCard.documentId,
          topicId: ratedCard.topicId,
          sourceSection: ratedCard.sourceSection || ratedCard.topicTitle,
          sourcePage: ratedCard.sourcePage,
          sourceVisualId: ratedCard.sourceVisualId,
          sourceVisualLabel: ratedCard.sourceVisualLabel,
          errorClassification: 'Forgotten Fact',
          severity: ratedCard.lapses >= 2 ? 'critical' : 'high',
          expectedAnswer: ratedCard.back,
          sourceModule: 'fsrs_review',
          originalQuestion: ratedCard.front,
          studentAnswer: '(FSRS lapse — rated Again)',
          missingOrIncorrectElements: [ratedCard.front],
        });
      }

      return {
        ...prev,
        flashcards: updatedCards,
        masteryList: nextMasteryList,
        errorHistory: nextErrorHistory,
      };
    });
  };

  const handleDeleteCard = (cardId: string) => {
    setWorkspace((prev) => ({
      ...prev,
      flashcards: prev.flashcards.filter((c) => c.id !== cardId),
    }));
  };

  const handleResetDemo = () => {
    const fresh = getDefaultWorkspace();
    setWorkspace(fresh);
    setSelectedLibrarySystemId(null);
    setActiveTab('library');
  };

  const inspectorDoc =
    workspace.documents.find((d) => d.id === inspectorTarget?.documentId) || activeDocument;
  const dueReviewsCount = workspace.flashcards.filter((c) => c.nextReview <= Date.now()).length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
          {/* Zone 1: Single-element Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('library')}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            MedMind
          </button>

          {/* Zone 2: Single-line Navigation Links */}
          <nav
            className="flex items-center gap-5 overflow-x-auto text-sm font-medium"
            aria-label="Primary workspace navigation"
          >
            {NAV_TABS.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'border-teal-700 text-teal-800'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <button
            type="button"
            disabled={!activeDocument || !activeTopic}
            onClick={() => {
              if (activeDocument && activeTopic) {
                handleInspectPage(activeDocument.id, activeTopic.pageStart);
              }
            }}
            className="hidden items-center gap-2 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-40 sm:inline-flex whitespace-nowrap shrink-0"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Inspect Source</span>
          </button>
        </div>
      </header>

      {/* Active Source Context Bar */}
      <div className="border-b border-slate-200 bg-slate-100/70">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs sm:px-6">
          {activeDocument && activeTopic ? (
            <div className="flex flex-wrap items-center gap-2 text-slate-600">
              <span className="font-medium text-slate-500">Active Source:</span>
              <button
                type="button"
                onClick={() => {
                  setSelectedLibrarySystemId(activeDocument.primarySystemId);
                  setActiveTab('library');
                }}
                className="font-medium text-teal-800 underline-offset-2 hover:underline"
              >
                {getMedicalSystemById(activeDocument.primarySystemId).name}
              </button>
              <span aria-hidden="true">/</span>
              <span className="font-semibold text-slate-900">{activeDocument.title}</span>
              <span aria-hidden="true">/</span>
              <label htmlFor="active-scope-select" className="sr-only">
                Select full article or original section
              </label>
              <select
                id="active-scope-select"
                value={activeTopic.id}
                onChange={(e) => handleSelectTopic(activeDocument.id, e.target.value)}
                className="max-w-[260px] truncate rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-teal-800 focus:border-teal-600 focus:outline-none sm:max-w-xs"
              >
                {activeDocument.topics.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.structureKind === 'full_article'
                      ? `Full Original Article (pp. ${t.pageStart}–${t.pageEnd})`
                      : t.structureKind === 'ai_grouped'
                        ? `[Optional Group] ${t.title} (pp. ${t.pageStart}–${t.pageEnd})`
                        : `${t.title} (pp. ${t.pageStart}–${t.pageEnd})`}
                  </option>
                ))}
              </select>
              <span aria-hidden="true">·</span>
              <span className="font-mono text-slate-500 tabular-nums">
                pp. {activeTopic.pageStart}–{activeTopic.pageEnd}
              </span>
            </div>
          ) : (
            <div className="text-slate-500">
              No active article selected — open any medical system in Library to upload a source.
            </div>
          )}

          <div className="flex items-center gap-3 font-mono text-xs text-slate-500 tabular-nums">
            <span>
              Due Reviews: <strong className="text-slate-900">{dueReviewsCount}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Evaluations: <strong className="text-slate-900">{workspace.evaluations.length}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Main Content Viewport */}
      <main
        className={`mx-auto max-w-7xl px-4 py-8 sm:px-6 ${
          audioTracks.length > 0 ? 'pb-28' : ''
        }`}
      >
        {activeTab === 'library' && (
          <LibraryView
            documents={workspace.documents}
            activeDocumentId={activeDocument?.id || ''}
            activeTopicId={activeTopic?.id || ''}
            selectedSystemId={selectedLibrarySystemId}
            flashcards={workspace.flashcards}
            evaluations={workspace.evaluations}
            questions={workspace.questions}
            masteryList={workspace.masteryList}
            onSelectSystem={setSelectedLibrarySystemId}
            onSelectTopic={handleSelectTopic}
            onAddDocument={handleAddDocument}
            onUpdateDocumentTopics={handleUpdateDocumentTopics}
            onUpdateDocumentMeta={handleUpdateDocumentMeta}
            onReplaceDocumentContent={handleReplaceDocumentContent}
            onAddVisualElements={handleAddVisualElements}
            onDeleteDocument={handleDeleteDocument}
            onInspectPage={(docId, pg, visualId) => handleInspectPage(docId, pg, undefined, visualId)}
            onListenTopic={handleListenTopic}
            onNavigateTab={(tab, openFsrs) => {
              if (tab === 'mastery' && openFsrs) {
                setMasterySubTab('fsrs');
              }
              setActiveTab(tab);
            }}
            onResetDemo={handleResetDemo}
          />
        )}

        {activeTab !== 'library' && (!activeDocument || !activeTopic) && (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center">
            <h2 className="text-base font-semibold text-slate-900">
              Select or Upload a Medical Article First
            </h2>
            <p className="mt-1.5 text-sm text-slate-500">
              Open any Medical System in the Library to upload or select an article before
              launching this module.
            </p>
            <button
              type="button"
              onClick={() => setActiveTab('library')}
              className="mt-4 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800"
            >
              Open Medical Library
            </button>
          </div>
        )}

        {activeTab === 'tutor' && activeDocument && activeTopic && (
          <TutorView
            document={activeDocument}
            topic={activeTopic}
            messages={workspace.tutorThreads[activeTopic.id] || []}
            recallContext={recallContext}
            onClearRecallContext={() => setRecallContext(null)}
            onReturnToRecall={(category) => {
              if (category) setRecallInitialCategory(category);
              setActiveTab('recall');
            }}
            onAppendMessages={handleAppendTutorMessages}
            onUpdateMessage={handleUpdateTutorMessage}
            onRecordUnderstandingVerification={handleRecordUnderstandingVerification}
            onInspectCitation={handleInspectPage}
            onSaveFlashcard={(card, origin) => handleAddFlashcardsBatch([card], origin)}
            onSpeakTrack={handleSpeakTrack}
          />
        )}

        {activeTab === 'teach' && activeDocument && activeTopic && (
          <TeachAIView
            document={activeDocument}
            topic={activeTopic}
            messages={workspace.studentSessions[activeTopic.id] || []}
            savedReports={workspace.teachingReports}
            onAppendMessages={handleAppendStudentMessages}
            onResetSession={handleResetStudentSession}
            onRecordTeachingEvaluation={handleRecordTeachingEvaluation}
            onInspectCitation={handleInspectPage}
            onSaveFlashcard={(card, origin) => handleAddFlashcardsBatch([card], origin)}
            onOpenTutorWithContext={(ctx) => {
              setRecallContext(ctx);
              setActiveTab('tutor');
            }}
            onLaunchTargetedRecall={(category) => {
              setRecallInitialCategory(category);
              setActiveTab('recall');
            }}
            onNavigateTab={setActiveTab}
            onSpeakTrack={handleSpeakTrack}
          />
        )}

        {activeTab === 'recall' && activeDocument && activeTopic && (
          <RecallEvalView
            document={activeDocument}
            topic={activeTopic}
            questions={workspace.questions}
            evaluations={workspace.evaluations}
            blueprint={workspace.blueprints[activeTopic.id]}
            recallDraft={workspace.recallDrafts[activeTopic.id]}
            topicMastery={workspace.masteryList.find((m) => m.topicId === activeTopic.id)}
            dueFlashcardsCount={
              workspace.flashcards.filter(
                (f) => f.topicId === activeTopic.id && f.nextReview <= Date.now(),
              ).length
            }
            initialCategory={recallInitialCategory}
            onSaveBlueprint={handleSaveBlueprint}
            onUpdateRecallDraft={(draft) => handleUpdateRecallDraft(activeTopic.id, draft)}
            onSaveQuestion={handleSaveQuestion}
            onSaveEvaluation={handleSaveEvaluation}
            onAddFlashcard={handleAddErrorFlashcard}
            onInspectCitation={(docId, pg, visualId) => handleInspectPage(docId, pg, undefined, visualId)}
            onOpenTutorWithContext={(ctx) => {
              setRecallContext(ctx);
              setActiveTab('tutor');
            }}
            onNavigateTab={(tab, openFsrs) => {
              if (tab === 'mastery' && openFsrs) {
                setMasterySubTab('fsrs');
              }
              setActiveTab(tab);
            }}
            onSpeakTrack={handleSpeakTrack}
          />
        )}

        {activeTab === 'mastery' && activeDocument && activeTopic && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
                <button
                  type="button"
                  onClick={() => setMasterySubTab('overview')}
                  className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    masterySubTab === 'overview'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Adaptive Mastery
                </button>
                <button
                  type="button"
                  onClick={() => setMasterySubTab('fsrs')}
                  className={`rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    masterySubTab === 'fsrs'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  FSRS Revision ({dueReviewsCount} due)
                </button>
              </div>
            </div>

            {masterySubTab === 'overview' ? (
              <MasteryDashboardView
                masteryList={workspace.masteryList}
                evaluations={workspace.evaluations}
                questions={workspace.questions}
                flashcards={workspace.flashcards}
                blueprints={workspace.blueprints}
                errorHistory={workspace.errorHistory}
                documents={workspace.documents}
                onConvertErrorToFlashcard={handleConvertErrorToFlashcard}
                onResolveError={handleResolveError}
                onInspectCitation={(docId, pg, visualId) =>
                  handleInspectPage(docId, pg, undefined, visualId)
                }
                onOpenTutorWithContext={(ctx) => {
                  const doc = workspace.documents.find((d) =>
                    d.topics.some((t) => t.id === ctx.topicId),
                  );
                  if (doc) {
                    handleSelectTopic(doc.id, ctx.topicId);
                  }
                  setRecallContext(ctx);
                  setActiveTab('tutor');
                }}
                onLaunchRecommendation={(tab, category, openFsrs) => {
                  if (category) setRecallInitialCategory(category);
                  if (openFsrs) {
                    setMasterySubTab('fsrs');
                    setActiveTab('mastery');
                  } else {
                    setActiveTab(tab);
                  }
                }}
              />
            ) : (
              <MemoryFSRSView
                document={activeDocument}
                topic={activeTopic}
                flashcards={workspace.flashcards}
                onRateCard={handleRateFlashcard}
                onAddFlashcards={handleAddFlashcardsBatch}
                onEditCard={handleEditFlashcard}
                onDeleteCard={handleDeleteCard}
                onInspectCitation={(docId, pg, visualId) => handleInspectPage(docId, pg, undefined, visualId)}
              />
            )}
          </div>
        )}
      </main>

      {/* Slide-over Source Evidence & Multimodal Image Inspector */}
      {inspectorDoc && (
        <SourceInspectorDrawer
          isOpen={isInspectorOpen}
          document={inspectorDoc}
          target={inspectorTarget}
          onToggleVerifyVisual={handleToggleVerifyVisual}
          onAddVisualElements={handleAddVisualElements}
          onUpdateVisualElement={handleUpdateVisualElement}
          onReplaceVisualElement={handleReplaceVisualElement}
          onDeleteVisualElement={handleDeleteVisualElement}
          onReorderVisualElement={handleReorderVisualElement}
          onUpdateDocumentPages={handleUpdateDocumentPages}
          onClose={() => setIsInspectorOpen(false)}
        />
      )}

      {/* Persistent Audio Learning Bar */}
      {audioTracks.length > 0 && (
        <AudioPlayerBar
          tracks={audioTracks}
          activeIndex={activeTrackIndex}
          speed={playbackSpeed}
          playSignal={audioPlaySignal}
          onChangeIndex={setActiveTrackIndex}
          onChangeSpeed={setPlaybackSpeed}
          onClose={() => setAudioTracks([])}
          onAskVoiceQuestion={() => setActiveTab('tutor')}
          onTestInRecall={() => setActiveTab('recall')}
        />
      )}
    </div>
  );
}
