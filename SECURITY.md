# Security Policy

## Reporting a Vulnerability

If you discover a security issue in **BTEC NOTEBOOK** (including Firestore security rules, authentication handling, or the Android/Web apps), please do **not** open a public issue with exploit details.

Instead, report it privately by contacting the maintainer (`assistancegfx@gmail.com`) or via GitHub's private security advisory feature.

## Scope & Guarantees

- **Authentication:** Google Sign-In only via Firebase Auth.
- **Database Access:** Enforced by `firestore.rules` on the `btec-notebook-db` Firestore database—public reads are restricted to approved resources/syllabus/departments/subjects, and writes require Google authentication with strict schema validation.
- **Secrets:** Release keystores and credentials are excluded from version control via `.gitignore`.
