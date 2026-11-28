export type MedicalSystemId =
  | 'cardiovascular'
  | 'endocrine'
  | 'pulmonary'
  | 'hematology'
  | 'gastrointestinal'
  | 'infectious_diseases'
  | 'neurology'
  | 'renal'
  | 'rheumatology'
  | 'dermatology'
  | 'ophthalmology'
  | 'ent'
  | 'gynecology_obstetrics'
  | 'pediatrics'
  | 'psychiatry'
  | 'emergency_critical_care'
  | 'general_medicine'
  | 'general_surgery'
  | 'orthopedics'
  | 'urology'
  | 'oncology'
  | 'clinical_pharmacology'
  | 'anesthesiology';

export interface MedicalSystemDefinition {
  id: MedicalSystemId;
  number: number;
  name: string;
  group: 'Organ Systems' | 'Clinical Specialties' | 'Surgical & Acute Care' | 'Cross-Disciplinary';
  description: string;
}

export const MEDICAL_SYSTEMS: MedicalSystemDefinition[] = [
  {
    id: 'cardiovascular',
    number: 1,
    name: 'Cardiovascular',
    group: 'Organ Systems',
    description:
      'Coronary artery disease, heart failure, arrhythmias, valvular pathology, hypertension, and vascular medicine.',
  },
  {
    id: 'endocrine',
    number: 2,
    name: 'Endocrine',
    group: 'Organ Systems',
    description:
      'Diabetes mellitus, thyroid and parathyroid disorders, adrenal pathology, pituitary axis, and metabolic bone disease.',
  },
  {
    id: 'pulmonary',
    number: 3,
    name: 'Pulmonary',
    group: 'Organ Systems',
    description:
      'Obstructive and restrictive lung disease, respiratory failure, pleural disorders, pulmonary vascular disease, and sleep medicine.',
  },
  {
    id: 'hematology',
    number: 4,
    name: 'Hematology',
    group: 'Organ Systems',
    description:
      'Anemias, hemoglobinopathies, coagulation and platelet disorders, thrombophilia, and hematologic malignancies.',
  },
  {
    id: 'gastrointestinal',
    number: 5,
    name: 'Gastrointestinal (GIT)',
    group: 'Organ Systems',
    description:
      'Esophageal, gastric, intestinal, hepatobiliary, and pancreatic disorders including GI bleeding and inflammatory bowel disease.',
  },
  {
    id: 'infectious_diseases',
    number: 6,
    name: 'Infectious Diseases',
    group: 'Clinical Specialties',
    description:
      'Bacterial, viral, fungal, and parasitic infections, antimicrobial stewardship, sepsis, and immunocompromised host infections.',
  },
  {
    id: 'neurology',
    number: 7,
    name: 'Neurology',
    group: 'Organ Systems',
    description:
      'Cerebrovascular disease, epilepsy, movement disorders, demyelinating conditions, neuromuscular disease, and neuro-infections.',
  },
  {
    id: 'renal',
    number: 8,
    name: 'Renal',
    group: 'Organ Systems',
    description:
      'Acute kidney injury, chronic kidney disease, glomerulonephritis, electrolyte and acid-base disturbances, and tubulopathies.',
  },
  {
    id: 'rheumatology',
    number: 9,
    name: 'Rheumatology',
    group: 'Organ Systems',
    description:
      'Autoimmune connective tissue diseases, crystal arthropathies, spondyloarthropathies, and systemic vasculitides.',
  },
  {
    id: 'dermatology',
    number: 10,
    name: 'Dermatology',
    group: 'Clinical Specialties',
    description:
      'Inflammatory dermatoses, blistering disorders, cutaneous infections, drug eruptions, and pigmented or malignant skin lesions.',
  },
  {
    id: 'ophthalmology',
    number: 11,
    name: 'Ophthalmology',
    group: 'Clinical Specialties',
    description:
      'Acute red eye, glaucoma, retinal vascular disease, optic neuropathies, uveitis, and neuro-ophthalmic emergencies.',
  },
  {
    id: 'ent',
    number: 12,
    name: 'Ear, Nose & Throat (ENT)',
    group: 'Clinical Specialties',
    description:
      'Otologic infections and vertigo, sinonasal pathology, deep neck space infections, airway obstruction, and head-and-neck masses.',
  },
  {
    id: 'gynecology_obstetrics',
    number: 13,
    name: 'Gynecology & Obstetrics',
    group: 'Clinical Specialties',
    description:
      'Antepartum and intrapartum complications, obstetric emergencies, reproductive endocrinology, and gynecologic pathology.',
  },
  {
    id: 'pediatrics',
    number: 14,
    name: 'Pediatrics',
    group: 'Clinical Specialties',
    description:
      'Neonatology, developmental milestones, congenital anomalies, pediatric infectious emergencies, and inherited metabolic disorders.',
  },
  {
    id: 'psychiatry',
    number: 15,
    name: 'Psychiatry',
    group: 'Clinical Specialties',
    description:
      'Mood, psychotic, anxiety, and substance use disorders, neurocognitive syndromes, and psychopharmacology.',
  },
  {
    id: 'emergency_critical_care',
    number: 16,
    name: 'Emergency & Critical Care',
    group: 'Surgical & Acute Care',
    description:
      'Resuscitation, shock states, mechanical ventilation, acute trauma stabilization, and high-acuity bedside decision-making.',
  },
  {
    id: 'general_medicine',
    number: 17,
    name: 'General Medicine & Multisystem Disorders',
    group: 'Cross-Disciplinary',
    description:
      'Multisystem internal medicine, preventive care, geriatrics, nutrition, and overlapping systemic presentations.',
  },
  {
    id: 'general_surgery',
    number: 18,
    name: 'General Surgery',
    group: 'Surgical & Acute Care',
    description:
      'Acute abdomen, hepatobiliary and colorectal surgery, hernias, surgical nutrition, and post-operative complications.',
  },
  {
    id: 'orthopedics',
    number: 19,
    name: 'Orthopedics',
    group: 'Surgical & Acute Care',
    description:
      'Fractures, compartment syndrome, joint dislocations, spine emergencies, sports injuries, and pediatric orthopedics.',
  },
  {
    id: 'urology',
    number: 20,
    name: 'Urology',
    group: 'Surgical & Acute Care',
    description:
      'Nephrolithiasis, benign prostatic hyperplasia, urinary obstruction, testicular emergencies, and urologic malignancies.',
  },
  {
    id: 'oncology',
    number: 21,
    name: 'Oncology',
    group: 'Cross-Disciplinary',
    description:
      'Solid organ malignancies, staging principles, oncologic emergencies, paraneoplastic syndromes, and systemic cancer therapies.',
  },
  {
    id: 'clinical_pharmacology',
    number: 22,
    name: 'Clinical Pharmacology & Toxicology',
    group: 'Cross-Disciplinary',
    description:
      'Pharmacokinetics, autonomic and cardiovascular pharmacology, drug interactions, antidotes, and acute toxidromes.',
  },
  {
    id: 'anesthesiology',
    number: 23,
    name: 'Anesthesiology & Perioperative Medicine',
    group: 'Surgical & Acute Care',
    description:
      'Airway management, induction and volatile agents, regional anesthesia, malignant hyperthermia, and perioperative risk optimization.',
  },
];

const SYSTEM_MAP = new Map<MedicalSystemId, MedicalSystemDefinition>(
  MEDICAL_SYSTEMS.map((s) => [s.id, s]),
);

export function getMedicalSystemById(id?: string | null): MedicalSystemDefinition {
  if (id && SYSTEM_MAP.has(id as MedicalSystemId)) {
    return SYSTEM_MAP.get(id as MedicalSystemId)!;
  }
  return SYSTEM_MAP.get('general_medicine')!;
}
