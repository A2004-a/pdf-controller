# Third-Party Notices

PDF Controller is licensed under the [MIT License](LICENSE). It also includes or loads the following open-source components at runtime:

## Bundled Assets

- **Liberation Fonts (Sans / Serif / Mono)** in [`js/data/liberation-fonts.js`](js/data/liberation-fonts.js) — licensed under the **SIL Open Font License 1.1** (used for embedded PDF/A-2b archival font support).

- **Inter, Caveat, Dancing Script, Great Vibes and Sacramento** in [`js/vendor/fonts`](js/vendor/fonts) — SIL Open Font License 1.1.

## Bundled Libraries

These are included in [`js/vendor`](js/vendor), so the app works offline. Full license texts are in [`js/vendor/LICENSES.txt`](js/vendor/LICENSES.txt).

- **pdf-lib** (`1.17.1`) and **@pdf-lib/fontkit** (`1.1.1`) — MIT License — PDF creation, editing and font embedding.
- **PDF.js (`pdfjs-dist`)** (`3.11.174`) — Apache License 2.0 — PDF rendering and text extraction, with its character maps and standard fonts.
- **JSZip** (`3.10.2`) — MIT / GPLv3 dual license — ZIP and Office Open XML containers.
- **mammoth.js** (`1.13.1`) — BSD 2-Clause License — `.docx` fallback reader.
- **SheetJS (`xlsx`)** (`0.20.3`) — Apache License 2.0 — Excel and CSV reader.
- **Tesseract.js** (`5.1.1`) and its English data — Apache License 2.0 — OCR. Other languages are downloaded once when first used.
- **node-forge** (`1.4.6`) — BSD 3-Clause / GPLv2 dual license — certificates.

The desktop app also includes **Electron** (MIT License) and the components listed in its own license files.
