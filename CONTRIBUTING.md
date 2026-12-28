# Contributing to BTEC NOTEBOOK

Thank you for helping improve **BTEC NOTEBOOK** for Barishal Textile Engineering College (BTEC) students!

## Ways to Contribute

1. **Submit Notes or Links (No coding required)**
   - Open the app, sign in with Google, navigate to any subject, and tap **Add File** to submit a Google Drive or Telegram link.
   - Admins review and approve submissions from the **Admin Approval** queue.

2. **Report Bugs or Missing Courses**
   - Open a GitHub Issue with the screen name, Android/browser version, and steps to reproduce.

3. **Code Contributions**
   - Fork the repository and create a feature branch from `main`.
   - Keep changes focused on either `native-android/` (Kotlin + Jetpack Compose) or `src/` (React + TypeScript + Vite).
   - Ensure `npm run build` (for web) or `gradle assembleRelease --no-daemon` (for Android) passes before opening a pull request.
   - Never commit keystores (`*.jks`, `keystore.properties`) or API/OAuth tokens.
