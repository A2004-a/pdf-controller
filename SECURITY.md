# Security Policy

## Privacy Architecture
PDF Controller processes files entirely on your device, in the browser or the desktop app, using client-side JavaScript (`pdf-lib`, `pdf.js`, `JSZip`). No user files are uploaded to any server. All libraries are bundled, so nothing is loaded from other sites; OCR languages other than English are downloaded once when first used. The Summarizer, Ask PDF and Translate tools send text from your PDF over HTTPS when you run them: to Pollinations (`text.pollinations.ai`) by default, or to the provider you set.

The local MCP server (`mcp/server.js`) binds its embedded static server strictly to `127.0.0.1` on an ephemeral port, blocks dotfiles and repo config files, and keeps `app_eval_js` disabled unless `PDFC_MCP_ALLOW_EVAL=1` is explicitly set.

The desktop app keeps pages sandboxed with no Node.js access. A page can read or write only files that you, or an AI assistant you allowed, opened or chose. Control of the live window is off until you allow it, and uses a socket file that only your user account can open (a named pipe on Windows). An assistant you allow can read and change any PDF you ask it to open, so connect only programs you trust.

## Reporting a Vulnerability
Please report security issues privately via GitHub Security Advisories on this repository rather than opening a public issue:

- https://github.com/A2004-a/pdf-controller/security/advisories/new

Include reproduction steps, affected tool/file, and potential impact. We will acknowledge and investigate as quickly as possible.
