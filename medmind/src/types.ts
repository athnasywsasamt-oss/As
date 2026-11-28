import type { MedicalSystemId } from './data/medicalSystems';
export type { MedicalSystemId } from './data/medicalSystems';

export type WorkspaceTab = 'library' | 'tutor' | 'teach' | 'recall' | 'mastery';

export type SMRCategory =
  | 'risk_factors'
  | 'clinical_presentation'
  | 'investigations'
  | 'differential_diagnosis'
  | 'management'
  | 'complications'
  | 'prognosis_prevention'
  | 'detailed_reasoning';

export const SMR_SEQUENCE: {
  id: SMRCategory;
  label: string;
  stage: number;
  kind: 'Enumeration' | 'Clinical Reasoning';
  description: string;
}[] = [
  {
    id: 'risk_factors',
    label: 'Risk Factors',
    stage: 1,
    kind: 'Enumeration',
    description: 'Modifiable, non-modifiable, and precipitating risk factors',
  },
  {
    id: 'clinical_presentation',
    label: 'Clinical Presentation',
    stage: 2,
    kind: 'Enumeration',
    description: 'Cardinal symptoms, physical signs, and atypical presentations',
  },
  {
    id: 'investigations',
    label: 'Investigations',
    stage: 3,
    kind: 'Enumeration',
    description: 'First-line tests, biomarkers, imaging, and diagnostic criteria',
  },
  {
    id: 'differential_diagnosis',
    label: 'Differential Diagnosis',
    stage: 4,
    kind: 'Enumeration',
    description: 'Competing conditions and key distinguishing features',
  },
  {
    id: 'management',
    label: 'Management',
    stage: 5,
    kind: 'Enumeration',
    description: 'Acute stabilization, definitive therapy, and contraindications',
  },
  {
    id: 'complications',
    label: 'Complications',
    stage: 6,
    kind: 'Enumeration',
    description: 'Early vs late sequelae and clinical warning signs',
  },
  {
    id: 'prognosis_prevention',
    label: 'Prognosis & Prevention',
    stage: 7,
    kind: 'Enumeration',
    description: 'Risk scores, secondary prevention, and long-term outcomes',
  },
  {
    id: 'detailed_reasoning',
    label: 'Detailed Clinical Reasoning',
    stage: 8,
    kind: 'Clinical Reasoning',
    description: 'Pathophysiology mechanisms, next-best-step vignettes, and exceptions',
  },
];

export type BlueprintHierarchyPhase =
  | 'core_enumeration'
  | 'detail'
  | 'clinical_reasoning';

export type VisualElementType =
  | 'management_algorithm'
  | 'diagnostic_algorithm'
  | 'decision_tree'
  | 'comparison_table'
  | 'diagnostic_criteria_table'
  | 'treatment_table'
  | 'clinical_figure'
  | 'medical_diagram'
  | 'anatomical_illustration'
  | 'radiological_image'
  | 'histopathology'
  | 'graph_chart'
  | 'other_medical_visual';

export type AlgorithmNodeType =
  | 'start'
  | 'assessment'
  | 'step'
  | 'decision'
  | 'treatment'
  | 'escalation'
  | 'indication'
  | 'endpoint';

export interface AlgorithmNode {
  id: string;
  label: string;
  nodeType: AlgorithmNodeType;
  details?: string;
}

export interface AlgorithmEdge {
  fromNodeId: string;
  toNodeId: string;
  condition?: string;
  isAmbiguous?: boolean;
}

export interface ExtractedAlgorithmGraph {
  startingPoint: string;
  nodes: AlgorithmNode[];
  edges: AlgorithmEdge[];
  ambiguousPaths?: string[];
}

export interface ExtractedStructuredTable {
  tableTitle: string;
  headers: string[];
  rows: Array<{
    rowHeader?: string;
    cells: string[];
  }>;
  groupedOrMergedNotes?: string;
  footnotes?: string[];
  abbreviations?: string[];
  unitsPreserved?: string[];
  exceptions?: string[];
  unreadableCells?: string[];
}

export type VisualProcessingStatus =
  | 'pending'
  | 'analyzing'
  | 'ready'
  | 'unreadable_reference'
  | 'error';

export interface VisualElement {
  id: string;
  pageNumber: number;
  type: VisualElementType;
  title: string;
  caption?: string;
  studentCaption?: string;
  studentNotes?: string;
  surroundingText?: string;
  imageDataUrl?: string;
  sourceOrigin?: 'pdf_extracted' | 'student_uploaded';
  processingStatus?: VisualProcessingStatus;
  processingError?: string;
  fileName?: string;
  mimeType?: string;
  sectionId?: string;
  sectionTitle?: string;
  placementAfterParagraphIndex?: number;
  orderIndex?: number;
  contentHash?: string;
  visibleLabels?: string[];
  createdAt?: number;
  confidence: number; // 0-100
  needsVerification: boolean;
  verificationReasons?: string[];
  verifiedByStudent?: boolean;
  clinicalSummary: string;
  algorithmGraph?: ExtractedAlgorithmGraph;
  structuredTable?: ExtractedStructuredTable;
  keyFindings?: string[];
}

export interface DocumentPage {
  pageNumber: number;
  text: string;
  sectionHint?: string;
  ocrUsed?: boolean;
}

export interface TopicOutline {
  id: string;
  documentId: string;
  title: string;
  subject: string;
  summary: string;
  pageStart: number;
  pageEnd: number;
  categoriesAvailable: SMRCategory[];
  structureKind?: 'full_article' | 'original_section' | 'ai_grouped';
  sectionLevel?: 1 | 2;
}

export interface MedicalDocument {
  id: string;
  title: string;
  subject: string;
  fileName: string;
  sourceFormat?: 'pdf' | 'written' | 'pasted' | 'sample';
  primarySystemId: MedicalSystemId;
  systemIds: MedicalSystemId[];
  totalPages: number;
  pages: DocumentPage[];
  topics: TopicOutline[];
  visualElements?: VisualElement[];
  visualExtractionIncomplete?: boolean;
  createdAt: number;
  updatedAt?: number;
  isSample?: boolean;
}

export type TutorMode = 'strict' | 'enhanced';
export type ExplanationLevel = 'simple' | 'standard' | 'advanced';
export type TutorLanguage = 'en' | 'ar_en';
export type ExplanationIntent = 'general' | 'why' | 'how' | 'clinical_significance';

export interface SourceCitation {
  page: number;
  excerpt: string;
  visualElementId?: string;
  visualLabel?: string;
  visualType?: VisualElementType;
}

export interface RecallContextPayload {
  topicId: string;
  questionId: string;
  category: SMRCategory;
  questionText: string;
  studentAnswer: string;
  targetConcept: string;
  missingPoints: string[];
  incorrectPoints: string[];
  sourcePages: number[];
  sourceVisualId?: string;
  sourceVisualLabel?: string;
  suggestedIntent: ExplanationIntent;
}

export interface UnderstandingVerificationResult {
  status: 'verified' | 'partial' | 'misconception';
  understandingScore: number;
  isMemorizedOnly: boolean;
  distinctionNote: string;
  feedback: string;
  followUpQuestion: string;
  errorType: 'none' | 'factual_recall' | 'conceptual_reasoning';
  shouldCreateFlashcard: boolean;
  suggestedFlashcard?: SuggestedFlashcard | null;
}

export interface UnderstandingCheck {
  question: string;
  concept: string;
  difficulty: 'foundational' | 'clinical' | 'advanced';
  sourcePages: number[];
  studentAttempt?: string;
  result?: UnderstandingVerificationResult;
}

export interface TutorMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  mode?: TutorMode;
  level?: ExplanationLevel;
  language?: TutorLanguage;
  intent?: ExplanationIntent;
  sourceCitations?: SourceCitation[];
  externalNote?: string;
  memoryAid?: string;
  insufficientSource?: boolean;
  understandingCheck?: UnderstandingCheck;
  timestamp: number;
}

export interface QuestionRubric {
  expectedPoints: string[];
  criticalPoints: string[];
  commonMisconceptions: string[];
  idealAnswer: string;
}

export interface SMRQuestion {
  id: string;
  topicId: string;
  documentId: string;
  category: SMRCategory;
  mode?: 'structured_recall' | 'challenge';
  format:
    | 'Enumeration'
    | 'Direct Recall'
    | 'Mechanism'
    | 'Comparison'
    | 'Clinical Vignette'
    | 'Next Best Step'
    | 'Sequencing'
    | 'Exception'
    | 'Single-Best-Answer MCQ'
    | 'Multiple-Response'
    | 'Short-Answer'
    | 'Why/How';
  questionText: string;
  arabicHint?: string;
  sourceSection?: string;
  sourcePages: number[];
  sourceVisualId?: string;
  sourceVisualLabel?: string;
  hierarchyPhase?: BlueprintHierarchyPhase;
  algorithmStepItems?: string[];
  targetConceptIds?: string[];
  mcqOptions?: string[];
  correctOptionIndices?: number[];
  rubric: QuestionRubric;
  createdAt: number;
}

export type UnderstandingClassification =
  | 'Complete Understanding'
  | 'Partial Understanding'
  | 'Superficial Recall'
  | 'Misconception'
  | 'Incorrect Clinical Reasoning';

export interface SuggestedFlashcard {
  front: string;
  back: string;
  pageRef: number;
  category: string;
  sourceSection?: string;
  sourceVisualId?: string;
  sourceVisualLabel?: string;
  canonicalConceptId?: string;
}

export type RubricElementStatus =
  | 'correct'
  | 'partially_correct'
  | 'missing'
  | 'incorrect'
  | 'critical_omission';

export interface RubricElementResult {
  conceptId?: string;
  element: string;
  status: RubricElementStatus;
  note?: string;
  sourcePage?: number;
}

export interface AnswerEvaluation {
  id: string;
  questionId: string;
  mode?: 'structured_recall' | 'challenge';
  studentAnswer: string;
  score: number;
  classification: UnderstandingClassification;
  correctPoints: string[];
  missingMajorPoints: string[];
  missingMinorPoints: string[];
  incorrectPoints: string[];
  elementResults?: RubricElementResult[];
  misconceptionExplanation: string;
  idealAnswer: string;
  sourcePages: number[];
  dimensionTested: 'remembering' | 'understanding' | 'clinicalApplication';
  suggestedFlashcards: SuggestedFlashcard[];
  evaluatedAt: number;
}

export type FSRSRating = 1 | 2 | 3 | 4; // 1=Again, 2=Hard, 3=Good, 4=Easy

export interface Flashcard {
  id: string;
  topicId: string;
  documentId: string;
  topicTitle: string;
  front: string;
  back: string;
  sourcePage: number;
  sourceSection?: string;
  sourceVisualId?: string;
  sourceVisualLabel?: string;
  canonicalConceptId?: string;
  errorRecordId?: string;
  category: string;
  origin: 'error' | 'ai' | 'manual';
  errorCount: number;
  // FSRS state (kept separate from TopicMastery)
  stability: number; // days
  difficulty: number; // 1..10
  reps: number;
  lapses: number;
  state: 'new' | 'learning' | 'review' | 'relearning';
  lastReview: number | null;
  nextReview: number; // epoch ms
  createdAt: number;
}

export interface TopicMastery {
  topicId: string;
  documentId: string;
  topicTitle: string;
  remembering: number; // 0-100
  understanding: number; // 0-100
  clinicalApplication: number; // 0-100
  longTermRetention: number; // 0-100
  attemptsCount: number;
  correctStreak: number;
  repeatedErrors: string[];
  conceptualErrors?: string[];
  factualErrors?: string[];
  confusedConditions: string[];
  lastStudiedAt: number;
}

export interface AdaptiveRecommendation {
  priorityAction: string;
  rationale: string;
  targetTab: WorkspaceTab;
  suggestedCategory?: SMRCategory;
  weakestDimension: string;
  drillFocus: string;
}

export interface SourceInspectorTarget {
  documentId: string;
  page: number;
  highlightText?: string;
  visualElementId?: string;
}

export type PlaybackSpeed = 1 | 1.25 | 1.5 | 2;

export interface AudioTrackItem {
  id: string;
  title: string;
  subtitle: string;
  text: string;
  pageNumber?: number;
  documentId?: string;
}

export type SocraticCategory =
  | 'Why'
  | 'How'
  | 'Clinical Reasoning'
  | 'Differential Comparison'
  | 'Application';

export type SocraticStrategy =
  | 'open_ended'
  | 'probe_skipped'
  | 'progressive_hint'
  | 'deepen_complexity';

export interface StudentModeMessage {
  id: string;
  role: 'student' | 'ai_student';
  content: string;
  questionCategory?: SocraticCategory;
  questionStrategy?: SocraticStrategy;
  progressiveHint?: string;
  exploredUntouchedConcept?: boolean;
  targetGap?: string;
  conceptsCovered?: string[];
  difficultyLevel?: 'foundational' | 'intermediate' | 'advanced';
  sourcePages?: number[];
  timestamp: number;
}

export type KnowledgeGapType =
  | 'Forgotten Information'
  | 'Incomplete Knowledge'
  | 'Conceptual Misunderstanding'
  | 'Incorrect Pathophysiological Reasoning'
  | 'Clinical Reasoning Weakness'
  | 'Confusion Between Similar Conditions';

export interface TeachingFinding {
  gapType: KnowledgeGapType;
  isOmission: boolean;
  whatStudentSaid: string;
  whatWasCorrect: string;
  whatWasIncorrectOrMissing: string;
  correctExplanation: string;
  whyItMatters: string;
  pageRef: number;
  sourceQuote: string;
  usedExternalMedicalReference: boolean;
}

export interface TeachingEvaluation {
  id: string;
  topicId: string;
  scopeLabel?: string;
  coverage: number;
  accuracy: number;
  conceptualUnderstanding: number;
  clinicalReasoning: number;
  conceptConnection: number;
  depthOfExplanation:
    | 'Rote Repetition'
    | 'Surface Summary'
    | 'Genuine Mechanistic Understanding';
  detailedFindings: TeachingFinding[];
  missingKnowledge: Array<{ concept: string; pageRef: number }>;
  misconceptions: string[];
  overallAssessment: string;
  externalReferenceNote?: string;
  recommendedNextStep: 'tutor' | 'recall' | 'fsrs';
  recommendedFocus: string;
  targetedRecallQuestions: Array<{
    category: SMRCategory;
    questionText: string;
    sourcePages: number[];
  }>;
  factualGapFlashcards: SuggestedFlashcard[];
  conceptualGapFlashcards: SuggestedFlashcard[];
  transcriptSnapshot?: StudentModeMessage[];
  evaluatedAt: number;
}

export type ConceptImportance = 'Core' | 'Important' | 'Advanced';

export type ConceptCoverageStatus =
  | 'not_assessed'
  | 'correctly_recalled'
  | 'partially_recalled'
  | 'missing'
  | 'incorrect';

export interface BlueprintConcept {
  id: string;
  title: string;
  summary: string;
  sourcePage: number;
  sourceSection: string;
  importance: ConceptImportance;
  category: SMRCategory;
  hierarchyPhase?: BlueprintHierarchyPhase;
  sourceVisualId?: string;
  sourceVisualLabel?: string;
  visualConfidence?: number;
  needsVisualVerification?: boolean;
  isCritical: boolean;
  dimension: 'remembering' | 'understanding' | 'clinicalApplication';
  status: ConceptCoverageStatus;
  attemptsCount: number;
  lastTestedAt?: number;
  lastModule?: 'recall' | 'challenge' | 'tutor' | 'teach' | 'fsrs';
}

export interface AssessmentBlueprint {
  id: string;
  documentId: string;
  topicId: string;
  topicTitle: string;
  concepts: BlueprintConcept[];
  supportedCategories: SMRCategory[];
  createdAt: number;
  updatedAt: number;
}

export type ErrorSourceModule =
  | 'tutor_check'
  | 'structured_recall'
  | 'challenge'
  | 'student_mode'
  | 'fsrs_review';

export type UnifiedErrorClassification =
  | 'Forgotten Fact'
  | 'Critical Omission'
  | 'Conceptual Misunderstanding'
  | 'Incomplete Clinical Reasoning'
  | 'Differential Confusion';

export interface UnifiedErrorAttempt {
  id: string;
  sourceModule: ErrorSourceModule;
  originalQuestion: string;
  studentAnswer: string;
  missingOrIncorrectElements: string[];
  score?: number;
  timestamp: number;
}

export interface UnifiedErrorRecord {
  id: string;
  canonicalConceptId: string;
  conceptLabel: string;
  documentId: string;
  topicId: string;
  sourceSection?: string;
  sourcePage: number;
  sourceVisualId?: string;
  sourceVisualLabel?: string;
  errorClassification: UnifiedErrorClassification;
  severity: 'critical' | 'high' | 'moderate';
  expectedAnswer: string;
  occurrences: number;
  resolved: boolean;
  convertedFlashcardId?: string;
  firstSeenAt: number;
  lastSeenAt: number;
  attempts: UnifiedErrorAttempt[];
}

export interface AssessmentCoverageSummary {
  totalQuestionsAsked: number;
  totalConcepts: number;
  coreCoveragePct: number;
  criticalCoveragePct: number;
  importantCoveragePct: number;
  overallCoveragePct: number;
  phaseCoverage: {
    enumerationCoveragePct: number;
    detailCoveragePct: number;
    reasoningCoveragePct: number;
    currentPhase: 'phase_1_enumeration' | 'phase_2_details' | 'phase_3_reasoning' | 'complete';
    mandatoryEnumerationsRemaining: SMRCategory[];
  };
  unverifiedVisualsCount: number;
  counts: {
    correct: number;
    partial: number;
    missing: number;
    incorrect: number;
    notAssessed: number;
  };
  strongConcepts: BlueprintConcept[];
  weakConcepts: BlueprintConcept[];
  untestedConcepts: BlueprintConcept[];
  clinicalApplicationScore: number | null;
  readyToStop: boolean;
  stoppingReason: string;
  recommendedNext: {
    action: string;
    rationale: string;
    targetTab: WorkspaceTab;
    suggestedCategory?: SMRCategory;
    openFsrs?: boolean;
  };
}

