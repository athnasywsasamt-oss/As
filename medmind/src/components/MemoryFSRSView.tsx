import React, { useState } from 'react';
import {
  BookOpen,
  Layers,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  Loader2,
  RotateCw,
  CheckCircle2,
  Image as ImageIcon,
  Eye,
  EyeOff,
} from 'lucide-react';
import { Flashcard, FSRSRating, MedicalDocument, TopicOutline } from '../types';
import { getRetrievability, previewIntervalLabel } from '../utils/fsrs';
import { flashcardsApi } from '../services/api';

interface MemoryFSRSViewProps {
  document: MedicalDocument;
  topic: TopicOutline;
  flashcards: Flashcard[];
  onRateCard: (cardId: string, rating: FSRSRating) => void;
  onAddFlashcards: (
    cards: Array<{
      front: string;
      back: string;
      pageRef: number;
      sourceSection?: string;
      sourceVisualId?: string;
      sourceVisualLabel?: string;
      category: string;
    }>,
    origin: 'ai' | 'manual',
  ) => void;
  onEditCard: (cardId: string, updates: { front: string; back: string; sourcePage: number }) => void;
  onDeleteCard: (cardId: string) => void;
  onInspectCitation: (documentId: string, page: number, visualElementId?: string) => void;
}

export const MemoryFSRSView: React.FC<MemoryFSRSViewProps> = ({
  document,
  topic,
  flashcards,
  onRateCard,
  onAddFlashcards,
  onEditCard,
  onDeleteCard,
  onInspectCitation,
}) => {
  const [filter, setFilter] = useState<'due' | 'all' | 'errors'>('due');
  const [isFlipped, setIsFlipped] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [manualFront, setManualFront] = useState('');
  const [manualBack, setManualBack] = useState('');
  const [manualPage, setManualPage] = useState<number>(topic.pageStart);
  const [manualVisualId, setManualVisualId] = useState<string>('');
  const [showReviewImage, setShowReviewImage] = useState(false);
  const [editingCard, setEditingCard] = useState<Flashcard | null>(null);
  const [editFront, setEditFront] = useState('');
  const [editBack, setEditBack] = useState('');
  const [editPage, setEditPage] = useState<number>(1);
  const [errorMsg, setErrorMsg] = useState('');

  const scopedVisuals = (document.visualElements || []).filter(
    (v) => v.pageNumber >= topic.pageStart && v.pageNumber <= topic.pageEnd,
  );
  const topicVisualOptions =
    scopedVisuals.length > 0 ? scopedVisuals : document.visualElements || [];

  const now = Date.now();
  const dueCards = flashcards
    .filter((c) => c.nextReview <= now)
    .sort((a, b) => b.errorCount - a.errorCount || a.nextReview - b.nextReview);

  const activeReviewCard = dueCards[0] || null;

  const filteredDeck = flashcards.filter((c) => {
    if (filter === 'due') return c.nextReview <= now;
    if (filter === 'errors') return c.origin === 'error' || c.lapses > 0;
    return true;
  });

  const handleGenerateCards = async () => {
    setErrorMsg('');
    setIsGenerating(true);
    try {
      const scopedPages = document.pages.filter(
        (p) => p.pageNumber >= topic.pageStart && p.pageNumber <= topic.pageEnd,
      );
      const pagesToUse = scopedPages.length > 0 ? scopedPages : document.pages;
      const scopedVisuals = (document.visualElements || []).filter(
        (v) => v.pageNumber >= topic.pageStart && v.pageNumber <= topic.pageEnd,
      );

      const data = await flashcardsApi.generate({
        topicTitle: topic.title,
        pages: pagesToUse,
        visualElements: scopedVisuals,
        existingFronts: flashcards.map((f) => f.front),
      });

      if (data.cards?.length) {
        onAddFlashcards(data.cards, 'ai');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Flashcard generation failed.');
    } finally {
      setIsGenerating(false);
    }
  };

  const handleManualCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualFront.trim() || !manualBack.trim()) return;
    const selectedVis = topicVisualOptions.find((v) => v.id === manualVisualId);
    onAddFlashcards(
      [
        {
          front: manualFront.trim(),
          back: manualBack.trim(),
          pageRef: selectedVis
            ? selectedVis.pageNumber
            : Math.max(1, Math.min(document.totalPages, manualPage || 1)),
          sourceSection: selectedVis?.sectionTitle,
          sourceVisualId: selectedVis?.id,
          sourceVisualLabel: selectedVis
            ? selectedVis.studentCaption || selectedVis.title
            : undefined,
          category: selectedVis ? 'Visual-Linked Card' : 'Manual Card',
        },
      ],
      'manual',
    );
    setManualFront('');
    setManualBack('');
    setManualVisualId('');
    setShowCreateModal(false);
  };

  const openEditModal = (card: Flashcard) => {
    setEditingCard(card);
    setEditFront(card.front);
    setEditBack(card.back);
    setEditPage(card.sourcePage || 1);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCard || !editFront.trim() || !editBack.trim()) return;
    onEditCard(editingCard.id, {
      front: editFront.trim(),
      back: editBack.trim(),
      sourcePage: Math.max(1, Math.min(document.totalPages, editPage || 1)),
    });
    setEditingCard(null);
  };

  const handleRate = (rating: FSRSRating) => {
    if (!activeReviewCard) return;
    onRateCard(activeReviewCard.id, rating);
    setIsFlipped(false);
    setShowReviewImage(false);
  };

  return (
    <div className="space-y-8">
      {/* Module F: Daily FSRS Revision Session */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <p className="text-xs font-medium text-teal-700">
                Modules E & F · FSRS Spaced Repetition Session
              </p>
              <h1 className="mt-1 text-xl font-semibold text-slate-900">
                Today&apos;s Active Revision Queue
              </h1>
            </div>
            <div className="flex items-center gap-3 font-mono text-xs text-slate-600 tabular-nums">
              <span>{dueCards.length} due now</span>
              <span aria-hidden="true">·</span>
              <span>{flashcards.length} total cards</span>
            </div>
          </div>

          {!activeReviewCard ? (
            <div className="py-12 text-center">
              <CheckCircle2 className="mx-auto h-9 w-9 text-emerald-600" />
              <h2 className="mt-3 text-base font-semibold text-slate-900">
                All due cards reviewed for today
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                FSRS will reschedule cards automatically as their memory stability decays, or you can
                synthesize new cards from {topic.title}.
              </p>
            </div>
          ) : (
            <div className="mt-6 space-y-5">
              {/* Card Metadata */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-800">{activeReviewCard.topicTitle}</span>
                  {activeReviewCard.sourceSection &&
                    activeReviewCard.sourceSection !== activeReviewCard.topicTitle && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-slate-700">{activeReviewCard.sourceSection}</span>
                      </>
                    )}
                  <span aria-hidden="true">·</span>
                  <span>{activeReviewCard.category}</span>
                  {activeReviewCard.origin === 'error' && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-red-700">Born from Missed Question</span>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  {activeReviewCard.sourceVisualLabel && (
                    <button
                      type="button"
                      onClick={() =>
                        onInspectCitation(
                          activeReviewCard.documentId,
                          activeReviewCard.sourcePage,
                          activeReviewCard.sourceVisualId,
                        )
                      }
                      className="font-medium text-teal-700 hover:underline"
                    >
                      {activeReviewCard.sourceVisualLabel}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onInspectCitation(
                        activeReviewCard.documentId,
                        activeReviewCard.sourcePage,
                        activeReviewCard.sourceVisualId,
                      )
                    }
                    className="inline-flex items-center gap-1 font-mono font-medium text-teal-700 hover:underline tabular-nums"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>Source p.{activeReviewCard.sourcePage}</span>
                  </button>
                </div>
              </div>

              {/* Flashcard Face */}
              <div className="min-h-[210px] rounded-xl border border-slate-200 bg-slate-50/70 p-6">
                <div className="text-[11px] font-medium text-slate-400">
                  {isFlipped ? 'Answer & Mechanism' : 'Recall Prompt'}
                </div>
                <p className="mt-2 text-base font-semibold leading-relaxed text-slate-900">
                  {activeReviewCard.front}
                </p>

                {(() => {
                  const linkedVisual = activeReviewCard.sourceVisualId
                    ? (document.visualElements || []).find(
                        (v) => v.id === activeReviewCard.sourceVisualId,
                      )
                    : undefined;
                  if (!linkedVisual?.imageDataUrl) return null;
                  return (
                    <div className="mt-4 rounded-lg border border-slate-200 bg-white p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                          <ImageIcon className="h-3.5 w-3.5 text-teal-700" />
                          <span>
                            {linkedVisual.studentCaption || linkedVisual.title} (p.
                            {linkedVisual.pageNumber})
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setShowReviewImage((prev) => !prev)}
                          className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline"
                        >
                          {showReviewImage ? (
                            <>
                              <EyeOff className="h-3.5 w-3.5" />
                              <span>Hide Visual</span>
                            </>
                          ) : (
                            <>
                              <Eye className="h-3.5 w-3.5" />
                              <span>View Linked Visual</span>
                            </>
                          )}
                        </button>
                      </div>
                      {showReviewImage && (
                        <div className="mt-2.5 border-t border-slate-100 pt-2.5">
                          <img
                            src={linkedVisual.imageDataUrl}
                            alt={linkedVisual.studentCaption || linkedVisual.title}
                            className="max-h-56 w-auto cursor-pointer rounded-md border border-slate-200 object-contain"
                            onClick={() =>
                              onInspectCitation(
                                activeReviewCard.documentId,
                                activeReviewCard.sourcePage,
                                linkedVisual.id,
                              )
                            }
                          />
                        </div>
                      )}
                    </div>
                  );
                })()}

                {isFlipped && (
                  <div className="mt-5 border-t border-slate-200 pt-4">
                    <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-700">
                      {activeReviewCard.back}
                    </p>
                  </div>
                )}
              </div>

              {/* Flip or FSRS Rating Controls */}
              {!isFlipped ? (
                <div className="flex justify-center">
                  <button
                    type="button"
                    onClick={() => setIsFlipped(true)}
                    className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-6 py-2.5 text-sm font-medium text-white hover:bg-slate-800"
                  >
                    <RotateCw className="h-4 w-4" />
                    <span>Reveal Answer</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {(
                    [
                      { rating: 1 as FSRSRating, label: 'Again', sub: 'Missed / Lapse', cls: 'border-red-200 bg-red-50 text-red-900 hover:bg-red-100' },
                      { rating: 2 as FSRSRating, label: 'Hard', sub: 'Recalled with effort', cls: 'border-amber-200 bg-amber-50 text-amber-900 hover:bg-amber-100' },
                      { rating: 3 as FSRSRating, label: 'Good', sub: 'Solid recall', cls: 'border-teal-200 bg-teal-50 text-teal-900 hover:bg-teal-100' },
                      { rating: 4 as FSRSRating, label: 'Easy', sub: 'Instant recall', cls: 'border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100' },
                    ]
                  ).map((btn) => (
                    <button
                      key={btn.rating}
                      type="button"
                      onClick={() => handleRate(btn.rating)}
                      className={`flex flex-col items-center rounded-lg border px-3 py-2.5 transition-colors ${btn.cls}`}
                    >
                      <span className="text-xs font-semibold">{btn.label}</span>
                      <span className="mt-0.5 font-mono text-[11px] tabular-nums opacity-80">
                        {previewIntervalLabel(activeReviewCard, btn.rating)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Side: Deck Synthesis & FSRS Summary */}
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 lg:col-span-4">
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Deck Actions</h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-500">
                Generate non-redundant flashcards from your active source or add custom high-yield
                cards.
              </p>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                disabled={isGenerating}
                onClick={() => void handleGenerateCards()}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-xs font-medium text-white hover:bg-teal-800 disabled:opacity-50"
              >
                {isGenerating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                <span>{isGenerating ? 'Synthesizing Cards...' : 'AI-Generate 4 Source Cards'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowCreateModal(true)}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Plus className="h-4 w-4" />
                <span>Create Custom Flashcard</span>
              </button>
            </div>

            {errorMsg && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
                {errorMsg}
              </div>
            )}
          </div>

          <div className="mt-6 space-y-2 border-t border-slate-100 pt-4 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Error-Born Priority Cards</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {flashcards.filter((f) => f.origin === 'error').length}
              </span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Cards in Long-Term Review</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {flashcards.filter((f) => f.state === 'review').length}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Deck Table */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-teal-700" />
            <h2 className="text-base font-semibold text-slate-900">Flashcard Memory Bank</h2>
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(
              [
                { id: 'due', label: `Due (${dueCards.length})` },
                { id: 'errors', label: 'Error-Born' },
                { id: 'all', label: `All (${flashcards.length})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  filter === tab.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 pr-4 font-medium">Question Front</th>
                <th className="px-3 py-2.5 font-medium">Origin</th>
                <th className="px-3 py-2.5 font-medium">Page</th>
                <th className="px-3 py-2.5 text-right font-medium">Stability</th>
                <th className="px-3 py-2.5 text-right font-medium">Retrievability</th>
                <th className="py-2.5 pl-3 text-right font-medium">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredDeck.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No flashcards match this filter.
                  </td>
                </tr>
              ) : (
                filteredDeck.map((card) => {
                  const ret = card.reps === 0 ? 0 : Math.round(getRetrievability(card) * 100);
                  return (
                    <tr key={card.id} className="hover:bg-slate-50/70">
                      <td className="max-w-md py-3 pr-4">
                        <div className="font-medium text-slate-900">{card.front}</div>
                        <div className="mt-0.5 truncate text-slate-500">{card.back}</div>
                      </td>
                      <td className="px-3 py-3 text-slate-600 whitespace-nowrap">
                        <div>
                          {card.origin === 'error'
                            ? 'Error-Born'
                            : card.origin === 'ai'
                              ? 'AI-Source'
                              : 'Manual'}
                        </div>
                        {(card.errorRecordId || card.canonicalConceptId) && (
                          <div className="text-[11px] text-slate-400">Concept Linked</div>
                        )}
                      </td>
                      <td className="px-3 py-3 font-mono tabular-nums whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() =>
                            onInspectCitation(
                              card.documentId,
                              card.sourcePage,
                              card.sourceVisualId,
                            )
                          }
                          className="text-teal-700 hover:underline"
                        >
                          p.{card.sourcePage}
                        </button>
                        {card.sourceVisualLabel && (
                          <div className="mt-0.5 max-w-[140px] truncate font-sans text-[11px] font-medium text-teal-800">
                            {card.sourceVisualLabel}
                          </div>
                        )}
                        {card.sourceSection && (
                          <div className="mt-0.5 max-w-[140px] truncate font-sans text-[11px] text-slate-500">
                            {card.sourceSection}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                        {card.stability > 0 ? `${card.stability}d` : 'New'}
                      </td>
                      <td className="px-3 py-3 text-right font-mono text-slate-700 tabular-nums whitespace-nowrap">
                        {card.reps === 0 ? '—' : `${ret}%`}
                      </td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEditModal(card)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                            aria-label="Edit flashcard"
                            title="Edit flashcard"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteCard(card.id)}
                            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-700"
                            aria-label="Delete flashcard"
                            title="Delete flashcard"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Create Manual Card Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2 className="text-base font-semibold text-slate-900">Create Custom Flashcard</h2>
            <form onSubmit={handleManualCreate} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700">Prompt (Front)</label>
                <textarea
                  required
                  rows={2}
                  value={manualFront}
                  onChange={(e) => setManualFront(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Answer (Back)</label>
                <textarea
                  required
                  rows={3}
                  value={manualBack}
                  onChange={(e) => setManualBack(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Source Page #</label>
                  <input
                    type="number"
                    min={1}
                    max={document.totalPages}
                    value={manualPage}
                    onChange={(e) => setManualPage(Number(e.target.value))}
                    className="mt-1 w-28 rounded-lg border border-slate-200 px-3 py-1.5 font-mono text-sm tabular-nums focus:border-teal-600 focus:outline-none"
                  />
                </div>
                {topicVisualOptions.length > 0 && (
                  <div className="min-w-[180px] flex-1">
                    <label className="block text-xs font-medium text-slate-700">
                      Link Topic Image (Optional)
                    </label>
                    <select
                      value={manualVisualId}
                      onChange={(e) => setManualVisualId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:border-teal-600 focus:outline-none"
                    >
                      <option value="">None (text only)</option>
                      {topicVisualOptions.map((vis) => (
                        <option key={vis.id} value={vis.id}>
                          p.{vis.pageNumber} — {vis.studentCaption || vis.title}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800"
                >
                  Save to FSRS Deck
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Flashcard Modal */}
      {editingCard && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2 className="text-base font-semibold text-slate-900">Edit Flashcard</h2>
            <form onSubmit={handleSaveEdit} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700">Prompt (Front)</label>
                <textarea
                  required
                  rows={2}
                  value={editFront}
                  onChange={(e) => setEditFront(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Answer (Back)</label>
                <textarea
                  required
                  rows={4}
                  value={editBack}
                  onChange={(e) => setEditBack(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Source Page #</label>
                <input
                  type="number"
                  min={1}
                  max={document.totalPages}
                  value={editPage}
                  onChange={(e) => setEditPage(Number(e.target.value))}
                  className="mt-1 w-28 rounded-lg border border-slate-200 px-3 py-1.5 font-mono text-sm tabular-nums focus:border-teal-600 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingCard(null)}
                  className="rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-teal-700 px-4 py-2 text-xs font-medium text-white hover:bg-teal-800"
                >
                  Update Card
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
