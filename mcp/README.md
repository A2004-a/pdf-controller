# PDF Controller — Full-Control MCP Server

Zero-dependency Node.js **stdio MCP server** ([server.js](server.js)) that gives **Claude Code**, **OpenAI Codex CLI**, and **OpenCode** full real control over the live PDF Controller web app (`index.html`) — every tool panel, button, input, slider, canvas, theme, layout, preference, favorite, history, download, screenshot, and multi-step pipeline.

- **No `npm install` required** (uses Node 22+ built-in `WebSocket`, `http`, `fetch`).
- **No changes to `index.html`**: the control hook ([page-hook.js](page-hook.js)) is injected only into MCP-controlled browser sessions.
- **Auto-detects Chrome or Microsoft Edge** (override with `CHROME_PATH`).
- **Lazy browser launch**: starts on first tool call, binds an embedded `127.0.0.1` read-only static server on an ephemeral port, captures all generated downloads in memory + saves them cleanly to disk, and shuts everything down cleanly on exit.

## Setup

### Claude Code
Already configured in [`.mcp.json`](../.mcp.json) at the project root. Restart Claude Code in this folder and run `/mcp` to verify.

Or register globally via CLI:
```bash
claude mcp add pdf-controller -- node "<path-to-repo>/mcp/server.js"
```

### OpenAI Codex CLI
Project config is in [`.codex/config.toml`](../.codex/config.toml). For global use, copy the block into `~/.codex/config.toml`, or run:
```bash
codex mcp add pdf-controller -- node "<path-to-repo>/mcp/server.js"
codex mcp list
```

### OpenCode
Already configured in [`opencode.json`](../opencode.json) at the project root. Restart OpenCode in this folder, or add globally via CLI:
```bash
opencode mcp add --global pdf-controller -- node "<path-to-repo>/mcp/server.js"
```

## Environment Variables

| Variable | Default | Description |
| --- | --- | --- |
| `CHROME_PATH` | auto-detect Chrome/Edge | Path to Chromium/Chrome/Edge executable. |
| `PDFC_HEADLESS` | `1` | Set `0` to open a visible browser window. |
| `PDFC_OUTPUT_DIR` | `./mcp-output` | Default folder where generated PDFs/ZIPs/exports are saved. |
| `PDFC_CDP_URL` | unset | Attach to an existing Chrome DevTools HTTP (`http://127.0.0.1:9222`) or `ws://` endpoint instead of launching a browser. |
| `PDFC_MCP_ALLOW_EVAL` | unset | Set `1` to enable the raw `app_eval_js` escape-hatch tool. |

## MCP Tools (38 tools; 39 when `PDFC_MCP_ALLOW_EVAL=1`)

- **App & Shell:** `app_status`, `app_launch`, `app_close`, `app_list_tools`, `app_search_tools`, `app_open_tool`, `app_set_theme`, `app_set_layout`, `app_get_preferences`, `app_set_preferences`, `app_toggle_favorite`, `app_get_history`, `app_clear_history`, `app_run_self_test`, `app_screenshot`, `app_get_console_logs` (+ opt-in `app_eval_js`).
- **Universal UI & Canvas:** `ui_inspect_tool`, `ui_upload_files`, `ui_set_controls`, `ui_click`, `ui_press_key`, `ui_canvas_action`, `ui_wait_for_job`, `ui_cancel_job`.
- **Downloads & Pipelines:** `downloads_list`, `downloads_save`, `downloads_use_in_tool` (supports optional `selector` for secondary inputs like `compare-input-b` or `bgov-second`), `downloads_clear`.
- **Universal & High-Level PDF Operations:** `pdf_run_tool` (all 55 active tools), `pdf_merge`, `pdf_split`, `pdf_compress`, `pdf_edit_pages`, `pdf_stamp_annotate`, `pdf_protect_unlock`, `pdf_extract`, `pdf_create`, `pdf_inspect_verify`.

### Resources & Prompts
- **Resources:** `pdf://tools`, `pdf://status`, `pdf://downloads`, `pdf://tool/{id}`
- **Prompts:** `process_pdf_pipeline`, `inspect_and_fix_pdf`, `verify_all_app_tools`

## Hidden Tools
`sign`, `reqsign`, `verify`, and `certsign` are listed in `app_list_tools` with `"hidden": true` because `js/core/hidden-tools.js` removes them at boot (matching the original app). Remove an ID from `js/core/hidden-tools.js` to expose it to both users and MCP.

## Testing
```bash
node mcp/test-mcp.js
```
Spawns `mcp/server.js` over stdio just like Claude Code / Codex / OpenCode, tests protocol negotiation, resources, prompts, UI shell controls, screenshots, self-test, and real end-to-end PDF workflows across the live app.
