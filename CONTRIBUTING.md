# Contributing to PDF Controller

Thank you for helping improve PDF Controller!

## Principles
- **100% client-side & private:** Never upload user files or add hidden telemetry.
- **Zero build step:** Keep `index.html`, `css/`, and `js/` directly runnable in any modern browser and over `file://`.
- **Zero-dependency MCP server:** Keep `mcp/` compatible with Node.js 22+ built-ins (`WebSocket`, `http`, `fetch`).

## Local Setup
1. Clone the repository:
   ```bash
   git clone https://github.com/A2004-a/pdf-controller.git
   cd pdf-controller
   ```
2. Start a local server (optional — you can also open `index.html` directly):
   ```bash
   npm start
   ```
3. Run checks before opening a pull request:
   ```bash
   npm run validate
   npm run test:mcp
   ```

## Submitting Changes
- Keep edits scoped to the relevant tool module under `js/tools/<category>/` or stylesheet under `css/`.
- Verify UI changes in both light and dark modes and on mobile widths (`390px`).
- Never commit generated PDFs, `mcp-output/`, API keys, or personal filesystem paths.
