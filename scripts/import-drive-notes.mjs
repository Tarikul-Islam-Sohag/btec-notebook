import fs from 'node:fs';
import crypto from 'node:crypto';

const cfg = JSON.parse(fs.readFileSync(new URL('../firebase-applet-config.json', import.meta.url), 'utf8'));
const driveFiles = JSON.parse(
  fs.readFileSync('/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/20281d1d-5a20-47ca-bec1-be0fe42f8032/scratch/drive_files.json', 'utf8')
);

const FOLDER_MAP = {
  'ACE':                         { dept: 'YE', level: 3, term: 2, code: 'IPE 301' },
  'ACM':                         { dept: 'YE', level: 3, term: 2, code: 'TEM 303' },
  'ACYM':                        { dept: 'YE', level: 3, term: 2, code: 'YE 301' },
  'AP - II':                     { dept: 'AE', level: 3, term: 1, code: 'AE 301' },
  'AWDP':                        { dept: 'AE', level: 3, term: 2, code: 'AE 305' },
  'Apparel Manufacturing -ll':   { dept: 'YE', level: 3, term: 1, code: 'AE 309' },
  'BCE':                         { dept: 'YE', level: 1, term: 1, code: 'HSS 101' },
  'CP':                          { dept: 'YE', level: 1, term: 2, code: 'MDM 101' },
  'Chemistry':                   { dept: 'YE', level: 1, term: 1, code: 'CHEM 101' },
  'Chemistry -ll':               { dept: 'YE', level: 1, term: 2, code: 'CHEM 103' },
  'Economics':                   { dept: 'YE', level: 3, term: 1, code: 'HSS 301' },
  'Engineering Materials':       { dept: 'YE', level: 1, term: 2, code: 'IPE 101' },
  'FM-II':                       { dept: 'YE', level: 3, term: 1, code: 'FE 303' },
  'FME':                         { dept: 'YE', level: 2, term: 1, code: 'IPE 203' },
  'FSD':                         { dept: 'YE', level: 3, term: 2, code: 'FE 305' },
  'Fabric Manufacturing -1':     { dept: 'YE', level: 2, term: 1, code: 'FE 201' },
  'Fiber And Yarn Testing':      { dept: 'YE', level: 2, term: 1, code: 'YE 201' },
  'Knitting-i':                  { dept: 'FE', level: 3, term: 1, code: 'FE 307' },
  'LSS':                         { dept: 'YE', level: 3, term: 1, code: 'YE 303' },
  'M shop':                      { dept: 'YE', level: 1, term: 2, code: 'IPE 102' },
  'Man Made Textile Fibre':      { dept: 'YE', level: 2, term: 1, code: 'YE 203' },
  'Mathematics':                 { dept: 'YE', level: 1, term: 1, code: 'MS 101' },
  'Mathematics -ll':             { dept: 'YE', level: 1, term: 2, code: 'MS 103' },
  'Mathematics 2':               { dept: 'YE', level: 1, term: 2, code: 'MS 103' },
  'PCS':                         { dept: 'YE', level: 3, term: 2, code: 'YE 305' },
  'Physics':                     { dept: 'YE', level: 1, term: 1, code: 'PHY 101' },
  'Physics -ll':                 { dept: 'YE', level: 1, term: 2, code: 'PHY 103' },
  'Physics2':                    { dept: 'YE', level: 1, term: 2, code: 'PHY 103' },
  'Polymer science':             { dept: 'YE', level: 1, term: 2, code: 'WPE 101' },
  'Quality Management':          { dept: 'AE', level: 3, term: 1, code: 'TEM 309' },
  'Short Staple Spinning':       { dept: 'YE', level: 2, term: 1, code: 'YE 205' },
  'Statistics':                  { dept: 'YE', level: 2, term: 1, code: 'MS 201' },
  'Utility Machinery':           { dept: 'YE', level: 3, term: 2, code: 'MDM 301' },
  'Weaving Preparatory Process': { dept: 'FE', level: 2, term: 1, code: 'FE 203' },
  'Wet process -ll':             { dept: 'YE', level: 3, term: 1, code: 'WPE 311' },
  'YM-ll':                       { dept: 'YE', level: 3, term: 1, code: 'YE 307' },
  'Yarn Manufacturing-1':        { dept: 'AE', level: 2, term: 2, code: 'YE 213' },
};

// Fix clearly misplaced files so every resource sits in its exact subject
function resolvePlacement(file) {
  const base = FOLDER_MAP[file.folder];
  const n = file.name.toLowerCase();

  if (n.includes('pointer')) return { dept: 'YE', level: 1, term: 2, code: 'MDM 101', collection: 'resources' };
  if (n.includes('tg tm part chemistry')) return { dept: 'YE', level: 1, term: 2, code: 'CHEM 103', collection: 'resources' };
  if (file.folder === 'FME' && (n.includes('blowroom') || n === 'lecture 1.pdf')) {
    return { dept: 'AE', level: 2, term: 2, code: 'YE 213', collection: 'resources' };
  }
  if (n.includes('knitting i full lecture')) return { dept: 'FE', level: 3, term: 1, code: 'FE 307', collection: 'resources' };
  if (file.folder === 'YM-ll' && n.includes('long staple spinning')) {
    return { dept: 'YE', level: 3, term: 1, code: 'YE 303', collection: 'resources' };
  }
  if (file.folder === 'Apparel Manufacturing -ll' && (n.includes('apparel dyeing') || n.includes('apparel washing'))) {
    return { dept: 'AE', level: 3, term: 2, code: 'AE 305', collection: 'resources' };
  }
  if (
    (file.folder.startsWith('Mathematics') || file.folder === 'Physics') &&
    (n.includes('capacitor') || n.includes('dipole') || n.includes('lcr ckt') || n.includes('mag force') || n.includes('system internal energy'))
  ) {
    return { dept: 'YE', level: 1, term: 2, code: 'PHY 103', collection: 'resources' };
  }
  if (file.folder.startsWith('Mathematics') && n.includes('vector-02')) {
    return { dept: 'YE', level: 1, term: 2, code: 'PHY 103', collection: 'resources' };
  }
  if (n.includes('complex variable') || n.includes('definition of d.e')) {
    return { dept: 'YE', level: 1, term: 2, code: 'MS 103', collection: 'resources' };
  }
  if (n.includes('acwp lab report')) {
    return { dept: 'WPE', level: 3, term: 1, code: 'WPE 304', subjectName: 'Application of Computer in Wet Processing (Practical)', collection: 'labReports' };
  }
  if (n.includes('fm-ii lab')) {
    return { dept: 'YE', level: 3, term: 1, code: 'FE 304', subjectName: 'Fabric Manufacturing-II (Practical)', collection: 'labReports' };
  }
  return { ...base, collection: 'resources' };
}

function normKey(name) {
  return name
    .replace(/\.[a-z0-9]{2,5}$/i, '')
    .replace(/\.docx$/i, '')
    .replace(/_msg\d+/gi, '')
    .replace(/_\d{6}_\d{6}(_\d+)?/g, '')
    .replace(/\(\d+\)/g, '')
    .replace(/^copy of /i, '')
    .replace(/[^a-z0-9]+/gi, ' ')
    .trim()
    .toLowerCase();
}

function cleanTitle(name) {
  let t = name
    .replace(/\.(pdf|docx?|pptx?|jpg|jpeg|png)$/i, '')
    .replace(/\.docx$/i, '')
    .replace(/_msg\d+/gi, '')
    .replace(/_\d{6}_\d{6}(_\d+)?/g, '')
    .replace(/_105\d{3}$/g, '')
    .replace(/^copy of /i, '')
    .replace(/\(\d+\)/g, '')
    .replace(/[_]+/g, ' ')
    .replace(/\s*-\s*$/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  if (!t) t = name;
  return t.slice(0, 140);
}

function classifyCategory(rawName) {
  const n = rawName.toLowerCase();
  if (/pyq|question|qus|solve|exam|test result|assessment/.test(n)) return 'Previous Questions';
  if (/suggestion|important|summary|flowchart|difference|formula/.test(n)) return 'Suggestions';
  if (/lecture|\blec\b|lec\s*\d|chapter|\bchap\b|ppx|\.pptx?$|\.ppt$|intro|introduction|00\./.test(n)) return 'Lecture Sheets';
  if (/^photo_|^doc-\d|^5_\d{10,}|^tapscanner/.test(n)) return 'Other Resources';
  return 'Class Notes';
}

function buildDescription(file) {
  const ext = (file.name.match(/\.([a-z0-9]{2,5})$/i)?.[1] || '').toUpperCase();
  const label = ext && ['PDF', 'DOC', 'DOCX', 'PPT', 'PPTX', 'JPG', 'PNG'].includes(ext) ? `${ext} file` : 'Drive file';
  return `${label} from BTEC NOTE (${file.folder})`.slice(0, 200);
}

function toIsoDate(str) {
  const d = str ? new Date(str) : new Date();
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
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
    fields[k] = toFirestoreValue(v);
  }
  return fields;
}

const OLD_SAMPLE_RESOURCE_IDS = [
  'res_ae_201_1',
  'res_ae_201_2',
  'res_wpe_301_1',
  'res_fe_205_1',
  'res_ye_101_1',
  'res_ms_101_1',
];
const OLD_SAMPLE_LAB_IDS = [
  'lab_ae_202_1',
  'lab_wpe_302_1',
  'lab_fe_206_1',
  'lab_ye_206_1',
];

async function commitWrites(token, writes) {
  const base = `https://firestore.googleapis.com/v1/projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents`;
  const chunkSize = 150;
  for (let i = 0; i < writes.length; i += chunkSize) {
    const chunk = writes.slice(i, i + chunkSize);
    const res = await fetch(`${base}:commit`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'X-Goog-User-Project': cfg.projectId,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ writes: chunk }),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`Firestore commit failed (${res.status}): ${text}`);
    }
    console.log(`Committed ${Math.min(i + chunkSize, writes.length)}/${writes.length} writes`);
  }
}

async function main() {
  const tokenFile = process.env.CLOUDSDK_AUTH_ACCESS_TOKEN_FILE;
  if (!tokenFile || !fs.existsSync(tokenFile)) {
    throw new Error('CLOUDSDK_AUTH_ACCESS_TOKEN_FILE not found.');
  }
  const token = fs.readFileSync(tokenFile, 'utf8').trim();

  // Sort so cleaner names (no _msg, no Copy of, no timestamps) win deduplication
  const sorted = [...driveFiles].sort((a, b) => {
    const penalty = (n) =>
      (/_msg\d+/i.test(n) ? 10 : 0) +
      (/^copy of /i.test(n) ? 8 : 0) +
      (/_\d{6}_\d{6}/i.test(n) ? 6 : 0) +
      (/\(\d+\)/.test(n) ? 3 : 0);
    return penalty(a.name) - penalty(b.name) || a.name.length - b.name.length;
  });

  const seen = new Set();
  const resources = [];
  const labReports = [];
  let skipped = 0;

  for (const file of sorted) {
    if (!file.folder || file.name.startsWith('.')) { skipped++; continue; }
    const place = resolvePlacement(file);
    if (!place) { skipped++; continue; }

    const key = `${place.collection}::${place.code}::${normKey(file.name)}`;
    if (seen.has(key)) { skipped++; continue; }
    seen.add(key);

    const shortHash = crypto.createHash('sha1').update(file.id).digest('hex').slice(0, 12);
    const url = `https://drive.google.com/file/d/${file.id}/view`;
    const title = cleanTitle(file.name);
    const uploadDate = toIsoDate(file.modifiedTime);

    if (place.collection === 'labReports') {
      labReports.push({
        id: `drv_lab_${shortHash}`,
        department: place.dept,
        level: place.level,
        term: place.term,
        subjectCode: place.code,
        subjectName: place.subjectName || place.code,
        title,
        platform: 'Drive',
        url,
        status: 'approved',
        uploadDate,
      });
    } else {
      resources.push({
        id: `drv_res_${shortHash}`,
        title,
        description: buildDescription(file),
        platform: 'Drive',
        url,
        category: classifyCategory(file.name),
        department: place.dept,
        level: place.level,
        term: place.term,
        subjectCode: place.code,
        status: 'approved',
        submittedBy: 'BTEC NOTEBOOK',
        uploadDate,
      });
    }
  }

  console.log(`Prepared ${resources.length} Drive resources, ${labReports.length} Drive lab reports (skipped ${skipped} duplicates/meta).`);

  // Category breakdown
  const cats = {};
  for (const r of resources) cats[r.category] = (cats[r.category] || 0) + 1;
  console.log('Categories:', cats);

  // Subject breakdown count
  const subjs = {};
  for (const r of resources) subjs[r.subjectCode] = (subjs[r.subjectCode] || 0) + 1;
  console.log(`Covered ${Object.keys(subjs).length} distinct subject codes.`);

  const dbPrefix = `projects/${cfg.projectId}/databases/${cfg.firestoreDatabaseId}/documents`;
  const writes = [
    ...OLD_SAMPLE_RESOURCE_IDS.map((id) => ({ delete: `${dbPrefix}/resources/${id}` })),
    ...OLD_SAMPLE_LAB_IDS.map((id) => ({ delete: `${dbPrefix}/labReports/${id}` })),
    ...resources.map(({ id, ...data }) => ({
      update: { name: `${dbPrefix}/resources/${id}`, fields: toFirestoreFields(data) },
    })),
    ...labReports.map(({ id, ...data }) => ({
      update: { name: `${dbPrefix}/labReports/${id}`, fields: toFirestoreFields(data) },
    })),
  ];

  await commitWrites(token, writes);
  console.log('Done! All real Drive notes imported cleanly into Firestore btec-notebook-db.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
