# BTEC NOTEBOOK — Project Context & Handoff Guide

**Last Updated:** 2026-12-28  
**Institution:** Barishal Textile Engineering College (BTEC), affiliated with BUTEX  
**Live Web App:** https://btec-notebook-844426524507.asia-east1.run.app  
**Direct Android APK (`v2.10.0`, `versionCode: 16`):** https://btec-notebook-844426524507.asia-east1.run.app/download/btec-notebook.apk  
**In-App Update Feed:** https://btec-notebook-844426524507.asia-east1.run.app/download/version.json  

---

## 1. Product Rules & Strict Exclusions
- **Authentication:** Firebase Authentication with **Sign in with Google ONLY**. No email/password registration, no personal profile tab.
- **Public Access:** Anyone can browse all subjects, notes, syllabus PDFs, and blood donor directory **without logging in**. Google Sign-In is only required to submit a new file (`status: "pending"`) or for Admin approval actions.
- **Strict Exclusions:**
  - NO download history, NO in-app file hosting, NO social networking, NO complicated dashboards.
  - NO "Become a Donor" form and NO "Emergency blood request" form under Blood Donors (read-only directory only).
  - NO Community / Lab Reports tab (replaced with `Blood` tab only: `Home · Notes · Blood · Syllabus`).
  - Home screen shows **Recently Viewed** (local history of opened PDFs/files), NOT Recently Added.
- **External Links & Actions:** Drive/Telegram links open externally or in the built-in native PDF reader (`PdfRenderer`); Blood donor "Call" uses `tel:` (`ACTION_DIAL`).

---

## 2. Backend & Firebase / GCP Configuration
- **GCP Project:** `funky-listener-63zd3` (Starter Tier, region `asia-east1`, account `assistancegfx@gmail.com`)
- **Cloud Run Service:** `btec-notebook` (latest revision `btec-notebook-00018-rcz`)
- **Named Firestore Enterprise DB:** `btec-notebook-db` (IMPORTANT: both Web and Android MUST target `"btec-notebook-db"`, NOT `(default)`).
- **Firebase Web App:** `1:844426524507:web:1c6ad55390bb6aa0038c7e` (config in `firebase-applet-config.json`).
- **Firebase Android App:** `1:844426524507:android:6ec30f5fa93631b5038c7e` (`package: bd.edu.btec.notebook`, config in `native-android/app/google-services.json`).
  - Registered SHA-1: `23a301840c7f8fde8ac20a6939dad02d6839e8e8`
  - Registered SHA-256: `819d63a739bb61d3ec4b363f8fa259c5f987c1c255c246b0c732c38f3e4492d6`
- **Security Rules:** `firestore.rules` (audited score `4/5`, released to `cloud.firestore/btec-notebook-db`).
  - Admin access: `assistancegfx@gmail.com` (verified) OR `/admins/{uid}` with `isAdmin: true` or `role: "admin"`.

### Live Firestore (`btec-notebook-db`) Data
- `departments`: **4** (`AE`, `WPE`, `YE`, `FE`)
- `subjects`: **291** (complete BTEC/BUTEX curriculum across Levels 1–4, Terms I–II)
- `resources`: **279** (real files imported from Google Drive `BTEC NOTE` folder `1XJ3j3UVNcpS4cNzKMTRbuwUSSGA1iHsi` via `scripts/import-drive-notes.mjs`)
- `syllabus`: **32** (separate Level & Term PDFs for all 4 departments: `BTEC-Syllabus-{DEPT}-L{1-4}-T{1-2}.pdf`, uploaded to Drive `BTEC NOTE/Syllabus/{DEPT}/` and served inline at `/download/syllabus/:file`)
- `bloodDonors`: **0** (all demo data removed; ready for real entries from Firebase Console)
- `labReports`: **2** (kept in DB, hidden from UI per user request)

---

## 3. Architecture & Key Files

### A. Native Android App (`/home/antigravity/native-android/`)
100% standalone **Kotlin + Jetpack Compose** (Material Design 3, Pure Black `#000000` AMOLED Dark Mode, zero Chrome/browser/WebView dependency):
- `native-android/app/build.gradle.kts` — `versionCode = 15`, `versionName = "2.9.0"`, `minSdk = 24`, `targetSdk = 35`, signs with `../android-app/keystore.properties` (`../android-app/btec-release.jks`).
- `native-android/app/src/main/java/bd/edu/btec/notebook/MainActivity.kt` — Edge-to-edge system bars, native Google Sign-In (`play-services-auth:21.3.0`), `SharedPreferences` for `last_dept`/`last_level`/`last_term` and `recently_viewed_json`, `BackHandler` stack (`PdfViewerScreen` -> `SubjectDetailScreen` -> Tabs), in-app update check.
- `native-android/app/src/main/java/bd/edu/btec/notebook/data/Models.kt` — `AppTab` (`HOME`, `NOTES`, `BLOOD`, `SYLLABUS`, `ADMIN`), `RecentlyViewedItem`, `Department`, `Subject`, `ResourceItem`, `SyllabusItem`, `BloodDonor`.
- `native-android/app/src/main/java/bd/edu/btec/notebook/data/BtecRepository.kt` — Firestore `btec-notebook-db` queries & mutations.
- `native-android/app/src/main/java/bd/edu/btec/notebook/data/AppUpdater.kt` — Checks `/download/version.json`, downloads APK with progress bar, installs via `FileProvider`.
- `native-android/app/src/main/java/bd/edu/btec/notebook/ui/theme/Theme.kt` — Light mode + True AMOLED Pure Black (`#000000`) Dark Mode.
- `native-android/app/src/main/java/bd/edu/btec/notebook/ui/Components.kt` — `BtecTopHeader`, `BtecBottomNav`, `PastelResourceCard`, `DashedAddFileCard`, `FilterPill`, `AddResourceSheet`.
- `native-android/app/src/main/java/bd/edu/btec/notebook/ui/Screens.kt` — `HomeScreen` (Dept cards + Syllabus/Blood tiles + Recently Viewed), `NotesScreen` (zero-scroll segmented selectors, single-column subject list sorted files-first), `SubjectDetailScreen`, `BloodScreen`, `SyllabusScreen` (4 Level cards with Term I & Term II PDF buttons), `AdminApprovalScreen`.
- `native-android/app/src/main/java/bd/edu/btec/notebook/ui/PdfViewerScreen.kt` — Built-in `PdfRenderer` viewer with two-finger pinch-to-zoom (`1x–4x`), double-tap zoom (`1x <-> 2x`), automatic last-read-page resume (`btec_pdf_progress` prefs), and external Drive fallback.

### B. Web App & Express Server (`/home/antigravity/`)
- `server.js` — Express server serving `dist/`, `/healthz`, `/.well-known/assetlinks.json`, `/download/version.json` (`no-store`), `/download/btec-notebook.apk`, and `/download/syllabus/:file` (`inline` PDF).
- `src/pages/HomePage.tsx` — Choose Department + Syllabus/Blood tiles + Recently Viewed (`src/lib/recentViewed.ts`).
- `src/pages/NotesPage.tsx` — Subject browser (files-first) + dedicated Subject Detail view.
- `src/pages/CommunityPage.tsx` — Blood Donors directory only.
- `src/pages/SyllabusPage.tsx` — Dept picker + 4 Level cards with Term I/II buttons opening `src/components/PdfViewerModal.tsx`.
- `src/index.css` & `src/lib/pastels.ts` — Pure Black (`#000000`) Dark Mode.

---

## 4. Build & Deploy Commands

### Build & Verify Native Android APK
*(Note: If `repo.maven.apache.org` returns HTTP 429, use a Gradle init script pointing Maven Central to `https://maven.aliyun.com/repository/central`.)*
```bash
cd /home/antigravity/native-android
gradle assembleRelease --no-daemon

# Verify signature & copy to public download
APK=app/build/outputs/apk/release/app-release.apk
/opt/android-sdk/build-tools/35.0.0/apksigner verify --print-certs "$APK"
cp "$APK" /home/antigravity/BTEC-NOTEBOOK.apk
cp "$APK" /home/antigravity/public/download/btec-notebook.apk
```

### Build Web & Deploy to Cloud Run
*(Ensure `/native-android/` and `/android-app/` remain in `.gcloudignore` so upload stays under 250 MiB.)*
```bash
cd /home/antigravity
npm run build
CLOUDSDK_CORE_INTERACTIVE_UX_STYLE=OFF gcloud alpha run deploy btec-notebook \
  --project="funky-listener-63zd3" \
  --source . --no-build --base-image=nodejs22 --run-upload \
  --region=asia-east1 --allow-unauthenticated --max=1 --no-cpu-boost \
  --labels=managed-by=antigravity --quiet
```
