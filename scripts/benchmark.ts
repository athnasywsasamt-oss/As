const BASE_URL = process.env.MEDMIND_BENCHMARK_URL || 'http://127.0.0.1:3000';

interface BenchArticle {
  id: string;
  label: string;
  title: string;
  pages: Array<{ pageNumber: number; text: string; sectionHint?: string }>;
  visualElements: Array<Record<string, unknown>>;
  tutorQuery: string;
}

const ARTICLES: BenchArticle[] = [
  {
    id: 'bench_short',
    label: '1. Short Medical Article (Anaphylaxis)',
    title: 'Anaphylaxis Emergency Management',
    pages: [
      {
        pageNumber: 1,
        sectionHint: 'Anaphylaxis: Definition, Triggers & Clinical Presentation',
        text: `Anaphylaxis is a severe, life-threatening systemic hypersensitivity reaction.
Risk Factors & Triggers: Foods (peanuts, shellfish), beta-lactam antibiotics, NSAIDs, insect stings, latex.
Clinical Presentation: Rapid onset skin/mucosal involvement (urticaria, angioedema) PLUS respiratory compromise (bronchospasm, stridor, hypoxemia) OR hypotension/end-organ dysfunction.`,
      },
      {
        pageNumber: 2,
        sectionHint: 'Management & Prevention',
        text: `First-line Management: Intramuscular epinephrine 0.3 to 0.5 mg (1 mg/mL) into the anterolateral thigh immediately. Repeat every 5 to 15 minutes if symptoms persist.
Adjuncts (second-line only, never delay epinephrine): H1 antihistamines, corticosteroids, inhaled beta-2 agonists for bronchospasm, IV crystalloids for hypotension.
Complications: Biphasic reaction (4-12 hours later), airway obstruction, distributive shock.
Prognosis & Prevention: Prescribe epinephrine auto-injector, allergist referral, avoid triggers.`,
      },
    ],
    visualElements: [],
    tutorQuery: 'What is the first-line treatment for anaphylaxis and why should antihistamines never replace it?',
  },
  {
    id: 'bench_long',
    label: '2. Long Multi-Page Medical Article (8 Pages - Acute Pancreatitis)',
    title: 'Acute Pancreatitis Comprehensive Review',
    pages: [
      {
        pageNumber: 1,
        sectionHint: 'Etiology & Risk Factors',
        text: `Acute pancreatitis is acute inflammation of the pancreas. Major etiologies (I GET SMASHED): Gallstones (40%), Alcohol (30%), Hypertriglyceridemia (>1000 mg/dL), ERCP, Trauma, Steroids, Mumps, Autoimmune, Scorpion venom, Hypercalcemia, Drugs (azathioprine, valproate, thiazides).`,
      },
      {
        pageNumber: 2,
        sectionHint: 'Pathophysiology',
        text: `Premature intracellular activation of trypsinogen to trypsin within pancreatic acinar cells triggers autodigestion, zymogen cascade activation (elastase, phospholipase A2), microvascular ischemia, and systemic inflammatory response syndrome (SIRS).`,
      },
      {
        pageNumber: 3,
        sectionHint: 'Clinical Presentation',
        text: `Severe epigastric abdominal pain radiating to the back, partially relieved by leaning forward. Nausea, vomiting, low-grade fever, tachycardia. Late hemorrhagic signs: Cullen sign (periumbilical ecchymosis) and Grey Turner sign (flank ecchymosis).`,
      },
      {
        pageNumber: 4,
        sectionHint: 'Diagnostic Investigations & Revised Atlanta Criteria',
        text: `Diagnosis requires 2 of 3 Revised Atlanta Criteria: (1) Characteristic epigastric pain radiating to back; (2) Serum lipase or amylase >= 3x upper limit of normal (lipase is more sensitive and specific); (3) Characteristic imaging findings on contrast-enhanced CT or MRI.`,
      },
      {
        pageNumber: 5,
        sectionHint: 'Severity Stratification & Differential Diagnosis',
        text: `Differential diagnosis: Perforated peptic ulcer, acute cholecystitis, mesenteric ischemia, inferior MI, ruptured AAA.
Severity markers: BISAP score, hematocrit >44%, BUN rising >20 mg/dL, persistent organ failure >48 hours.`,
      },
      {
        pageNumber: 6,
        sectionHint: 'Initial Resuscitation & Management',
        text: `Aggressive goal-directed IV Lactated Ringer hydration (5-10 mL/kg/hr initially, avoiding fluid overload), analgesia (IV opioids/acetaminophen), early enteral oral/NG feeding within 24-72 hours once pain improves (NOT prolonged NPO unless ileus). Prophylactic antibiotics are NOT indicated in sterile necrosis.`,
      },
      {
        pageNumber: 7,
        sectionHint: 'Complications: Local & Systemic',
        text: `Local complications: Acute peripancreatic fluid collection, pancreatic pseudocyst (>4 weeks, encapsulated, amylase-rich), acute necrotic collection, walled-off necrosis, infected necrosis (gas bubbles on CT -> carbapenem + step-up drainage). Systemic: ARDS, AKI, hypocalcemia (fat saponification).`,
      },
      {
        pageNumber: 8,
        sectionHint: 'Biliary Management & Prevention',
        text: `Cholecystectomy during the same index admission for mild gallstone pancreatitis prevents recurrent episodes. Urgent ERCP within 24 hours is indicated ONLY when concurrent cholangitis or persistent CBD obstruction is present.`,
      },
    ],
    visualElements: [],
    tutorQuery: 'Why is early enteral nutrition preferred over prolonged NPO in acute pancreatitis?',
  },
  {
    id: 'bench_table',
    label: '3. Comparison Tables Article (Esophageal Perforation vs Boerhaave vs Mallory-Weiss)',
    title: 'Esophageal Injury Comparison & Diagnostic Criteria',
    pages: [
      {
        pageNumber: 1,
        sectionHint: 'Esophageal Perforation vs Mallory-Weiss vs Acute MI',
        text: `Esophageal perforation causes full-thickness transmural rupture leading to chemical and bacterial mediastinitis. Iatrogenic instrumentation accounts for ~60% of cases; spontaneous Boerhaave syndrome accounts for ~15%.`,
      },
      {
        pageNumber: 2,
        sectionHint: 'Diagnostic Workup',
        text: `Water-soluble contrast esophagram (Gastrografin) is the initial contrast study of choice because barium leaks provoke severe mediastinal fibrosis. CT thorax with oral contrast evaluates extraluminal air and collections.`,
      },
    ],
    visualElements: [
      {
        id: 'vis_table_1',
        pageNumber: 1,
        type: 'comparison_table',
        title: 'Table 1: Boerhaave Syndrome vs Mallory-Weiss Tear',
        confidence: 96,
        clinicalSummary: 'Compares full-thickness rupture (Boerhaave) vs mucosal tear (Mallory-Weiss).',
        structuredTable: {
          tableTitle: 'Boerhaave Syndrome vs Mallory-Weiss Tear',
          headers: ['Feature', 'Boerhaave Syndrome', 'Mallory-Weiss Tear'],
          rows: [
            { rowHeader: 'Depth of Injury', cells: ['Transmural full-thickness rupture', 'Superficial mucosal-submucosal tear'] },
            { rowHeader: 'Classic Triad/Sign', cells: ['Mackler triad (vomiting, chest pain, subcutaneous emphysema)', 'Painless hematemesis after forceful retching'] },
            { rowHeader: 'First-Line Contrast', cells: ['Water-soluble Gastrografin esophagram', 'Upper GI endoscopy (EGD)'] },
            { rowHeader: 'Urgent Management', cells: ['NPO, broad-spectrum IV antibiotics, surgical/endoscopic repair', 'Supportive PPI, endoscopic hemostasis if active bleeding'] },
          ],
          unitsPreserved: [],
          exceptions: ['Do not use EGD or barium initially in suspected Boerhaave perforation'],
          footnotes: ['Mortality rises sharply if repair is delayed >24 hours.'],
        },
        keyFindings: [
          'Boerhaave is transmural with Mackler triad; Mallory-Weiss is mucosal with hematemesis',
          'Avoid barium initially in suspected perforation',
        ],
      },
    ],
    tutorQuery: 'Compare Boerhaave syndrome and Mallory-Weiss tear based on depth, presentation, and diagnostic choice.',
  },
  {
    id: 'bench_algorithm',
    label: '4. Management Algorithm & Flowchart Article (Esophageal Perforation)',
    title: 'Esophageal Perforation Management Pathway',
    pages: [
      {
        pageNumber: 1,
        sectionHint: 'Initial Resuscitation & Risk Stratification',
        text: `Immediate priorities for suspected esophageal perforation: NPO, aggressive IV crystalloid resuscitation, broad-spectrum IV antibiotics covering oral/GI flora (plus antifungal in high-risk ICU cases), IV PPI, and early surgical consultation.`,
      },
      {
        pageNumber: 2,
        sectionHint: 'Algorithm-Guided Definitive Intervention',
        text: `Containment and stability govern definitive management. Uncontained free leak, hemodynamic instability, or sepsis requires urgent surgical debridement, primary repair if viable (<24h), or diversion. Well-contained microperforation without sepsis may be managed non-operatively or with endoscopic stenting.`,
      },
    ],
    visualElements: [
      {
        id: 'vis_alg_1',
        pageNumber: 2,
        type: 'management_algorithm',
        title: 'Figure 1: Esophageal Perforation Management Algorithm',
        confidence: 95,
        clinicalSummary: 'Decision pathway from stabilization to operative vs endoscopic/conservative care.',
        algorithmGraph: {
          startingPoint: 'n1',
          nodes: [
            { id: 'n1', label: 'Suspected Esophageal Perforation', nodeType: 'start' },
            { id: 'n2', label: 'NPO + IV Fluids + Broad-Spectrum IV Antibiotics + PPI', nodeType: 'treatment' },
            { id: 'n3', label: 'Hemodynamically Unstable or Uncontained Leak / Sepsis?', nodeType: 'decision' },
            { id: 'n4', label: 'Urgent Surgical Repair / Debridement / Diversion', nodeType: 'escalation' },
            { id: 'n5', label: 'Contained Leak & Stable -> Endoscopic Stent / Conservative Monitoring', nodeType: 'treatment' },
          ],
          edges: [
            { fromNodeId: 'n1', toNodeId: 'n2', condition: 'Immediate stabilization', isAmbiguous: false },
            { fromNodeId: 'n2', toNodeId: 'n3', condition: 'Assess CT & hemodynamics', isAmbiguous: false },
            { fromNodeId: 'n3', toNodeId: 'n4', condition: 'Yes (Unstable / Uncontained)', isAmbiguous: false },
            { fromNodeId: 'n3', toNodeId: 'n5', condition: 'No (Contained & Stable)', isAmbiguous: false },
          ],
        },
        keyFindings: [
          'Always initiate NPO, fluids, and broad-spectrum IV antibiotics before imaging delays',
          'Uncontained leak or sepsis mandates urgent surgery; contained stable leak may allow stent/conservative care',
        ],
      },
    ],
    tutorQuery: 'Walk step-by-step through the management algorithm for esophageal perforation.',
  },
  {
    id: 'bench_multi_image',
    label: '5. Multi-Image Topic (Pneumothorax + Chest X-ray + Ultrasound)',
    title: 'Tension & Spontaneous Pneumothorax',
    pages: [
      {
        pageNumber: 1,
        sectionHint: 'Pathophysiology & Presentation',
        text: `Air enters the pleural space causing lung collapse. Tension pneumothorax creates a one-way valve increasing intrathoracic pressure, shifting mediastinum contralaterally, and obstructing venous return (obstructive shock).`,
      },
      {
        pageNumber: 2,
        sectionHint: 'Imaging & Emergency Decompression',
        text: `Tension pneumothorax is a clinical diagnosis (hypotension, JVD, tracheal deviation, absent breath sounds) — decompress immediately via needle thoracostomy or finger thoracostomy before chest X-ray, followed by tube thoracostomy.`,
      },
    ],
    visualElements: [
      {
        id: 'vis_img_1',
        pageNumber: 1,
        type: 'radiological_image',
        title: 'Supine & Upright Chest Radiograph: Left Tension Pneumothorax',
        sourceOrigin: 'student_uploaded',
        studentCaption: 'Absent lung markings, visible visceral pleural line, contralateral mediastinal shift',
        confidence: 92,
        clinicalSummary: 'Chest radiograph showing hyperlucent left hemithorax and rightward tracheal deviation.',
        visibleLabels: ['Visceral pleural line', 'Absent peripheral lung markings', 'Rightward tracheal shift', 'Depressed left hemidiaphragm'],
        keyFindings: ['Visible pleural line with absent distal lung markings confirms pneumothorax'],
      },
      {
        id: 'vis_img_2',
        pageNumber: 2,
        type: 'clinical_figure',
        title: 'eFAST Thoracic Ultrasound: Stratosphere / Barcode Sign',
        sourceOrigin: 'student_uploaded',
        studentCaption: 'Loss of lung sliding and M-mode barcode sign',
        confidence: 89,
        clinicalSummary: 'Bedside ultrasound M-mode showing absence of normal seashore sign.',
        visibleLabels: ['Absent lung sliding', 'Stratosphere (barcode) sign on M-mode', 'Lung point'],
        keyFindings: ['Lung point is 100% specific for pneumothorax boundary'],
      },
    ],
    tutorQuery: 'What ultrasound and chest radiograph signs confirm pneumothorax, and when should you decompress before imaging?',
  },
];

async function measureTutorStream(article: BenchArticle) {
  const start = Date.now();
  const res = await fetch(`${BASE_URL}/api/tutor/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      documentId: article.id,
      topicTitle: article.title,
      question: article.tutorQuery,
      mode: 'strict',
      level: 'standard',
      language: 'en',
      intent: article.id === 'bench_algorithm' ? 'how' : 'why',
      pages: article.pages,
      visualElements: article.visualElements,
    }),
  });

  if (!res.ok || !res.body) {
    throw new Error(`Stream failed for ${article.id}: HTTP ${res.status}`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  let ttftMs = 0;
  let metaCitations = 0;
  let answerText = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let sep = buf.indexOf('\n\n');
    while (sep !== -1) {
      const block = buf.slice(0, sep);
      buf = buf.slice(sep + 2);
      let ev = '';
      let dataLine = '';
      for (const line of block.split('\n')) {
        if (line.startsWith('event:')) ev = line.slice(6).trim();
        if (line.startsWith('data:')) dataLine = line.slice(5).trim();
      }
      if (dataLine) {
        const parsed = JSON.parse(dataLine) as Record<string, unknown>;
        if (ev === 'chunk' && typeof parsed.text === 'string') {
          if (ttftMs === 0) ttftMs = Date.now() - start;
          answerText += parsed.text;
        } else if (ev === 'meta' && Array.isArray(parsed.sourceCitations)) {
          metaCitations = parsed.sourceCitations.length;
        } else if (ev === 'error') {
          throw new Error(String(parsed.error || 'SSE error'));
        }
      }
      sep = buf.indexOf('\n\n');
    }
  }

  const totalMs = Date.now() - start;
  return { ttftMs: ttftMs || totalMs, totalMs, answerChars: answerText.length, citations: metaCitations };
}

async function main() {
  console.log(`\n=== MedMind AI Performance Benchmark (${BASE_URL}) ===`);

  const health = await fetch(`${BASE_URL}/api/health`).then((r) => r.json());
  console.log('Server health:', JSON.stringify(health));
  await fetch(`${BASE_URL}/api/perf/reset`, { method: 'POST' });

  // A. Baseline vs Optimized Tutor Latency on Short & Algorithm Articles
  console.log('\n--- A. Conversational Tutor: Baseline (Non-Streamed) vs Optimized (Routed + SSE Stream) ---');
  for (const art of [ARTICLES[0], ARTICLES[1], ARTICLES[3]]) {
    const t0 = Date.now();
    const baseRes = await fetch(`${BASE_URL}/api/tutor/ask`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        documentId: `${art.id}_base`,
        topicTitle: art.title,
        question: art.tutorQuery,
        mode: 'strict',
        level: 'standard',
        intent: art.id === 'bench_algorithm' ? 'how' : 'why',
        pages: art.pages,
        visualElements: art.visualElements,
        disableOptimization: true,
      }),
    }).then((r) => r.json() as Promise<{ answerMarkdown?: string; sourceCitations?: unknown[] }>);
    const baselineWaitMs = Date.now() - t0;

    const optStream = await measureTutorStream(art);
    const ttftGainPct = Math.round(((baselineWaitMs - optStream.ttftMs) / baselineWaitMs) * 100);
    console.log(
      `[${art.label}] Baseline full-wait=${baselineWaitMs}ms -> Optimized SSE TTFT=${optStream.ttftMs}ms (${ttftGainPct}% faster to first token), Total=${optStream.totalMs}ms, Citations=${optStream.citations}, Chars=${optStream.answerChars}`,
    );
  }

  // B. Blueprint Prewarm & Hash Cache Hit Latency across all 5 representative articles
  console.log('\n--- B. Blueprint Analysis: Cold Build vs Hash-Cached Reuse ---');
  for (const art of ARTICLES) {
    const tCold = Date.now();
    const bpCold = await fetch(`${BASE_URL}/api/assessment/blueprint`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        documentId: art.id,
        topicId: `${art.id}_topic`,
        topicTitle: art.title,
        pages: art.pages,
        visualElements: art.visualElements,
        forceRefresh: true,
      }),
    }).then((r) => r.json() as Promise<{ concepts?: unknown[]; cacheHit?: boolean }>);
    const coldMs = Date.now() - tCold;

    const tWarm = Date.now();
    const bpWarm = await fetch(`${BASE_URL}/api/assessment/blueprint`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        documentId: art.id,
        topicId: `${art.id}_topic`,
        topicTitle: art.title,
        pages: art.pages,
        visualElements: art.visualElements,
      }),
    }).then((r) => r.json() as Promise<{ concepts?: unknown[]; cacheHit?: boolean }>);
    const warmMs = Date.now() - tWarm;

    console.log(
      `[${art.label}] Concepts=${bpCold.concepts?.length || 0} | Cold=${coldMs}ms | Warm Cache Hit (${bpWarm.cacheHit})=${warmMs}ms`,
    );
  }

  // C. Question Generation (Baseline vs Optimized Routed + Tier-1/Tier-2 QC) & Evaluation
  console.log('\n--- C. Question Generation (Enumeration-First + Challenge) & Answer Evaluation ---');
  const sampleArt = ARTICLES[2]; // Comparison tables
  const tBaseQ = Date.now();
  const baseQ = await fetch(`${BASE_URL}/api/smr/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      documentId: `${sampleArt.id}_base`,
      topicTitle: sampleArt.title,
      category: 'management',
      hierarchyPhase: 'core_enumeration',
      pages: sampleArt.pages,
      visualElements: sampleArt.visualElements,
      disableOptimization: true,
    }),
  }).then((r) => r.json() as Promise<{ questionText?: string; rubric?: { expectedPoints?: string[] } }>);
  const baseQMs = Date.now() - tBaseQ;

  const tOptPhase1 = Date.now();
  const optPhase1 = await fetch(`${BASE_URL}/api/smr/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      documentId: ARTICLES[0].id,
      topicTitle: ARTICLES[0].title,
      category: 'management',
      hierarchyPhase: 'core_enumeration',
      pages: ARTICLES[0].pages,
      visualElements: [],
    }),
  }).then((r) => r.json() as Promise<{
    format: string;
    category?: string;
    questionText: string;
    sourcePages: number[];
    rubric: { expectedPoints: string[]; criticalPoints: string[]; commonMisconceptions: string[]; idealAnswer: string };
  }>);
  const optPhase1Ms = Date.now() - tOptPhase1;

  const tOptChallenge = Date.now();
  const optChallenge = await fetch(`${BASE_URL}/api/smr/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      documentId: ARTICLES[3].id,
      topicTitle: ARTICLES[3].title,
      category: 'detailed_reasoning',
      hierarchyPhase: 'clinical_reasoning',
      pages: ARTICLES[3].pages,
      visualElements: ARTICLES[3].visualElements,
      challengeMode: true,
      preferredFormat: 'Sequencing',
    }),
  }).then((r) => r.json() as Promise<{
    format?: string;
    questionText?: string;
    algorithmStepItems?: string[];
  }>);
  const optChallengeMs = Date.now() - tOptChallenge;

  console.log(`Baseline QGen=${baseQMs}ms (len=${baseQ.questionText?.length || 0})`);
  console.log(`Optimized Phase 1 Enumeration QGen=${optPhase1Ms}ms (format=${optPhase1.format})`);
  console.log(
    `Optimized Phase 3 Sequencing QGen + Risk Audit=${optChallengeMs}ms (format=${optChallenge.format}, steps=${optChallenge.algorithmStepItems?.length || 0})`,
  );

  // Evaluate student answer via fast routing
  const tEval = Date.now();
  const evalRes = await fetch(`${BASE_URL}/api/smr/evaluate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      question: {
        category: 'management',
        format: optPhase1.format || 'Enumeration',
        questionText: optPhase1.questionText,
        sourcePages: optPhase1.sourcePages || [2],
        rubric: optPhase1.rubric,
      },
      studentAnswer: 'Give IM epinephrine 0.3 to 0.5 mg in the anterolateral thigh immediately.',
      pages: ARTICLES[0].pages,
      visualElements: [],
      language: 'en',
    }),
  }).then((r) => r.json() as Promise<{ score?: number; classification?: string }>);
  const evalMs = Date.now() - tEval;
  console.log(`Optimized Answer Evaluation=${evalMs}ms (score=${evalRes.score}, class=${evalRes.classification})`);

  // D. Multi-Image Tutor Stream Check
  const multiImgStream = await measureTutorStream(ARTICLES[4]);
  console.log(
    `[${ARTICLES[4].label}] SSE TTFT=${multiImgStream.ttftMs}ms, Total=${multiImgStream.totalMs}ms, Citations=${multiImgStream.citations}`,
  );

  // E. Final Server PerfMonitor Summary
  const metrics = await fetch(`${BASE_URL}/api/perf/metrics`).then((r) => r.json());
  console.log('\n--- D. Server PerfMonitor Metrics Summary ---');
  console.log(JSON.stringify(metrics, null, 2));
}

main().catch((err) => {
  console.error('Benchmark failed:', err);
  process.exit(1);
});
