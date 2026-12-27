# Audit and improvement list

This is the area-by-area review of PDF Controller 1.0: what was weak, how it compares with other editors, and what changed in versions 2.0 to 2.4. Speeds were measured on one Apple silicon Mac with `scripts/bench.js` and the test suites, so expect different numbers on other machines.

## 1. Weak areas, one by one

Priority: **1** broken or unsafe, **2** a gap most people would notice, **3** polish.

| # | Area | What was weak | Priority | Now |
|---|---|---|---|---|
| 1 | Editing | "Edit PDF" could only add text on top. Existing text could not be changed | 1 | **Fixed.** Click a line and type. The old text is removed from the page, not covered |
| 2 | Security | PDF.js 3.11.174 can run code from a malicious PDF ([CVE-2024-4367](https://github.com/advisories/GHSA-wgrm-67xf-hhpq)), and 45 of 46 calls did not set the safe option | 1 | **Fixed.** Every call goes through one wrapper that turns the risky feature off |
| 3 | Security | An old SheetJS was affected by [CVE-2023-30533](https://nvd.nist.gov/vuln/detail/cve-2023-30533). mammoth, node-forge and Electron were also old | 1 | **Fixed.** Updated to SheetJS 0.20.3, mammoth 1.13.1, node-forge 1.4.6 and Electron 45 |
| 4 | Offline use | The desktop app loaded its PDF libraries from public CDNs, so it failed without internet | 1 | **Fixed.** Libraries, fonts and English OCR data are included |
| 5 | Workflow | 55 separate "drop a file, download a file" forms, with no shared document, undo or save in place | 1 | **Fixed.** One editor window with tabs, undo and redo, and Save |
| 6 | MCP | Needed Chrome or Edge, and could not control the desktop app | 1 | **Fixed.** Runs on the app itself, hidden or in the live window |
| 7 | Redaction | Turned the whole page into a picture, which lost searchable text | 2 | **Improved.** Removes only the marked letters. Pages where a mark touches a picture or complex drawing still become an image |
| 8 | Annotations | Flattened into the page, so they could not be changed later | 2 | **Fixed.** Saved as standard PDF annotations and editable when reopened |
| 9 | Navigation | No page thumbnails, outline, document search or continuous scrolling | 2 | **Fixed** |
| 10 | Find and replace | Missing | 2 | **Added**, with match case and regular expressions |
| 11 | Forms | Filled in a list beside the page | 2 | **Improved.** Fields fill directly on the page |
| 12 | Desktop app | A web page in a window: no menus, recent files, "Open with", or unsaved-changes warning | 2 | **Fixed** |
| 13 | Speed | Large files loaded page by page into forms, and the automated tests took 210 s | 2 | **Fixed.** See section 3 |
| 14 | Fonts | Chinese, Japanese and Korean PDFs could show blank text because character maps were missing | 2 | **Fixed** for viewing |
| 15 | Interface | Emoji icons and crowded panels | 3 | **Improved.** New toolbar, inspector, command palette, light and dark themes |
| 16 | Tests | No tests for the PDF engine or the interface | 3 | **Added.** Tests for the PDF engine, the editor window, the desktop app and every MCP tool |

## 2. Comparison with other editors

This is based on published reviews and product pages, not on hands-on testing. Several of the reviews are written by software vendors, so treat them with care.

| | PDF Controller 1.0 | **PDF Controller 2.0** | Apple Preview | PDFgear | Adobe Acrobat Pro | Stirling PDF |
|---|---|---|---|---|---|---|
| Change existing text | No | **Yes, line by line** | No | Yes | Yes | Yes |
| Annotate and sign | Yes | **Yes** | Yes | Yes | Yes | Yes |
| True redaction | Yes, as page image | **Yes, keeps text** | Not compared | Yes | Yes | Yes |
| OCR | Yes | **Yes, English offline** | Not compared | Yes | Yes | Yes |
| Works offline | Web libraries needed | **Yes** | Yes | Not compared | Not compared | Desktop app |
| AI control through MCP | Needs Chrome | **Built in, local, free** | Not compared | Not compared | Not compared | Tied to its hosted service and credits |
| Price | Free, open source | **Free, open source** | Included with macOS | Free | Up to $19.99 a month | Open source, with paid plans |

Sources: [MacPaw](https://macpaw.com/reviews/best-pdf-editor-mac), [Setapp](https://setapp.com/how-to/best-pdf-editor-for-mac), [The Mac Observer](https://www.macobserver.com/?p=492934), [Drawboard](https://drawboard.com/blog/best-pdf-tools-mac), [PCWorld](https://www.pcworld.com/article/407214/best-pdf-editors-reviewed-and-rated.html), [Stirling PDF on GitHub](https://github.com/Stirling-Tools/Stirling-PDF), [stirling.com](https://www.stirling.com/), [PromptQuorum](https://www.promptquorum.com/power-local-llm/stirling-pdf-review).

Acrobat is still ahead on paragraph reflow, certificate signatures and standards tooling.

## 3. Speed

| | Before | Now |
|---|---|---|
| Automated MCP tests (31 checks) | 210 s | 10 s |
| Dragging on a canvas through MCP | 57 s | 0.8 s |
| App start to ready | Not measured | 0.3 s |
| Open a 1,000-page file and show page 1 | Not measured | 0.3 s |
| Scrolling work per step | Not measured | Under 1 ms |
| Replace text on all 1,000 pages | Not available | 1.7 s |

## Version 2.1: second pass

| Weak point found | Change |
| --- | --- |
| Home had four competing blocks, large tiles and emoji | One start area, recent files and compact tool rows |
| Tool search hid every result after the 15th | All results show |
| Labels split from their menus, a chip off screen on phones, unreadable selected button in dark mode | Fixed, and all 55 pages are now tested at two widths |
| MCP: misspelled options were ignored | Refused, with a suggestion |
| MCP: `outputPath` replaced files without asking | Needs `overwrite: true` |
| MCP: calls sent together could disturb each other | They run in order |
| MCP: options from one run stayed set for the next | Put back after each run |
| MCP: common jobs needed internal control ids | Plain options |
| MCP: no safety hints on the older tools, no server instructions | Added |
| MCP: no tools for OCR, bookmarks, page images, or for using other tools on an open document | `pdf_ocr`, `doc_outline`, `doc_export_images`, `doc_run_tool` |

## Version 2.2: icons and navigation

- All 55 tools have their own icon. Before, 11 shared one document icon and 3 shared one picture icon.
- Conversions show direction: a badge at the top left is the source format, at the bottom right the result.
- Favorites and recent tools are in the sidebar, and each tool page lists related tools.

## Version 2.3: tested with Claude Code, Codex and OpenCode

- Fixed: redacting part of a line whose text had been edited left the words in the saved file. Redaction now runs on the finished page, follows its words when the line changes, and also removes text boxes, comments, pictures and drawings that were already under it.
- Fixed: opening a locked PDF through MCP waited forever for a password window.
- New: `doc_page_numbers`, `password` on `doc_save`, `doc_open` and `doc_insert_pdf`.
- `doc_batch` can do a whole job in one call and lists the common steps. Tool search also finds document tools.
- The app copies ready commands for Claude Code, Codex and OpenCode.

## Version 2.4: every one-step MCP tool checked

- Short answers: only what is useful is returned. Many quick jobs take 10 to 30% less time.
- A wrong file type is refused at once instead of after 8 seconds, and an empty request (no bookmarks, no metadata, no margins) is no longer reported as done.
- `file` and `files` are both understood. Compare returns the text before and after each change.
- New options: `bookmarks`, `background`, `onTop`, `text` and `position` for stamps, `unzip`, `returnText`, `checkOnly`, `query`.

## 4. Known limits

- Text editing works line by line. Text does not reflow through a paragraph.
- Added text in scripts outside the included Latin fonts, such as Bengali or Chinese, is saved as a sharp image, so it cannot be searched.
- Redaction does not search bookmarks or attached files. Run **Clean** on sensitive files too.
- Saving a digitally signed PDF breaks its signature. The app warns first.
- A password-protected PDF is saved without its password. Use **Protect** to add one again.
- The Mac build is not notarized by Apple, because that needs a paid developer account.

## 5. Next in the list

1. Paragraph reflow when editing text.
2. Apple notarization and automatic updates.
3. Searchable text for more scripts.
4. Move the older tool panels onto the same document as the editor, so files don't need to be loaded again.
