import crypto from 'crypto';
import type { GoogleGenAI } from '@google/genai';

export interface ContextPage {
  pageNumber: number;
  text: string;
  sectionHint?: string;
}

export interface ContextVisual {
  id: string;
  pageNumber: number;
  type: string;
  title: string;
  caption?: string;
  studentCaption?: string;
  studentNotes?: string;
  sourceOrigin?: 'pdf_extracted' | 'student_uploaded';
  processingStatus?: string;
  sectionTitle?: string;
  placementAfterParagraphIndex?: number;
  visibleLabels?: string[];
  confidence?: number;
  needsVerification?: boolean;
  verifiedByStudent?: boolean;
  clinicalSummary?: string;
  algorithmGraph?: {
    startingPoint?: string;
    nodes?: Array<{ id: string; label: string; nodeType?: string; details?: string }>;
    edges?: Array<{ fromNodeId: string; toNodeId: string; condition?: string; isAmbiguous?: boolean }>;
    ambiguousPaths?: string[];
  };
  structuredTable?: {
    tableTitle?: string;
    headers?: string[];
    rows?: Array<{ rowHeader?: string; cells: string[] }>;
    groupedOrMergedNotes?: string;
    footnotes?: string[];
    abbreviations?: string[];
    unitsPreserved?: string[];
    exceptions?: string[];
    unreadableCells?: string[];
  };
  keyFindings?: string[];
}

interface IndexedPage {
  page: ContextPage;
  lower: string;
  tokens: Set<string>;
}

interface CachedSourceEntry {
  sourceHash: string;
  indexedPages: IndexedPage[];
  visualsById: Map<string, ContextVisual>;
  lastAccessedAt: number;
}

interface CachedBlueprintEntry {
  sourceHash: string;
  blueprint: unknown;
  createdAt: number;
}

interface ExplicitCacheEntry {
  cacheName: string;
  model: string;
  expiresAt: number;
}

const MEDICAL_SYNONYMS: Record<string, string[]> = {
  management: ['treatment', 'therapy', 'antibiotic', 'surgery', 'resuscitation', 'npo', 'stent'],
  treatment: ['management', 'therapy', 'drug', 'intervention', 'contraindication'],
  investigations: ['diagnosis', 'diagnostic', 'imaging', 'ct', 'xray', 'esophagram', 'lab', 'criteria'],
  diagnosis: ['investigations', 'workup', 'criteria', 'differential'],
  presentation: ['symptom', 'sign', 'triad', 'pain', 'dysphagia', 'emphysema', 'fever'],
  risk: ['etiology', 'cause', 'iatrogenic', 'boerhaave', 'trauma'],
  complications: ['mediastinitis', 'sepsis', 'shock', 'effusion', 'mortality'],
};

export function computeSourceHash(pages: ContextPage[], visuals: ContextVisual[] = []): string {
  const hash = crypto.createHash('sha1');
  for (const p of pages) {
    hash.update(`${p.pageNumber}:${p.sectionHint || ''}:${p.text.slice(0, 1200)}:${p.text.length}|`);
  }
  for (const v of visuals) {
    hash.update(
      `${v.id}:${v.pageNumber}:${v.title}:${v.studentCaption || ''}:${v.clinicalSummary || ''}:${v.verifiedByStudent ? '1' : '0'}|`,
    );
  }
  return hash.digest('hex').slice(0, 20);
}

class SourceContextOptimizer {
  private sourceCache = new Map<string, CachedSourceEntry>();
  private blueprintCache = new Map<string, CachedBlueprintEntry>();
  private explicitGeminiCaches = new Map<string, ExplicitCacheEntry>();
  private explicitCacheUnsupportedModels = new Set<string>();
  private inflightPrewarm = new Map<string, Promise<unknown>>();

  private tokenize(text: string): Set<string> {
    return new Set(
      text
        .toLowerCase()
        .split(/[^a-z0-9\u0600-\u06FF]+/)
        .filter((t) => t.length > 2),
    );
  }

  getOrIndexSource(
    cacheKey: string,
    pages: ContextPage[],
    visuals: ContextVisual[] = [],
  ): CachedSourceEntry {
    const sourceHash = computeSourceHash(pages, visuals);
    const existing = this.sourceCache.get(cacheKey);
    if (existing && existing.sourceHash === sourceHash) {
      existing.lastAccessedAt = Date.now();
      return existing;
    }

    const indexedPages: IndexedPage[] = pages.map((page) => {
      const combined = `${page.sectionHint || ''} ${page.text}`;
      return {
        page,
        lower: combined.toLowerCase(),
        tokens: this.tokenize(combined),
      };
    });

    const visualsById = new Map<string, ContextVisual>();
    for (const v of visuals) {
      visualsById.set(v.id, v);
    }

    const entry: CachedSourceEntry = {
      sourceHash,
      indexedPages,
      visualsById,
      lastAccessedAt: Date.now(),
    };

    if (this.sourceCache.size >= 80) {
      let oldestKey = '';
      let oldestTs = Infinity;
      for (const [k, v] of this.sourceCache.entries()) {
        if (v.lastAccessedAt < oldestTs) {
          oldestTs = v.lastAccessedAt;
          oldestKey = k;
        }
      }
      if (oldestKey) this.sourceCache.delete(oldestKey);
    }

    this.sourceCache.set(cacheKey, entry);
    return entry;
  }

  /**
   * Smart context retrieval:
   * - Never truncates short/medium sources (< 16 pages or < 24k chars total)
   * - Scores pages via query terms + medical synonyms + visual linkage + pinned pages
   * - Expands to adjacent surrounding pages (p - 1 / p + 1) to avoid splitting algorithms or tables across boundaries
   */
  retrieveRelevantContext(params: {
    cacheKey: string;
    pages: ContextPage[];
    visuals: ContextVisual[];
    query: string;
    pinnedPages?: number[];
    selectedVisualId?: string;
    maxPages?: number;
  }): {
    pages: ContextPage[];
    visuals: ContextVisual[];
    sourceHash: string;
    cacheHit: boolean;
  } {
    const {
      cacheKey,
      pages,
      visuals,
      query,
      pinnedPages = [],
      selectedVisualId,
      maxPages = 10,
    } = params;

    const sourceHash = computeSourceHash(pages, visuals);
    const hadCachedIndex = this.sourceCache.get(cacheKey)?.sourceHash === sourceHash;
    const indexed = this.getOrIndexSource(cacheKey, pages, visuals);

    const totalChars = pages.reduce((acc, p) => acc + p.text.length, 0);
    if (pages.length <= maxPages && totalChars <= 32000) {
      return {
        pages,
        visuals,
        sourceHash,
        cacheHit: hadCachedIndex,
      };
    }

    const rawTerms = Array.from(this.tokenize(query));
    const expandedTerms = new Set<string>(rawTerms);
    for (const t of rawTerms) {
      const syns = MEDICAL_SYNONYMS[t];
      if (syns) syns.forEach((s) => expandedTerms.add(s));
    }

    const pinnedSet = new Set<number>(pinnedPages);
    if (selectedVisualId) {
      const selVis = indexed.visualsById.get(selectedVisualId);
      if (selVis) pinnedSet.add(selVis.pageNumber);
    }

    const scored = indexed.indexedPages.map((ip) => {
      let score = pinnedSet.has(ip.page.pageNumber) ? 50 : 0;
      for (const term of expandedTerms) {
        if (ip.tokens.has(term)) {
          score += rawTerms.includes(term) ? 4 : 2;
        } else if (ip.lower.includes(term)) {
          score += 1;
        }
      }
      // Slight boost for pages containing clinical visuals or clear headings
      if (visuals.some((v) => v.pageNumber === ip.page.pageNumber)) {
        score += 2;
      }
      return { page: ip.page, score };
    });

    scored.sort((a, b) => b.score - a.score || a.page.pageNumber - b.page.pageNumber);

    const chosenPageNums = new Set<number>();
    for (const s of scored.slice(0, Math.max(4, maxPages - 2))) {
      chosenPageNums.add(s.page.pageNumber);
    }
    for (const p of pinnedSet) {
      chosenPageNums.add(p);
    }

    // Add immediate surrounding page context around top 2 hits when room permits
    for (const topHit of scored.slice(0, 2)) {
      if (chosenPageNums.size >= maxPages) break;
      const prevPg = topHit.page.pageNumber - 1;
      const nextPg = topHit.page.pageNumber + 1;
      if (pages.some((p) => p.pageNumber === prevPg)) chosenPageNums.add(prevPg);
      if (chosenPageNums.size < maxPages && pages.some((p) => p.pageNumber === nextPg)) {
        chosenPageNums.add(nextPg);
      }
    }

    const selectedPages = pages
      .filter((p) => chosenPageNums.has(p.pageNumber))
      .sort((a, b) => a.pageNumber - b.pageNumber);

    const selectedVisuals = visuals.filter(
      (v) =>
        chosenPageNums.has(v.pageNumber) ||
        (selectedVisualId && v.id === selectedVisualId) ||
        v.sourceOrigin === 'student_uploaded',
    );

    return {
      pages: selectedPages.length > 0 ? selectedPages : pages.slice(0, maxPages),
      visuals: selectedVisuals,
      sourceHash,
      cacheHit: hadCachedIndex,
    };
  }

  getCachedBlueprint<T>(documentId: string, topicId: string, sourceHash: string): T | null {
    const key = `${documentId}__${topicId}`;
    const entry = this.blueprintCache.get(key);
    if (!entry || entry.sourceHash !== sourceHash) return null;
    return entry.blueprint as T;
  }

  setCachedBlueprint(documentId: string, topicId: string, sourceHash: string, blueprint: unknown) {
    const key = `${documentId}__${topicId}`;
    this.blueprintCache.set(key, {
      sourceHash,
      blueprint,
      createdAt: Date.now(),
    });
  }

  getOrRunPrewarm<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const existing = this.inflightPrewarm.get(key);
    if (existing) return existing as Promise<T>;
    const p = fn().finally(() => {
      this.inflightPrewarm.delete(key);
    });
    this.inflightPrewarm.set(key, p);
    return p;
  }

  /**
   * Attempts explicit Gemini API Context Caching when supported and source size qualifies (>= 5000 chars).
   * Falls back silently when unsupported or below token minimum without breaking calls.
   */
  async tryGetOrCreateExplicitCache(params: {
    ai: GoogleGenAI;
    model: string;
    cacheKey: string;
    systemInstruction: string;
    staticContextText: string;
  }): Promise<string | null> {
    const { ai, model, cacheKey, systemInstruction, staticContextText } = params;
    if (staticContextText.length < 5000 || this.explicitCacheUnsupportedModels.has(model)) {
      return null;
    }

    const fullKey = `${model}__${cacheKey}`;
    const existing = this.explicitGeminiCaches.get(fullKey);
    if (existing && existing.expiresAt > Date.now() + 60_000) {
      return existing.cacheName;
    }

    try {
      const cachesApi = (ai as unknown as {
        caches?: {
          create: (args: {
            model: string;
            config: {
              contents: Array<{ role: string; parts: Array<{ text: string }> }>;
              systemInstruction?: string;
              ttl?: string;
            };
          }) => Promise<{ name?: string }>;
        };
      }).caches;
      if (!cachesApi || typeof cachesApi.create !== 'function') {
        this.explicitCacheUnsupportedModels.add(model);
        return null;
      }

      const created = await cachesApi.create({
        model,
        config: {
          systemInstruction,
          contents: [{ role: 'user', parts: [{ text: staticContextText }] }],
          ttl: '1800s',
        },
      });
      if (created?.name) {
        this.explicitGeminiCaches.set(fullKey, {
          cacheName: created.name,
          model,
          expiresAt: Date.now() + 28 * 60_000,
        });
        return created.name;
      }
      return null;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (
        msg.includes('not found') ||
        msg.includes('not supported') ||
        msg.includes('404') ||
        msg.includes('INVALID_ARGUMENT')
      ) {
        if (!msg.includes('too small') && !msg.includes('minimum')) {
          this.explicitCacheUnsupportedModels.add(model);
        }
      }
      return null;
    }
  }
}

/**
 * Compacts long Tutor conversations into a concise summary of prior turns + last 4 turns verbatim.
 */
export function compactConversationHistory(
  history: Array<{ role: string; content: string }>,
  recentWindow = 4,
): { summary: string; recentText: string } {
  if (!Array.isArray(history) || history.length === 0) {
    return { summary: '', recentText: '' };
  }

  const recent = history.slice(-recentWindow);
  const older = history.slice(0, Math.max(0, history.length - recentWindow));

  const recentText = recent
    .map((h) => `${h.role === 'user' ? 'Student' : 'Tutor'}: ${h.content.slice(0, 750)}`)
    .join('\n');

  if (older.length === 0) {
    return { summary: '', recentText };
  }

  const studentQuestions = older
    .filter((m) => m.role === 'user')
    .map((m) => m.content.replace(/\s+/g, ' ').trim().slice(0, 110))
    .slice(-4);
  const tutorTopics = older
    .filter((m) => m.role !== 'user')
    .map((m) => m.content.replace(/\s+/g, ' ').trim().slice(0, 120))
    .slice(-3);

  const summary = [
    studentQuestions.length > 0 ? `Earlier student questions: ${studentQuestions.join(' | ')}` : '',
    tutorTopics.length > 0 ? `Earlier tutor clarifications: ${tutorTopics.join(' | ')}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return { summary, recentText };
}

export const sourceOptimizer = new SourceContextOptimizer();
