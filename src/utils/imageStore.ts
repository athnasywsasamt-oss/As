import { VisualElement, VisualElementType } from '../types';
import { visualsApi } from '../services/api';

const DB_NAME = 'medmind_media_vault_v1';
const DB_VERSION = 1;
const STORE_NAME = 'images';

function openMediaDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !window.indexedDB) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveImageToVault(visualId: string, dataUrl: string): Promise<void> {
  if (!visualId || !dataUrl) return;
  const db = await openMediaDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(dataUrl, visualId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function loadAllImagesFromVault(): Promise<Record<string, string>> {
  const db = await openMediaDb();
  if (!db) return {};
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const out: Record<string, string> = {};
      const req = store.openCursor();
      req.onsuccess = () => {
        const cursor = req.result;
        if (cursor) {
          if (typeof cursor.key === 'string' && typeof cursor.value === 'string') {
            out[cursor.key] = cursor.value;
          }
          cursor.continue();
        } else {
          resolve(out);
        }
      };
      req.onerror = () => resolve(out);
    } catch {
      resolve({});
    }
  });
}

export async function deleteImageFromVault(visualId: string): Promise<void> {
  if (!visualId) return;
  const db = await openMediaDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(visualId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function computeStringHash(input: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    const ch = input.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    if (i % 2 === 0) {
      h2 ^= ch;
      h2 = Math.imul(h2, 0x01000193);
    }
  }
  return `${(h1 >>> 0).toString(16)}_${(h2 >>> 0).toString(16)}_${input.length}`;
}

export function isSupportedImageFile(file: File): boolean {
  const lower = file.name.toLowerCase();
  const validExt =
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.png') ||
    lower.endsWith('.webp');
  const validMime =
    file.type === 'image/jpeg' ||
    file.type === 'image/jpg' ||
    file.type === 'image/png' ||
    file.type === 'image/webp';
  return validExt || validMime;
}

export async function prepareUploadedImage(file: File): Promise<{
  dataUrl: string;
  mimeType: string;
  fileName: string;
  contentHash: string;
}> {
  if (!isSupportedImageFile(file)) {
    throw new Error(`Unsupported image format for "${file.name}". Use JPG, JPEG, PNG, or WEBP.`);
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Unable to read "${file.name}".`));
    reader.readAsDataURL(file);
  });

  // Preserve original data URL if SVG/unknown or load into Image to optimize oversized camera photos (>1600px)
  const optimizedDataUrl = await new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1600;
      const longest = Math.max(img.width, img.height);
      if (longest <= maxDim && rawDataUrl.length <= 1_800_000) {
        resolve(rawDataUrl);
        return;
      }
      const scale = longest > maxDim ? maxDim / longest : 1;
      const targetW = Math.max(1, Math.round(img.width * scale));
      const targetH = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }
      ctx.drawImage(img, 0, 0, targetW, targetH);
      const outMime =
        file.type === 'image/png'
          ? 'image/png'
          : file.type === 'image/webp'
            ? 'image/webp'
            : 'image/jpeg';
      const compressed = canvas.toDataURL(outMime, 0.84);
      resolve(compressed.length < rawDataUrl.length ? compressed : rawDataUrl);
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });

  const resolvedMime =
    optimizedDataUrl.match(/^data:([^;]+);base64,/)?.[1] || file.type || 'image/jpeg';

  return {
    dataUrl: optimizedDataUrl,
    mimeType: resolvedMime,
    fileName: file.name,
    contentHash: computeStringHash(optimizedDataUrl),
  };
}

export function splitPageParagraphs(text: string): string[] {
  const normalized = (text || '').replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];
  const blocks = normalized
    .split(/\n\s*\n+/)
    .map((b) => b.trim())
    .filter(Boolean);
  if (blocks.length > 1) return blocks;
  // Fallback if single block with many line breaks: group every ~4 lines or headings cleanly
  const lines = normalized.split('\n').filter((l) => l.trim().length > 0);
  if (lines.length <= 5) return [normalized];
  const grouped: string[] = [];
  let buf: string[] = [];
  for (const line of lines) {
    buf.push(line);
    if (buf.length >= 4) {
      grouped.push(buf.join('\n'));
      buf = [];
    }
  }
  if (buf.length > 0) grouped.push(buf.join('\n'));
  return grouped;
}

export async function analyzeUploadedVisualWithAI(params: {
  id: string;
  dataUrl: string;
  mimeType: string;
  fileName: string;
  pageNumber: number;
  documentTitle: string;
  sectionId?: string;
  sectionTitle?: string;
  placementAfterParagraphIndex?: number;
  orderIndex?: number;
  studentCaption?: string;
  studentNotes?: string;
  surroundingText?: string;
  contentHash?: string;
}): Promise<VisualElement> {
  const base64 = params.dataUrl.includes(',') ? params.dataUrl.split(',')[1] : params.dataUrl;
  const fallbackTitle =
    params.studentCaption?.trim() ||
    params.fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ') ||
    `Uploaded Visual (Page ${params.pageNumber})`;

  try {
    const parsed = await visualsApi.analyzeImage({
      imageBase64: base64,
      mimeType: params.mimeType,
      fileName: params.fileName,
      documentTitle: params.documentTitle,
      sectionTitle: params.sectionTitle,
      pageNumber: params.pageNumber,
      studentCaption: params.studentCaption || '',
      surroundingText: params.surroundingText || '',
    });

    const confidence = Math.min(100, Math.max(0, Number(parsed.confidence ?? 80)));
    const isReadable = parsed.isReadable !== false;
    const needsVerification = Boolean(parsed.needsVerification || !isReadable || confidence < 85);

    return {
      id: params.id,
      pageNumber: params.pageNumber,
      type: parsed.type || 'clinical_figure',
      title: parsed.title?.trim() || fallbackTitle,
      caption: parsed.caption?.trim() || undefined,
      studentCaption: params.studentCaption?.trim() || undefined,
      studentNotes: params.studentNotes?.trim() || undefined,
      surroundingText: params.surroundingText?.slice(0, 600),
      imageDataUrl: params.dataUrl,
      sourceOrigin: 'student_uploaded',
      processingStatus: isReadable ? 'ready' : 'unreadable_reference',
      fileName: params.fileName,
      mimeType: params.mimeType,
      sectionId: params.sectionId,
      sectionTitle: params.sectionTitle,
      placementAfterParagraphIndex: params.placementAfterParagraphIndex,
      orderIndex: params.orderIndex,
      contentHash: params.contentHash,
      visibleLabels: Array.isArray(parsed.visibleLabels) ? parsed.visibleLabels : [],
      createdAt: Date.now(),
      confidence,
      needsVerification,
      verificationReasons: Array.isArray(parsed.verificationReasons)
        ? parsed.verificationReasons
        : [],
      verifiedByStudent: false,
      clinicalSummary:
        parsed.clinicalSummary?.trim() ||
        'Attached visual reference. Inspect the original image directly.',
      ...(parsed.algorithmGraph ? { algorithmGraph: parsed.algorithmGraph } : {}),
      ...(parsed.structuredTable ? { structuredTable: parsed.structuredTable } : {}),
      keyFindings: Array.isArray(parsed.keyFindings) ? parsed.keyFindings : [],
    };
  } catch (err) {
    // Keep original image usable as a visual reference even if AI analysis fails or times out
    const errMsg = err instanceof Error ? err.message : 'Automated visual analysis failed.';
    return {
      id: params.id,
      pageNumber: params.pageNumber,
      type: 'other_medical_visual',
      title: fallbackTitle,
      studentCaption: params.studentCaption?.trim() || undefined,
      studentNotes: params.studentNotes?.trim() || undefined,
      surroundingText: params.surroundingText?.slice(0, 600),
      imageDataUrl: params.dataUrl,
      sourceOrigin: 'student_uploaded',
      processingStatus: 'unreadable_reference',
      processingError: errMsg,
      fileName: params.fileName,
      mimeType: params.mimeType,
      sectionId: params.sectionId,
      sectionTitle: params.sectionTitle,
      placementAfterParagraphIndex: params.placementAfterParagraphIndex,
      orderIndex: params.orderIndex,
      contentHash: params.contentHash,
      createdAt: Date.now(),
      confidence: 0,
      needsVerification: true,
      verificationReasons: [
        'Automated extraction could not verify all image details; using original image as visual reference.',
      ],
      verifiedByStudent: false,
      clinicalSummary:
        params.studentCaption?.trim() ||
        'Original uploaded image preserved as visual reference (click Re-analyze to retry extraction).',
      keyFindings: [],
    };
  }
}

export const VISUAL_TYPE_LABELS: Record<VisualElementType, string> = {
  management_algorithm: 'Management Algorithm',
  diagnostic_algorithm: 'Diagnostic Algorithm',
  decision_tree: 'Decision Tree',
  comparison_table: 'Comparison Table',
  diagnostic_criteria_table: 'Diagnostic Criteria Table',
  treatment_table: 'Treatment Table',
  clinical_figure: 'Clinical Figure',
  medical_diagram: 'Medical Diagram',
  anatomical_illustration: 'Anatomical Illustration',
  radiological_image: 'Radiological Image',
  histopathology: 'Histopathology',
  graph_chart: 'Graph / Chart',
  other_medical_visual: 'Medical Visual',
};
