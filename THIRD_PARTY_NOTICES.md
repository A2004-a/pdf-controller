# Third-Party Notices

PDF Controller is licensed under the [MIT License](LICENSE). It also includes or loads the following open-source components at runtime:

## Bundled Assets

- **Liberation Fonts (Sans / Serif / Mono)** in [`js/data/liberation-fonts.js`](js/data/liberation-fonts.js) — licensed under the **SIL Open Font License 1.1** (used for embedded PDF/A-2b archival font support).

## Runtime CDN Libraries

These libraries are loaded directly in the browser from public CDNs and are not redistributed in this repository:

- **pdf-lib** (`1.17.1`) — MIT License — PDF creation and editing.
- **PDF.js (`pdfjs-dist`)** (`3.11.174`) — Apache License 2.0 — PDF parsing, rendering, and text extraction.
- **JSZip** (`3.10.1`) — MIT / GPLv3 dual license — ZIP and Office Open XML container support.
- **mammoth.js** (lazy-loaded fallback) — BSD 2-Clause License — `.docx` fallback reader.
- **SheetJS (`xlsx`)** (lazy-loaded) — Apache License 2.0 — Excel/CSV reader.
- **Tesseract.js** (lazy-loaded) — Apache License 2.0 — client-side OCR.
- **node-forge** (`1.3.1`, lazy-loaded in Certificate Sign when enabled) — BSD 3-Clause / GPLv2 dual license.
- **Google Fonts** (`Inter`, `Caveat`, `Dancing Script`, `Great Vibes`, `Sacramento`) — SIL Open Font License 1.1.
