# Developer Guide

## Repository Structure

```
.
├── native-android/          # Standalone Kotlin + Jetpack Compose Android app
├── src/                     # React + TypeScript + Tailwind web app
├── public/download/
│   ├── btec-notebook.apk    # Latest signed release APK
│   ├── version.json         # In-app update manifest
│   └── syllabus/            # 32 Level & Term syllabus PDFs
├── scripts/                 # Seed, Drive import, and syllabus PDF generator scripts
├── server.js                # Express production server
├── firestore.rules          # Firestore security rules (btec-notebook-db)
└── .agents/PROJECT_CONTEXT.md
```

## 1. Web App (Local & Production)

```bash
npm install
npm run dev      # Local Vite dev server
npm run build    # Type-check + production bundle -> dist/
node server.js   # Run production Express server on port 8080
```

## 2. Native Android App

Requires JDK 17+, Android SDK (`compileSdk 35`), and `native-android/app/google-services.json`.

```bash
cd native-android
gradle assembleRelease --no-daemon
```

The signed APK is output to `native-android/app/build/outputs/apk/release/app-release.apk`.

## 3. Generating Syllabus PDFs

```bash
python3 scripts/generate_syllabus_pdfs.py
```

Generates all 32 separate PDFs (`AE`, `WPE`, `YE`, `FE` × `L1–L4` × `T1–T2`) into `public/download/syllabus/`.
