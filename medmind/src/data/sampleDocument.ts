import { Flashcard, MedicalDocument, TopicMastery } from '../types';
import { createNewFlashcard } from '../utils/fsrs';

export const SAMPLE_DOC_ID = 'doc_acs_sample';
export const SAMPLE_TOPIC_ID = 'topic_acs_mi';

export const SAMPLE_MEDICAL_DOCUMENT: MedicalDocument = {
  id: SAMPLE_DOC_ID,
  title: 'Acute Coronary Syndromes & Myocardial Infarction',
  subject: 'Cardiology · USMLE Step 2 CK / Internal Medicine',
  fileName: 'Harrison_Cardiology_Ch269_ACS_Sample.pdf',
  primarySystemId: 'cardiovascular',
  systemIds: ['cardiovascular'],
  totalPages: 8,
  createdAt: Date.now() - 3 * 24 * 60 * 60 * 1000,
  isSample: true,
  pages: [
    {
      pageNumber: 1,
      sectionHint: '1. Spectrum & Pathophysiology of Acute Coronary Syndromes',
      text: `Chapter 14: Acute Coronary Syndromes (ACS) & Myocardial Infarction

1.1 Definition and Clinical Spectrum
Acute Coronary Syndrome (ACS) encompasses a spectrum of acute myocardial ischemia caused by an abrupt reduction in coronary blood flow. It includes three entities:
- Unstable Angina (UA): Myocardial ischemia at rest or minimal exertion WITHOUT detectable cardiomyocyte necrosis (negative cardiac troponin).
- Non-ST-Elevation Myocardial Infarction (NSTEMI): Subendocardial ischemia severe enough to cause myocardial necrosis with elevated cardiac troponin, typically due to a partially occlusive thrombus or demand-supply mismatch (Type 2 MI).
- ST-Elevation Myocardial Infarction (STEMI): Complete, sustained transmural coronary artery occlusion causing full-thickness myocardial necrosis with persistent ST-segment elevation (or new LBBB / posterior MI equivalents) and elevated troponin.

1.2 Pathophysiology
In over 90% of Type 1 ACS cases, the initiating event is rupture or erosion of an unstable, lipid-rich atherosclerotic plaque with a thin fibrous cap. Exposure of subendothelial collagen and tissue factor triggers platelet adhesion, activation (via ADP/P2Y12 and thromboxane A2), aggregation (GP IIb/IIIa cross-linking), and activation of the coagulation cascade, forming an intraluminal thrombus.
Subendocardial myocardium is most vulnerable to ischemia because it lies farthest from epicardial coronary vessels and experiences the highest extravascular compression during systole.`,
    },
    {
      pageNumber: 2,
      sectionHint: '2. Risk Factors & Etiologies',
      text: `2. Risk Factors for Coronary Artery Disease & ACS

2.1 Modifiable Risk Factors
1. Cigarette smoking: Causes endothelial dysfunction, increases platelet adhesiveness, and promotes coronary vasospasm.
2. Hypertension: Accelerates endothelial shear stress and plaque vulnerability.
3. Dyslipidemia: Elevated LDL-C (especially small dense LDL), low HDL-C, and elevated lipoprotein(a).
4. Diabetes mellitus: Considered a coronary heart disease risk equivalent; causes diffuse multivessel atherosclerosis and silent ischemia due to autonomic neuropathy.
5. Central obesity, metabolic syndrome, and sedentary lifestyle.

2.2 Non-Modifiable Risk Factors
1. Age: Men >= 45 years; Women >= 55 years (or post-menopausal).
2. Male sex (risk equalizes after menopause).
3. Family history of premature CAD: First-degree male relative < 55 years or first-degree female relative < 65 years.

2.3 Non-Atherosclerotic & Precipitating Causes
- Cocaine or amphetamine use: Blocks presynaptic norepinephrine/dopamine reuptake, causing severe alpha-1-mediated coronary vasospasm, tachycardia, and prothrombotic platelet activation.
- Spontaneous coronary artery dissection (SCAD): Classic in young women without traditional risk factors or peripartum.
- Prinzmetal (vasospastic) angina: Episodic focal coronary spasm, often in smokers.`,
    },
    {
      pageNumber: 3,
      sectionHint: '3. Clinical Presentation & Physical Examination',
      text: `3. Clinical Presentation

3.1 Classic Symptoms
- Chest pain: Substernal, crushing, squeezing, or pressure-like discomfort ("Levine sign": clenched fist over sternum) lasting > 20 minutes, NOT relieved by rest or sublingual nitroglycerin.
- Radiation: Left arm, ulnar aspect of forearm, neck, jaw, epigastrium, or interscapular back.
- Associated autonomic symptoms: Diaphoresis (strongest positive likelihood predictor), nausea, vomiting, dyspnea, and sense of impending doom.

3.2 Atypical Presentations ("Silent" or Anginal Equivalents)
Occurs frequently in elderly patients, women, and patients with long-standing diabetes mellitus (autonomic neuropathy):
- Isolated dyspnea (most common anginal equivalent)
- Unexplained fatigue, syncope, acute confusion, or isolated epigastric discomfort mimicking dyspepsia.

3.3 Physical Examination Findings
- General: Anxious, pale, diaphoretic patient; tachycardia or bradycardia (inferior MI via vagal tone).
- Cardiac: S4 gallop (stiff non-compliant ischemic ventricle), S3 gallop (acute LV systolic failure), new holosystolic murmur at apex (papillary muscle dysfunction/rupture causing mitral regurgitation).
- Inferior/RV infarction triad: Hypotension + Jugular Venous Distension (JVD) + Clear lung fields (Kussmaul sign).`,
    },
    {
      pageNumber: 4,
      sectionHint: '4. Investigations & Diagnostic Sequence',
      text: `4. Investigations & Diagnostic Sequence

4.1 Immediate First Step: 12-Lead ECG (Target: Within 10 minutes of arrival)
- STEMI criteria: New ST-segment elevation at the J point in >= 2 contiguous leads (>= 2 mm in men or >= 1.5 mm in women in V2-V3; >= 1 mm in other contiguous leads).
- Territory localization:
  * Anterior (LAD): V1-V4
  * Lateral (LCx): I, aVL, V5-V6
  * Inferior (RCA in 85%): II, III, aVF -> ALWAYS obtain right-sided leads (V4R) to rule out Right Ventricular (RV) infarction!
  * Posterior (LCx/RCA): ST depression in V1-V3 with tall R waves (obtain V7-V9).
- NSTEMI / UA: ST-segment depression, T-wave inversions, or normal ECG.

4.2 Cardiac Biomarkers
- Cardiac Troponin I / T (most sensitive and specific biomarker): Begins rising at 3-4 hours, peaks at 24 hours, remains elevated for 7-10 days. Serial troponins at 0, 1-3, and 6 hours. Because troponin stays elevated 7-10 days, it CANNOT detect early reinfarction within the first week.
- CK-MB: Rises 4-6 hours, peaks 24 hours, normalizes in 48-72 hours -> Useful specifically to detect early reinfarction.

4.3 Adjunctive Tests
- Portable chest X-ray (evaluate pulmonary edema and widened mediastinum to exclude aortic dissection).
- Bedside transthoracic echocardiography (regional wall motion abnormalities, LVEF, mechanical complications).`,
    },
    {
      pageNumber: 5,
      sectionHint: '5. Differential Diagnosis of Acute Chest Pain',
      text: `5. Differential Diagnosis & Key Distinguishing Features

5.1 Life-Threatening Differentials ("Must-Not-Miss")
1. Acute Aortic Dissection: Sudden-onset maximal-intensity "tearing" or "ripping" pain radiating to the interscapular back; pulse/BP differential (>20 mmHg) between arms; widened mediastinum on CXR; new diastolic decrescendo murmur (aortic regurgitation). CRITICAL: Anticoagulation/thrombolysis is LETHAL in aortic dissection.
2. Pulmonary Embolism (PE): Pleuritic chest pain, acute dyspnea, tachycardia, tachypnea, hypoxemia, risk factors for DVT (immobilization, malignancy, surgery). ECG typically shows sinus tachycardia or S1Q3T3.
3. Tension Pneumothorax: Sudden pleuritic pain + severe dyspnea + absent unilateral breath sounds + hyperresonance + tracheal deviation away + hypotension/JVD.
4. Esophageal Rupture (Boerhaave syndrome): Severe retrosternal pain after forceful vomiting, subcutaneous emphysema, Hamman crunch, left pleural effusion.

5.2 Other Cardiopulmonary & Non-Cardiac Differentials
5. Acute Pericarditis: Sharp, pleuritic pain worse supine and RELIEVED by leaning forward; diffuse concave ST elevations in almost all leads + PR-segment depression; pericardial friction rub.
6. GERD / Esophageal spasm: Burning substernal pain after meals/lying flat; esophageal spasm can respond to nitroglycerin (do not rely on nitro response alone to rule out ACS).
7. Costochondritis: Reproducible chest wall tenderness on palpation.`,
    },
    {
      pageNumber: 6,
      sectionHint: '6. Acute Management, Reperfusion & Contraindications',
      text: `6. Management & Next-Best-Step Sequencing

6.1 Immediate Stabilization (All ACS Patients)
- Dual Antiplatelet Therapy (DAPT):
  1. Aspirin 325 mg chewed immediately (non-enteric coated for rapid mucosal absorption; inhibits COX-1 / TXA2). Shown to reduce mortality!
  2. P2Y12 receptor inhibitor (Ticagrelor, Prasugrel, or Clopidogrel) loading dose. Note: Prasugrel is contraindicated in prior stroke/TIA.
- Anticoagulation: Unfractionated heparin (UFH), enoxaparin, or bivalirudin.
- Anti-ischemic & Neurohormonal Therapy:
  * Nitroglycerin (sublingual/IV): Venodilator that reduces preload and myocardial O2 demand. CONTRAINDICATED in: (a) Right Ventricular infarction (preload-dependent!), (b) Inferior STEMI with hypotension (SBP < 90), (c) PDE-5 inhibitor use (sildenafil within 24h, tadalafil within 48h).
  * Beta-blocker (oral metoprolol within 24h): Reduces heart rate, contractility, and O2 demand; decreases arrhythmias. CONTRAINDICATED in acute decompensated heart failure, cardiogenic shock, HR < 50, PR > 240 ms, or cocaine-induced ACS (risk of unopposed alpha-adrenergic vasoconstriction -> use benzodiazepines + nitroglycerin instead!).
  * Morphine: Use ONLY if refractory pain despite nitrates (can delay P2Y12 absorption).
  * High-intensity statin (Atorvastatin 80 mg): Initiated regardless of baseline LDL for plaque stabilization.
  * Oxygen: ONLY if SpO2 < 90% (routine O2 in normoxic patients causes coronary vasoconstriction).

6.2 STEMI Reperfusion Strategy (Time is Myocardium)
- Primary PCI (Percutaneous Coronary Intervention): Preferred reperfusion if door-to-balloon time <= 90 minutes (or <= 120 minutes including transfer).
- Fibrinolytic therapy (Alteplase/Tenecteplase): Indicated ONLY if STEMI cannot reach PCI within 120 minutes (administer within 30 minutes door-to-needle). Absolute contraindications: prior intracranial hemorrhage, ischemic stroke within 3 months, active internal bleeding, suspected aortic dissection.`,
    },
    {
      pageNumber: 7,
      sectionHint: '7. Post-MI Complications & Histologic Timeline',
      text: `7. Complications of Myocardial Infarction (By Timeline)

7.1 Hours 0-24 (Coagulative Necrosis Begins at 4-24h)
- Ventricular arrhythmias (Ventricular Fibrillation / VT): Most common cause of death within the first 24 hours (especially out-of-hospital). Treat VF immediately with unsynchronized defibrillation.
- Cardiogenic shock: Occurs when > 40% of LV myocardium is infarcted; presents with hypotension, pulmonary edema, cold extremities.

7.2 Days 1-3 (Acute Neutrophilic Inflammation)
- Post-MI Fibrinous Pericarditis: Sharp pleuritic pain worse supine, friction rub. Treat with high-dose aspirin (avoid NSAIDs/steroids early as they impair scar healing and raise rupture risk).

7.3 Days 3-7 (Macrophage Phagocytosis -> Maximal Wall Weakness!)
CRITICAL HIGH-YIELD WINDOW FOR MECHANICAL RUPTURE:
1. Free Wall Rupture -> Rapid hemopericardium, cardiac tamponade (Beck triad: hypotension, JVD, muffled heart sounds), pulseless electrical activity (PEA).
2. Papillary Muscle Rupture (usually posteromedial papillary muscle supplied solely by PDA/RCA in inferior MI) -> Sudden severe acute mitral regurgitation, flash pulmonary edema, new holosystolic murmur.
3. Interventricular Septal Rupture -> New harsh holosystolic murmur at left lower sternal border + palpable thrill + step-up in O2 saturation from RA to RV.

7.4 Weeks 2-6+ (Granulation Tissue -> Fibrous Scar)
- Dressler Syndrome (Autoimmune post-cardiac injury pericarditis): Fever, pleuritic pain, pericardial effusion, elevated ESR. Treat with NSAIDs (ibuprofen) + colchicine.
- True Left Ventricular Aneurysm: Thin fibrotic dyskinetic scar (persistent ST elevation weeks post-MI!), predisposes to mural thrombus (embolization), CHF, and refractory ventricular arrhythmias.`,
    },
    {
      pageNumber: 8,
      sectionHint: '8. Secondary Prevention & Prognosis',
      text: `8. Prognosis & Secondary Prevention

8.1 Long-Term Mortality-Reducing Medications (Post-MI)
Every post-MI patient without contraindications should be discharged on:
1. Aspirin (81 mg daily indefinitely) + P2Y12 inhibitor (DAPT for 12 months after ACS/stent).
2. Beta-blocker (proven survival benefit).
3. High-intensity Statin (target LDL reduction >= 50%).
4. ACE inhibitor or ARB (prevents adverse ventricular remodeling, especially if LVEF <= 40%, HTN, diabetes, or anterior MI).
5. Aldosterone antagonist (Eplerenone/Spironolactone) if LVEF <= 40% AND either symptomatic heart failure or diabetes mellitus (monitor K+ and Cr).

8.2 Lifestyle & Risk Modification
- Strict smoking cessation (single most effective modifiable intervention to reduce recurrent events).
- Supervised cardiac rehabilitation program.
- Blood pressure control (< 130/80 mmHg) and glycemic management.
- Risk stratification: TIMI and GRACE scores predict 14-day to 6-month mortality and guide early invasive (< 24h) vs ischemia-guided strategy in NSTEMI.`,
    },
  ],
  topics: [
    {
      id: SAMPLE_TOPIC_ID,
      documentId: SAMPLE_DOC_ID,
      title: 'Acute Coronary Syndromes (ACS) & Myocardial Infarction',
      subject: 'Cardiology',
      summary:
        'Complete original chapter (pp. 1–8) preserving all original sections and clinical content in sequence.',
      pageStart: 1,
      pageEnd: 8,
      structureKind: 'full_article',
      categoriesAvailable: [
        'risk_factors',
        'clinical_presentation',
        'investigations',
        'differential_diagnosis',
        'management',
        'complications',
        'prognosis_prevention',
        'detailed_reasoning',
      ],
    },
    {
      id: 'sec_acs_1',
      documentId: SAMPLE_DOC_ID,
      title: '1.1 Definition and Clinical Spectrum & 1.2 Pathophysiology',
      subject: 'Cardiology',
      summary: 'UA, NSTEMI, STEMI definitions and atherosclerotic plaque rupture cascade.',
      pageStart: 1,
      pageEnd: 1,
      structureKind: 'original_section',
      sectionLevel: 1,
      categoriesAvailable: ['detailed_reasoning'],
    },
    {
      id: 'sec_acs_2',
      documentId: SAMPLE_DOC_ID,
      title: '2. Risk Factors for Coronary Artery Disease & ACS',
      subject: 'Cardiology',
      summary: '2.1 Modifiable, 2.2 Non-Modifiable, and 2.3 Non-Atherosclerotic causes.',
      pageStart: 2,
      pageEnd: 2,
      structureKind: 'original_section',
      sectionLevel: 1,
      categoriesAvailable: ['risk_factors', 'detailed_reasoning'],
    },
    {
      id: 'sec_acs_3',
      documentId: SAMPLE_DOC_ID,
      title: '3. Clinical Presentation',
      subject: 'Cardiology',
      summary: '3.1 Classic Symptoms, 3.2 Atypical Presentations, and 3.3 Physical Examination.',
      pageStart: 3,
      pageEnd: 3,
      structureKind: 'original_section',
      sectionLevel: 1,
      categoriesAvailable: ['clinical_presentation', 'detailed_reasoning'],
    },
    {
      id: 'sec_acs_4',
      documentId: SAMPLE_DOC_ID,
      title: '4. Investigations & Diagnostic Sequence',
      subject: 'Cardiology',
      summary: '4.1 12-Lead ECG, 4.2 Cardiac Biomarkers (Troponin & CK-MB), and 4.3 Adjunctive Tests.',
      pageStart: 4,
      pageEnd: 4,
      structureKind: 'original_section',
      sectionLevel: 1,
      categoriesAvailable: ['investigations', 'detailed_reasoning'],
    },
    {
      id: 'sec_acs_5',
      documentId: SAMPLE_DOC_ID,
      title: '5. Differential Diagnosis & Key Distinguishing Features',
      subject: 'Cardiology',
      summary: '5.1 Life-Threatening Differentials and 5.2 Other Cardiopulmonary Differentials.',
      pageStart: 5,
      pageEnd: 5,
      structureKind: 'original_section',
      sectionLevel: 1,
      categoriesAvailable: ['differential_diagnosis', 'detailed_reasoning'],
    },
    {
      id: 'sec_acs_6',
      documentId: SAMPLE_DOC_ID,
      title: '6. Management & Next-Best-Step Sequencing',
      subject: 'Cardiology',
      summary: '6.1 Immediate Stabilization (MONA-B & Contraindications) and 6.2 STEMI Reperfusion.',
      pageStart: 6,
      pageEnd: 6,
      structureKind: 'original_section',
      sectionLevel: 1,
      categoriesAvailable: ['management', 'detailed_reasoning'],
    },
    {
      id: 'sec_acs_7',
      documentId: SAMPLE_DOC_ID,
      title: '7. Complications of Myocardial Infarction (By Timeline)',
      subject: 'Cardiology',
      summary: 'Hours 0-24, Days 1-3, Days 3-7 Mechanical Ruptures, and Weeks 2-6+.',
      pageStart: 7,
      pageEnd: 7,
      structureKind: 'original_section',
      sectionLevel: 1,
      categoriesAvailable: ['complications', 'detailed_reasoning'],
    },
    {
      id: 'sec_acs_8',
      documentId: SAMPLE_DOC_ID,
      title: '8. Prognosis & Secondary Prevention',
      subject: 'Cardiology',
      summary: '8.1 Long-Term Mortality-Reducing Medications and 8.2 Lifestyle & Risk Scores.',
      pageStart: 8,
      pageEnd: 8,
      structureKind: 'original_section',
      sectionLevel: 1,
      categoriesAvailable: ['prognosis_prevention', 'detailed_reasoning'],
    },
  ],
  visualElements: [
    {
      id: 'vis_acs_alg_1',
      pageNumber: 6,
      type: 'management_algorithm',
      title: 'STEMI Acute Reperfusion & Contraindication Pathway',
      caption: 'Figure 6.1: Time-critical reperfusion decision tree in acute STEMI (door-to-ECG <= 10 min).',
      surroundingText: 'Primary PCI preferred <= 90-120 min; fibrinolysis if PCI unavailable within 120 min.',
      imageDataUrl: `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 680 300" fill="none"><rect width="680" height="300" fill="#f8fafc"/><rect x="20" y="18" width="200" height="44" rx="8" fill="#0f766e"/><text x="120" y="45" fill="#ffffff" font-family="sans-serif" font-size="12" font-weight="bold" text-anchor="middle">STEMI Confirmed on ECG (&lt;=10m)</text><path d="M220 40 H260" stroke="#334155" stroke-width="2" marker-end="url(#a)"/><rect x="260" y="16" width="180" height="48" rx="8" fill="#ffffff" stroke="#0f766e" stroke-width="1.5"/><text x="350" y="36" fill="#0f172a" font-family="sans-serif" font-size="11" font-weight="bold" text-anchor="middle">Chew ASA 325 mg + P2Y12 + UFH</text><text x="350" y="52" fill="#475569" font-family="sans-serif" font-size="10" text-anchor="middle">Check V4R before Nitrates</text><path d="M350 64 V100" stroke="#334155" stroke-width="2"/><polygon points="350,100 480,140 350,180 220,140" fill="#fef3c7" stroke="#b45309" stroke-width="1.5"/><text x="350" y="137" fill="#78350f" font-family="sans-serif" font-size="11" font-weight="bold" text-anchor="middle">PCI Achievable &lt;= 120 min?</text><text x="350" y="152" fill="#92400e" font-family="sans-serif" font-size="10" text-anchor="middle">(<= 90 min same center)</text><path d="M220 140 H115 V208" stroke="#0f766e" stroke-width="2"/><text x="160" y="132" fill="#0f766e" font-family="sans-serif" font-size="11" font-weight="bold">YES</text><rect x="25" y="210" width="190" height="58" rx="8" fill="#ecfdf5" stroke="#059669" stroke-width="1.5"/><text x="120" y="233" fill="#065f46" font-family="sans-serif" font-size="11" font-weight="bold" text-anchor="middle">Immediate Primary PCI</text><text x="120" y="251" fill="#047857" font-family="sans-serif" font-size="10" text-anchor="middle">Preferred reperfusion strategy</text><path d="M480 140 H565 V208" stroke="#b91c1c" stroke-width="2"/><text x="515" y="132" fill="#b91c1c" font-family="sans-serif" font-size="11" font-weight="bold">NO</text><rect x="445" y="210" width="215" height="58" rx="8" fill="#fef2f2" stroke="#dc2626" stroke-width="1.5"/><text x="552" y="232" fill="#7f1d1d" font-family="sans-serif" font-size="11" font-weight="bold" text-anchor="middle">Fibrinolysis &lt;= 30 min</text><text x="552" y="249" fill="#991b1b" font-family="sans-serif" font-size="10" text-anchor="middle">Exclude ICH / Dissection / Stroke&lt;3m</text></svg>`)}`,
      confidence: 97,
      needsVerification: false,
      clinicalSummary:
        'Immediate DAPT + anticoagulation and right-sided ECG check if inferior STEMI, branching by PCI availability (<=120 min) to Primary PCI vs Fibrinolysis (<=30 min if no absolute contraindications).',
      algorithmGraph: {
        startingPoint: 'acs_n1',
        nodes: [
          { id: 'acs_n1', label: '12-Lead ECG <= 10 min confirms STEMI', nodeType: 'start' },
          {
            id: 'acs_n2',
            label: 'Aspirin 325 mg chewed + P2Y12 inhibitor + Heparin; rule out RV MI (V4R) before nitrates',
            nodeType: 'treatment',
          },
          {
            id: 'acs_n3',
            label: 'Primary PCI feasible within 90 min (or <= 120 min transfer)?',
            nodeType: 'decision',
          },
          {
            id: 'acs_n4',
            label: 'Proceed directly to Primary PCI (preferred reperfusion)',
            nodeType: 'treatment',
          },
          {
            id: 'acs_n5',
            label: 'Verify NO fibrinolytic contraindications (prior ICH, ischemic stroke <3 mo, aortic dissection)',
            nodeType: 'assessment',
          },
          {
            id: 'acs_n6',
            label: 'Administer Fibrinolytic (Alteplase/Tenecteplase) within 30 min door-to-needle',
            nodeType: 'escalation',
          },
        ],
        edges: [
          { fromNodeId: 'acs_n1', toNodeId: 'acs_n2', condition: 'Immediate stabilization' },
          { fromNodeId: 'acs_n2', toNodeId: 'acs_n3', condition: 'Simultaneous reperfusion triage' },
          { fromNodeId: 'acs_n3', toNodeId: 'acs_n4', condition: 'Yes (<= 90-120 min)' },
          { fromNodeId: 'acs_n3', toNodeId: 'acs_n5', condition: 'No (> 120 min delay)' },
          { fromNodeId: 'acs_n5', toNodeId: 'acs_n6', condition: 'No absolute contraindications' },
        ],
      },
      keyFindings: [
        'Door-to-ECG <= 10 min; Door-to-balloon <= 90 min (<= 120 min transfer); Door-to-needle <= 30 min.',
        'Check V4R before nitroglycerin in inferior STEMI to prevent preload collapse in RV infarction.',
      ],
    },
  ],
};

export const SAMPLE_FLASHCARDS: Flashcard[] = [
  createNewFlashcard({
    topicId: SAMPLE_TOPIC_ID,
    documentId: SAMPLE_DOC_ID,
    topicTitle: 'Acute Coronary Syndromes (ACS) & Myocardial Infarction',
    front: 'Why is nitroglycerin contraindicated in Right Ventricular (RV) infarction?',
    back: 'RV infarction causes preload-dependent cardiac output (hypotension + JVD + clear lungs). Nitroglycerin venodilates and drops preload, precipitating severe cardiovascular collapse. Give IV fluids instead.',
    sourcePage: 6,
    category: 'Management & Contraindications',
    origin: 'ai',
  }),
  createNewFlashcard({
    topicId: SAMPLE_TOPIC_ID,
    documentId: SAMPLE_DOC_ID,
    topicTitle: 'Acute Coronary Syndromes (ACS) & Myocardial Infarction',
    front: 'Which biomarker detects early reinfarction 3–5 days post-MI, and why not Troponin?',
    back: 'CK-MB normalizes within 48–72 hours so a second spike indicates reinfarction. Cardiac troponin remains elevated for 7–10 days.',
    sourcePage: 4,
    category: 'Investigations',
    origin: 'ai',
  }),
  createNewFlashcard({
    topicId: SAMPLE_TOPIC_ID,
    documentId: SAMPLE_DOC_ID,
    topicTitle: 'Acute Coronary Syndromes (ACS) & Myocardial Infarction',
    front: 'What are the 3 mechanical ruptures occurring Days 3–7 post-MI (macrophage phase)?',
    back: '1. Free wall rupture (tamponade, PEA)\n2. Posteromedial papillary muscle rupture (acute severe MR, flash pulmonary edema)\n3. Interventricular septal rupture (harsh holosystolic murmur + thrill + RV O2 step-up)',
    sourcePage: 7,
    category: 'Complications',
    origin: 'ai',
  }),
];

export const SAMPLE_INITIAL_MASTERY: TopicMastery[] = [
  {
    topicId: SAMPLE_TOPIC_ID,
    documentId: SAMPLE_DOC_ID,
    topicTitle: 'Acute Coronary Syndromes (ACS) & Myocardial Infarction',
    remembering: 62,
    understanding: 54,
    clinicalApplication: 40,
    longTermRetention: 48,
    attemptsCount: 2,
    correctStreak: 1,
    repeatedErrors: ['Forgetting V4R right-sided ECG in inferior STEMI before giving nitrates'],
    confusedConditions: ['Acute Pericarditis vs STEMI', 'RV Infarction vs Tamponade'],
    lastStudiedAt: Date.now() - 20 * 60 * 60 * 1000,
  },
];

export const ESOPHAGEAL_DOC_ID = 'doc_esophageal_perforation_git';
export const ESOPHAGEAL_TOPIC_ID = 'topic_esophageal_perforation_full';

export const ESOPHAGEAL_PERFORATION_DOCUMENT: MedicalDocument = {
  id: ESOPHAGEAL_DOC_ID,
  title: 'Esophageal Perforation',
  subject: 'Gastrointestinal (GIT) · Upper GI Surgical Emergency',
  fileName: 'GIT_Esophageal_Perforation_Reference.pdf',
  primarySystemId: 'gastrointestinal',
  systemIds: ['gastrointestinal'],
  totalPages: 6,
  createdAt: Date.now() - 2 * 60 * 60 * 1000,
  isSample: true,
  pages: [
    {
      pageNumber: 1,
      sectionHint: '1. Definition & Etiology',
      text: `Esophageal Perforation

1. Definition & Etiology

1.1 Definition
Esophageal perforation is a full-thickness transmural breach of the esophageal wall allowing air, saliva, gastric acid, bile, and oral bacteria to escape into the surrounding cervical fascial planes, mediastinum, pleural cavity, or peritoneal cavity. Because the esophagus lacks a protective serosal layer (adventitia only outside the intra-abdominal segment), perforation leads rapidly to fulminant mediastinitis, chemical necrosis, polymicrobial sepsis, and high mortality if diagnosis or repair is delayed.

1.2 Major Etiologies
1. Iatrogenic Instrumentation (Most Common Overall, ~50–60%):
   - Upper endoscopy (EGD), especially during esophageal dilation for strictures or achalasia, variceal sclerotherapy, foreign body extraction, or endoscopic mucosal resection.
   - Nasogastric tube placement, transesophageal echocardiography (TEE), endotracheal intubation, or Sengstaken-Blakemore tube inflation.
2. Spontaneous Effort Rupture — Boerhaave Syndrome (~15%):
   - Barogenic transmural rupture caused by sudden, severe elevation of intraluminal esophageal pressure against a closed cricopharyngeus during forceful vomiting or retching (classically after heavy alcohol or food intake).
3. Foreign Body & Caustic Ingestion:
   - Sharp bones, pill esophagitis ulcers, button batteries, or alkali/acid caustic strictures.
4. Trauma & Post-Surgical / Tumor Erosion:
   - Penetrating neck/chest trauma, blunt deceleration injury, anastomotic leak, or locally advanced esophageal carcinoma.`,
    },
    {
      pageNumber: 2,
      sectionHint: '2. Pathophysiology & Anatomical Sites of Rupture',
      text: `2. Pathophysiology & Anatomical Sites of Rupture

2.1 Why Perforation Progresses Rapidly
Unlike the rest of the gastrointestinal tract, the thoracic esophagus lacks a true serosal layer and is surrounded directly by loose areolar connective tissue within the mediastinum. Once a full-thickness tear occurs:
- Negative intrathoracic pressure during inspiration actively draws gastric contents, digestive enzymes, and oral flora out of the lumen into the mediastinum.
- Chemical mediastinitis from gastric acid and pepsin rapidly progresses within hours to necrotizing polymicrobial infection, pleural effusion (frequently left-sided), empyema, systemic inflammatory response syndrome (SIRS), septic shock, and multiorgan failure.

2.2 Classic Anatomical Sites of Vulnerability
1. Distal Thoracic Esophagus (Left Posterolateral Wall, ~2–3 cm above the gastroesophageal junction):
   - Classic site of Boerhaave syndrome because of thinned longitudinal muscle fibers and lack of adjacent supporting organs on the left side. Often ruptures directly into the left pleural cavity.
2. Cervical Esophagus — Killian Triangle (Posterior hypopharyngeal/upper esophageal wall between the oblique fibers of the inferior pharyngeal constrictor and horizontal cricopharyngeus fibers):
   - Most common site of iatrogenic injury during rigid or flexible endoscopy and traumatic intubation. Contained cervical leaks spread along the retropharyngeal space.
3. Mid-Thoracic Esophagus (Near the aortic arch or left mainstem bronchus):
   - Less common; tends to decompress into the right pleural space.`,
    },
    {
      pageNumber: 3,
      sectionHint: '3. Clinical Presentation & Physical Examination',
      text: `3. Clinical Presentation & Physical Examination

3.1 Mackler Triad (Classic for Boerhaave Syndrome — present in ~50% of cases)
1. Forceful vomiting or retching
2. Severe, sudden-onset retrosternal or epigastric chest pain (often radiating to the back or left shoulder, worsened by swallowing or deep inspiration)
3. Subcutaneous emphysema (palpable crepitus in the neck, supraclavicular fossa, or anterior chest wall)

3.2 Location-Specific Clinical Features
- Cervical Perforation: Neck pain, cervical dysphagia, odynophagia, dysphonia, and palpable neck crepitus; systemic sepsis is often slower to develop than in thoracic rupture.
- Thoracic Perforation: Severe pleuritic chest pain, tachypnea, dyspnea, tachycardia, fever, and rapid progression to hypotension/shock.
- Abdominal (Subdiaphragmatic) Perforation: Acute epigastric pain, guarding, rigidity, and signs of peritonitis.

3.3 Key Physical Examination Signs
- Subcutaneous emphysema / crepitus on palpation of neck or supraclavicular region.
- Hamman Crunch (Hamman sign): Crunching, crackling systolic sound auscultated over the precordium synchronized with the heartbeat due to pneumomediastinum.
- Decreased breath sounds and dullness to percussion at the left lung base (left pleural effusion / hydropneumothorax).
- Vital sign instability: Marked tachycardia is an early warning sign after endoscopy; fever and hypotension develop as mediastinitis advances.`,
    },
    {
      pageNumber: 4,
      sectionHint: '4. Investigations & Diagnostic Sequence',
      text: `4. Investigations & Diagnostic Sequence

4.1 Initial Bedside Imaging: Chest & Neck X-Ray
Obtain upright chest radiograph (and lateral neck X-ray for cervical suspicion) immediately:
- Findings: Pneumomediastinum (streaky air outlining mediastinal borders), subcutaneous emphysema, widened mediastinum, left pleural effusion (or hydropneumothorax), and Naclerio V sign (V-shaped air behind the heart along the left lower mediastinum and hemidiaphragm).
- IMPORTANT: A normal early chest X-ray does NOT rule out esophageal perforation (up to 10–15% may be initially unremarkable).

4.2 Confirmatory Test of Choice: Water-Soluble Contrast Esophagogram
- Perform IMMEDIATELY using water-soluble contrast (Gastrografin / diatrizoate) FIRST!
- Why NOT barium initially? Barium sulfate extravasating into the mediastinum causes severe, irreversible granulomatous chemical mediastinitis and fibrosis.
- Sequence caveat: Because water-soluble contrast has a ~10% false-negative rate for small leaks, if Gastrografin is negative despite high clinical suspicion, follow up carefully with dilute barium swallow or contrast CT.

4.3 CT Chest / Abdomen with Oral Water-Soluble Contrast
- Highly sensitive alternative or adjunct when the patient cannot swallow or cooperate for fluoroscopy; detects extraluminal air, mediastinal fluid collections, abscess, and pleural effusion.

4.4 Pleural Fluid Analysis (if Thoracentesis Performed)
- Elevated pleural fluid salivary amylase (> serum levels)
- Very low pleural fluid pH (< 6.0)
- Presence of squamous epithelial cells or undigested food particles

4.5 Endoscopy Warning
- Blind or routine diagnostic EGD is generally avoided when perforation is already suspected because air insufflation can enlarge the tear and force additional mediastinal contamination (except intraoperatively to localize a tear prior to immediate surgical repair or endoscopic stenting).`,
    },
    {
      pageNumber: 5,
      sectionHint: '5. Differential Diagnosis & Key Distinguishing Features',
      text: `5. Differential Diagnosis & Key Distinguishing Features

1. Acute Coronary Syndrome (Myocardial Infarction):
   - Shares severe retrosternal pain and diaphoresis, especially in older patients.
   - Distinguished by ECG ischemic changes (ST elevation/depression), serial troponin rise, and absence of vomiting-triggered subcutaneous emphysema or pneumomediastinum.
2. Acute Aortic Dissection:
   - Sudden maximal-intensity tearing chest pain radiating to the interscapular back; pulse or blood pressure differential (> 20 mmHg) between upper extremities; widened mediastinum WITHOUT pneumomediastinum or pleural amylase elevation.
3. Mallory-Weiss Tear:
   - Triggered similarly by forceful vomiting/retching, causing partial-thickness mucosal laceration near the GE junction.
   - Distinguished by painless hematemesis (bright red blood) WITHOUT severe chest pain, subcutaneous emphysema, pneumomediastinum, or sepsis.
4. Acute Pancreatitis:
   - Severe epigastric pain radiating to the back with elevated serum amylase/lipase and left pleural effusion.
   - Distinguished by absence of pneumomediastinum, absence of subcutaneous emphysema, and normal esophagogram; pleural fluid amylase in pancreatitis is pancreatic isoamylase rather than salivary amylase.
5. Spontaneous Pneumothorax / Tension Pneumothorax:
   - Acute pleuritic chest pain and dyspnea with unilateral absent breath sounds, but lacks mediastinal air tracking after vomiting or endoscopy.
6. Perforated Peptic Ulcer:
   - Sudden epigastric pain and peritonitis with free air under the diaphragm on upright CXR; lacks thoracic pneumomediastinum or Mackler triad.`,
    },
    {
      pageNumber: 6,
      sectionHint: '6. Management, Interventions & Prognosis',
      text: `6. Management, Interventions & Prognosis

6.1 Immediate Stabilization (All Patients)
1. Strict NPO (nothing by mouth) immediately to halt ongoing contamination.
2. Aggressive IV crystalloid resuscitation and hemodynamic support.
3. Broad-spectrum empiric IV antibiotics immediately covering oral aerobes, anaerobes, and Gram-negatives (e.g., piperacillin-tazobactam, or cefepime/ceftriaxone + metronidazole; add antifungal therapy such as fluconazole/micafungin if critically ill or immunocompromised).
4. IV proton pump inhibitor (pantoprazole) and analgesia.
5. Urgent thoracic/GI surgical consultation — time to treatment is the single strongest predictor of survival.

6.2 Definitive Intervention Strategy
- Early Thoracic/Abdominal Perforation (< 24 hours, viable tissue):
  * Primary surgical two-layer repair with buttressing tissue flap (intercostal muscle, pleural, or gastric fundic wrap) plus wide mediastinal/pleural drainage.
- Late Perforation (> 24 hours) or Severe Necrosis / Unstable Patient:
  * Surgical debridement, wide drainage, esophageal diversion (cervical esophagostomy + feeding jejunostomy) or endoscopic covered self-expanding metal stent (SEMS) placement for selected contained/iatrogenic tears with adequate drainage.
- Strict Non-Operative (Conservative) Management Criteria (ALL must be met):
  * Small, contained perforation (typically cervical or early iatrogenic) that drains freely back into the esophageal lumen
  * Minimal symptoms and NO signs of systemic sepsis or mediastinal abscess
  * Close ICU monitoring with NPO, IV antibiotics, and parenteral nutrition.

6.3 Prognosis
- Mortality increases sharply with diagnostic delay: ~10–20% if repaired within 24 hours, rising to 40–60%+ if intervention is delayed beyond 24 hours due to fulminant mediastinitis and septic shock.`,
    },
  ],
  topics: [
    {
      id: ESOPHAGEAL_TOPIC_ID,
      documentId: ESOPHAGEAL_DOC_ID,
      title: 'Esophageal Perforation',
      subject: 'Gastrointestinal (GIT)',
      summary:
        'Complete original article (pp. 1–6) preserving all original sections from Definition & Etiology through Management & Prognosis.',
      pageStart: 1,
      pageEnd: 6,
      structureKind: 'full_article',
      categoriesAvailable: [
        'risk_factors',
        'clinical_presentation',
        'investigations',
        'differential_diagnosis',
        'management',
        'complications',
        'prognosis_prevention',
        'detailed_reasoning',
      ],
    },
    {
      id: 'sec_esoph_1',
      documentId: ESOPHAGEAL_DOC_ID,
      title: '1. Definition & Etiology',
      subject: 'Gastrointestinal (GIT)',
      summary: '1.1 Definition and 1.2 Major Etiologies (Iatrogenic, Boerhaave, Foreign Body, Trauma).',
      pageStart: 1,
      pageEnd: 1,
      structureKind: 'original_section',
      sectionLevel: 1,
      categoriesAvailable: ['risk_factors', 'detailed_reasoning'],
    },
    {
      id: 'sec_esoph_2',
      documentId: ESOPHAGEAL_DOC_ID,
      title: '2. Pathophysiology & Anatomical Sites of Rupture',
      subject: 'Gastrointestinal (GIT)',
      summary: '2.1 Mediastinal progression without serosa and 2.2 Classic Anatomical Sites.',
      pageStart: 2,
      pageEnd: 2,
      structureKind: 'original_section',
      sectionLevel: 1,
      categoriesAvailable: ['detailed_reasoning'],
    },
    {
      id: 'sec_esoph_3',
      documentId: ESOPHAGEAL_DOC_ID,
      title: '3. Clinical Presentation & Physical Examination',
      subject: 'Gastrointestinal (GIT)',
      summary: '3.1 Mackler Triad, 3.2 Location-Specific Features, and 3.3 Physical Signs (Hamman Crunch).',
      pageStart: 3,
      pageEnd: 3,
      structureKind: 'original_section',
      sectionLevel: 1,
      categoriesAvailable: ['clinical_presentation', 'detailed_reasoning'],
    },
    {
      id: 'sec_esoph_4',
      documentId: ESOPHAGEAL_DOC_ID,
      title: '4. Investigations & Diagnostic Sequence',
      subject: 'Gastrointestinal (GIT)',
      summary: '4.1 CXR, 4.2 Gastrografin vs Barium, 4.3 CT, 4.4 Pleural Fluid, and 4.5 Endoscopy Warning.',
      pageStart: 4,
      pageEnd: 4,
      structureKind: 'original_section',
      sectionLevel: 1,
      categoriesAvailable: ['investigations', 'detailed_reasoning'],
    },
    {
      id: 'sec_esoph_5',
      documentId: ESOPHAGEAL_DOC_ID,
      title: '5. Differential Diagnosis & Key Distinguishing Features',
      subject: 'Gastrointestinal (GIT)',
      summary: 'Distinguishing ACS, Aortic Dissection, Mallory-Weiss, Pancreatitis, Pneumothorax, and PPU.',
      pageStart: 5,
      pageEnd: 5,
      structureKind: 'original_section',
      sectionLevel: 1,
      categoriesAvailable: ['differential_diagnosis', 'detailed_reasoning'],
    },
    {
      id: 'sec_esoph_6',
      documentId: ESOPHAGEAL_DOC_ID,
      title: '6. Management, Interventions & Prognosis',
      subject: 'Gastrointestinal (GIT)',
      summary: '6.1 Immediate Stabilization, 6.2 Surgical vs Conservative Criteria, and 6.3 Prognosis.',
      pageStart: 6,
      pageEnd: 6,
      structureKind: 'original_section',
      sectionLevel: 1,
      categoriesAvailable: ['management', 'complications', 'prognosis_prevention', 'detailed_reasoning'],
    },
  ],
  visualElements: [
    {
      id: 'vis_esoph_tbl_1',
      pageNumber: 4,
      type: 'comparison_table',
      title: 'Diagnostic Modalities Comparison in Suspected Esophageal Perforation',
      caption: 'Table 4.1: Sequential diagnostic accuracy, contrast selection, and contraindications.',
      surroundingText:
        'Start with upright CXR; confirm immediately with water-soluble Gastrografin esophagogram before considering dilute barium or CT.',
      imageDataUrl: `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 250" fill="none"><rect width="700" height="250" fill="#ffffff"/><rect x="10" y="10" width="680" height="34" fill="#0f766e"/><text x="20" y="31" fill="#ffffff" font-family="sans-serif" font-size="11" font-weight="bold">Table 4.1: Diagnostic Studies in Esophageal Perforation</text><text x="20" y="64" fill="#0f172a" font-family="sans-serif" font-size="10" font-weight="bold">Modality | Role | Key Findings / Caveats</text><line x1="10" y1="74" x2="690" y2="74" stroke="#cbd5e1"/><text x="20" y="96" fill="#334155" font-family="sans-serif" font-size="10">1. Upright CXR: Initial screening (10-15% normal early) | Pneumomediastinum, Naclerio V, left effusion</text><line x1="10" y1="108" x2="690" y2="108" stroke="#e2e8f0"/><text x="20" y="130" fill="#0f766e" font-family="sans-serif" font-size="10" font-weight="bold">2. Water-Soluble Esophagogram (Gastrografin): 1st Confirmatory | Safe in mediastinum (~10% false neg)</text><line x1="10" y1="142" x2="690" y2="142" stroke="#e2e8f0"/><text x="20" y="164" fill="#b91c1c" font-family="sans-serif" font-size="10">3. Barium Swallow: CONTRAINDICATED INITIALLY | Causes granulomatous mediastinitis; dilute follow-up only</text><line x1="10" y1="176" x2="690" y2="176" stroke="#e2e8f0"/><text x="20" y="198" fill="#334155" font-family="sans-serif" font-size="10">4. CT Chest/Abd + Oral Contrast: Uncooperative/high suspicion | Detects extraluminal air, abscess, fluid</text><line x1="10" y1="210" x2="690" y2="210" stroke="#e2e8f0"/><text x="20" y="232" fill="#475569" font-family="sans-serif" font-size="10">5. Pleural Fluid: High salivary amylase, pH &lt; 6.0 | Routine diagnostic EGD avoided (risk enlarging tear)</text></svg>`)}`,
      confidence: 95,
      needsVerification: false,
      clinicalSummary:
        'Compares CXR, Gastrografin esophagogram (first-line confirmatory), dilute barium (contraindicated first-line), oral-contrast CT, pleural fluid criteria (pH < 6.0, high salivary amylase), and avoidance of blind EGD.',
      structuredTable: {
        tableTitle: 'Diagnostic Studies in Suspected Esophageal Perforation',
        headers: ['Diagnostic Study', 'Clinical Role', 'Key Findings / Sensitivity', 'Critical Caveat / Contraindication'],
        rows: [
          {
            rowHeader: 'Upright CXR / Lateral Neck X-Ray',
            cells: [
              'Initial bedside screening',
              'Pneumomediastinum, subcutaneous emphysema, left pleural effusion, Naclerio V sign',
              'Normal in 10–15% early; NEVER rules out perforation',
            ],
          },
          {
            rowHeader: 'Water-Soluble Esophagogram (Gastrografin)',
            cells: [
              'First-line confirmatory test of choice',
              'Extravasation of contrast at perforation site (~90% sensitive)',
              '~10% false-negative rate for small tears; follow with dilute barium or CT if negative',
            ],
          },
          {
            rowHeader: 'Barium Sulfate Swallow',
            cells: [
              'Secondary follow-up only if Gastrografin negative',
              'Higher mucosal detail for small contained leaks',
              'CONTRAINDICATED initially: causes severe granulomatous chemical mediastinitis',
            ],
          },
          {
            rowHeader: 'CT Chest/Abdomen + Oral Water-Soluble Contrast',
            cells: [
              'Preferred if unable to swallow / critically ill',
              'Extraluminal air, mediastinal fluid/abscess, pleural effusion',
              'Avoid oral barium; localize collection for drainage',
            ],
          },
          {
            rowHeader: 'Thoracentesis (Pleural Fluid)',
            cells: [
              'Adjunctive confirmation when effusion present',
              'Salivary amylase > serum, pleural pH < 6.0, squamous cells / food particles',
              'Salivary (not pancreatic) amylase distinguishes from pancreatitis',
            ],
          },
        ],
        footnotes: [
          'Avoid blind/routine diagnostic EGD unless performed intraoperatively right before definitive repair/stenting, as insufflation enlarges the tear.',
        ],
        abbreviations: ['CXR = Chest X-Ray', 'CT = Computed Tomography', 'EGD = Esophagogastroduodenoscopy'],
        unitsPreserved: ['10–15%', '~90%', '~10% false-negative', 'pH < 6.0'],
        exceptions: [
          'Barium is permissible ONLY as dilute follow-up after a negative Gastrografin study when suspicion remains high.',
        ],
      },
      keyFindings: [
        'Gastrografin first-line (~10% false negative); never start with barium.',
        'Pleural fluid pH < 6.0 and elevated salivary amylase confirm esophageal breach.',
      ],
    },
    {
      id: 'vis_esoph_alg_1',
      pageNumber: 6,
      type: 'management_algorithm',
      title: 'Esophageal Perforation Acute Management & Surgical Decision Algorithm',
      caption: 'Figure 6.1: Directed management flowchart from stabilization to repair, diversion, or non-operative care.',
      surroundingText:
        'Strict NPO, IV fluids, broad-spectrum IV antibiotics, PPI, and urgent surgery consult; branch by containment, sepsis, and <= 24h timing.',
      imageDataUrl: `data:image/svg+xml;utf8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 320" fill="none"><rect width="700" height="320" fill="#f8fafc"/><rect x="190" y="14" width="320" height="44" rx="8" fill="#0f766e"/><text x="350" y="33" fill="#ffffff" font-family="sans-serif" font-size="11" font-weight="bold" text-anchor="middle">Suspected / Confirmed Perforation</text><text x="350" y="48" fill="#ccfbf1" font-family="sans-serif" font-size="10" text-anchor="middle">Strict NPO + IV Fluids + Broad Abx + PPI + Surgery Consult</text><path d="M350 58 V86" stroke="#334155" stroke-width="2"/><polygon points="350,86 520,126 350,166 180,126" fill="#fef3c7" stroke="#b45309" stroke-width="1.5"/><text x="350" y="122" fill="#78350f" font-family="sans-serif" font-size="10.5" font-weight="bold" text-anchor="middle">Small Contained Leak, Cervical/Iatrogenic,</text><text x="350" y="137" fill="#92400e" font-family="sans-serif" font-size="10" text-anchor="middle">Drains to Lumen &amp; NO Sepsis?</text><path d="M180 126 H95 V190" stroke="#0f766e" stroke-width="2"/><text x="125" y="118" fill="#0f766e" font-family="sans-serif" font-size="10.5" font-weight="bold">YES</text><rect x="16" y="192" width="175" height="68" rx="8" fill="#ecfdf5" stroke="#059669" stroke-width="1.5"/><text x="103" y="216" fill="#065f46" font-family="sans-serif" font-size="11" font-weight="bold" text-anchor="middle">Non-Operative ICU</text><text x="103" y="233" fill="#047857" font-family="sans-serif" font-size="9.5" text-anchor="middle">NPO, IV Abx, TPN, Serial Exams</text><text x="103" y="248" fill="#047857" font-family="sans-serif" font-size="9.5" text-anchor="middle">Escalate to OR if Sepsis</text><path d="M520 126 H570 V172" stroke="#b91c1c" stroke-width="2"/><text x="542" y="118" fill="#b91c1c" font-family="sans-serif" font-size="10.5" font-weight="bold">NO</text><polygon points="570,172 685,204 570,236 455,204" fill="#fee2e2" stroke="#dc2626" stroke-width="1.5"/><text x="570" y="201" fill="#7f1d1d" font-family="sans-serif" font-size="10" font-weight="bold" text-anchor="middle">Time &lt; 24h &amp;</text><text x="570" y="215" fill="#991b1b" font-family="sans-serif" font-size="9.5" text-anchor="middle">Viable Tissue?</text><path d="M455 204 H370 V252" stroke="#0f766e" stroke-width="2"/><text x="405" y="196" fill="#0f766e" font-family="sans-serif" font-size="10" font-weight="bold">YES (&lt;24h)</text><rect x="245" y="252" width="215" height="52" rx="8" fill="#f0fdfa" stroke="#0d9488" stroke-width="1.5"/><text x="352" y="274" fill="#134e4a" font-family="sans-serif" font-size="10.5" font-weight="bold" text-anchor="middle">Primary 2-Layer Surgical Repair</text><text x="352" y="290" fill="#115e59" font-family="sans-serif" font-size="9.5" text-anchor="middle">+ Muscle/Pleural Flap + Drainage</text><path d="M570 236 V252" stroke="#991b1b" stroke-width="2"/><text x="580" y="248" fill="#991b1b" font-family="sans-serif" font-size="10" font-weight="bold">NO (&gt;24h)</text><rect x="475" y="252" width="210" height="52" rx="8" fill="#fef2f2" stroke="#dc2626" stroke-width="1.5"/><text x="580" y="274" fill="#7f1d1d" font-family="sans-serif" font-size="10.5" font-weight="bold" text-anchor="middle">Debridement / Diversion / SEMS</text><text x="580" y="290" fill="#991b1b" font-family="sans-serif" font-size="9.5" text-anchor="middle">Esophagostomy + Jejunostomy + Drain</text></svg>`)}`,
      confidence: 96,
      needsVerification: false,
      clinicalSummary:
        'All patients start with strict NPO, IV crystalloids, broad-spectrum IV antibiotics, IV PPI, and urgent surgical consult; definitive care branches strictly by containment/sepsis status and <= 24h vs > 24h presentation.',
      algorithmGraph: {
        startingPoint: 'es_n1',
        nodes: [
          {
            id: 'es_n1',
            label: 'Strict NPO + IV Crystalloids + Broad-Spectrum IV Antibiotics + IV PPI + Urgent Surgery Consult',
            nodeType: 'start',
          },
          {
            id: 'es_n2',
            label: 'All conservative criteria met? (Small contained leak draining into lumen, minimal symptoms, NO sepsis/abscess)',
            nodeType: 'decision',
          },
          {
            id: 'es_n3',
            label: 'Non-Operative ICU Management (NPO, IV Abx, parenteral nutrition, close monitoring)',
            nodeType: 'treatment',
          },
          {
            id: 'es_n4',
            label: 'Early presentation (< 24 hours) with viable esophageal wall tissue?',
            nodeType: 'decision',
          },
          {
            id: 'es_n5',
            label: 'Primary surgical 2-layer repair + buttressed tissue flap (intercostal/pleural/fundic) + wide drainage',
            nodeType: 'treatment',
          },
          {
            id: 'es_n6',
            label: 'Debridement, wide drainage, esophageal diversion (cervical esophagostomy + feeding jejunostomy) or covered SEMS if contained iatrogenic',
            nodeType: 'escalation',
          },
        ],
        edges: [
          { fromNodeId: 'es_n1', toNodeId: 'es_n2', condition: 'After immediate stabilization & contrast confirmation' },
          { fromNodeId: 'es_n2', toNodeId: 'es_n3', condition: 'Yes — ALL criteria met' },
          { fromNodeId: 'es_n2', toNodeId: 'es_n4', condition: 'No — Uncontained, thoracic, or sepsis present' },
          { fromNodeId: 'es_n3', toNodeId: 'es_n4', condition: 'Escalate immediately if clinical deterioration or sepsis develops' },
          { fromNodeId: 'es_n4', toNodeId: 'es_n5', condition: 'Yes (< 24h, viable tissue; 10-20% mortality)' },
          { fromNodeId: 'es_n4', toNodeId: 'es_n6', condition: 'No (> 24h delay, severe necrosis/instability; 40-60%+ mortality)' },
        ],
      },
      keyFindings: [
        'Mortality rises from 10–20% (< 24h repair) to 40–60%+ if delayed > 24h.',
        'All conservative criteria must be met simultaneously; any sepsis mandates surgical/interventional escalation.',
      ],
    },
  ],
};
