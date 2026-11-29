import type {
  AnswerEvaluation,
  AssessmentBlueprint,
  BlueprintConcept,
  BlueprintHierarchyPhase,
  DocumentPage,
  ExplanationIntent,
  ExplanationLevel,
  SMRCategory,
  SMRQuestion,
  SocraticStrategy,
  StudentModeMessage,
  TopicOutline,
  TutorLanguage,
  TutorMode,
  TeachingEvaluation,
  UnderstandingVerificationResult,
  VisualElement,
  VisualElementType,
} from '../types';
import { API_BASE_URL, apiUrl } from '../utils/api';

export { API_BASE_URL, apiUrl };
export const buildApiUrl = apiUrl;

export type AuthTokenProvider = () =>
  | string
  | null
  | undefined
  | Promise<string | null | undefined>;

let authTokenProvider: AuthTokenProvider | null = null;

/**
 * Registers an optional async/sync bearer token provider for authenticated API requests.
 */
export function setApiAuthTokenProvider(provider: AuthTokenProvider | null): void {
  authTokenProvider = provider;
}

export class ApiError extends Error {
  status: number;
  details?: unknown;

  constructor(message: string, status = 0, details?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.details = details;
  }
}

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface ApiRequestOptions {
  method?: HttpMethod;
  body?: unknown;
  headers?: HeadersInit;
  signal?: AbortSignal;
  retryOnHtml?: boolean;
  retryDelayMs?: number;
  timeoutMs?: number;
  authToken?: string;
  credentials?: RequestCredentials;
}

function isBodyRawPayload(body: unknown): body is BodyInit {
  return (
    typeof body === 'string' ||
    (typeof FormData !== 'undefined' && body instanceof FormData) ||
    (typeof Blob !== 'undefined' && body instanceof Blob) ||
    body instanceof ArrayBuffer ||
    ArrayBuffer.isView(body) ||
    (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) ||
    (typeof ReadableStream !== 'undefined' && body instanceof ReadableStream)
  );
}

async function resolveRequestHeaders(
  customHeaders?: HeadersInit,
  authToken?: string,
  hasJsonBody = false,
): Promise<Headers> {
  const headers = new Headers(customHeaders);

  if (hasJsonBody && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (!headers.has('Authorization')) {
    const resolvedToken = authToken ?? (authTokenProvider ? await authTokenProvider() : null);
    if (resolvedToken && resolvedToken.trim()) {
      headers.set('Authorization', `Bearer ${resolvedToken.trim()}`);
    }
  }

  return headers;
}

function waitAbortable(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

function prepareFetchBody(body: unknown): {
  encodedBody: BodyInit | undefined;
  isJsonBody: boolean;
} {
  if (body === undefined || body === null) {
    return { encodedBody: undefined, isJsonBody: false };
  }
  if (isBodyRawPayload(body)) {
    return { encodedBody: body, isJsonBody: false };
  }
  return { encodedBody: JSON.stringify(body), isJsonBody: true };
}

/**
 * Core centralized request executor supporting JSON, FormData, binary uploads,
 * auth headers, abort signals, timeouts, and HTML/502/503/504 transient retries.
 */
export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const {
    method = 'GET',
    body,
    headers: customHeaders,
    signal,
    retryOnHtml = true,
    retryDelayMs = 450,
    timeoutMs,
    authToken,
    credentials,
  } = options;

  const url = apiUrl(path);
  const { encodedBody, isJsonBody } = prepareFetchBody(body);
  const headers = await resolveRequestHeaders(customHeaders, authToken, isJsonBody);

  const runFetch = async (): Promise<Response> => {
    if (!timeoutMs || timeoutMs <= 0) {
      return fetch(url, {
        method,
        headers,
        body: method === 'GET' ? undefined : encodedBody,
        signal,
        ...(credentials ? { credentials } : {}),
      });
    }

    const timeoutController = new AbortController();
    const onParentAbort = () => timeoutController.abort();
    signal?.addEventListener('abort', onParentAbort, { once: true });
    const timer = setTimeout(() => timeoutController.abort(), timeoutMs);

    try {
      return await fetch(url, {
        method,
        headers,
        body: method === 'GET' ? undefined : encodedBody,
        signal: timeoutController.signal,
        ...(credentials ? { credentials } : {}),
      });
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onParentAbort);
    }
  };

  const attempt = async (canRetry: boolean): Promise<T> => {
    const res = await runFetch();
    const rawText = await res.text();
    const trimmed = rawText.trim();
    const looksLikeHtml =
      trimmed.startsWith('<!doctype') ||
      trimmed.startsWith('<!DOCTYPE') ||
      trimmed.startsWith('<html') ||
      trimmed.startsWith('<');

    if (looksLikeHtml) {
      if (canRetry && !signal?.aborted) {
        await waitAbortable(retryDelayMs, signal);
        return attempt(false);
      }
      throw new ApiError(
        res.ok
          ? 'Connection was interrupted while talking to the server. Please try again.'
          : `Server returned status ${res.status} instead of JSON. Please try again.`,
        res.status,
      );
    }

    let parsed: unknown = null;
    if (trimmed) {
      try {
        parsed = JSON.parse(trimmed);
      } catch {
        if (!res.ok) {
          throw new ApiError(trimmed.slice(0, 200) || `Request failed (${res.status}).`, res.status);
        }
        throw new ApiError(
          'Server returned an unexpected non-JSON response. Please try again.',
          res.status,
        );
      }
    }

    if (!res.ok) {
      const errObj = (parsed && typeof parsed === 'object' ? parsed : {}) as {
        error?: string;
        message?: string;
      };
      if ((res.status === 502 || res.status === 503 || res.status === 504) && canRetry && !signal?.aborted) {
        await waitAbortable(retryDelayMs, signal);
        return attempt(false);
      }
      throw new ApiError(
        errObj.error || errObj.message || `Request failed (${res.status}).`,
        res.status,
        parsed,
      );
    }

    return (parsed ?? {}) as T;
  };

  try {
  return await attempt(retryOnHtml);
} catch (err) {
  if (err instanceof ApiError) {
    throw err;
  }

  const error = err instanceof Error ? err : new Error(String(err));

  throw new ApiError(
    `Network error: ${error.name}: ${error.message} | URL: ${url}`,
    0,
    err,
  );
  }
}

export function apiGet<T>(
  path: string,
  options: Omit<ApiRequestOptions, 'method' | 'body'> = {},
): Promise<T> {
  return apiRequest<T>(path, { ...options, method: 'GET' });
}

export function apiPost<T>(
  path: string,
  body?: unknown,
  options: Omit<ApiRequestOptions, 'method' | 'body'> = {},
): Promise<T> {
  return apiRequest<T>(path, { ...options, method: 'POST', body });
}

export function apiPut<T>(
  path: string,
  body?: unknown,
  options: Omit<ApiRequestOptions, 'method' | 'body'> = {},
): Promise<T> {
  return apiRequest<T>(path, { ...options, method: 'PUT', body });
}

export function apiPatch<T>(
  path: string,
  body?: unknown,
  options: Omit<ApiRequestOptions, 'method' | 'body'> = {},
): Promise<T> {
  return apiRequest<T>(path, { ...options, method: 'PATCH', body });
}

export function apiDelete<T>(
  path: string,
  options: Omit<ApiRequestOptions, 'method'> = {},
): Promise<T> {
  return apiRequest<T>(path, { ...options, method: 'DELETE' });
}

/**
 * Multipart/FormData file upload helper (preserves automatic multipart boundary headers).
 */
export function apiUploadFormData<T>(
  path: string,
  formData: FormData,
  options: Omit<ApiRequestOptions, 'body' | 'method'> & { method?: 'POST' | 'PUT' | 'PATCH' } = {},
): Promise<T> {
  return apiRequest<T>(path, {
    ...options,
    method: options.method || 'POST',
    body: formData,
  });
}

/**
 * Raw binary payload upload helper (e.g. Blob audio chunks or binary streams).
 */
export function apiUploadBinary<T>(
  path: string,
  binaryBody: Blob | ArrayBuffer | Uint8Array,
  options: Omit<ApiRequestOptions, 'body' | 'method'> & {
    method?: 'POST' | 'PUT' | 'PATCH';
    contentType?: string;
  } = {},
): Promise<T> {
  const { contentType = 'application/octet-stream', headers: customHeaders, ...rest } = options;
  const headers = new Headers(customHeaders);
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', contentType);
  }
  return apiRequest<T>(path, {
    ...rest,
    method: rest.method || 'POST',
    headers,
    body: binaryBody,
  });
}

export interface ApiStreamSseOptions {
  method?: 'POST' | 'GET';
  body?: unknown;
  headers?: HeadersInit;
  signal?: AbortSignal;
  authToken?: string;
  credentials?: RequestCredentials;
  onEvent: (eventName: string, data: Record<string, unknown>) => void;
}

/**
 * Streams Server-Sent Events (`text/event-stream`) over fetch ReadableStream (supports POST payloads & AbortSignal).
 */
export async function apiStreamSse(path: string, options: ApiStreamSseOptions): Promise<void> {
  const {
    method = 'POST',
    body,
    headers: customHeaders,
    signal,
    authToken,
    credentials,
    onEvent,
  } = options;

  const url = apiUrl(path);
  const { encodedBody, isJsonBody } = prepareFetchBody(body);
  const headers = await resolveRequestHeaders(customHeaders, authToken, isJsonBody);

  const res = await fetch(url, {
    method,
    headers,
    body: method === 'GET' ? undefined : encodedBody,
    signal,
    ...(credentials ? { credentials } : {}),
  });

  const contentType = res.headers.get('content-type') || '';
  if (!res.ok || !res.body || !contentType.includes('text/event-stream')) {
    throw new ApiError('SSE unavailable', res.status);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let sseBuffer = '';

  const dispatchBlock = (block: string) => {
    if (signal?.aborted) return;
    let eventName = 'message';
    const dataLines: string[] = [];

    for (const rawLine of block.split('\n')) {
      const line = rawLine.replace(/\r$/, '');
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }

    if (dataLines.length === 0) return;

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(dataLines.join('\n')) as Record<string, unknown>;
    } catch {
      return;
    }

    onEvent(eventName, parsed);
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    sseBuffer += decoder.decode(value, { stream: true });
    let sepIdx = sseBuffer.indexOf('\n\n');
    while (sepIdx !== -1) {
      const block = sseBuffer.slice(0, sepIdx);
      sseBuffer = sseBuffer.slice(sepIdx + 2);
      dispatchBlock(block);
      sepIdx = sseBuffer.indexOf('\n\n');
    }
  }

  if (sseBuffer.trim()) {
    dispatchBlock(sseBuffer);
  }
}

/**
 * Helper for GET-only EventSource streams using the centralized base URL.
 */
export function createApiEventSource(path: string, init?: EventSourceInit): EventSource {
  return new EventSource(apiUrl(path), init);
}

// ============================================================================
// Centralized Endpoint Registry & Typed MedMind Domain APIs
// ============================================================================

export const API_ENDPOINTS = {
  health: '/api/health',
  pdfOcr: '/api/pdf/ocr',
  pdfExtractVisuals: '/api/pdf/extract-visuals',
  visualsAnalyzeImage: '/api/visuals/analyze-image',
  topicsAnalyze: '/api/topics/analyze',
  tutorStream: '/api/tutor/stream',
  tutorAsk: '/api/tutor/ask',
  tutorVerifyUnderstanding: '/api/tutor/verify-understanding',
  assessmentBlueprint: '/api/assessment/blueprint',
  smrGenerate: '/api/smr/generate',
  smrEvaluate: '/api/smr/evaluate',
  flashcardsGenerate: '/api/flashcards/generate',
  audioTts: '/api/audio/tts',
  audioTranscribe: '/api/audio/transcribe',
  studentModeRespond: '/api/student-mode/respond',
  studentModeEvaluate: '/api/student-mode/evaluate',
  documentsPrewarm: '/api/documents/prewarm',
} as const;

export const healthApi = {
  check: () => apiGet<{ ok: boolean; model?: string; fallbackModel?: string }>(API_ENDPOINTS.health),
};

export const pdfApi = {
  ocr: (payload: { imageBase64: string; mimeType: string; pageNumber: number }) =>
    apiPost<{ text?: string }>(API_ENDPOINTS.pdfOcr, payload),
  extractVisuals: (payload: {
    imageBase64: string;
    mimeType: string;
    pageNumber: number;
    surroundingText: string;
    documentTitle: string;
  }) => apiPost<{ visualElements?: VisualElement[] }>(API_ENDPOINTS.pdfExtractVisuals, payload),
};

export const visualsApi = {
  analyzeImage: (payload: {
    imageBase64: string;
    mimeType: string;
    fileName: string;
    documentTitle: string;
    sectionTitle?: string;
    pageNumber: number;
    studentCaption: string;
    surroundingText: string;
  }) =>
    apiPost<{
      type?: VisualElementType;
      title?: string;
      caption?: string;
      confidence?: number;
      isReadable?: boolean;
      needsVerification?: boolean;
      verificationReasons?: string[];
      clinicalSummary?: string;
      visibleLabels?: string[];
      keyFindings?: string[];
      algorithmGraph?: VisualElement['algorithmGraph'];
      structuredTable?: VisualElement['structuredTable'];
    }>(API_ENDPOINTS.visualsAnalyzeImage, payload),
};

export const topicsApi = {
  analyze: (payload: {
    documentId: string;
    title: string;
    subject: string;
    pages: DocumentPage[];
  }) => apiPost<{ topics: TopicOutline[] }>(API_ENDPOINTS.topicsAnalyze, payload),
};

export interface TutorAskRequestPayload {
  question: string;
  mode: TutorMode;
  level: ExplanationLevel;
  language: TutorLanguage;
  intent: ExplanationIntent;
  selectedVisualId?: string;
  selectedVisualImage?: {
    mimeType: string;
    base64: string;
    title?: string;
  } | null;
  recallContext?: {
    questionText: string;
    studentAnswer: string;
    targetConcept: string;
    missingPoints: string[];
    incorrectPoints: string[];
    sourcePages: number[];
    sourceVisualId?: string;
  } | null;
  documentId: string;
  topicTitle: string;
  pages: DocumentPage[];
  visualElements: VisualElement[];
  history: Array<{ role: 'user' | 'assistant'; content: string }>;
}

export interface TutorAskResponse {
  answerMarkdown: string;
  sourceCitations: Array<{
    page: number;
    excerpt: string;
    visualElementId?: string;
    visualLabel?: string;
    visualType?: string;
  }>;
  externalNote: string;
  memoryAid: string;
  insufficientSource: boolean;
  understandingCheck?: {
    question: string;
    concept: string;
    difficulty: 'foundational' | 'clinical' | 'advanced';
    sourcePages: number[];
  };
}

export const tutorApi = {
  stream: (
    payload: TutorAskRequestPayload,
    options: {
      signal?: AbortSignal;
      onEvent: (eventName: string, data: Record<string, unknown>) => void;
    },
  ) =>
    apiStreamSse(API_ENDPOINTS.tutorStream, {
      method: 'POST',
      body: payload,
      signal: options.signal,
      onEvent: options.onEvent,
    }),
  ask: (payload: TutorAskRequestPayload, signal?: AbortSignal) =>
    apiPost<TutorAskResponse>(API_ENDPOINTS.tutorAsk, payload, { signal }),
  verifyUnderstanding: (payload: {
    checkQuestion: string;
    concept: string;
    difficulty: 'foundational' | 'clinical' | 'advanced';
    studentResponse: string;
    explanationSummary: string;
    sourcePages: number[];
    pages: DocumentPage[];
    language: TutorLanguage;
  }) =>
    apiPost<UnderstandingVerificationResult>(
      API_ENDPOINTS.tutorVerifyUnderstanding,
      payload,
    ),
};

export const assessmentApi = {
  buildBlueprint: (payload: {
    documentId: string;
    topicId: string;
    topicTitle: string;
    pages: DocumentPage[];
    visualElements: VisualElement[];
    forceRefresh: boolean;
  }) => apiPost<AssessmentBlueprint>(API_ENDPOINTS.assessmentBlueprint, payload),
};

export interface SmrGenerateQuestionResponse {
  format: SMRQuestion['format'];
  questionText: string;
  arabicHint?: string;
  sourceSection?: string;
  sourcePages: number[];
  sourceVisualId?: string;
  sourceVisualLabel?: string;
  algorithmStepItems?: string[];
  targetConceptIds?: string[];
  mcqOptions?: string[];
  correctOptionIndices?: number[];
  rubric: SMRQuestion['rubric'];
}

export const recallApi = {
  generateQuestion: (
    payload: {
      documentId: string;
      topicTitle: string;
      category: SMRCategory;
      hierarchyPhase: BlueprintHierarchyPhase;
      pages: DocumentPage[];
      visualElements: VisualElement[];
      existingQuestions: string[];
      alreadyCoveredPages: number[];
      targetConcepts: Array<{
        id: string;
        title: string;
        summary: string;
        sourcePage: number;
        sourceSection: string;
        sourceVisualId?: string;
        sourceVisualLabel?: string;
        isCritical: boolean;
        importance: BlueprintConcept['importance'];
      }>;
      fullArticleCoverage: boolean;
      challengeMode: boolean;
      language: TutorLanguage;
      preferredFormat?: string;
    },
    signal?: AbortSignal,
  ) => apiPost<SmrGenerateQuestionResponse>(API_ENDPOINTS.smrGenerate, payload, { signal }),
  evaluateAnswer: (payload: {
    question: SMRQuestion;
    studentAnswer: string;
    pages: DocumentPage[];
    visualElements: VisualElement[];
    targetConcepts: Array<{
      id: string;
      title: string;
      sourcePage: number;
    }>;
    language: TutorLanguage;
  }) =>
    apiPost<Omit<AnswerEvaluation, 'id' | 'questionId' | 'studentAnswer' | 'evaluatedAt'>>(
      API_ENDPOINTS.smrEvaluate,
      payload,
    ),
};

export const flashcardsApi = {
  generate: (payload: {
    topicTitle: string;
    pages: DocumentPage[];
    visualElements: VisualElement[];
    existingFronts: string[];
  }) =>
    apiPost<{
      cards: Array<{
        front: string;
        back: string;
        pageRef: number;
        sourceSection?: string;
        sourceVisualId?: string;
        sourceVisualLabel?: string;
        category: string;
      }>;
    }>(API_ENDPOINTS.flashcardsGenerate, payload),
};

export const audioApi = {
  tts: (payload: { text: string; voiceName?: string }) =>
    apiPost<{ audioBase64?: string; mimeType?: string }>(API_ENDPOINTS.audioTts, payload),
  transcribe: (audioBlob: Blob, cleanMime: string) =>
    apiUploadBinary<{ text?: string }>(API_ENDPOINTS.audioTranscribe, audioBlob, {
      contentType: 'application/octet-stream',
      headers: {
        'X-Audio-Mime': cleanMime,
      },
    }),
};

export const studentModeApi = {
  respond: (payload: {
    topicTitle: string;
    scopeLabel: string;
    pages: DocumentPage[];
    visualElements: VisualElement[];
    studentInput: string;
    history: Array<{
      role: StudentModeMessage['role'];
      content: string;
      targetGap?: string;
    }>;
    language: TutorLanguage;
  }) =>
    apiPost<{
      acknowledgement: string;
      questionCategory: StudentModeMessage['questionCategory'];
      questionStrategy: SocraticStrategy;
      socraticQuestion: string;
      progressiveHint?: string;
      exploredUntouchedConcept?: boolean;
      targetGap: string;
      conceptsCovered: string[];
      difficultyLevel: StudentModeMessage['difficultyLevel'];
      sourcePages: number[];
    }>(API_ENDPOINTS.studentModeRespond, payload),
  evaluate: (payload: {
    topicTitle: string;
    scopeLabel: string;
    pages: DocumentPage[];
    visualElements: VisualElement[];
    messages: Array<{ role: StudentModeMessage['role']; content: string }>;
    language: TutorLanguage;
  }) =>
    apiPost<
      Omit<
        TeachingEvaluation,
        'id' | 'topicId' | 'evaluatedAt' | 'scopeLabel' | 'transcriptSnapshot'
      >
    >(API_ENDPOINTS.studentModeEvaluate, payload),
};

export const documentsApi = {
  prewarm: (payload: {
    documentId: string;
    topicId: string;
    topicTitle: string;
    pages: DocumentPage[];
    visualElements: VisualElement[];
  }) =>
    apiPost<{ ok?: boolean }>(API_ENDPOINTS.documentsPrewarm, payload, {
      retryOnHtml: false,
    }),
};
