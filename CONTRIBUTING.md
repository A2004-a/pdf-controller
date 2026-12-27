# Contributing to PDF Controller

Thank you for helping improve PDF Controller!

## Principles
- **Private:** Never upload files or add tracking. A tool that must go online says so and runs only when the user starts it.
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
   npm run check                    # validation, PDF engine and MCP checks
   npm --prefix desktop install     # once, needed for the next command
   npm run test:app                 # editor window and every MCP tool
   ```

## Submitting Changes
- Read the [development notes](docs/DEVELOPMENT.md) to find your way around the code.
- Keep edits scoped to the relevant tool module under `js/tools/<category>/` the editor in `js/editor/`, or a stylesheet under `css/`.
- Verify UI changes in both light and dark modes and on mobile widths (`390px`).
- Never commit generated PDFs, `mcp-output/`, API keys, or personal filesystem paths.
