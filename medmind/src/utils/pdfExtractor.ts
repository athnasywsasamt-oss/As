import * as pdfjsLib from 'pdfjs-dist';
import { DocumentPage, VisualElement } from '../types';
import { pdfApi } from '../services/api';

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  'pdfjs-dist/build/pdf.worker.min.mjs',
  import.meta.url,
).toString();

export interface PdfExtractionProgress {
  currentPage: number;
  totalPages: number;
  status: string;
}

const VISUAL_TEXT_HINT_RE =
  /\b(table|fig\.?|figure|algorithm|flowchart|decision\s*tree|pathway|criteria|diagnostic\s*workup|protocol|dosing)\b/i;

function isVectorOrImageRich(opList: { fnArray: number[] }): {
  hasImages: boolean;
  hasFlowchartVectors: boolean;
} {
  const OPS = pdfjsLib.OPS as Record<string, number>;
  const imageOps = new Set<number>(
    [
      OPS.paintImageXObject,
      OPS.paintInlineImageXObject,
      OPS.paintImageMaskXObject,
      OPS.paintImageXObjectRepeat,
      OPS.paintJpegXObject,
    ].filter((n) => typeof n === 'number'),
  );
  const vectorOps = new Set<number>(
    [
      OPS.stroke,
      OPS.closeStroke,
      OPS.fill,
      OPS.eoFill,
      OPS.fillStroke,
      OPS.eoFillStroke,
      OPS.rectangle,
      OPS.constructPath,
    ].filter((n) => typeof n === 'number'),
  );

  let imageCount = 0;
  let vectorCount = 0;
  for (const fn of opList.fnArray) {
    if (imageOps.has(fn)) imageCount++;
    if (vectorOps.has(fn)) vectorCount++;
  }

  return {
    hasImages: imageCount > 0,
    hasFlowchartVectors: vectorCount >= 18,
  };
}

function normalizeVisualKey(v: Pick<VisualElement, 'title' | 'type'>): string {
  return `${v.type}__${v.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48)}`;
}

interface PreparedPageJob {
  pageNum: number;
  extractedText: string;
  isScannedPage: boolean;
  shouldAnalyzeVisuals: boolean;
  pageDataUrl: string | null;
}

async function runWithConcurrency<T>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<void>,
) {
  let nextIndex = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (nextIndex < items.length) {
      const idx = nextIndex++;
      await worker(items[idx]);
    }
  });
  await Promise.all(workers);
}

export async function extractPdfPages(
  file: File,
  onProgress?: (progress: PdfExtractionProgress) => void,
): Promise<{
  pages: DocumentPage[];
  totalPages: number;
  visualElements: VisualElement[];
  visualExtractionIncomplete: boolean;
}> {
  const arrayBuffer = await file.arrayBuffer();
  const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
  const pdf = await loadingTask.promise;
  const totalPages = pdf.numPages;
  const maxPages = Math.min(totalPages, 60);
  const rawVisuals: VisualElement[] = [];
  let visualExtractionIncomplete = false;
  let visualCallsCount = 0;
  const MAX_VISUAL_CALLS = 18; // Guard latency/rate limits on huge textbooks
  const cleanDocTitle = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ');

  const preparedJobs: PreparedPageJob[] = [];

  for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
    onProgress?.({
      currentPage: pageNum,
      totalPages: maxPages,
      status: `Reading page ${pageNum} of ${maxPages}...`,
    });

    const page = await pdf.getPage(pageNum);
    const textContent = await page.getTextContent();

    let lastY: number | null = null;
    const lines: string[] = [];
    let currentLine = '';

    for (const item of textContent.items) {
      if (!('str' in item)) continue;
      const textItem = item as { str: string; transform?: number[]; hasEOL?: boolean };
      const y = textItem.transform ? textItem.transform[5] : null;
      if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = textItem.str;
      } else {
        currentLine += (currentLine && textItem.str ? ' ' : '') + textItem.str;
      }
      if (textItem.hasEOL) {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = '';
      }
      lastY = y;
    }
    if (currentLine.trim()) lines.push(currentLine.trim());

    const extractedText = lines.join('\n').replace(/\s+\n/g, '\n').trim();

    let hasVisualOps = false;
    try {
      const opList = await page.getOperatorList();
      const cues = isVectorOrImageRich(opList);
      hasVisualOps = cues.hasImages || cues.hasFlowchartVectors;
    } catch {
      hasVisualOps = false;
    }

    const hasTextVisualHint = VISUAL_TEXT_HINT_RE.test(extractedText);
    const isScannedPage = extractedText.length < 40;
    const shouldAnalyzeVisuals =
      (hasVisualOps || hasTextVisualHint || isScannedPage) && visualCallsCount < MAX_VISUAL_CALLS;

    if (shouldAnalyzeVisuals) {
      visualCallsCount += 1;
    } else if (hasVisualOps || hasTextVisualHint || isScannedPage) {
      visualExtractionIncomplete = true;
    }

    let pageDataUrl: string | null = null;
    if (isScannedPage || shouldAnalyzeVisuals) {
      try {
        const viewport = page.getViewport({ scale: 1.35 });
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (ctx) {
          canvas.width = viewport.width;
          canvas.height = viewport.height;
          await page.render({ canvasContext: ctx, viewport, canvas }).promise;
          pageDataUrl = canvas.toDataURL('image/jpeg', 0.72);
        }
      } catch {
        pageDataUrl = null;
        if (shouldAnalyzeVisuals) {
          visualExtractionIncomplete = true;
        }
      }
    }

    preparedJobs.push({
      pageNum,
      extractedText,
      isScannedPage,
      shouldAnalyzeVisuals,
      pageDataUrl,
    });
  }

  const pageResults = new Array<DocumentPage>(preparedJobs.length);
  let completedJobs = 0;

  // Run OCR and multimodal visual extraction concurrently with bounded concurrency = 3
  await runWithConcurrency(preparedJobs, 3, async (job) => {
    let text = job.extractedText;
    let ocrUsed = false;

    if (job.isScannedPage && job.pageDataUrl) {
      onProgress?.({
        currentPage: job.pageNum,
        totalPages: maxPages,
        status: `OCR & visual analysis (${completedJobs + 1}/${maxPages})...`,
      });
      try {
        const base64 = job.pageDataUrl.split(',')[1];
        const data = await pdfApi.ocr({
          imageBase64: base64,
          mimeType: 'image/jpeg',
          pageNumber: job.pageNum,
        });
        if (data.text && data.text.trim().length > text.length) {
          text = data.text.trim();
          ocrUsed = true;
        }
      } catch {
        // Keep selectable text fallback
      }
    }

    if (job.shouldAnalyzeVisuals && job.pageDataUrl) {
      onProgress?.({
        currentPage: job.pageNum,
        totalPages: maxPages,
        status: `Analyzing flowcharts, tables & figures (page ${job.pageNum})...`,
      });
      try {
        const base64 = job.pageDataUrl.split(',')[1];
        const data = await pdfApi.extractVisuals({
          imageBase64: base64,
          mimeType: 'image/jpeg',
          pageNumber: job.pageNum,
          surroundingText: text.slice(0, 2200),
          documentTitle: cleanDocTitle,
        });
        if (Array.isArray(data.visualElements) && data.visualElements.length > 0) {
          for (const v of data.visualElements) {
            rawVisuals.push({
              ...v,
              pageNumber: job.pageNum,
              surroundingText: v.surroundingText || text.slice(0, 500),
              imageDataUrl: job.pageDataUrl,
            });
          }
        }
      } catch {
        visualExtractionIncomplete = true;
      }
    }

    const firstHeading = text
      .split('\n')
      .find((line) => line.length > 4 && line.length < 75);

    pageResults[job.pageNum - 1] = {
      pageNumber: job.pageNum,
      text: text || `[Page ${job.pageNum} contained no readable text]`,
      sectionHint: firstHeading,
      ocrUsed,
    };
    completedJobs++;
  });

  const pages = pageResults.filter(Boolean).sort((a, b) => a.pageNumber - b.pageNumber);

  // Deduplicate repeated visuals across identical titles on the same or adjacent pages
  const seenKeys = new Map<string, VisualElement>();
  for (const vis of rawVisuals) {
    const key = normalizeVisualKey(vis);
    const prev = seenKeys.get(key);
    if (!prev || Math.abs(prev.pageNumber - vis.pageNumber) > 1) {
      seenKeys.set(`${key}__p${vis.pageNumber}`, vis);
    } else if (vis.confidence > prev.confidence) {
      seenKeys.set(key, vis);
    }
  }
  const visualElements = Array.from(seenKeys.values()).sort(
    (a, b) => a.pageNumber - b.pageNumber,
  );

  return { pages, totalPages, visualElements, visualExtractionIncomplete };
}
