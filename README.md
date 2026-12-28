# BTEC NOTEBOOK: Academic Resource & Student Utility App for BTEC (BUTEX)

**BTEC NOTEBOOK** is a free, open-source academic resource hub for students of **Barishal Textile Engineering College (BTEC)**, affiliated with **Bangladesh University of Textiles (BUTEX)**. It brings together class notes, lecture sheets, previous questions, semester-wise BUTEX syllabus PDFs, and a read-only blood donor directory in a fast, ad-free **Native Android app** and **Responsive Web app**.

---

## Why this project exists

- **Everything in one place.** Students normally hunt through dozens of Drive links, Telegram groups, and messy folders before every exam. BTEC NOTEBOOK organizes **279+ real study files** across **291 BUTEX courses** by Department, Level, and Term.
- **Public browse, zero friction.** Anyone can browse notes, read syllabus PDFs, and look up blood donors without signing in. Google Sign-In is only needed when submitting a new resource link or approving submissions as an admin.
- **Built for real student phones.** The Android app (`v2.13.0`) is 100% native Kotlin + Jetpack Compose—no Chrome/WebView dependency, no freezing, **True Pure Black (`#000000`) AMOLED Dark Mode**, a **modern floating PDF Reader** (centroid-locked pinch-to-zoom, Light/Sepia/Dark themes, annotations, sticky notes, rotation, horizontal/vertical modes, compact `‹ X / Y ›` page jump, and auto 10-PDF cache cleanup), a **Saved / Pinned PDFs** tab, and a full **Admin Panel**.
- **No bloat.** No ads, no analytics, no social feed, no mandatory in-app file hosting.

---

## Get it

| Platform | Download |
|---|---|
| **Android** 7.0+ (`minSdk 24`) | [GitHub Releases (`v2.13.0`)](https://github.com/Tarikul-Islam-Sohag/btec-notebook/releases/latest) or [Direct APK Download](https://btec-notebook-844426524507.asia-east1.run.app/download/btec-notebook.apk) |
| **Web App** (Desktop & Mobile) | [btec-notebook-844426524507.asia-east1.run.app](https://btec-notebook-844426524507.asia-east1.run.app) |

Latest release: **`v2.13.0`** (`versionCode: 19`). Once installed, future updates notify you automatically inside the app.

---

## Why BTEC NOTEBOOK

- **100% Standalone Native Android.** Written in Kotlin & Jetpack Compose with Material Design 3. About 15 MB, instant startup, zero browser dependency.
- **Pure Black AMOLED Dark Mode.** Toggle between crisp Light Mode and true `#000000` Pure Black Dark Mode.
- **Built-in Native PDF Reader.** Uses Android's `PdfRenderer` with two-finger pinch-to-zoom (`1x–4x`), double-tap zoom, page counter, and **automatic resume** from your last read page.
- **Recently Viewed.** Your Home screen keeps a local list of the PDFs and notes you opened most recently for one-tap continuation.
- **32 Separate Level & Term Syllabus PDFs.** Clean, printable BUTEX syllabus PDFs generated for every Department, Level (`1–4`), and Term (`I–II`).

---

## What's inside

- **Home:** Choose your Department (`AE`, `WPE`, `YE`, `FE`), jump to **Syllabus PDFs** or **Blood Donors**, or reopen your **Recently Viewed** files.
- **Notes:** Zero-scroll segmented filters (`AE | WPE | YE | FE`, `L1–L4`, `T1–T2`) that remember your last semester, single-column subject list (active subjects with files sorted first), and a dedicated Subject Detail page with category filters (`Class Notes`, `Lecture Sheets`, `Previous Questions`, `Suggestions`, `Important Materials`, `Other Resources`).
- **Blood:** Read-only Blood Donor directory filterable by blood group (`A+` to `O-`) and location, with one-tap **Call**.
- **Syllabus:** Pick your department, then tap **Term I** or **Term II** on any Level card (`L1–L4`) to read the PDF right inside the app.
- **Admin Approval:** Visible only to authorized admins in Firestore to approve or reject pending student submissions.

---

## Supported Departments & Curriculum

| Code | Department | Courses | Syllabus PDFs |
|---|---|---|---|
| **AE** | Apparel Engineering | 72 | 8 (`L1–L4`, `T1–T2`) |
| **WPE** | Wet Process Engineering | 72 | 8 (`L1–L4`, `T1–T2`) |
| **YE** | Yarn Engineering | 72 | 8 (`L1–L4`, `T1–T2`) |
| **FE** | Fabric Engineering | 74 | 8 (`L1–L4`, `T1–T2`) |

---

## For developers

- **Developer & Build Guide:** [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md)
- **Full Project Context & Architecture:** [.agents/PROJECT_CONTEXT.md](.agents/PROJECT_CONTEXT.md)
- **Contributing:** [CONTRIBUTING.md](CONTRIBUTING.md)
- **Security Policy:** [SECURITY.md](SECURITY.md)

---

## License

MIT License — see [LICENSE](LICENSE).
