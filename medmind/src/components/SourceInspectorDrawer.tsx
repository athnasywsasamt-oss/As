import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Check,
  CheckCircle2,
  Edit3,
  FileText,
  GitBranch,
  Image as ImageIcon,
  ImagePlus,
  Loader2,
  Maximize2,
  RefreshCw,
  ScanText,
  Search,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import {
  DocumentPage,
  MedicalDocument,
  SourceInspectorTarget,
  TopicOutline,
  VisualElement,
} from '../types';
import {
  analyzeUploadedVisualWithAI,
  prepareUploadedImage,
  splitPageParagraphs,
  VISUAL_TYPE_LABELS,
} from '../utils/imageStore';
import { buildPreservedSourceOutline } from '../utils/sourceStructure';
import { VisualAttachmentModal } from './VisualAttachmentModal';

interface SourceInspectorDrawerProps {
  isOpen: boolean;
  document: MedicalDocument | undefined;
  target: SourceInspectorTarget | null;
  onToggleVerifyVisual?: (documentId: string, visualId: string) => void;
  onAddVisualElements?: (documentId: string, visuals: VisualElement[]) => void;
  onUpdateVisualElement?: (
    documentId: string,
    visualId: string,
    updates: Partial<VisualElement>,
  ) => void;
  onReplaceVisualElement?: (
    documentId: string,
    visualId: string,
    replacement: VisualElement,
  ) => void;
  onDeleteVisualElement?: (documentId: string, visualId: string) => void;
  onReorderVisualElement?: (
    documentId: string,
    visualId: string,
    direction: 'up' | 'down',
  ) => void;
  onUpdateDocumentPages?: (
    documentId: string,
    pages: DocumentPage[],
    topics: TopicOutline[],
  ) => void;
  onClose: () => void;
}

export const SourceInspectorDrawer: React.FC<SourceInspectorDrawerProps> = ({
  isOpen,
  document,
  target,
  onToggleVerifyVisual,
  onAddVisualElements,
  onUpdateVisualElement,
  onReplaceVisualElement,
  onDeleteVisualElement,
  onReorderVisualElement,
  onUpdateDocumentPages,
  onClose,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [activePage, setActivePage] = useState<number>(1);
  const [galleryFilter, setGalleryFilter] = useState<'all' | 'student_uploaded' | 'pdf_extracted'>(
    'all',
  );
  const [showGallery, setShowGallery] = useState(true);

  // Modal & inline editing states
  const [attachTarget, setAttachTarget] = useState<{
    pageNumber: number;
    paragraphIndex: number;
  } | null>(null);
  const [editingVisualId, setEditingVisualId] = useState<string | null>(null);
  const [draftCaption, setDraftCaption] = useState('');
  const [draftNotes, setDraftNotes] = useState('');
  const [draftPageNumber, setDraftPageNumber] = useState<number>(1);
  const [draftParagraphIdx, setDraftParagraphIdx] = useState<number>(-1);
  const [confirmDeleteVisId, setConfirmDeleteVisId] = useState<string | null>(null);
  const [busyVisualId, setBusyVisualId] = useState<string | null>(null);
  const [previewVisual, setPreviewVisual] = useState<VisualElement | null>(null);
  const [editingPageNum, setEditingPageNum] = useState<number | null>(null);
  const [draftPageText, setDraftPageText] = useState('');
  const [actionError, setActionError] = useState('');

  const replaceFileInputRef = useRef<HTMLInputElement | null>(null);
  const [replaceTargetVis, setReplaceTargetVis] = useState<VisualElement | null>(null);

  const pageRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const visualRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useEffect(() => {
    if (!isOpen) return;
    if (target?.page) {
      setActivePage(target.page);
    }
    const timer = setTimeout(() => {
      if (target?.visualElementId && visualRefs.current[target.visualElementId]) {
        visualRefs.current[target.visualElementId]?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      } else if (target?.page && pageRefs.current[target.page]) {
        pageRefs.current[target.page]?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
      }
    }, 90);
    return () => clearTimeout(timer);
  }, [target, isOpen]);

  const docVisuals = useMemo(() => {
    const raw = document?.visualElements || [];
    return [...raw].sort((a, b) => {
      if (a.pageNumber !== b.pageNumber) return a.pageNumber - b.pageNumber;
      return (a.orderIndex ?? 0) - (b.orderIndex ?? 0);
    });
  }, [document?.visualElements]);

  const galleryVisuals = useMemo(() => {
    if (galleryFilter === 'all') return docVisuals;
    return docVisuals.filter((v) =>
      galleryFilter === 'student_uploaded'
        ? v.sourceOrigin === 'student_uploaded'
        : v.sourceOrigin !== 'student_uploaded',
    );
  }, [docVisuals, galleryFilter]);

  if (!isOpen || !document) return null;

  const isTextEditable =
    document.sourceFormat === 'written' || document.sourceFormat === 'pasted';

  const filteredPages = searchQuery.trim()
    ? document.pages.filter((p) => {
        const q = searchQuery.toLowerCase();
        const pageVisuals = docVisuals.filter((v) => v.pageNumber === p.pageNumber);
        const visualMatches = pageVisuals.some(
          (v) =>
            v.title.toLowerCase().includes(q) ||
            (v.studentCaption || '').toLowerCase().includes(q) ||
            (v.studentNotes || '').toLowerCase().includes(q) ||
            v.clinicalSummary.toLowerCase().includes(q) ||
            (v.structuredTable?.tableTitle || '').toLowerCase().includes(q),
        );
        return (
          p.text.toLowerCase().includes(q) ||
          String(p.pageNumber) === searchQuery.trim() ||
          visualMatches
        );
      })
    : document.pages;

  const startEditingVisual = (vis: VisualElement) => {
    setEditingVisualId(vis.id);
    setDraftCaption(vis.studentCaption || '');
    setDraftNotes(vis.studentNotes || '');
    setDraftPageNumber(vis.pageNumber);
    setDraftParagraphIdx(
      typeof vis.placementAfterParagraphIndex === 'number'
        ? vis.placementAfterParagraphIndex
        : -1,
    );
  };

  const saveVisualEdits = (vis: VisualElement) => {
    if (!onUpdateVisualElement) return;
    const targetPage = document.pages.find((p) => p.pageNumber === draftPageNumber);
    const matchingSec = document.topics.find(
      (t) =>
        t.structureKind === 'original_section' &&
        draftPageNumber >= t.pageStart &&
        draftPageNumber <= t.pageEnd,
    );
    onUpdateVisualElement(document.id, vis.id, {
      studentCaption: draftCaption.trim() || undefined,
      studentNotes: draftNotes.trim() || undefined,
      pageNumber: draftPageNumber,
      sectionId: matchingSec?.id,
      sectionTitle: targetPage?.sectionHint || matchingSec?.title || `Page ${draftPageNumber}`,
      placementAfterParagraphIndex: draftParagraphIdx,
    });
    setEditingVisualId(null);
  };

  const handleReplaceImageFile = async (file: File, targetVis: VisualElement) => {
    if (!onReplaceVisualElement) return;
    setActionError('');
    setBusyVisualId(targetVis.id);
    try {
      const prepared = await prepareUploadedImage(file);
      const targetPage = document.pages.find((p) => p.pageNumber === targetVis.pageNumber);
      const analyzed = await analyzeUploadedVisualWithAI({
        id: targetVis.id,
        dataUrl: prepared.dataUrl,
        mimeType: prepared.mimeType,
        fileName: prepared.fileName,
        pageNumber: targetVis.pageNumber,
        documentTitle: document.title,
        sectionId: targetVis.sectionId,
        sectionTitle: targetVis.sectionTitle,
        placementAfterParagraphIndex: targetVis.placementAfterParagraphIndex,
        orderIndex: targetVis.orderIndex,
        studentCaption: targetVis.studentCaption,
        studentNotes: targetVis.studentNotes,
        surroundingText: targetPage?.text || '',
        contentHash: prepared.contentHash,
      });
      onReplaceVisualElement(document.id, targetVis.id, analyzed);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to replace image.');
    } finally {
      setBusyVisualId(null);
      setReplaceTargetVis(null);
    }
  };

  const handleReanalyzeVisual = async (vis: VisualElement) => {
    if (!onReplaceVisualElement || !vis.imageDataUrl) return;
    setActionError('');
    setBusyVisualId(vis.id);
    try {
      const targetPage = document.pages.find((p) => p.pageNumber === vis.pageNumber);
      const analyzed = await analyzeUploadedVisualWithAI({
        id: vis.id,
        dataUrl: vis.imageDataUrl,
        mimeType: vis.mimeType || 'image/jpeg',
        fileName: vis.fileName || `${vis.title}.jpg`,
        pageNumber: vis.pageNumber,
        documentTitle: document.title,
        sectionId: vis.sectionId,
        sectionTitle: vis.sectionTitle,
        placementAfterParagraphIndex: vis.placementAfterParagraphIndex,
        orderIndex: vis.orderIndex,
        studentCaption: vis.studentCaption,
        studentNotes: vis.studentNotes,
        surroundingText: targetPage?.text || '',
        contentHash: vis.contentHash,
      });
      onReplaceVisualElement(document.id, vis.id, analyzed);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Re-analysis failed.');
    } finally {
      setBusyVisualId(null);
    }
  };

  const saveEditedPageText = (pageNumber: number) => {
    if (!onUpdateDocumentPages) return;
    const nextPages = document.pages.map((p) =>
      p.pageNumber === pageNumber
        ? {
            ...p,
            text: draftPageText.trim() || p.text,
            sectionHint:
              draftPageText
                .trim()
                .split('\n')
                .find((l) => l.trim().length > 3)?.slice(0, 75) || p.sectionHint,
          }
        : p,
    );
    const nextTopics = buildPreservedSourceOutline(
      document.id,
      document.title,
      document.subject,
      nextPages,
    );
    onUpdateDocumentPages(document.id, nextPages, nextTopics);
    setEditingPageNum(null);
  };

  const renderVisualBlock = (vis: VisualElement, visIdx: number, pageVisualCount: number) => {
    const isTargetVis = target?.visualElementId === vis.id;
    const nodeMap = new Map((vis.algorithmGraph?.nodes || []).map((n) => [n.id, n]));
    const needsAlert = vis.needsVerification && !vis.verifiedByStudent;
    const isEditing = editingVisualId === vis.id;
    const isBusy = busyVisualId === vis.id;
    const isStudentUpload = vis.sourceOrigin === 'student_uploaded';
    const placementLabel =
      typeof vis.placementAfterParagraphIndex === 'number' && vis.placementAfterParagraphIndex >= 0
        ? `Inline · After Para ${vis.placementAfterParagraphIndex + 1}`
        : vis.placementAfterParagraphIndex === -1
          ? 'Inline · Section Top'
          : 'Page Visual';

    const editPageParagraphs = splitPageParagraphs(
      document.pages.find((p) => p.pageNumber === draftPageNumber)?.text || '',
    );

    return (
      <div
        key={vis.id}
        ref={(el) => {
          visualRefs.current[vis.id] = el;
        }}
        className={`my-4 space-y-3 rounded-lg border p-4 transition-colors ${
          isTargetVis
            ? 'border-teal-500 bg-teal-50/35'
            : isStudentUpload
              ? 'border-slate-200 bg-slate-50/50'
              : 'border-slate-200 bg-white'
        }`}
      >
        {/* Visual Metadata Header */}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              {vis.algorithmGraph ? (
                <GitBranch className="h-3.5 w-3.5 text-teal-700" />
              ) : vis.structuredTable ? (
                <Table2 className="h-3.5 w-3.5 text-teal-700" />
              ) : (
                <ImageIcon className="h-3.5 w-3.5 text-teal-700" />
              )}
              <span className="font-medium text-teal-800">
                {VISUAL_TYPE_LABELS[vis.type] || vis.type}
              </span>
              <span aria-hidden="true">·</span>
              <span>{isStudentUpload ? 'Student Upload' : 'PDF Visual'}</span>
              <span aria-hidden="true">·</span>
              <span>{placementLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {vis.processingStatus === 'unreadable_reference'
                  ? 'Visual Reference Only'
                  : `Confidence ${vis.confidence}%`}
              </span>
              <span aria-hidden="true">·</span>
              {vis.verifiedByStudent ? (
                <span className="inline-flex items-center gap-1 font-medium text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Verified
                </span>
              ) : needsAlert ? (
                <span className="inline-flex items-center gap-1 font-medium text-amber-800">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Needs Verification
                </span>
              ) : (
                <span className="text-slate-600">Auto-Verified</span>
              )}
            </div>
            <h3 className="mt-1 text-sm font-semibold text-slate-900">{vis.title}</h3>
          </div>

          {/* Action Toolbar */}
          <div className="flex flex-wrap items-center gap-1 shrink-0">
            {onReorderVisualElement && pageVisualCount > 1 && (
              <>
                <button
                  type="button"
                  disabled={visIdx === 0 || isBusy}
                  onClick={() => onReorderVisualElement(document.id, vis.id, 'up')}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-35"
                  title="Move image earlier"
                  aria-label="Move image up"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={visIdx === pageVisualCount - 1 || isBusy}
                  onClick={() => onReorderVisualElement(document.id, vis.id, 'down')}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 disabled:opacity-35"
                  title="Move image later"
                  aria-label="Move image down"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
              </>
            )}

            {onUpdateVisualElement && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() =>
                  isEditing ? setEditingVisualId(null) : startEditingVisual(vis)
                }
                className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Edit3 className="h-3.5 w-3.5" />
                <span>{isEditing ? 'Close' : 'Edit'}</span>
              </button>
            )}

            {onReplaceVisualElement && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => {
                  setReplaceTargetVis(vis);
                  replaceFileInputRef.current?.click();
                }}
                className="inline-flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {isBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <RefreshCw className="h-3.5 w-3.5" />
                )}
                <span>Replace</span>
              </button>
            )}

            {onToggleVerifyVisual && (vis.needsVerification || vis.verifiedByStudent) && (
              <button
                type="button"
                onClick={() => onToggleVerifyVisual(document.id, vis.id)}
                className={`inline-flex h-8 items-center rounded-md border px-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  vis.verifiedByStudent
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                    : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                }`}
              >
                {vis.verifiedByStudent ? 'Verified ✓' : 'Verify'}
              </button>
            )}

            {onDeleteVisualElement &&
              (confirmDeleteVisId === vis.id ? (
                <div className="inline-flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      onDeleteVisualElement(document.id, vis.id);
                      setConfirmDeleteVisId(null);
                    }}
                    className="inline-flex h-8 items-center rounded-md bg-red-600 px-2.5 text-xs font-medium text-white hover:bg-red-700"
                  >
                    Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteVisId(null)}
                    className="inline-flex h-8 items-center rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-600"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteVisId(vis.id)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                  aria-label={`Delete ${vis.title}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              ))}
          </div>
        </div>

        {/* Distinct Student-Provided Caption & Notes */}
        {(vis.studentCaption || vis.studentNotes) && !isEditing && (
          <div className="border-l-2 border-slate-300 pl-3 text-xs text-slate-700">
            {vis.studentCaption && (
              <div>
                <strong className="text-slate-900">Student Caption: </strong>
                <span>{vis.studentCaption}</span>
              </div>
            )}
            {vis.studentNotes && (
              <div className="mt-0.5 text-slate-600">
                <strong className="text-slate-800">Notes: </strong>
                <span>{vis.studentNotes}</span>
              </div>
            )}
          </div>
        )}

        {/* Inline Edit Caption, Notes & Section/Paragraph Placement */}
        {isEditing && (
          <div className="space-y-3 border-y border-slate-200 bg-white p-3 text-xs">
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className="block font-medium text-slate-700">
                  Student Caption (Your Label)
                </label>
                <input
                  type="text"
                  value={draftCaption}
                  onChange={(e) => setDraftCaption(e.target.value)}
                  placeholder="Optional caption for this image"
                  className="mt-1 w-full rounded-md border border-slate-200 px-2.5 py-1.5 focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700">Study Note</label>
                <input
                  type="text"
                  value={draftNotes}
                  onChange={(e) => setDraftNotes(e.target.value)}
                  placeholder="Optional study notes"
                  className="mt-1 w-full rounded-md border border-slate-200 px-2.5 py-1.5 focus:border-teal-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div>
                <label className="block font-medium text-slate-700">Page / Section</label>
                <select
                  value={draftPageNumber}
                  onChange={(e) => {
                    setDraftPageNumber(Number(e.target.value));
                    setDraftParagraphIdx(-1);
                  }}
                  className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 focus:border-teal-600 focus:outline-none"
                >
                  {document.pages.map((p) => (
                    <option key={p.pageNumber} value={p.pageNumber}>
                      Page {p.pageNumber}
                      {p.sectionHint ? ` — ${p.sectionHint.slice(0, 36)}` : ''}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-medium text-slate-700">
                  Inline Placement Position
                </label>
                <select
                  value={draftParagraphIdx}
                  onChange={(e) => setDraftParagraphIdx(Number(e.target.value))}
                  className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 focus:border-teal-600 focus:outline-none"
                >
                  <option value={-1}>Top of section / page</option>
                  {editPageParagraphs.map((para, pIdx) => (
                    <option key={pIdx} value={pIdx}>
                      After Paragraph {pIdx + 1}: “{para.replace(/\s+/g, ' ').slice(0, 28)}…”
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingVisualId(null)}
                className="rounded-md border border-slate-200 px-3 py-1.5 font-medium text-slate-700"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => saveVisualEdits(vis)}
                className="inline-flex items-center gap-1 rounded-md bg-teal-700 px-3 py-1.5 font-medium text-white hover:bg-teal-800"
              >
                <Check className="h-3.5 w-3.5" />
                <span>Save Changes</span>
              </button>
            </div>
          </div>
        )}

        {needsAlert && vis.verificationReasons && vis.verificationReasons.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
            <div>
              <span className="font-semibold">Check original source visual: </span>
              <span>{vis.verificationReasons.join('; ')}</span>
            </div>
            {vis.imageDataUrl && onReplaceVisualElement && (
              <button
                type="button"
                disabled={isBusy}
                onClick={() => void handleReanalyzeVisual(vis)}
                className="font-medium text-teal-800 underline hover:text-teal-950"
              >
                {isBusy ? 'Re-analyzing...' : 'Re-analyze Image'}
              </button>
            )}
          </div>
        )}

        {/* Original Preserved Image */}
        {vis.imageDataUrl && (
          <div className="group relative overflow-hidden rounded-lg border border-slate-200 bg-white p-2">
            <img
              src={vis.imageDataUrl}
              alt={vis.studentCaption || vis.title}
              onClick={() => setPreviewVisual(vis)}
              className="mx-auto max-h-72 w-full cursor-zoom-in object-contain"
            />
            <button
              type="button"
              onClick={() => setPreviewVisual(vis)}
              className="absolute right-3 bottom-3 inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white/95 px-2 py-1 text-[11px] font-medium text-slate-700 shadow-sm hover:text-teal-800"
            >
              <Maximize2 className="h-3 w-3" />
              <span>Preview</span>
            </button>
          </div>
        )}

        {/* AI Interpretation (explicitly labeled as AI-extracted, distinct from verified source text) */}
        <p className="text-xs leading-relaxed text-slate-700">
          <strong className="text-slate-900">
            {vis.verifiedByStudent
              ? 'Verified Visual Summary: '
              : 'AI Visual Interpretation (Unverified): '}
          </strong>
          {vis.clinicalSummary}
        </p>

        {vis.visibleLabels && vis.visibleLabels.length > 0 && (
          <div className="text-xs text-slate-600">
            <strong className="text-slate-800">Visible Labels &amp; Legends: </strong>
            {vis.visibleLabels.join(' · ')}
          </div>
        )}

        {/* Directed Algorithm Graph */}
        {vis.algorithmGraph && (
          <div className="space-y-2.5 border-t border-slate-200 pt-2.5 text-xs">
            <div className="font-semibold text-slate-900">
              Directed Decision Graph · Start:{' '}
              <span className="text-teal-800">
                {nodeMap.get(vis.algorithmGraph.startingPoint)?.label ||
                  vis.algorithmGraph.startingPoint}
              </span>
            </div>

            <div className="divide-y divide-slate-100">
              {vis.algorithmGraph.nodes.map((node) => (
                <div key={node.id} className="flex items-start gap-2 py-1.5">
                  <span className="w-20 shrink-0 font-mono text-[11px] font-semibold uppercase text-slate-500">
                    {node.nodeType}
                  </span>
                  <div className="min-w-0">
                    <span className="font-medium text-slate-900">{node.label}</span>
                    {node.details && <span className="text-slate-600"> — {node.details}</span>}
                  </div>
                </div>
              ))}
            </div>

            {vis.algorithmGraph.edges.length > 0 && (
              <div className="space-y-1 border-t border-slate-100 pt-2">
                <div className="font-semibold text-slate-700">
                  Directed Transitions &amp; Branch Conditions
                </div>
                <ul className="space-y-1">
                  {vis.algorithmGraph.edges.map((edge, eIdx) => {
                    const fromLabel = nodeMap.get(edge.fromNodeId)?.label || edge.fromNodeId;
                    const toLabel = nodeMap.get(edge.toNodeId)?.label || edge.toNodeId;
                    return (
                      <li
                        key={eIdx}
                        className={`flex flex-wrap items-center gap-1.5 ${
                          edge.isAmbiguous ? 'text-amber-800' : 'text-slate-700'
                        }`}
                      >
                        <span className="font-medium text-slate-900">{fromLabel}</span>
                        <ArrowRight className="h-3 w-3 shrink-0 text-teal-700" />
                        {edge.condition && (
                          <span className="font-mono text-[11px] text-teal-800">
                            [{edge.condition}]
                          </span>
                        )}
                        <span className="font-medium text-slate-900">{toLabel}</span>
                        {edge.isAmbiguous && (
                          <span className="font-medium text-amber-700">
                            (Ambiguous arrow — verify image)
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {vis.algorithmGraph.ambiguousPaths && vis.algorithmGraph.ambiguousPaths.length > 0 && (
              <div className="text-amber-800">
                <strong>Flagged Ambiguous Paths: </strong>
                {vis.algorithmGraph.ambiguousPaths.join('; ')}
              </div>
            )}
          </div>
        )}

        {/* Structured Table */}
        {vis.structuredTable && (
          <div className="space-y-2 border-t border-slate-200 pt-2.5 text-xs">
            <div className="font-semibold text-slate-900">
              Structured Table: {vis.structuredTable.tableTitle}
            </div>
            <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-700">
                    {vis.structuredTable.rows.some((r) => Boolean(r.rowHeader)) && (
                      <th className="px-3 py-2 font-semibold">Item / Criterion</th>
                    )}
                    {vis.structuredTable.headers.map((hdr, hIdx) => (
                      <th key={hIdx} className="px-3 py-2 font-semibold">
                        {hdr}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {vis.structuredTable.rows.map((row, rIdx) => (
                    <tr key={rIdx} className="align-top">
                      {vis.structuredTable!.rows.some((r) => Boolean(r.rowHeader)) && (
                        <td className="px-3 py-2 font-semibold text-slate-900">
                          {row.rowHeader || '—'}
                        </td>
                      )}
                      {row.cells.map((cell, cIdx) => (
                        <td key={cIdx} className="px-3 py-2 text-slate-700">
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {vis.structuredTable.unitsPreserved &&
              vis.structuredTable.unitsPreserved.length > 0 && (
                <div className="text-slate-600">
                  <strong className="text-slate-800">Units Preserved: </strong>
                  {vis.structuredTable.unitsPreserved.join(', ')}
                </div>
              )}

            {vis.structuredTable.abbreviations &&
              vis.structuredTable.abbreviations.length > 0 && (
                <div className="text-slate-600">
                  <strong className="text-slate-800">Abbreviations: </strong>
                  {vis.structuredTable.abbreviations.join(' · ')}
                </div>
              )}

            {vis.structuredTable.exceptions && vis.structuredTable.exceptions.length > 0 && (
              <div className="text-slate-700">
                <strong className="text-slate-900">Exceptions: </strong>
                {vis.structuredTable.exceptions.join('; ')}
              </div>
            )}

            {vis.structuredTable.footnotes && vis.structuredTable.footnotes.length > 0 && (
              <div className="text-slate-500">
                <strong className="text-slate-700">Footnotes: </strong>
                {vis.structuredTable.footnotes.join(' | ')}
              </div>
            )}

            {vis.structuredTable.unreadableCells &&
              vis.structuredTable.unreadableCells.length > 0 && (
                <div className="text-amber-800">
                  <strong>Unreadable / Partial Cells Flagged: </strong>
                  {vis.structuredTable.unreadableCells.join('; ')}
                </div>
              )}
          </div>
        )}

        {vis.keyFindings && vis.keyFindings.length > 0 && (
          <div className="text-xs text-slate-600">
            <strong className="text-slate-800">Key Visual Findings: </strong>
            {vis.keyFindings.join(' · ')}
          </div>
        )}
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/30 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-label="Unified Source & Image Inspector"
    >
      <input
        ref={replaceFileInputRef}
        type="file"
        accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file && replaceTargetVis) {
            void handleReplaceImageFile(file, replaceTargetVis);
          }
          e.target.value = '';
        }}
      />

      <div className="flex h-full w-full max-w-3xl flex-col border-l border-slate-200 bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-teal-700">
              <BookOpen className="h-3.5 w-3.5 shrink-0" />
              <span>Unified Source &amp; Visual Reader</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                Page {activePage} of {document.totalPages}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums text-slate-600">
                {docVisuals.length} image{docVisuals.length === 1 ? '' : 's'}
              </span>
            </div>
            <h2 className="mt-0.5 truncate text-base font-semibold text-slate-900">
              {document.title}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onAddVisualElements && (
              <button
                type="button"
                onClick={() =>
                  setAttachTarget({ pageNumber: activePage, paragraphIndex: -1 })
                }
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-teal-700 px-3 text-xs font-medium text-white hover:bg-teal-800 whitespace-nowrap"
              >
                <ImagePlus className="h-3.5 w-3.5" />
                <span>Add Image</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
              aria-label="Close source inspector"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Search, Page Jumper & Gallery Toggle */}
        <div className="border-b border-slate-200 bg-slate-50 px-5 py-3 sm:px-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search source text, captions, tables, or algorithms..."
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0">
              {document.pages.map((p) => {
                const hasVisuals = docVisuals.some((v) => v.pageNumber === p.pageNumber);
                return (
                  <button
                    key={p.pageNumber}
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setActivePage(p.pageNumber);
                      setTimeout(() => {
                        pageRefs.current[p.pageNumber]?.scrollIntoView({
                          behavior: 'smooth',
                          block: 'start',
                        });
                      }, 30);
                    }}
                    className={`shrink-0 rounded-md px-2.5 py-1 font-mono text-xs font-medium tabular-nums transition-colors ${
                      activePage === p.pageNumber
                        ? 'bg-teal-700 text-white'
                        : 'border border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    p.{p.pageNumber}
                    {hasVisuals ? '*' : ''}
                  </button>
                );
              })}
            </div>
          </div>

          {actionError && (
            <div className="mt-2.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {actionError}
            </div>
          )}

          {target?.highlightText && (
            <div className="mt-2.5 rounded-lg border border-teal-200 bg-teal-50/70 px-3 py-2 text-xs text-teal-900">
              <span className="font-semibold">Cited excerpt: </span>
              <span>“{target.highlightText}”</span>
            </div>
          )}

          {document.visualExtractionIncomplete && (
            <div className="mt-2.5 flex items-center gap-2 text-xs text-amber-800">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
              <span>
                Some dense PDF pages could not complete automated visual extraction; you can also
                attach screenshots or images manually.
              </span>
            </div>
          )}
        </div>

        {/* Topic Image Gallery Strip */}
        {docVisuals.length > 0 && (
          <div className="border-b border-slate-200 bg-white px-5 py-3 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                <ImageIcon className="h-3.5 w-3.5 text-teal-700" />
                <span>Topic Image Gallery ({docVisuals.length})</span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 rounded-md bg-slate-100 p-0.5 text-[11px]">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'student_uploaded', label: 'Uploaded' },
                      { id: 'pdf_extracted', label: 'PDF' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setGalleryFilter(tab.id)}
                      className={`rounded px-2 py-0.5 font-medium transition-colors ${
                        galleryFilter === tab.id
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setShowGallery((prev) => !prev)}
                  className="text-xs font-medium text-teal-700 hover:underline"
                >
                  {showGallery ? 'Hide Gallery' : 'Show Gallery'}
                </button>
              </div>
            </div>

            {showGallery && (
              <div className="mt-2.5 flex gap-3 overflow-x-auto pb-1">
                {galleryVisuals.map((vis) => (
                  <button
                    key={vis.id}
                    type="button"
                    onClick={() => {
                      setActivePage(vis.pageNumber);
                      visualRefs.current[vis.id]?.scrollIntoView({
                        behavior: 'smooth',
                        block: 'start',
                      });
                    }}
                    className={`group flex w-40 shrink-0 flex-col overflow-hidden rounded-lg border text-left transition-colors ${
                      target?.visualElementId === vis.id
                        ? 'border-teal-600 bg-teal-50/40'
                        : 'border-slate-200 bg-slate-50/60 hover:border-teal-500'
                    }`}
                  >
                    <div className="flex h-20 w-full items-center justify-center overflow-hidden border-b border-slate-200 bg-white">
                      {vis.imageDataUrl ? (
                        <img
                          src={vis.imageDataUrl}
                          alt={vis.studentCaption || vis.title}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <ImageIcon className="h-6 w-6 text-slate-300" />
                      )}
                    </div>
                    <div className="p-2">
                      <div className="truncate text-[11px] font-semibold text-slate-900">
                        {vis.studentCaption || vis.title}
                      </div>
                      <div className="mt-0.5 flex items-center justify-between font-mono text-[10px] text-slate-500 tabular-nums">
                        <span>p.{vis.pageNumber}</span>
                        <span>
                          {vis.sourceOrigin === 'student_uploaded' ? 'Uploaded' : 'PDF'}
                        </span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Unified Content Stream (Written Text + Inline Paragraph-Positioned Images) */}
        <div className="flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-6">
          {filteredPages.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              No source passages or visuals matched “{searchQuery}”.
            </div>
          ) : (
            filteredPages.map((page) => {
              const isTargetPage = target?.page === page.pageNumber;
              const pageVisuals = docVisuals.filter((v) => v.pageNumber === page.pageNumber);
              const paragraphs = splitPageParagraphs(page.text);
              const topVisuals = pageVisuals.filter(
                (v) => v.placementAfterParagraphIndex === -1,
              );
              const unassignedBottomVisuals = pageVisuals.filter(
                (v) =>
                  typeof v.placementAfterParagraphIndex !== 'number' ||
                  v.placementAfterParagraphIndex >= paragraphs.length,
              );

              return (
                <div
                  key={page.pageNumber}
                  ref={(el) => {
                    pageRefs.current[page.pageNumber] = el;
                  }}
                  className={`rounded-xl border p-5 transition-colors ${
                    isTargetPage
                      ? 'border-teal-500 bg-teal-50/15'
                      : 'border-slate-200 bg-white'
                  }`}
                >
                  {/* Page Header */}
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                    <div className="flex items-center gap-2 text-xs font-medium text-slate-600">
                      <FileText className="h-3.5 w-3.5 text-teal-700" />
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        Page {page.pageNumber}
                      </span>
                      {page.sectionHint && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate text-slate-500">{page.sectionHint}</span>
                        </>
                      )}
                      {pageVisuals.length > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-teal-700 tabular-nums">
                            {pageVisuals.length} visual{pageVisuals.length === 1 ? '' : 's'}
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {page.ocrUsed && (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-sky-700">
                          <ScanText className="h-3.5 w-3.5" />
                          OCR
                        </span>
                      )}
                      {isTextEditable && onUpdateDocumentPages && (
                        <button
                          type="button"
                          onClick={() => {
                            if (editingPageNum === page.pageNumber) {
                              setEditingPageNum(null);
                            } else {
                              setEditingPageNum(page.pageNumber);
                              setDraftPageText(page.text);
                            }
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Edit3 className="h-3 w-3" />
                          <span>
                            {editingPageNum === page.pageNumber ? 'Cancel Edit' : 'Edit Text'}
                          </span>
                        </button>
                      )}
                      {onAddVisualElements && (
                        <button
                          type="button"
                          onClick={() =>
                            setAttachTarget({ pageNumber: page.pageNumber, paragraphIndex: -1 })
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-teal-200 bg-teal-50/50 px-2.5 py-1 text-xs font-medium text-teal-800 hover:bg-teal-100/70"
                        >
                          <ImagePlus className="h-3 w-3" />
                          <span>Add Image Here</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Visuals placed at Top of Page/Section */}
                  {topVisuals.map((vis) =>
                    renderVisualBlock(
                      vis,
                      pageVisuals.findIndex((pv) => pv.id === vis.id),
                      pageVisuals.length,
                    ),
                  )}

                  {/* Written Content or Paragraph-by-Paragraph Stream with Inline Images */}
                  {editingPageNum === page.pageNumber ? (
                    <div className="space-y-3">
                      <textarea
                        rows={10}
                        value={draftPageText}
                        onChange={(e) => setDraftPageText(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm leading-relaxed text-slate-800 focus:border-teal-600 focus:outline-none"
                      />
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setEditingPageNum(null)}
                          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => saveEditedPageText(page.pageNumber)}
                          className="rounded-lg bg-teal-700 px-4 py-1.5 text-xs font-medium text-white hover:bg-teal-800"
                        >
                          Save Page Text
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {paragraphs.map((para, pIdx) => {
                        const inlineHere = pageVisuals.filter(
                          (v) => v.placementAfterParagraphIndex === pIdx,
                        );
                        return (
                          <div key={pIdx}>
                            <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed text-slate-700">
                              {para}
                            </pre>

                            {/* Visuals explicitly attached after this paragraph */}
                            {inlineHere.map((vis) =>
                              renderVisualBlock(
                                vis,
                                pageVisuals.findIndex((pv) => pv.id === vis.id),
                                pageVisuals.length,
                              ),
                            )}

                            {/* Subtle inline insertion point between paragraphs */}
                            {onAddVisualElements && (
                              <div className="mt-2 flex items-center gap-2">
                                <div className="h-px flex-1 bg-slate-100" />
                                <button
                                  type="button"
                                  onClick={() =>
                                    setAttachTarget({
                                      pageNumber: page.pageNumber,
                                      paragraphIndex: pIdx,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium text-slate-400 transition-colors hover:bg-teal-50 hover:text-teal-800"
                                >
                                  <ImagePlus className="h-3 w-3" />
                                  <span>Insert image after paragraph {pIdx + 1}</span>
                                </button>
                                <div className="h-px flex-1 bg-slate-100" />
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Legacy / Page-End Visuals */}
                  {unassignedBottomVisuals.map((vis) =>
                    renderVisualBlock(
                      vis,
                      pageVisuals.findIndex((pv) => pv.id === vis.id),
                      pageVisuals.length,
                    ),
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Add Image Modal targeted to chosen section/paragraph */}
      {attachTarget && onAddVisualElements && (
        <VisualAttachmentModal
          isOpen
          documentTitle={document.title}
          pages={document.pages}
          topics={document.topics}
          existingVisuals={docVisuals}
          initialPageNumber={attachTarget.pageNumber}
          initialParagraphIndex={attachTarget.paragraphIndex}
          onClose={() => setAttachTarget(null)}
          onAttachVisuals={(newVisuals) => {
            onAddVisualElements(document.id, newVisuals);
            setAttachTarget(null);
          }}
        />
      )}

      {/* Lightbox Image Preview */}
      {previewVisual && previewVisual.imageDataUrl && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/80 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setPreviewVisual(null)}
        >
          <div
            className="max-h-[92vh] w-full max-w-4xl overflow-hidden rounded-xl border border-slate-700 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3">
              <div className="min-w-0">
                <div className="truncate text-sm font-semibold text-slate-900">
                  {previewVisual.studentCaption || previewVisual.title}
                </div>
                <div className="text-xs text-slate-500">
                  {VISUAL_TYPE_LABELS[previewVisual.type]} · Page {previewVisual.pageNumber}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewVisual(null)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                aria-label="Close preview"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="max-h-[78vh] overflow-auto bg-slate-50 p-4">
              <img
                src={previewVisual.imageDataUrl}
                alt={previewVisual.studentCaption || previewVisual.title}
                className="mx-auto max-h-[72vh] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
