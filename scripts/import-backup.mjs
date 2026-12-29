import fs from 'node:fs';
import { initializeApp, applicationDefault, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

/**
 * Import a btec-notebook-backup.json file into a target Firebase Firestore database.
 *
 * Usage (with a Service Account JSON from t4rikul@gmail.com's Firebase project):
 *   GOOGLE_APPLICATION_CREDENTIALS=./service-account.json \
 *   TARGET_DATABASE_ID="(default)" \
 *   node scripts/import-backup.mjs ./btec-notebook-backup.json
 */
const backupPath = process.argv[2] || './btec-notebook-backup.json';
const databaseId = process.env.TARGET_DATABASE_ID || '(default)';

if (!fs.existsSync(backupPath)) {
  console.error(`Backup file not found: ${backupPath}`);
  process.exit(1);
}

const backup = JSON.parse(fs.readFileSync(backupPath, 'utf8'));

if (process.env.GOOGLE_APPLICATION_CREDENTIALS && fs.existsSync(process.env.GOOGLE_APPLICATION_CREDENTIALS)) {
  const sa = JSON.parse(fs.readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS, 'utf8'));
  initializeApp({ credential: cert(sa), projectId: sa.project_id });
} else {
  initializeApp({ credential: applicationDefault() });
}

const db = databaseId === '(default)' ? getFirestore() : getFirestore(databaseId);

async function run() {
  let totalWritten = 0;
  for (const [colName, docs] of Object.entries(backup.collections || {})) {
    if (!Array.isArray(docs) || docs.length === 0) {
      console.log(`${colName}: 0 (skipped)`);
      continue;
    }
    let count = 0;
    for (let i = 0; i < docs.length; i += 400) {
      const batch = db.batch();
      const chunk = docs.slice(i, i + 400);
      for (const item of chunk) {
        const ref = db.collection(colName).doc(item.id);
        batch.set(ref, item.data, { merge: true });
      }
      await batch.commit();
      count += chunk.length;
    }
    totalWritten += count;
    console.log(`${colName}: imported ${count}`);
  }
  console.log(`Done! Total documents imported: ${totalWritten} (database: ${databaseId})`);
}

run().catch((err) => {
  console.error('Import failed:', err);
  process.exit(1);
});
