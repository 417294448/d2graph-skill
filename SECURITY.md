# Security Policy

## Supported versions

Only the latest release on the `main` branch receives security fixes.

## Reporting a vulnerability

Please do not report security vulnerabilities through public GitHub issues.

Use GitHub's [private vulnerability reporting](https://github.com/417294448/d2graph-skill/security/advisories/new) for this repository (Security tab, "Report a vulnerability"). If that is not available, open a minimal public issue asking for a private contact channel, without including details.

Please include:

- a description of the issue and its impact,
- steps or an input (`.d2` file) that reproduces it,
- affected versions or commit,
- your environment (OS, Node.js version, browser).

You can expect an acknowledgement within 7 days and a fix or mitigation plan as soon as it is assessed.

## Scope notes

- The generated HTML page is a self-contained file that runs entirely in the browser and makes no network requests (the footer's GitHub icon is an ordinary link that only opens when clicked). Branding settings (logo and signature) are stored in the browser's `localStorage` only.
- The build step renders user-supplied `.d2` text. Reports about script injection through diagram text in the generated page or in exported SVG files are in scope.
- `scripts/check.mjs` launches a local browser against a local file. It is a developer tool and not intended to run on untrusted input.
- `scripts/install.mjs --from-release` downloads `d2graph.zip` from this repository's GitHub Releases over HTTPS; issues in how the archive is fetched or extracted (for example path traversal) are in scope.
- Vulnerabilities in `@d2lang/d2` or D2 itself should be reported to the [D2 project](https://github.com/d2lang/d2).
