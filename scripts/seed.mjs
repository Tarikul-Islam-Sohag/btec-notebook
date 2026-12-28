import fs from 'node:fs';
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const cfg = JSON.parse(fs.readFileSync(new URL('../firebase-applet-config.json', import.meta.url), 'utf8'));

// Support CLOUDSDK_AUTH_ACCESS_TOKEN_FILE or standard ADC seamlessly
if (
  !process.env.GOOGLE_APPLICATION_CREDENTIALS &&
  process.env.CLOUDSDK_AUTH_ACCESS_TOKEN_FILE &&
  fs.existsSync(process.env.CLOUDSDK_AUTH_ACCESS_TOKEN_FILE)
) {
  console.log('Using token-based REST seed mode via gcloud access token.');
}

const DEPARTMENTS = [
  {
    id: 'AE',
    code: 'AE',
    name: 'Apparel Engineering',
    description: 'Apparel production, pattern making, merchandising, IE, and compliance.',
    icon: 'checkroom',
    order: 1,
  },
  {
    id: 'WPE',
    code: 'WPE',
    name: 'Wet Processing Engineering',
    description: 'Preparatory processing, dyeing, printing, finishing, and color physics.',
    icon: 'science',
    order: 2,
  },
  {
    id: 'YE',
    code: 'YE',
    name: 'Yarn Engineering',
    description: 'Natural & man-made fibres, spinning technology, and yarn quality control.',
    icon: 'spool',
    order: 3,
  },
  {
    id: 'FE',
    code: 'FE',
    name: 'Fabric Engineering',
    description: 'Weaving, knitting, fabric structure & design, nonwoven, and technical textiles.',
    icon: 'grid_on',
    order: 4,
  },
];

// Complete BTEC Subject Seed List verbatim from requirements
const RAW_SUBJECTS = {
  AE: {
    '1-1': [
      ['MS 101', 'Mathematics-I'],
      ['PHY 101', 'Physics-I'],
      ['PHY 102', 'Physics-I (Practical)'],
      ['CHEM 101', 'Chemistry-I'],
      ['CHEM 102', 'Chemistry-I (Practical)'],
      ['WPE 101', 'Polymer Science & Engineering'],
      ['IPE 102', 'Machine Shop Practice (Practical)'],
      ['MDM 101', 'Computer Programming'],
      ['MDM 102', 'Computer Programming (Practical)'],
    ],
    '1-2': [
      ['MS 103', 'Mathematics-II'],
      ['PHY 103', 'Physics-II'],
      ['PHY 104', 'Physics-II (Practical)'],
      ['CHEM 103', 'Chemistry-II'],
      ['CHEM 104', 'Chemistry-II (Practical)'],
      ['HSS 101', 'Business and Communicative English'],
      ['HSS 102', 'Business and Communicative English (Practical)'],
      ['YE 101', 'Natural Textile Fibres'],
      ['AE 101', 'Introduction to Apparel Engineering'],
      ['IPE 104', 'Engineering Drawing (Practical)'],
    ],
    '2-1': [
      ['AE 201', 'Apparel Production-I'],
      ['AE 202', 'Apparel Production-I (Practical)'],
      ['AE 204', 'Pattern Making-I (Practical)'],
      ['YE 209', 'Textile Physics'],
      ['TEM 201', 'Fundamentals of Marketing'],
      ['MDM 201', 'Fundamentals of Electrical and Electronics Engineering'],
      ['MDM 202', 'Fundamentals of Electrical and Electronics Engineering (Practical)'],
      ['WPE 205', 'Wet Processing-I'],
      ['WPE 206', 'Wet Processing-I (Practical)'],
    ],
    '2-2': [
      ['MS 201', 'Statistics'],
      ['YE 213', 'Yarn Manufacturing-I'],
      ['YE 214', 'Yarn Manufacturing-I (Practical)'],
      ['FE 201', 'Fabric Manufacturing-I'],
      ['FE 202', 'Fabric Manufacturing-I (Practical)'],
      ['YE 203', 'Man-made Textile Fibres'],
      ['YE 211', 'Textile Testing and Quality Control'],
      ['YE 212', 'Textile Testing and Quality Control (Practical)'],
      ['IPE 203', 'Fundamentals of Mechanical Engineering'],
      ['IPE 204', 'Fundamentals of Mechanical Engineering (Practical)'],
    ],
    '3-1': [
      ['AE 301', 'Apparel Production-II'],
      ['AE 302', 'Apparel Production-II (Practical)'],
      ['AE 304', 'Pattern Making-II (Practical)'],
      ['FE 305', 'Fabric Structure & Design'],
      ['FE 306', 'Fabric Structure & Design (Practical)'],
      ['TEM 309', 'Quality Management'],
      ['TEM 303', 'Accounting and Cost Management'],
      ['IPE 301', 'Automation & Control Engineering'],
    ],
    '3-2': [
      ['AE 305', 'Apparel Washing, Dyeing & Printing'],
      ['AE 306', 'Apparel Washing, Dyeing & Printing (Practical)'],
      ['AE 308', 'Pattern Making-III (Practical)'],
      ['YE 307', 'Yarn Manufacturing-II'],
      ['YE 308', 'Yarn Manufacturing-II (Practical)'],
      ['FE 303', 'Fabric Manufacturing-II'],
      ['FE 304', 'Fabric Manufacturing-II (Practical)'],
      ['WPE 311', 'Wet Processing-II'],
      ['WPE 312', 'Wet Processing-II (Practical)'],
      ['TEM 313', 'Industrial Management'],
      ['HSS 301', 'Economics'],
    ],
    '4-1': [
      ['AE 401', 'Apparel Merchandising'],
      ['AE 403', 'Commercial Issues in Apparel Business'],
      ['AE 404', 'Pattern Making-IV (Practical)'],
      ['AE 405', 'Apparel Production, Planning & Control'],
      ['AE 407', 'Application of Computer in Apparel Manufacturing'],
      ['AE 408', 'Application of Computer in Apparel Manufacturing (Practical)'],
      ['AE 409', 'Clothing Comfort'],
      ['WPE 407', 'Environmental Studies'],
    ],
    '4-2': [
      ['AE 411', 'Special Apparel Production'],
      ['AE 413', 'Industrial Engineering in Apparel Production'],
      ['AE 415', 'Compliance in Apparel Industry'],
      ['HSS 401', 'Sociology'],
      ['AE 416', 'AE Industrial Attachment (2 months)'],
      ['AE 418', 'AE Project Work'],
      ['AE 420', 'AE Comprehensive Viva'],
    ],
  },
  WPE: {
    '1-1': [
      ['MS 101', 'Mathematics-I'],
      ['PHY 101', 'Physics-I'],
      ['PHY 102', 'Physics-I (Practical)'],
      ['CHEM 101', 'Chemistry-I'],
      ['CHEM 102', 'Chemistry-I (Practical)'],
      ['WPE 101', 'Polymer Science & Engineering'],
      ['IPE 102', 'Machine Shop Practice (Practical)'],
      ['MDM 101', 'Computer Programming'],
      ['MDM 102', 'Computer Programming (Practical)'],
    ],
    '1-2': [
      ['MS 103', 'Mathematics-II'],
      ['PHY 103', 'Physics-II'],
      ['PHY 104', 'Physics-II (Practical)'],
      ['CHEM 103', 'Chemistry-II'],
      ['CHEM 104', 'Chemistry-II (Practical)'],
      ['HSS 101', 'Business and Communicative English'],
      ['HSS 102', 'Business and Communicative English (Practical)'],
      ['YE 101', 'Natural Textile Fibres'],
      ['IPE 104', 'Engineering Drawing (Practical)'],
    ],
    '2-1': [
      ['WPE 201', 'Wet Preparatory Process'],
      ['WPE 202', 'Wet Preparatory Process (Practical)'],
      ['WPE 203', 'Chemistry of Textile Chemicals & Auxiliaries'],
      ['AE 205', 'Apparel Manufacturing-I'],
      ['AE 206', 'Apparel Manufacturing-I (Practical)'],
      ['YE 209', 'Textile Physics'],
      ['TEM 201', 'Fundamentals of Marketing'],
      ['MDM 201', 'Fundamentals of Electrical and Electronics Engineering'],
      ['MDM 202', 'Fundamentals of Electrical and Electronics Engineering (Practical)'],
    ],
    '2-2': [
      ['YE 213', 'Yarn Manufacturing-I'],
      ['YE 214', 'Yarn Manufacturing-I (Practical)'],
      ['FE 201', 'Fabric Manufacturing-I'],
      ['FE 202', 'Fabric Manufacturing-I (Practical)'],
      ['YE 211', 'Textile Testing and Quality Control'],
      ['YE 212', 'Textile Testing and Quality Control (Practical)'],
      ['YE 203', 'Man-made Textile Fibres'],
      ['IPE 203', 'Fundamentals of Mechanical Engineering'],
      ['IPE 204', 'Fundamentals of Mechanical Engineering (Practical)'],
      ['MS 201', 'Statistics'],
    ],
    '3-1': [
      ['WPE 301', 'Textile Coloration-I'],
      ['WPE 302', 'Textile Coloration-I (Practical)'],
      ['WPE 303', 'Application of Computer in Wet Processing'],
      ['WPE 304', 'Application of Computer in Wet Processing (Practical)'],
      ['WPE 305', 'Chemistry of Dyes & Pigments'],
      ['WPE 307', 'Theory of Color Physics'],
      ['FE 305', 'Fabric Structure & Design'],
      ['FE 306', 'Fabric Structure & Design (Practical)'],
      ['TEM 303', 'Accounting and Cost Management'],
      ['IPE 301', 'Automation & Control Engineering'],
    ],
    '3-2': [
      ['WPE 309', 'Wet Processing Machinery'],
      ['WPE 310', 'Wet Processing Machinery (Practical)'],
      ['YE 307', 'Yarn Manufacturing-II'],
      ['YE 308', 'Yarn Manufacturing-II (Practical)'],
      ['FE 303', 'Fabric Manufacturing-II'],
      ['FE 304', 'Fabric Manufacturing-II (Practical)'],
      ['AE 309', 'Apparel Manufacturing-II'],
      ['AE 310', 'Apparel Manufacturing-II (Practical)'],
      ['HSS 301', 'Economics'],
      ['TEM 313', 'Industrial Management'],
    ],
    '4-1': [
      ['WPE 401', 'Textile Coloration-II'],
      ['WPE 402', 'Textile Coloration-II (Practical)'],
      ['WPE 403', 'Textile Finishing'],
      ['WPE 404', 'Textile Finishing (Practical)'],
      ['WPE 405', 'Technical & Functional Textiles'],
      ['WPE 407', 'Environmental Studies'],
      ['TEM 409', 'Textile & Apparel Merchandizing'],
      ['TEM 413', 'Production Planning & Control'],
    ],
    '4-2': [
      ['WPE 409', 'Special Wet Processing'],
      ['WPE 411', 'Testing and Quality Control of Finished Textiles'],
      ['WPE 412', 'Testing and Quality Control of Finished Textiles (Practical)'],
      ['HSS 401', 'Sociology'],
      ['WPE 414', 'WPE Industrial Attachment (2 months)'],
      ['WPE 416', 'WPE Project Work'],
      ['WPE 418', 'WPE Comprehensive Viva'],
    ],
  },
  FE: {
    '1-1': [
      ['MS 101', 'Mathematics-I'],
      ['PHY 101', 'Physics-I'],
      ['PHY 102', 'Physics-I (Practical)'],
      ['CHEM 101', 'Chemistry-I'],
      ['CHEM 102', 'Chemistry-I (Practical)'],
      ['HSS 101', 'Business and Communicative English'],
      ['HSS 102', 'Business and Communicative English (Practical)'],
      ['YE 101', 'Natural Textile Fibres'],
      ['IPE 104', 'Engineering Drawing (Practical)'],
    ],
    '1-2': [
      ['MS 103', 'Mathematics-II'],
      ['PHY 103', 'Physics-II'],
      ['PHY 104', 'Physics-II (Practical)'],
      ['CHEM 103', 'Chemistry-II'],
      ['CHEM 104', 'Chemistry-II (Practical)'],
      ['WPE 101', 'Polymer Science & Engineering'],
      ['IPE 101', 'Engineering Materials'],
      ['IPE 102', 'Machine Shop Practice (Practical)'],
      ['MDM 101', 'Computer Programming'],
      ['MDM 102', 'Computer Programming (Practical)'],
    ],
    '2-1': [
      ['MS 201', 'Statistics'],
      ['YE 201', 'Fibre and Yarn Testing'],
      ['YE 202', 'Fibre and Yarn Testing (Practical)'],
      ['YE 203', 'Man-made Textile Fibres'],
      ['YE 213', 'Yarn Manufacturing-I'],
      ['YE 214', 'Yarn Manufacturing-I (Practical)'],
      ['FE 203', 'Weaving Preparatory Process'],
      ['FE 204', 'Weaving Preparatory Process (Practical)'],
      ['IPE 203', 'Fundamentals of Mechanical Engineering'],
      ['IPE 204', 'Fundamentals of Mechanical Engineering (Practical)'],
    ],
    '2-2': [
      ['YE 209', 'Textile Physics'],
      ['FE 205', 'Weaving-I'],
      ['FE 206', 'Weaving-I (Practical)'],
      ['WPE 205', 'Wet Processing-I'],
      ['WPE 206', 'Wet Processing-I (Practical)'],
      ['AE 205', 'Apparel Manufacturing-I'],
      ['AE 206', 'Apparel Manufacturing-I (Practical)'],
      ['TEM 201', 'Fundamentals of Marketing'],
      ['MDM 201', 'Fundamentals of Electrical and Electronics Engineering'],
      ['MDM 202', 'Fundamentals of Electrical and Electronics Engineering (Practical)'],
    ],
    '3-1': [
      ['HSS 301', 'Economics'],
      ['YE 307', 'Yarn Manufacturing-II'],
      ['YE 308', 'Yarn Manufacturing-II (Practical)'],
      ['FE 307', 'Knitting-I'],
      ['FE 308', 'Knitting-I (Practical)'],
      ['WPE 311', 'Wet Processing-II'],
      ['WPE 312', 'Wet Processing-II (Practical)'],
      ['AE 309', 'Apparel Manufacturing-II'],
      ['AE 310', 'Apparel Manufacturing-II (Practical)'],
      ['TEM 313', 'Industrial Management'],
    ],
    '3-2': [
      ['FE 301', 'Application of Computer in Fabric Manufacturing'],
      ['FE 302', 'Application of Computer in Fabric Manufacturing (Practical)'],
      ['FE 305', 'Fabric Structure & Design'],
      ['FE 306', 'Fabric Structure & Design (Practical)'],
      ['FE 309', 'Weaving-II'],
      ['FE 310', 'Weaving-II (Practical)'],
      ['TEM 303', 'Accounting and Cost Management'],
      ['IPE 301', 'Automation & Control Engineering'],
    ],
    '4-1': [
      ['HSS 401', 'Sociology'],
      ['FE 401', 'Fabric Testing & Quality Control'],
      ['FE 402', 'Fabric Testing & Quality Control (Practical)'],
      ['FE 404', 'Knit Fabric Analysis (Practical)'],
      ['FE 405', 'Knitting-II'],
      ['FE 406', 'Knitting-II (Practical)'],
      ['FE 409', 'Special Fabric Production'],
      ['FE 410', 'Special Fabric Production (Practical)'],
      ['TEM 409', 'Textile & Apparel Merchandizing'],
    ],
    '4-2': [
      ['FE 407', 'Nonwoven'],
      ['FE 408', 'Nonwoven (Practical)'],
      ['FE 411', 'Technical Textile'],
      ['WPE 407', 'Environmental Studies'],
      ['TEM 413', 'Production Planning & Control'],
      ['FE 412', 'FE Industrial Attachment (2 months)'],
      ['FE 414', 'FE Project Work'],
      ['FE 416', 'FE Comprehensive Viva'],
    ],
  },
  YE: {
    '1-1': [
      ['MS 101', 'Mathematics-I'],
      ['PHY 101', 'Physics-I'],
      ['PHY 102', 'Physics-I (Practical)'],
      ['CHEM 101', 'Chemistry-I'],
      ['CHEM 102', 'Chemistry-I (Practical)'],
      ['HSS 101', 'Business and Communicative English'],
      ['HSS 102', 'Business and Communicative English (Practical)'],
      ['YE 101', 'Natural Textile Fibres'],
      ['IPE 104', 'Engineering Drawing (Practical)'],
    ],
    '1-2': [
      ['MS 103', 'Mathematics-II'],
      ['PHY 103', 'Physics-II'],
      ['PHY 104', 'Physics-II (Practical)'],
      ['CHEM 103', 'Chemistry-II'],
      ['CHEM 104', 'Chemistry-II (Practical)'],
      ['WPE 101', 'Polymer Science & Engineering'],
      ['IPE 101', 'Engineering Materials'],
      ['IPE 102', 'Machine Shop Practice (Practical)'],
      ['MDM 101', 'Computer Programming'],
      ['MDM 102', 'Computer Programming (Practical)'],
    ],
    '2-1': [
      ['YE 201', 'Fibre and Yarn Testing'],
      ['YE 202', 'Fibre and Yarn Testing (Practical)'],
      ['YE 203', 'Man-made Textile Fibres'],
      ['YE 205', 'Short Staple Spinning-I'],
      ['YE 206', 'Short Staple Spinning-I (Practical)'],
      ['FE 201', 'Fabric Manufacturing-I'],
      ['FE 202', 'Fabric Manufacturing-I (Practical)'],
      ['IPE 203', 'Fundamentals of Mechanical Engineering'],
      ['IPE 204', 'Fundamentals of Mechanical Engineering (Practical)'],
      ['MS 201', 'Statistics'],
    ],
    '2-2': [
      ['YE 207', 'Short Staple Spinning-II'],
      ['YE 208', 'Short Staple Spinning-II (Practical)'],
      ['YE 209', 'Textile Physics'],
      ['WPE 205', 'Wet Processing-I'],
      ['WPE 206', 'Wet Processing-I (Practical)'],
      ['AE 205', 'Apparel Manufacturing-I'],
      ['AE 206', 'Apparel Manufacturing-I (Practical)'],
      ['TEM 201', 'Fundamentals of Marketing'],
      ['MDM 201', 'Fundamentals of Electrical and Electronics Engineering'],
      ['MDM 202', 'Fundamentals of Electrical and Electronics Engineering (Practical)'],
    ],
    '3-1': [
      ['HSS 301', 'Economics'],
      ['YE 303', 'Long Staple Spinning'],
      ['YE 304', 'Long Staple Spinning (Practical)'],
      ['FE 303', 'Fabric Manufacturing-II'],
      ['FE 304', 'Fabric Manufacturing-II (Practical)'],
      ['AE 309', 'Apparel Manufacturing-II'],
      ['AE 310', 'Apparel Manufacturing-II (Practical)'],
      ['WPE 311', 'Wet Processing-II'],
      ['WPE 312', 'Wet Processing-II (Practical)'],
      ['TEM 313', 'Industrial Management'],
    ],
    '3-2': [
      ['YE 301', 'Application of Computer in Yarn Manufacturing'],
      ['YE 302', 'Application of Computer in Yarn Manufacturing (Practical)'],
      ['YE 305', 'Process Control in Spinning'],
      ['YE 306', 'Process Control in Spinning (Practical)'],
      ['FE 305', 'Fabric Structure & Design'],
      ['FE 306', 'Fabric Structure & Design (Practical)'],
      ['MDM 301', 'Utility Machinery'],
      ['TEM 303', 'Accounting and Cost Management'],
      ['IPE 301', 'Automation & Control Engineering'],
    ],
    '4-1': [
      ['HSS 301', 'Economics'],
      ['YE 401', 'Modern Yarn Manufacturing'],
      ['YE 402', 'Modern Yarn Manufacturing (Practical)'],
      ['YE 403', 'Special Yarn Manufacturing'],
      ['FE 401', 'Fabric Testing & Quality Control'],
      ['FE 402', 'Fabric Testing & Quality Control (Practical)'],
      ['TEM 409', 'Textile & Apparel Merchandizing'],
      ['HSS 401', 'Sociology'],
    ],
    '4-2': [
      ['FE 411', 'Technical Textile'],
      ['WPE 407', 'Environmental Studies'],
      ['TEM 413', 'Production Planning & Control'],
      ['TEM 403', 'Entrepreneurship & Project Development'],
      ['YE 404', 'YE Industrial Attachment (2 months)'],
      ['YE 406', 'YE Project Work'],
      ['YE 408', 'YE Comprehensive Viva'],
    ],
  },
};

const SAMPLE_RESOURCES = [
  {
    id: 'res_wpe101_notes_1',
    title: 'Polymer Science & Engineering Complete Notes',
    description: 'Polymerization mechanisms, degree of polymerization & thermal transitions.',
    platform: 'Drive',
    url: 'https://drive.google.com/drive/folders/btec-wpe101-notes',
    category: 'Class Notes',
    department: 'WPE',
    level: 1,
    term: 1,
    subjectCode: 'WPE 101',
    status: 'approved',
    submittedBy: 'BTEC Academic Cell',
    ownerId: 'system-seed',
    uploadDate: '2026-12-27T08:00:00.000Z',
  },
  {
    id: 'res_ae201_sheet_1',
    title: 'Apparel Production-I Lecture Sheet',
    description: 'Sewing room machinery, needle geometry & ISO stitch classifications.',
    platform: 'Telegram',
    url: 'https://t.me/btecnotebook/101',
    category: 'Lecture Sheets',
    department: 'AE',
    level: 2,
    term: 1,
    subjectCode: 'AE 201',
    status: 'approved',
    submittedBy: 'BTEC Academic Cell',
    ownerId: 'system-seed',
    uploadDate: '2026-12-26T10:30:00.000Z',
  },
  {
    id: 'res_fe205_pq_1',
    title: 'Weaving-I Previous Questions (2019–2025)',
    description: 'Compiled BUTEX semester final question bank for Fabric Engineering.',
    platform: 'Drive',
    url: 'https://drive.google.com/drive/folders/btec-fe205-questions',
    category: 'Previous Questions',
    department: 'FE',
    level: 2,
    term: 2,
    subjectCode: 'FE 205',
    status: 'approved',
    submittedBy: 'BTEC Academic Cell',
    ownerId: 'system-seed',
    uploadDate: '2026-12-25T14:15:00.000Z',
  },
  {
    id: 'res_ye205_notes_1',
    title: 'Short Staple Spinning-I Blowroom & Carding',
    description: 'Opening, cleaning, blending, and carding machine calculations.',
    platform: 'Drive',
    url: 'https://drive.google.com/drive/folders/btec-ye205-notes',
    category: 'Class Notes',
    department: 'YE',
    level: 2,
    term: 1,
    subjectCode: 'YE 205',
    status: 'approved',
    submittedBy: 'BTEC Academic Cell',
    ownerId: 'system-seed',
    uploadDate: '2026-12-24T09:00:00.000Z',
  },
  {
    id: 'res_ms101_sug_1',
    title: 'Mathematics-I Final Term Suggestions',
    description: 'High-yield calculus, matrices, and differential equation problems.',
    platform: 'Telegram',
    url: 'https://t.me/btecnotebook/102',
    category: 'Suggestions',
    department: 'AE',
    level: 1,
    term: 1,
    subjectCode: 'MS 101',
    status: 'approved',
    submittedBy: 'BTEC Academic Cell',
    ownerId: 'system-seed',
    uploadDate: '2026-12-23T11:20:00.000Z',
  },
  {
    id: 'res_wpe301_mat_1',
    title: 'Textile Coloration-I Dyeing Recipes & Charts',
    description: 'Reactive, vat, and disperse dye recipe calculation tables.',
    platform: 'Drive',
    url: 'https://drive.google.com/drive/folders/btec-wpe301-materials',
    category: 'Important Materials',
    department: 'WPE',
    level: 3,
    term: 1,
    subjectCode: 'WPE 301',
    status: 'approved',
    submittedBy: 'BTEC Academic Cell',
    ownerId: 'system-seed',
    uploadDate: '2026-12-22T15:00:00.000Z',
  },
];

const SAMPLE_LAB_REPORTS = [
  {
    id: 'lab_phy102_ae',
    title: 'PHY 102 Complete Practical Lab Reports',
    description: 'Experiments 1–8 including Vernier Caliper, Spherometer, and Optical Bench.',
    platform: 'Drive',
    url: 'https://drive.google.com/drive/folders/btec-phy102-labs',
    department: 'AE',
    level: 1,
    term: 1,
    subjectCode: 'PHY 102',
    uploadDate: '2026-12-26T09:00:00.000Z',
    status: 'approved',
  },
  {
    id: 'lab_wpe202',
    title: 'Wet Preparatory Process Lab Manual',
    description: 'Desizing, scouring, bleaching, and mercerization titration procedures.',
    platform: 'Drive',
    url: 'https://drive.google.com/drive/folders/btec-wpe202-labs',
    department: 'WPE',
    level: 2,
    term: 1,
    subjectCode: 'WPE 202',
    uploadDate: '2026-12-24T12:00:00.000Z',
    status: 'approved',
  },
  {
    id: 'lab_ye202_fe',
    title: 'Fibre & Yarn Testing Practical Sheets',
    description: 'Count determination, twist testing, and single yarn strength analysis.',
    platform: 'Telegram',
    url: 'https://t.me/btecnotebook/201',
    department: 'FE',
    level: 2,
    term: 1,
    subjectCode: 'YE 202',
    uploadDate: '2026-12-22T10:00:00.000Z',
    status: 'approved',
  },
  {
    id: 'lab_ye206',
    title: 'Short Staple Spinning-I Lab Report Pack',
    description: 'Drafting calculations and roving frame production report template.',
    platform: 'Drive',
    url: 'https://drive.google.com/drive/folders/btec-ye206-labs',
    department: 'YE',
    level: 2,
    term: 1,
    subjectCode: 'YE 206',
    uploadDate: '2026-12-20T16:30:00.000Z',
    status: 'approved',
  },
];

const SAMPLE_SYLLABUS = [
  {
    id: 'syl_ae_1_1',
    department: 'AE',
    level: 1,
    term: 1,
    subjectCode: 'AE L1-T1',
    subjectName: 'Apparel Engineering — All Level 1 Term I Courses',
    title: 'Official BUTEX AE Level-1 Term-1 Syllabus',
    platform: 'Drive',
    url: 'https://drive.google.com/drive/folders/btec-syllabus-ae-1-1',
    updatedDate: '2026-12-15T00:00:00.000Z',
  },
  {
    id: 'syl_wpe_1_1',
    department: 'WPE',
    level: 1,
    term: 1,
    subjectCode: 'WPE L1-T1',
    subjectName: 'Wet Processing Engineering — All Level 1 Term I Courses',
    title: 'Official BUTEX WPE Level-1 Term-1 Syllabus',
    platform: 'Drive',
    url: 'https://drive.google.com/drive/folders/btec-syllabus-wpe-1-1',
    updatedDate: '2026-12-15T00:00:00.000Z',
  },
  {
    id: 'syl_fe_1_1',
    department: 'FE',
    level: 1,
    term: 1,
    subjectCode: 'FE L1-T1',
    subjectName: 'Fabric Engineering — All Level 1 Term I Courses',
    title: 'Official BUTEX FE Level-1 Term-1 Syllabus',
    platform: 'Drive',
    url: 'https://drive.google.com/drive/folders/btec-syllabus-fe-1-1',
    updatedDate: '2026-12-15T00:00:00.000Z',
  },
  {
    id: 'syl_ye_1_1',
    department: 'YE',
    level: 1,
    term: 1,
    subjectCode: 'YE L1-T1',
    subjectName: 'Yarn Engineering — All Level 1 Term I Courses',
    title: 'Official BUTEX YE Level-1 Term-1 Syllabus',
    platform: 'Drive',
    url: 'https://drive.google.com/drive/folders/btec-syllabus-ye-1-1',
    updatedDate: '2026-12-15T00:00:00.000Z',
  },
  {
    id: 'syl_ae_2_1',
    department: 'AE',
    level: 2,
    term: 1,
    subjectCode: 'AE L2-T1',
    subjectName: 'Apparel Engineering — All Level 2 Term I Courses',
    title: 'Official BUTEX AE Level-2 Term-1 Syllabus',
    platform: 'Drive',
    url: 'https://drive.google.com/drive/folders/btec-syllabus-ae-2-1',
    updatedDate: '2026-12-15T00:00:00.000Z',
  },
  {
    id: 'syl_wpe_3_1',
    department: 'WPE',
    level: 3,
    term: 1,
    subjectCode: 'WPE L3-T1',
    subjectName: 'Wet Processing Engineering — All Level 3 Term I Courses',
    title: 'Official BUTEX WPE Level-3 Term-1 Syllabus',
    platform: 'Drive',
    url: 'https://drive.google.com/drive/folders/btec-syllabus-wpe-3-1',
    updatedDate: '2026-12-15T00:00:00.000Z',
  },
];

// Read-only sample blood donor directory (update/manage directly from Firestore console)
const SAMPLE_DONORS = [
  { id: 'donor_01', name: 'Tanvir Ahmed', bloodGroup: 'O+', contactNumber: '+8801700000101', location: 'Barishal Sadar', department: 'AE', batch: 14, available: true },
  { id: 'donor_02', name: 'Sadia Islam', bloodGroup: 'A+', contactNumber: '+8801700000102', location: 'Rupatali, Barishal', department: 'WPE', batch: 15, available: true },
  { id: 'donor_03', name: 'Rakibul Hasan', bloodGroup: 'B+', contactNumber: '+8801700000103', location: 'Nathullabad, Barishal', department: 'YE', batch: 13, available: true },
  { id: 'donor_04', name: 'Nusrat Jahan', bloodGroup: 'AB+', contactNumber: '+8801700000104', location: 'BTEC Campus Hall', department: 'FE', batch: 16, available: true },
  { id: 'donor_05', name: 'Mehedi Karim', bloodGroup: 'O-', contactNumber: '+8801700000105', location: 'Barishal Sadar', department: 'WPE', batch: 12, available: false },
  { id: 'donor_06', name: 'Farhana Akter', bloodGroup: 'B-', contactNumber: '+8801700000106', location: 'BTEC Campus Hall', department: 'AE', batch: 17, available: true },
  { id: 'donor_07', name: 'Arif Hossain', bloodGroup: 'A-', contactNumber: '+8801700000107', location: 'Rupatali, Barishal', department: 'YE', batch: 15, available: true },
  { id: 'donor_08', name: 'Sajid Mahmud', bloodGroup: 'AB-', contactNumber: '+8801700000108', location: 'Nathullabad, Barishal', department: 'FE', batch: 14, available: true },
];

function buildSubjects() {
  const list = [];
  for (const [dept, levelTerms] of Object.entries(RAW_SUBJECTS)) {
    for (const [lt, rows] of Object.entries(levelTerms)) {
      const [levelStr, termStr] = lt.split('-');
      const level = Number(levelStr);
      const term = Number(termStr);
      for (const [code, name] of rows) {
        const safeCode = code.replace(/\s+/g, '_').replace(/[^A-Za-z0-9_-]/g, '');
        list.push({
          id: `${dept}_L${level}_T${term}_${safeCode}`,
          code,
          name,
          department: dept,
          level,
          term,
          isPractical: /\(Practical\)|Industrial Attachment|Project Work|Comprehensive Viva/i.test(name),
        });
      }
    }
  }
  return list;
}

function toFirestoreValue(val) {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  return { stringValue: String(val) };
}

function toFirestoreFields(obj) {
  const fields = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k === 'id') continue;
    fields[k] = toFirestoreValue(v);
  }
  return fields;
}

async function seedViaRest(accessToken, docs) {
  const base = `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents`;
  const chunkSize = 200;
  for (let i = 0; i < docs.length; i += chunkSize) {
    const chunk = docs.slice(i, i + chunkSize);
    const writes = chunk.map(({ collection, id, data }) => ({
      update: {
        name: `projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents/${collection}/${id}`,
        fields: toFirestoreFields(data),
      },
    }));
    const res = await fetch(`${base}:commit`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'X-Goog-User-Project': cfg.projectId,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ writes }),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Firestore commit failed (${res.status}): ${text}`);
    }
    console.log(`Committed ${Math.min(i + chunkSize, docs.length)}/${docs.length} documents`);
  }
}

async function main() {
  const subjects = buildSubjects();
  const docs = [
    ...DEPARTMENTS.map((d) => ({ collection: 'departments', id: d.id, data: d })),
    ...subjects.map((s) => ({ collection: 'subjects', id: s.id, data: s })),
    ...SAMPLE_RESOURCES.map((r) => ({ collection: 'resources', id: r.id, data: r })),
    ...SAMPLE_LAB_REPORTS.map((l) => ({ collection: 'labReports', id: l.id, data: l })),
    ...SAMPLE_SYLLABUS.map((s) => ({ collection: 'syllabus', id: s.id, data: s })),
    ...SAMPLE_DONORS.map((d) => ({ collection: 'bloodDonors', id: d.id, data: d })),
  ];

  console.log(
    `Preparing seed: ${DEPARTMENTS.length} departments, ${subjects.length} subjects, ${SAMPLE_RESOURCES.length} resources, ${SAMPLE_LAB_REPORTS.length} labReports, ${SAMPLE_SYLLABUS.length} syllabus, ${SAMPLE_DONORS.length} bloodDonors`
  );

  // Prefer token file (remote env) via Firestore REST commit API; fallback to Admin SDK ADC
  const tokenFile = process.env.CLOUDSDK_AUTH_ACCESS_TOKEN_FILE;
  if (tokenFile && fs.existsSync(tokenFile)) {
    const token = fs.readFileSync(tokenFile, 'utf8').trim();
    await seedViaRest(token, docs);
    console.log('Seed completed via REST commit.');
    return;
  }

  if (process.env.CLOUDSDK_AUTH_ACCESS_TOKEN) {
    await seedViaRest(process.env.CLOUDSDK_AUTH_ACCESS_TOKEN.trim(), docs);
    console.log('Seed completed via REST commit.');
    return;
  }

  const app = initializeApp({
    credential: applicationDefault(),
    projectId: cfg.projectId,
  });
  const db = getFirestore(app, cfg.firestoreDatabaseId);
  for (let i = 0; i < docs.length; i += 400) {
    const batch = db.batch();
    for (const item of docs.slice(i, i + 400)) {
      const { id, ...rest } = item.data;
      batch.set(db.collection(item.collection).doc(item.id), rest);
    }
    await batch.commit();
    console.log(`Committed ${Math.min(i + 400, docs.length)}/${docs.length} documents`);
  }
  console.log('Seed completed via Firebase Admin SDK.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
