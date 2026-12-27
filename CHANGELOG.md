# What's new

## 2.4.0

The first public release since 1.0.0. It also includes everything listed under 2.0 to 2.3, which were not released separately.

- Every one-step MCP tool was checked and improved. Wrong file types are refused at once, and empty requests are no longer reported as done.
- Compare returns the text before and after each change.
- New MCP options: `bookmarks`, `background`, `onTop`, stamp `text` and `position`, `unzip`, `returnText`, `checkOnly` and `query`.
- Shorter answers, and many quick jobs take 10 to 30% less time.

## 2.3

- **Privacy fix:** redacting part of a line whose text had been edited could leave the words in the saved file. This affected 2.0 to 2.2 only, which were never released publicly.
- Locked PDFs can be opened and saved with a password through MCP, and there is a tool for page numbers.
- Ready-made setup commands for Claude Code, Codex and OpenCode.

## 2.2

- All 55 tools have their own icon.
- Favorites and recent tools in the sidebar, and related tools on every tool page.

## 2.1

- Simpler home screen, better phone layout, and a new logo.
- MCP: misspelled options are refused with a suggestion, files are never replaced without `overwrite: true`, and there are tools for OCR, bookmarks and page images.

## 2.0

- A new editor: change existing text, annotate, sign, redact, fill in forms and organize pages in one window, with tabs and undo.
- A real desktop app with menus, recent files and "Open with". It no longer needs the internet.
- The MCP server runs on the desktop app, so Chrome is no longer required.
- Security updates for PDF.js, SheetJS, mammoth, node-forge and Electron.

## 1.0.0

- First release: 55 PDF tools for the web, desktop and Android, with an MCP server.
