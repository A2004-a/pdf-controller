# PDF Controller MCP server

This server lets **Claude Code**, **Codex**, **OpenCode**, **Claude Desktop** and other MCP apps edit PDFs with PDF Controller. It has 66 tools: `doc_*` tools edit an open document with undo, `pdf_*` tools do one job on a file, and the rest control the app itself.

- **Nothing extra to install.** The desktop app includes the server. From source it needs only Node.js 22 or later.
- **Runs on the desktop app itself**, so no browser is needed. If the app is not installed, it uses Chrome or Microsoft Edge (override with `CHROME_PATH`).
- **Starts on the first tool call** and shuts down cleanly on exit.

## Two ways to work

| Mode | What happens |
| --- | --- |
| **Hidden** (default) | A separate private copy of the app runs in the background. Your open documents are not touched. |
| **Live** | The assistant works in the window you are looking at. Ask for it, or set `PDFC_LIVE=1`. The app asks for your permission, and **AI > Allow AI Control (MCP)** turns it on or off. |

Live control uses a private socket file that only your user account can open. Nothing listens on the network.

## Setup

### From the installed app
Choose **AI > Connect an AI Assistant…** and copy the command for Claude Code, Codex or OpenCode, or the JSON for Claude Desktop and other apps. On a Mac the commands are:
```bash
claude mcp add pdf-controller --scope user --env ELECTRON_RUN_AS_NODE=1 -- "/Applications/PDF Controller.app/Contents/MacOS/PDF Controller" "/Applications/PDF Controller.app/Contents/Resources/mcp/server.js"
codex mcp add pdf-controller --env ELECTRON_RUN_AS_NODE=1 -- "/Applications/PDF Controller.app/Contents/MacOS/PDF Controller" "/Applications/PDF Controller.app/Contents/Resources/mcp/server.js"
opencode mcp add pdf-controller --global --env ELECTRON_RUN_AS_NODE=1 -- "/Applications/PDF Controller.app/Contents/MacOS/PDF Controller" "/Applications/PDF Controller.app/Contents/Resources/mcp/server.js"
```

### From source: Claude Code
Already configured in [`.mcp.json`](../.mcp.json) at the project root. Restart Claude Code in this folder and run `/mcp` to verify.

Or register globally via CLI:
```bash
claude mcp add pdf-controller -- node "<path-to-repo>/mcp/server.js"
```

### From source: Codex
Project config is in [`.codex/config.toml`](../.codex/config.toml). For global use, copy the block into `~/.codex/config.toml`, or run:
```bash
codex mcp add pdf-controller -- node "<path-to-repo>/mcp/server.js"
codex mcp list
```

### From source: OpenCode
Already configured in [`opencode.json`](../opencode.json) at the project root. Restart OpenCode in this folder, or add globally via CLI:
```bash
opencode mcp add --global pdf-controller -- node "<path-to-repo>/mcp/server.js"
```

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `PDFC_ENGINE` | `auto` | `app` uses only the desktop app, `browser` uses only Chrome or Edge. |
| `PDFC_LIVE` | unset | Set `1` to work in the visible app window. |
| `PDFC_APP_PATH` | auto-detect | Path to the desktop app's executable. |
| `CHROME_PATH` | auto-detect Chrome/Edge | Path to Chromium/Chrome/Edge executable. |
| `PDFC_HEADLESS` | `1` | Set `0` to open a visible browser window. |
| `PDFC_OUTPUT_DIR` | `Documents/PDF Controller` in the installed app, `./mcp-output` from source | Folder for results when no path is given. |
| `PDFC_CDP_URL` | unset | Attach to an existing Chrome DevTools HTTP (`http://127.0.0.1:9222`) or `ws://` endpoint instead of launching a browser. |
| `PDFC_MCP_ALLOW_EVAL` | unset | Set `1` to enable the raw `app_eval_js` escape-hatch tool. |

## Document tools (`doc_*`)

These work directly on an open document. Every change can be undone, and nothing is written to disk until `doc_save`, which makes a copy unless you pass `overwrite: true`.

- **Open and read:** `doc_open`, `doc_status`, `doc_activate`, `doc_close`, `doc_info`, `doc_read_text`, `doc_search`, `doc_view_page`, `doc_goto`
- **Edit:** `doc_replace_text`, `doc_add`, `doc_list_items`, `doc_update_item`, `doc_delete_items`, `doc_form`, `doc_metadata`, `doc_undo`, `doc_redo`
- **Redact:** `doc_redact` by text, pattern, area or preset (email, phone, credit card, US SSN, IBAN, URL, IPv4). Presets are patterns and can miss or over-match, so check the result with `doc_view_page`.
- **Pages:** `doc_pages`, `doc_page_numbers`, `doc_insert_pdf`
- **More:** `doc_outline` (bookmarks), `doc_export_images` (pages as PNG or JPEG), `doc_run_tool` (any other tool on the open document, unsaved changes included)
- **Save and combine steps:** `doc_save`, `doc_batch` (`undoOnError: true` puts the document back if a step fails)

Example for `doc_batch`:
```json
{ "steps": [
  { "tool": "doc_open", "args": { "path": "/path/contract.pdf" } },
  { "tool": "doc_replace_text", "args": { "find": "2025", "replace": "2026" } },
  { "tool": "doc_redact", "args": { "presets": ["email"] } },
  { "tool": "doc_save" }
] }
```

## App and panel tools

- **App & Shell:** `app_status`, `app_launch`, `app_close`, `app_list_tools`, `app_search_tools`, `app_open_tool`, `app_set_theme`, `app_set_layout`, `app_get_preferences`, `app_set_preferences`, `app_toggle_favorite`, `app_get_history`, `app_clear_history`, `app_run_self_test`, `app_screenshot`, `app_get_console_logs` (+ opt-in `app_eval_js`).
- **Universal UI & Canvas:** `ui_inspect_tool`, `ui_upload_files`, `ui_set_controls`, `ui_click`, `ui_press_key`, `ui_canvas_action`, `ui_wait_for_job`, `ui_cancel_job`.
- **Downloads & Pipelines:** `downloads_list`, `downloads_save`, `downloads_use_in_tool` (supports optional `selector` for secondary inputs like `compare-input-b` or `bgov-second`), `downloads_clear`.
- **Universal & High-Level PDF Operations:** `pdf_run_tool` (all 55 active tools), `pdf_merge`, `pdf_split`, `pdf_compress`, `pdf_edit_pages`, `pdf_stamp_annotate`, `pdf_protect_unlock`, `pdf_extract`, `pdf_create`, `pdf_ocr`, `pdf_inspect_verify`. Useful extras: `unzip` (a folder instead of a ZIP), `returnText`, `checkOnly` (report only) and `query` (search several PDFs)

### Privacy

The server runs on your computer, but what an assistant reads from a PDF goes to that assistant's provider. The Summarizer, Ask PDF and Translate tools also send text to an online AI service.

### Rules every tool follows

- Unknown options are refused, with the closest match and the full list.
- Existing files are kept unless `overwrite` is `true`.
- Calls run one at a time in the order they arrive. `ui_cancel_job` and the status tools can run at any time.
- Every tool states whether it only reads, can replace or remove something, or may go online.
- Common jobs take plain options, such as `text`, `pages`, `degrees`, `password` and `header`. `controls` still accepts any control id.
- Options set for one run are put back afterwards, and passwords are never repeated in results.
- Clients that send a progress token get progress messages.

### Resources & Prompts
- **Resources:** `pdf://tools`, `pdf://status`, `pdf://downloads`, `pdf://tool/{id}`
- **Prompts:** `process_pdf_pipeline`, `inspect_and_fix_pdf`, `verify_all_app_tools`

## Hidden Tools
`sign`, `reqsign`, `verify`, and `certsign` are listed in `app_list_tools` with `"hidden": true` because `js/core/hidden-tools.js` removes them at boot (matching the original app). Remove an ID from `js/core/hidden-tools.js` to expose it to both users and MCP.

## Testing
```bash
node mcp/test-all.js
```
This starts the server the same way an assistant does and runs 31 checks with real PDFs. `npm run test:app` also calls every tool at least once.

## If it doesn't connect

- **`pdf-controller` already exists:** remove the old entry first, for example `claude mcp remove pdf-controller` or `codex mcp remove pdf-controller`.
- **The tools don't appear:** restart the assistant after adding the server.
- **The app isn't found:** set `PDFC_APP_PATH` to the app's executable.
- **Live control is refused:** turn on **AI > Allow AI Control (MCP)** in the app.
