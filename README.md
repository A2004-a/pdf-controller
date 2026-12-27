<img src="build/assets/logo.svg" width="96" alt="PDF Controller logo">

# PDF Controller

[![CI](https://github.com/A2004-a/pdf-controller/actions/workflows/ci.yml/badge.svg)](https://github.com/A2004-a/pdf-controller/actions/workflows/ci.yml)
[![Deploy GitHub Pages](https://github.com/A2004-a/pdf-controller/actions/workflows/pages.yml/badge.svg)](https://a2004-a.github.io/pdf-controller/)
[![License: MIT](https://img.shields.io/badge/License-MIT-0b7a75.svg)](LICENSE)

A private PDF editor and toolkit. Edit text, annotate, sign, redact and organize pages in one window, with **55 more tools** for converting, compressing and protecting. Files stay on your device, there is no build step, and an MCP server lets **Claude**, **Codex** and **OpenCode** do the same work.

## The editor

- **Change existing text:** click a line and type. The document's own font is kept when it has the letters you need.
- **Mark up:** highlight, underline, strikethrough, comments, shapes, arrows, drawing, stamps, images and signatures. They are saved as standard PDF annotations and stay editable.
- **Redact:** marked text is removed from the file, not covered.
- **Find and replace** in the whole document, with regular expressions.
- **Pages:** drag thumbnails to reorder, or rotate, duplicate, insert, extract and delete.
- **Forms:** fill them in on the page.
- Tabs, undo and redo, a command palette (`⌘K` or `Ctrl+K`), and light and dark themes.

The [audit](docs/AUDIT.md) lists every weak area found in 1.0, a comparison with other editors, and the known limits.

## Install on a Mac

1. Open the `.dmg` and drag **PDF Controller** to **Applications**. Choose `arm64` for Apple silicon or `x64` for Intel.
2. The app is not notarized by Apple, so macOS blocks a downloaded copy the first time. Open it once, then go to **System Settings > Privacy & Security** and click **Open Anyway**.

To connect an AI assistant, choose **AI > Connect an AI Assistant…** in the app. No browser or Node.js is needed. See the [MCP guide](mcp/README.md).

- **Live Web App (GitHub Pages):** https://a2004-a.github.io/pdf-controller/
- **Repository:** https://github.com/A2004-a/pdf-controller
- Works directly from [`index.html`](index.html) (`file://`) or any static HTTP server.

## Folder Structure

```text
├── .github/
│   ├── ISSUE_TEMPLATE/                 # Bug report & feature request templates
│   ├── PULL_REQUEST_TEMPLATE.md        # PR verification checklist
│   └── workflows/
│       ├── ci.yml                      # Validation & headless Chrome MCP E2E tests
│       └── pages.yml                   # GitHub Pages deployment (web assets only)
├── .codex/config.toml                  # Portable OpenAI Codex CLI MCP config
├── .mcp.json                           # Portable Claude Code MCP config
├── opencode.json                       # Portable OpenCode MCP config
├── scripts/
│   └── validate.js                     # Zero-dependency link, syntax, CSS, ID & leak validator
├── mcp/                                # Full-control stdio MCP server & E2E test suite
├── desktop/                            # Electron app: files, menus, private MCP socket
├── tests/                              # PDF engine, editor window & document-tool tests
├── docs/AUDIT.md                       # Weak areas, comparison, speed & known limits
├── package.json                        # Zero-dep scripts (validate, start, mcp, test:mcp)
├── LICENSE                             # MIT License
├── THIRD_PARTY_NOTICES.md              # Bundled font & library licenses
├── CONTRIBUTING.md                     # Contribution guide
├── SECURITY.md                         # Privacy model & vulnerability reporting
├── index.html                          # Semantic HTML shell (59 tool panels, 0 inline styles/scripts)
├── css/
│   ├── base.css                        # Design tokens, light/dark themes, color-scheme, scrollbars, focus, reduced motion
│   ├── layout.css                      # Boot splash, header, category pills, tabs, card shell, footer
│   ├── components.css                  # Drop zones, file lists, buttons, progress/cancel, status, result cards, command palette, download center
│   ├── app-shell.css                   # App layout shell, sidebar, hero, tool grid, two-column tool panels, dark-mode polish
│   └── tools/
│       ├── crop.css                    # Crop tool & preview handles
│       ├── watermark.css               # Watermark preview, grid, tile & logo checks
│       ├── sign-redact-diff.css        # Signature studio, redaction overlay, diff viewer, metadata, page numbers, certificate sign
│       ├── protect-unlock.css          # Protect & Unlock modes
│       ├── layout-tools.css            # Compress, Scan, Remove/Extract picker, N-up/Booklet, Bookmarks, Batch Workflow
│       └── advanced-tools.css          # PDF JavaScript, Stamp, Measure, Accessibility, Translate, Ask PDF, PDF→Office
└── js/
    ├── data/
    │   ├── liberation-fonts.js         # Embedded Liberation TTF fonts for PDF/A-2b (SIL OFL)
    │   ├── search-aliases.js           # Tool search aliases & fuzzy search engine
    │   └── sign-request-template.js    # Offline Request Signature HTML template
    ├── core/
    │   ├── boot-head.js                # Early beforeinstallprompt capture & saved dark theme/meta restore
    │   ├── boot-splash.js              # Boot splash dismissal
    │   ├── pdfjs-setup.js              # Safe PDF.js defaults, character maps & standard fonts
    │   ├── pdf-patches.js              # pdf-lib fontKey dedup, __oxMods, lazy mammoth/XLSX loader, blank-page embedPages fix
    │   ├── hidden-tools.js             # Hidden-tools list (remove an ID to show sign/reqsign/verify/certsign again)
    │   ├── app-core.js                 # Theme, tabs, category counts, offline viewer fallback, busy/cancel, drop zones, thumbnails, range parser, PDF loaders
    │   ├── download-center.js          # IndexedDB file history, Save As, Share, Open, ZIP all, Result Cards
    │   ├── pdf-structure.js            # Shared outlines/bookmarks, annotation flattening, form carry-over, cancel guard, vector cost estimator
    │   └── pwa.js                      # Dynamic web app manifest, icons & install prompt
    ├── editor/                         # The editor: content (text model), engine + worker (PDF writing), model, viewer, ui, tools, api (AI control), boot
    ├── vendor/                         # Bundled libraries & fonts, so nothing loads from the internet
    ├── engines/
    │   ├── pdf-to-word-engine.js       # Shared layout & paragraph extraction engine (used by PDF→Word, Compare, OCR)
    │   ├── pdf-unlock-engine.js        # RC4 40/128, AES-128 & AES-256 decryption
    │   ├── pdf-to-md-engine.js         # PDF → Markdown conversion engine
    │   └── html-to-pdf-engine.js       # HTML → PDF conversion engine
    ├── ui/
    │   ├── tabs-group.js               # Groups tabs under category headers
    │   ├── tabs-browse.js              # Collapsible "Browse tools" toggle bar
    │   ├── ux-helpers.js               # Mobile label stacking, drop zone shrink & disabled-button hints
    │   ├── command-palette.js          # Ctrl+K / / search palette, hash routing, paste, drag-anywhere & Use-In transfer
    │   ├── favorites-recent.js         # Favorites & recent tools bar
    │   ├── history.js                  # Last 50 tasks dialog
    │   ├── preferences.js              # Preferences dialog (filenames, defaults, layout, theme)
    │   ├── tool-grid.js                # Searchable All Tools overlay
    │   ├── self-test.js                # Built-in diagnostic self-test
    │   ├── app-shell.js                # Responsive app layout & two-column panel wrapper
    │   ├── a11y-labels.js              # Idle accessible-name auto-labeler
    │   └── footer.js                   # Footer theme/install sync & back-to-top
    └── tools/
        ├── convert/                    # pdf2word, office2pdf, pdfa, pdfstd, png2pdf, scan, pdf2png, txt2pdf, html2pdf, extract-text, extract-images, pdf2office
        ├── organize/                   # merge, split, remove-extract, organize, rotate, nup, resize
        ├── optimize/                   # compress, repair, prodprep, ocr
        ├── edit/                       # bgov, stamp, bookmarks, crop, watermark, pagenum, hf, editpdf, annotate, forms, fillform, attach, pjs, metadata
        ├── security/                   # sign, reqsign, verify, certsign, redact, unlock, clean + protect/ (10 sub-modules)
        ├── workflows/                  # workflow (Batch Workflow & My Tools)
        ├── review/                     # measure, access, comments, compare
        └── intel/                      # searchidx, ai-summ-trans, askpdf, pdf2md
```

## Key Fixes & Improvements Applied During Split

1. **Fixed silent `embedPages` blank-page patch load-order bug** (`js/core/pdf-patches.js`): previously ran inline before deferred `pdf-lib` loaded, so it silently returned early. Now runs safely on `DOMContentLoaded` and `load`.
2. **Decoded opaque base64 backup CDN script** (removed in 2.0, when all libraries were bundled).
3. **Eliminated cross-file scope collisions & duplicate helpers**: extracted shared PDF outline/form/cancel/cost helpers into `js/core/pdf-structure.js`, removed duplicate `checkCompressCancel` in `js/tools/optimize/compress.js`, and isolated every tool module cleanly.
4. **Fixed `command-palette.js` globals, `window.protectFile` & script execution order**: exported `themeBtn`, `tabButtons`, and `catPills` from `js/core/app-core.js`, exposed `window.protectFile` as a live getter from `protect-core.js` so "Unlock this file" and "Change password on this file" carry over the loaded PDF reliably (previously stale `null` even in the original file), ordered `app-core.js` before `download-center.js`, and split `tabs-group.js` (runs before `app-core.js`/`app-shell.js`) from `tabs-browse.js` (runs after `app-shell.js`).
5. **Improved theme sync & browser surface styling**: synced `<meta name="color-scheme">` and `<meta name="theme-color">` immediately in `boot-head.js` and `applyTheme()`, added themed `scrollbar-color` (with WebKit fallback), `::selection`, `caret-color`, `:focus-visible`, and global `prefers-reduced-motion` support.
6. **Improved semantics & dialog accessibility**: upgraded footer to semantic `<footer>`, scoped `Escape` handlers in `history.js`, `preferences.js`, and `tool-grid.js` to only act when open, restored keyboard focus on close, and added `type="button"` to dynamically created dialog buttons.
7. **Null-guarded PWA metadata links** and removed unused variables in `js/core/pwa.js`.
8. **Hidden tools preserved intact**: `sign`, `reqsign`, `verify`, and `certsign` remain preserved in the codebase and hidden by default via `js/core/hidden-tools.js` (matching the original file). Remove any ID from that list to show it again.

## Running Locally

- Open `index.html` directly in a modern browser (`file://`), **or**
- Run `npm start` (zero-dependency local HTTP server on `127.0.0.1`), **or**
- Visit the hosted GitHub Pages app at https://a2004-a.github.io/pdf-controller/.

## Scripts & Verification

```bash
npm run validate    # Check links, JS syntax, CSS braces, IDs, panel/tab parity, and leaks
npm run test:engine # PDF engine: text editing, redaction, annotations, pages, forms
npm run test:mcp    # 31 MCP end-to-end checks in 4 parallel groups (about 10 s)
npm run test:app    # Real editor window and doc_* tools (needs: npm --prefix desktop install)
npm run check       # Validation, engine and MCP suites
npm run bench       # Speed of startup, opening, scrolling, editing and saving
```

## Downloads & Native Builds

All platform packages are built natively via [`.github/workflows/release.yml`](.github/workflows/release.yml) and published on [GitHub Releases](https://github.com/A2004-a/pdf-controller/releases):

- **Android:** `.apk` (installable) and unsigned `.apk`/`.aab` via Capacitor ([`mobile/`](mobile/))
- **Windows:** `.exe` NSIS installer and portable `.exe` via Electron ([`desktop/`](desktop/))
- **macOS:** `.dmg` and `.zip` (`arm64` + `x64`) via Electron ([`desktop/`](desktop/))
- **Linux:** `.AppImage`, `.deb`, and `.tar.gz` (`x64`) via Electron ([`desktop/`](desktop/))
- **Web / Self-Host:** portable `.zip` and live [GitHub Pages](https://a2004-a.github.io/pdf-controller/)

Local build commands:
```bash
node scripts/generate-icons.js   # Regenerate multi-res PNGs & Windows .ico
cd desktop && npm install && npm run build:win   # or build:mac-split / build:linux
cd mobile && npm install && npm run cap:init-android
```

## Contributing & License

- Contributions welcome — see [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).
- Licensed under the [MIT License](LICENSE). See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for bundled font and library licenses.

## Key Fixes & Improvements Applied During Full Module-by-Module Audit

### Core, Engines & UI
- **Moved `compressPages(idx)` into shared `js/core/pdf-structure.js`** (was closure-trapped inside `split.js`, causing `ReferenceError` in Rotate, Remove/Extract, Page Numbers, Watermark, and Redact) and added empty-outline/empty-page guards in `addOutline`.
- **Fixed Escape modal handling, thumbnail cleanup & SVG download safety**: `app-core.js` ignores Escape when dialogs/download drawer are open, cleans up PDF.js documents/pages/canvases in `try/finally`, and respects cancellation in `buildPdfFromIndices`; `download-center.js` excludes SVG from inline preview (`viewable()`) to prevent same-origin script execution; `app-shell.js` opens the Downloads drawer cleanly even when empty and closes `#pk-sheet` on tool transfer with focus restore.
- **Hardened engines**: `pdf-to-word-engine.js` guards missing `fs`/`transform`; `pdf-unlock-engine.js` guards short AES buffers; `html-to-pdf-engine.js` clears image timeouts, zeroes canvases, guards null `toBlob`, and removes dead branches; `pdf-to-md-engine.js` removes dead condition.

### Convert (12 tools)
- **`extract-images.js`**: fixed `commonObjs` pool lookup (`pool.has(name)` before `pool.get`), cleared 1200 ms timeout in `finally`, deduplicated objects, used `toBlob`, added cancel checks, alt text, and cleanup.
- **`extract-text.js`**: tracked `hasText` separately from page markers so scanned PDFs properly trigger the empty-text error; added cancel checks, UTF-8 MIME, and cleanup.
- **`office2pdf.js`**: fixed bold header wrapping, header/footer hyperlink map (`RM`), nice-axis tick loop guards, scatter empty array / divide-by-zero / negative bubble radius guards, `normAutofit` floor at `0.41`, external rels skip, missing `<w:body>`/`<p:spTree>` guards, 6-hex color/font-size validation, relative zip path normalization (`..`), bitmap/canvas cleanup, font charset `WeakMap` cache, text-color preservation, and `CancelError` rethrow.
- **`pdf2office.js`**: stripped illegal XML 1.0 chars/lone surrogates in XLSX, clamped PPTX slide EMU dimensions, rotated table text coordinates via viewport transform, capped `pptimg` dimensions, added `#fff` preview fill & render cancellation, cancel checks, and cleanup.
- **`pdf2word.js` / `pdf2png.js` / `png2pdf.js` / `scan.js` / `txt2pdf.js` / `html2pdf.js` / `pdfa.js` / `pdfstd.js`**: clamped OOXML page sizes, capped canvas sizes, streamed blobs into ZIP without base64 bloat, validated reorder indices and dotfiles, added `FileReader.onerror`, fixed Unicode whitespace & backslash escaping in Markdown, unified `/Type0` PDF/A checks, preserved existing `/GTS_PDFX` OutputIntents, walked nested `/Kids` for `/TU`, decoded FlateDecode XMP streams, and rethrew `CancelError` throughout.

### Organize (7 tools) & Optimize (4 tools)
- **`split.js` / `merge.js` / `remove-extract.js` / `rotate.js` / `organize.js` / `resize.js` / `nup.js`**: added load-sequence race guards and `pdf.destroy()` cleanup in `finally`, fixed `IntersectionObserver` scroll root in Remove/Extract, batched untouched pages in Resize to avoid resource duplication, validated reorder/range inputs, disabled mutation buttons during active Merge, and separated bad-range errors from unreadable-file errors.
- **`compress.js` / `repair.js` / `prodprep.js` / `ocr.js`**: null-guarded `losslessBytes`, carried over forms for reinserted vector pages, restored original image streams when target-size image-only pass doesn't beat baseline, prevented stale single-file estimates in batch mode, removed unsafe shared-stream deletion in Prod Prep, moved `loadEditable()` before downloading the 10–20 MB OCR engine, capped OCR canvas height/pixels, counted words on skipped pages, and added cancel checks + cleanup everywhere.

### Edit (14 tools)
- **`bgov.js` / `stamp.js` / `bookmarks.js` / `crop.js` / `watermark.js` / `pagenum.js` / `hf.js`**: enforced secondary file type matching, intersected CropBox with MediaBox and normalized `/Rotate`, fixed falsy `0` coercion (`opacity`, `start`, `margin`), supported `/Names/Dests` name trees in Bookmarks, fixed callback replacers (`$` corruption) and `/gi` flags in Header/Footer/Bates, passed font family/bold/italic to Watermark raster cache, matched preview range validation to Apply, added render-task cancellation, load race guards, canvas zeroing, `ImageBitmap.close()`, and `CancelError` rethrow.
- **`editpdf.js` / `annotate.js` / `forms.js` / `fillform.js` / `attach.js` / `pjs.js` / `metadata.js`**: added rotation + CropBox intersection mapping in Edit PDF and Annotate, moved `.ep-h` resize handle outside `contentEditable`, revoked image object URLs, reloaded clean PDF on Fill Form save, escaped PDF literal string parens/backslashes in Attachments, handled `PDFStream` vs `PDFRawStream`, hardened the PDF JavaScript Web Worker sandbox (shadowing `navigator`, `caches`, `BroadcastChannel`, `Worker`, `SharedWorker`, `WebTransport`, `postMessage` and validating worker responses), added cycle guards and `trySeq`/`loadSeq`, and cleared/disabled Metadata inputs on load/error.

### Security (17 files), Workflows (1), Review (4) & Intel (4)
- **Security fixes**: fixed single-pass placeholder escaping in `reqsign.js` (eliminating chained replacement injection), checked `srcDoc.isEncrypted` in `redact.js`, strengthened JS/metadata stripping in `clean.js`, enforced `https:` (or localhost) for API keys in `ai-summ-trans.js` and `askpdf.js`, removed hardcoded debug bridge from `compare.js`, and neutralized CSV formula injection in `access.js`.
- **Reliability & UX**: serialized `forge.md.sha256.create` patching and searched `/ByteRange` from EOF in `certsign.js`; fixed Copy button timers and hidden-input fallback in Protect password tools; widened `/Encrypt` tail scan to 64 KB and cancelled timed-out renders in `protect-verify.js`; fixed permanent button lock on error/cancel in `protect-batch.js`; replaced `window.prompt()` with an inline masked password input in `askpdf.js`; fixed prototype-safe preset lookups, parameter validation, and busy guards in `workflow.js`; fixed `IRT` reply threading and XML control-char stripping in `comments.js`; fixed NFD combining-mark normalization and doc cleanup in `searchidx.js`; added race guards, cancel checks, and cleanup across `sign.js`, `unlock.js`, `measure.js`, `pdf2md.js`, and Protect modules.

## MCP Full-Control Server (Claude Code, Codex, OpenCode)

A zero-dependency Node.js stdio MCP server in [`mcp/server.js`](mcp/server.js) gives **Claude Code**, **OpenAI Codex CLI**, and **OpenCode** full live control over the real app (the editor, all 55 active tools, UI shell, canvas drag/stroke, screenshots, downloads, and multi-step pipelines) without modifying `index.html` — the control hook ([`mcp/page-hook.js`](mcp/page-hook.js)) is injected only into MCP-controlled sessions.

- **Claude Code:** [`.mcp.json`](.mcp.json)
- **OpenAI Codex CLI:** [`.codex/config.toml`](.codex/config.toml)
- **OpenCode:** [`opencode.json`](opencode.json)
- **Full guide & tool reference:** [`mcp/README.md`](mcp/README.md)

Run the end-to-end MCP test suite anytime with:
```bash
node mcp/test-all.js
```

## Verification

- **App split & integrity:** Every `.js` file passes `node --check`, all 11 CSS files have balanced braces, all 116 local `<link>`/`<script>` references resolve, and all 59 panels and 59 tabs exist with zero duplicate IDs and zero inline `<style>`/`<script>` blocks.
- **MCP end-to-end suite:** `node mcp/test-mcp.js` passes **31 passed, 0 failed, 0 skipped** (including 12/12 in-app self-test checks, 55/55 panel inspections, alias & fuzzy search, `Ctrl+K`/`Escape`, canvas drag redaction, create/merge/split/rotate/rmpages/expages/nup/resize/crop/watermark/pagenum/hf/metadata/bookmarks/extract-text/pdf2md/pdf2png/png2pdf/compress/protect/unlock/clean/repair/access/pdfa/pdfstd/comments/searchidx/prodprep/summ/compare, pipeline chaining, and 0 page errors / unhandled rejections).
