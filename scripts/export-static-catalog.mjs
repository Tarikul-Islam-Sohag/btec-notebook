#!/usr/bin/env node
/**
 * One-time static catalog exporter for BTEC NOTEBOOK.
 * Run once after Firestore quota resets (e.g., after 2:00 PM BST / 08:00 UTC) to generate
 * zero-read static JSON snapshots for BOTH Web/Desktop and Android:
 *   - public/data/btec-catalog.json
 *   - native-android/app/src/main/assets/btec-catalog.json
 *
 * Usage:
 *   GOOGLE_APPLICATION_CREDENTIALS=/path/to/service-account.json node scripts/export-static-catalog.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const credPath = process.env.GOOGLE_APPLICATION_CREDENTIALS;
if (!credPath || !fs.existsSync(credPath)) {
  console.error('Set GOOGLE_APPLICATION_CREDENTIALS to your Firebase service account JSON path.');
  process.exit(1);
}

const serviceAccount = JSON.parse(fs.readFileSync(credPath, 'utf8'));
initializeApp({ credential: cert(serviceAccount) });
const db = getFirestore();

async function main() {
  console.log('Exporting approved public collections from Firestore...');
  const [deptSnap, subjSnap, resSnap, labSnap, sylSnap, donorSnap] = await Promise.all([
    db.collection('departments').get(),
    db.collection('subjects').get(),
    db.collection('resources').where('status', '==', 'approved').get(),
    db.collection('labReports').where('status', '==', 'approved').get(),
    db.collection('syllabus').get(),
    db.collection('bloodDonors').get(),
  ]);

  const payload = {
    savedAt: Date.now(),
    departments: deptSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0)),
    subjects: subjSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    resources: resSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    labReports: labSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    syllabus: sylSnap.docs.map((d) => ({ id: d.id, ...d.data() })),
    bloodDonors: donorSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => Number(Boolean(b.available)) - Number(Boolean(a.available))),
  };

  const json = JSON.stringify(payload);
  const webOut = path.resolve('public/data/btec-catalog.json');
  const androidOut = path.resolve('native-android/app/src/main/assets/btec-catalog.json');

  fs.mkdirSync(path.dirname(webOut), { recursive: true });
  fs.mkdirSync(path.dirname(androidOut), { recursive: true });
  fs.writeFileSync(webOut, json, 'utf8');
  fs.writeFileSync(androidOut, json, 'utf8');

  console.log('Exported counts:', {
    departments: payload.departments.length,
    subjects: payload.subjects.length,
    resources: payload.resources.length,
    labReports: payload.labReports.length,
    syllabus: payload.syllabus.length,
    bloodDonors: payload.bloodDonors.length,
  });
  console.log(`Written ${(Buffer.byteLength(json) / 1024).toFixed(1)} KB to:`);
  console.log(`  - ${webOut}`);
  console.log(`  - ${androidOut}`);
}

main().catch((err) => {
  console.error('Export failed:', err);
  process.exit(1);
});
