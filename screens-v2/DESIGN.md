---
name: "BTEC NOTEBOOK — Pastel Academic Canvas"
description: "A minimalist, pastel-accented Material 3 academic workspace for Barishal Textile Engineering College students."
---

## Overview

BTEC NOTEBOOK is an academic resource and student utility platform for Barishal Textile Engineering College (BTEC), affiliated with BUTEX. The interface combines a calm, minimalist note-taking dashboard with a pastel-accented Material 3 visual language: a soft light-grey outer backdrop framing a crisp pure-white main canvas with generous whitespace, 16px rounded corners, and color-coded department folders and resource blocks.

The design prioritizes instant scannability, zero visual clutter, and one-tap access to external Google Drive and Telegram study materials. Every surface is organized around clear typographic hierarchy and soft pastel grouping rather than heavy borders or promo banners.

## Colors

The palette pairs Royal Blue (`#2563EB`) and Teal (`#0D9488`) primary action accents with a pure white main canvas (`#FFFFFF`), soft light blue-grey secondary surfaces (`#F1F5F9` / `#F8FAFC`), and distinct pastel tints for the four textile engineering departments (AE, WPE, YE, FE) and resource cards.

- **Primary & Secondary:** Royal Blue (`#2563EB`) drives primary actions and active navigation states; Teal (`#0D9488`) supports secondary academic highlights and lab/syllabus accents.
- **Department & Resource Pastels:** Soft Sky Blue (`#E0F2FE`), Soft Coral (`#FFE4E6`), Soft Cream/Yellow (`#FEF3C7`), Soft Mint (`#CCFBF1`), and Muted Lime (`#ECFCCB`) each pair with a deep, WCAG AA compliant `on-*` foreground token.
- **Mode Polarity:** Defaults to a bright, airy light mode with full dark-mode token support for the optional header toggle.

```yaml
colors:
  royal-blue: "#2563EB"
  teal-accent: "#0D9488"
  dept-ae: "#3B82F6"
  dept-wpe: "#F43F5E"
  dept-ye: "#EAB308"
  dept-fe: "#14B8A6"
  pastel-blue: "#E0F2FE"
  on-pastel-blue: "#0C4A6E"
  pastel-coral: "#FFE4E6"
  on-pastel-coral: "#881337"
  pastel-yellow: "#FEF3C7"
  on-pastel-yellow: "#78350F"
  pastel-mint: "#CCFBF1"
  on-pastel-mint: "#134E4A"
  pastel-lime: "#ECFCCB"
  on-pastel-lime: "#365314"
  success: "#15803D"
  on-success: "#FFFFFF"
  warning: "#B45309"
  on-warning: "#FFFFFF"
  light:
    primary: "#2563EB"
    on-primary: "#FFFFFF"
    primary-container: "#DBEAFE"
    on-primary-container: "#1E3A8A"
    secondary: "#0D9488"
    on-secondary: "#1D1D1D"
    secondary-container: "#CCFBF1"
    on-secondary-container: "#134E4A"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#F1F5F9"
    on-background: "#0F172A"
    surface: "#FFFFFF"
    surface-dim: "#E2E8F0"
    surface-bright: "#FFFFFF"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F8FAFC"
    surface-container: "#F1F5F9"
    surface-container-high: "#E2E8F0"
    surface-container-highest: "#CBD5E1"
    on-surface: "#0F172A"
    surface-variant: "#F1F5F9"
    on-surface-variant: "#475569"
    outline: "#64748B"
    outline-variant: "#CBD5E1"
    inverse-surface: "#1E293B"
    inverse-on-surface: "#F8FAFC"
    inverse-primary: "#B4C5FF"
  dark:
    primary: "#B4C5FF"
    on-primary: "#002A78"
    primary-container: "#2563EB"
    on-primary-container: "#EEEFFF"
    secondary: "#6BD8CB"
    on-secondary: "#003732"
    secondary-container: "#0D9488"
    on-secondary-container: "#1C1D1D"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#0F172A"
    on-background: "#F1F5F9"
    surface: "#1E293B"
    surface-dim: "#0F172A"
    surface-bright: "#334155"
    surface-container-lowest: "#0F172A"
    surface-container-low: "#1E293B"
    surface-container: "#273549"
    surface-container-high: "#334155"
    surface-container-highest: "#475569"
    on-surface: "#F8FAFC"
    surface-variant: "#334155"
    on-surface-variant: "#CBD5E1"
    outline: "#94A3B8"
    outline-variant: "#475569"
    inverse-surface: "#F1F5F9"
    inverse-on-surface: "#0F172A"
    inverse-primary: "#2563EB"
```

## Typography

**Red Hat Text** anchors uppercase page titles, department headings, and card titles with crisp geometric clarity. **Instrument Sans** handles body copy, resource descriptions, and navigation labels for effortless legibility. **Red Hat Mono** formats subject codes (e.g., `AE-201`, `WPE-303`), upload dates, and batch numbers with tabular alignment.

```yaml
typography:
  display-lg:
    fontFamily: "Red Hat Text"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 44px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Red Hat Text"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Red Hat Text"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 32px
    letterSpacing: -0.2px
  headline-md:
    fontFamily: "Red Hat Text"
    fontSize: 20px
    fontWeight: 700
    lineHeight: 28px
    letterSpacing: 0px
  title-lg:
    fontFamily: "Red Hat Text"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  title-md:
    fontFamily: "Red Hat Text"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Instrument Sans"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 16px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Instrument Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 20px
    letterSpacing: 0.1px
  label-md:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  label-sm:
    fontFamily: "Instrument Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 14px
    letterSpacing: 0.3px
  mono-md:
    fontFamily: "Red Hat Mono"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0px
  mono-sm:
    fontFamily: "Red Hat Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

The application uses a **two-zone desktop shell**: a slim fixed-width left sidebar (`240px`) resting on the soft light-grey outer backdrop (`#F1F5F9`), framing a crisp pure-white main canvas (`#FFFFFF`) with `24px` outer padding and `24px`–`32px` internal breathing room. A strict 4px/8px spacing grid aligns cards, breadcrumbs, and filter pills. On smaller viewports (`< 1024px`), the sidebar collapses behind a header toggle and multi-column grids stack cleanly.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 40px
  page-margin: 24px
```

## Elevation & Depth

Depth is conveyed through **tonal surface layering** rather than heavy drop shadows. The outer shell sits on `background` (`#F1F5F9`), the main workspace sits on a crisp `surface` (`#FFFFFF`) panel with a subtle `1px` `outline-variant` hairline, and folder/resource cards use solid pastel fills without drop shadows. Interactive hover states gently shift surface brightness or border contrast. Dashed action cards ("Add File") use a clean `2px dashed` `outline-variant` border on a white surface.

## Shapes

All primary containers—the main white canvas panel, department folder cards, resource/note cards, donor cards, and modals—share a signature **16px (`lg`)** corner radius for a friendly, cohesive notebook feel. Search bars, filter pills, and platform badges use **full (`9999px`)** pill radii, while compact buttons and inputs use **12px (`md`)** or **8px (`sm`)**.

```yaml
rounded:
  sm: 8px
  DEFAULT: 12px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Interactions feel light and immediate, like flipping through a well-organized notebook. Hover transitions on cards and nav links complete in `120ms`, while modal dialogs and filter panel transitions enter smoothly over `220ms` with standard Material deceleration.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Clear, helpful, and academic without being stiff—built for BTEC engineering students who want to find a lecture sheet or blood donor in seconds.
- **Capitalisation:** Page headers use bold uppercase (`BTEC NOTEBOOK`, `ALL NOTES`, `COMMUNITY`, `SYLLABUS`, `ADMIN APPROVAL`). Navigation links, card titles, and buttons use Title Case or Sentence Case.
- **Terminology:** Use "Departments" (`AE`, `WPE`, `YE`, `FE`), "Level 1–4", "Term I–II", "Notes", "Lab Reports", "Blood Donation", and "Syllabus". Never show "Upgrade Pro", "Profile", or "Download History".
- **Action labels:** Use direct, outcome-oriented labels (`Add File`, `Sign in with Google`, `Call Donor`, `Approve`, `Reject`, `Submit for Approval`).
- **Dates & codes:** Subject codes appear in monospace uppercase (`WPE-301`, `AE-204`); dates use concise `DD MMM YYYY` format (`24 Dec 2026`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-input`, `chip-with-icon`
- **Modal** → `@components/modal.html` — `modal-standard`, `modal-alert`, `modal-drawer`
- **Searchbar** → `@components/searchbar.html` — `searchbar-standard`, `searchbar-with-suggestions`
