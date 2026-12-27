# Security Policy

## Privacy Architecture
PDF Controller processes files entirely inside your browser using client-side JavaScript (`pdf-lib`, `pdf.js`, `JSZip`). No user files are uploaded to any server. Optional AI/translation tools only send user-specified text or prompts over HTTPS when explicitly triggered.

The local MCP server (`mcp/server.js`) binds its embedded static server strictly to `127.0.0.1` on an ephemeral port, blocks dotfiles and repo config files, and keeps `app_eval_js` disabled unless `PDFC_MCP_ALLOW_EVAL=1` is explicitly set.

## Reporting a Vulnerability
Please report security issues privately via GitHub Security Advisories on this repository rather than opening a public issue:

- https://github.com/A2004-a/pdf-controller/security/advisories/new

Include reproduction steps, affected tool/file, and potential impact. We will acknowledge and investigate as quickly as possible.
