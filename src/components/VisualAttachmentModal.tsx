import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ImagePlus,
  Loader2,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { DocumentPage, TopicOutline, VisualElement } from '../types';
import {
  analyzeUploadedVisualWithAI,
  prepareUploadedImage,
  splitPageParagraphs,
  VISUAL_TYPE_LABELS,
} from '../utils/imageStore';

interface StagedImageItem {
  localId: string;
  fileName: string;
  mimeType: string;
  dataUrl: string;
  contentHash: string;
  studentCaption: string;
  studentNotes: string;
  pageNumber: number;
  sectionId?: string;
  sectionTitle?: string;
  placementAfterParagraphIndex: number; // -1 = top of page/section, 0..N = after paragraph N
}

interface VisualAttachmentModalProps {
  isOpen: boolean;
  documentTitle: string;
  pages: DocumentPage[];
  topics?: TopicOutline[];
  existingVisuals?: VisualElement[];
  initialPageNumber?: number;
  initialParagraphIndex?: number;
  onClose: () => void;
  onAttachVisuals: (visuals: VisualElement[]) => void;
}

export const VisualAttachmentModal: React.FC<VisualAttachmentModalProps> = ({
  isOpen,
  documentTitle,
  pages,
  topics = [],
  existingVisuals = [],
  initialPageNumber = 1,
  initialParagraphIndex = -1,
  onClose,
  onAttachVisuals,
}) => {
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  const safePages =
    pages.length > 0
      ? pages
      : [{ pageNumber: 1, text: '', sectionHint: documentTitle || 'Page 1' }];

  const [selectedPage, setSelectedPage] = useState<number>(
    safePages.some((p) => p.pageNumber === initialPageNumber)
      ? initialPageNumber
      : safePages[0].pageNumber,
  );
  const [selectedParagraphIdx, setSelectedParagraphIdx] = useState<number>(initialParagraphIndex);
  const [stagedItems, setStagedItems] = useState<StagedImageItem[]>([]);
  const [analyzedResults, setAnalyzedResults] = useState<VisualElement[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisStatusText, setAnalysisStatusText] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [duplicateNotice, setDuplicateNotice] = useState('');

  const activePageObj =
    safePages.find((p) => p.pageNumber === selectedPage) || safePages[0];

  const pageParagraphs = useMemo(
    () => splitPageParagraphs(activePageObj?.text || ''),
    [activePageObj?.text],
  );

  const matchingSection = useMemo(() => {
    const exactSection = topics.find(
      (t) =>
        t.structureKind === 'original_section' &&
        selectedPage >= t.pageStart &&
        selectedPage <= t.pageEnd,
    );
    return exactSection || topics[0];
  }, [topics, selectedPage]);

  if (!isOpen) return null;

  const handleFilesSelected = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setErrorMsg('');
    setDuplicateNotice('');

    const existingHashes = new Set([
      ...existingVisuals.map((v) => v.contentHash).filter(Boolean),
      ...stagedItems.map((s) => s.contentHash),
    ]);

    const added: StagedImageItem[] = [];
    const skippedDuplicates: string[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        const prepared = await prepareUploadedImage(file);
        if (existingHashes.has(prepared.contentHash)) {
          skippedDuplicates.push(file.name);
          continue;
        }
        existingHashes.add(prepared.contentHash);
        added.push({
          localId: `stg_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
          fileName: prepared.fileName,
          mimeType: prepared.mimeType,
          dataUrl: prepared.dataUrl,
          contentHash: prepared.contentHash,
          studentCaption: '',
          studentNotes: '',
          pageNumber: selectedPage,
          sectionId: matchingSection?.id,
          sectionTitle:
            activePageObj?.sectionHint || matchingSection?.title || `Page ${selectedPage}`,
          placementAfterParagraphIndex: selectedParagraphIdx,
        });
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : `Could not read ${file.name}.`);
      }
    }

    if (skippedDuplicates.length > 0) {
      setDuplicateNotice(
        `Skipped duplicate image${skippedDuplicates.length === 1 ? '' : 's'}: ${skippedDuplicates.join(', ')}`,
      );
    }

    if (added.length > 0) {
      setStagedItems((prev) => [...prev, ...added]);
    }
  };

  const handleProcessAndAttach = async () => {
    if (stagedItems.length === 0 || isAnalyzing) return;
    setIsAnalyzing(true);
    setErrorMsg('');

    const baseOrder = existingVisuals.length;
    const processed: VisualElement[] = [];

    for (let i = 0; i < stagedItems.length; i++) {
      const item = stagedItems[i];
      setAnalysisStatusText(
        `Analyzing image ${i + 1} of ${stagedItems.length} (${item.fileName})...`,
      );
      const targetPage = safePages.find((p) => p.pageNumber === item.pageNumber);
      const visId = `vis_u_${Date.now().toString(36)}_${i}_${Math.random()
        .toString(36)
        .slice(2, 5)}`;

      const analyzed = await analyzeUploadedVisualWithAI({
        id: visId,
        dataUrl: item.dataUrl,
        mimeType: item.mimeType,
        fileName: item.fileName,
        pageNumber: item.pageNumber,
        documentTitle,
        sectionId: item.sectionId,
        sectionTitle: item.sectionTitle,
        placementAfterParagraphIndex: item.placementAfterParagraphIndex,
        orderIndex: baseOrder + i,
        studentCaption: item.studentCaption,
        studentNotes: item.studentNotes,
        surroundingText: targetPage?.text || '',
        contentHash: item.contentHash,
      });

      processed.push(analyzed);
    }

    setAnalyzedResults(processed);
    setIsAnalyzing(false);
    setAnalysisStatusText('');
    onAttachVisuals(processed);
    setStagedItems([]);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Add Images to Medical Topic"
    >
      <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-teal-700">
              Universal Multimodal Visual Attachment
            </p>
            <h2 className="mt-0.5 truncate text-base font-semibold text-slate-900">
              Add Images to {documentTitle || 'Medical Topic'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Upload algorithms, flowcharts, tables, radiology, histopathology, or diagrams
              (JPG, PNG, WEBP).
            </p>
          </div>
          <button
            type="button"
            disabled={isAnalyzing}
            onClick={onClose}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-900 disabled:opacity-40"
            aria-label="Close image attachment modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* Placement Picker */}
          <div className="grid grid-cols-1 gap-3 border-b border-slate-100 pb-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Target Section / Page
              </label>
              <select
                value={selectedPage}
                disabled={isAnalyzing}
                onChange={(e) => {
                  setSelectedPage(Number(e.target.value));
                  setSelectedParagraphIdx(-1);
                }}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-teal-600 focus:outline-none"
              >
                {safePages.map((p) => (
                  <option key={p.pageNumber} value={p.pageNumber}>
                    Page {p.pageNumber}
                    {p.sectionHint ? ` — ${p.sectionHint.slice(0, 42)}` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700">
                Inline Placement Position
              </label>
              <select
                value={selectedParagraphIdx}
                disabled={isAnalyzing}
                onChange={(e) => setSelectedParagraphIdx(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-teal-600 focus:outline-none"
              >
                <option value={-1}>Top of section / page</option>
                {pageParagraphs.map((para, idx) => (
                  <option key={idx} value={idx}>
                    After Paragraph {idx + 1}: “{para.replace(/\s+/g, ' ').slice(0, 34)}…”
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Upload & Camera Controls */}
          <div className="flex flex-wrap items-center gap-2.5">
            <input
              ref={galleryInputRef}
              type="file"
              multiple
              accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                void handleFilesSelected(e.target.files);
                e.target.value = '';
              }}
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                void handleFilesSelected(e.target.files);
                e.target.value = '';
              }}
            />

            <button
              type="button"
              disabled={isAnalyzing}
              onClick={() => galleryInputRef.current?.click()}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50"
            >
              <Upload className="h-4 w-4" />
              <span>Select Images (Gallery / Files)</span>
            </button>

            <button
              type="button"
              disabled={isAnalyzing}
              onClick={() => cameraInputRef.current?.click()}
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Camera className="h-4 w-4 text-teal-700" />
              <span>Take Photo</span>
            </button>
          </div>

          {duplicateNotice && (
            <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
              <span>{duplicateNotice}</span>
            </div>
          )}

          {errorMsg && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {errorMsg}
            </div>
          )}

          {/* Staged Image Queue */}
          {stagedItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-6 py-10 text-center">
              <ImagePlus className="mx-auto h-8 w-8 text-slate-400" />
              <p className="mt-2 text-sm font-medium text-slate-700">
                No images queued yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Select one or multiple medical images above. Each image will be analyzed by
                multimodal AI and placed cleanly into your chosen section or paragraph.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 border-y border-slate-200">
              {stagedItems.map((item, idx) => (
                <div key={item.localId} className="flex flex-col gap-3 py-4 sm:flex-row">
                  <div className="h-28 w-full shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 sm:w-36">
                    <img
                      src={item.dataUrl}
                      alt={item.fileName}
                      className="h-full w-full object-contain"
                    />
                  </div>

                  <div className="min-w-0 flex-1 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="truncate text-xs font-semibold text-slate-900">
                          {item.fileName}
                        </div>
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          Page {item.pageNumber}
                          {item.sectionTitle ? ` · ${item.sectionTitle}` : ''} ·{' '}
                          {item.placementAfterParagraphIndex < 0
                            ? 'Section top'
                            : `After Paragraph ${item.placementAfterParagraphIndex + 1}`}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isAnalyzing}
                        onClick={() =>
                          setStagedItems((prev) =>
                            prev.filter((s) => s.localId !== item.localId),
                          )
                        }
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                        aria-label={`Remove ${item.fileName}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        disabled={isAnalyzing}
                        value={item.studentCaption}
                        onChange={(e) =>
                          setStagedItems((prev) =>
                            prev.map((s, sIdx) =>
                              sIdx === idx ? { ...s, studentCaption: e.target.value } : s,
                            ),
                          )
                        }
                        placeholder="Optional caption (e.g., Sepsis Escalation Flowchart)"
                        className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
                      />
                      <input
                        type="text"
                        disabled={isAnalyzing}
                        value={item.studentNotes}
                        onChange={(e) =>
                          setStagedItems((prev) =>
                            prev.map((s, sIdx) =>
                              sIdx === idx ? { ...s, studentNotes: e.target.value } : s,
                            ),
                          )
                        }
                        placeholder="Optional study note / context"
                        className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {analyzedResults.length > 0 && (
            <div className="space-y-1.5 text-xs text-slate-600">
              {analyzedResults.map((res) => (
                <div key={res.id} className="flex items-center gap-2">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                  <span>
                    {res.title} ({VISUAL_TYPE_LABELS[res.type]})
                  </span>
                </div>
              ))}
            </div>
          )}

          {isAnalyzing && analysisStatusText && (
            <div className="flex items-center gap-2 rounded-lg border border-teal-200 bg-teal-50/70 px-3 py-2.5 text-xs font-medium text-teal-900">
              <Loader2 className="h-4 w-4 animate-spin text-teal-700" />
              <span>{analysisStatusText}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          <span className="text-xs text-slate-500">
            Original images are preserved alongside AI-extracted algorithms, tables &amp; labels.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isAnalyzing}
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={stagedItems.length === 0 || isAnalyzing}
              onClick={() => void handleProcessAndAttach()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50"
            >
              {isAnalyzing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ImagePlus className="h-3.5 w-3.5" />
              )}
              <span>
                {isAnalyzing
                  ? 'Analyzing Images...'
                  : `Analyze & Attach (${stagedItems.length})`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
