# resource-hints-lint

[![CI](https://github.com/mghdotco/resource-hints-lint/actions/workflows/ci.yml/badge.svg)](https://github.com/mghdotco/resource-hints-lint/actions/workflows/ci.yml)
[![Node.js >= 18](https://img.shields.io/badge/node-%3E%3D18-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-brightgreen)](#development)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

Zero-dependency Node.js CLI and library (with TypeScript `.d.ts` declarations) to lint HTML **resource hints** (`preload`, `preconnect`, `modulepreload`, `dns-prefetch`, `fetchpriority`) and common **Core Web Vitals (LCP / CLS / FOIT)** loading traps.

## Features

- **Preload checks** — Missing/invalid `as` destination, missing `href`, missing `crossorigin` on `as="font"` (double-download bug), non-WOFF2 font preloads, duplicates, `fetchpriority="low"` conflicts, and bandwidth budget limits (`> 6`).
- **Preconnect & DNS-prefetch checks** — Invalid origins, redundant self-origin hints (with `--origin`), duplicate origins, excessive preconnects (`> 4`), redundant `dns-prefetch`, and deprecated `rel="subresource"`.
- **Core Web Vitals traps** — Render-blocking external `<script>` in `<head>`, `loading="lazy"` on `fetchpriority="high"` or preloaded LCP images, missing `width`/`height` attributes (CLS), missing `font-display` inside inline `@font-face` blocks (FOIT), and missing `fetchpriority="high"` on preloaded images.
- **CI-ready outputs** — Supports `text`, `json`, and `github` workflow annotations with `--strict` and `--fail-below <score>` exit gates.

## Installation

```bash
git clone https://github.com/mghdotco/resource-hints-lint.git
cd resource-hints-lint
node bin/cli.js --help
```

Or install directly from GitHub:

```bash
npm install -g github:mghdotco/resource-hints-lint
```

## Quick Start

### CLI Usage

```bash
# Strict check (exits 1 on warnings too)
node bin/cli.js --strict --origin https://example.com examples/optimal.html

# Audit from stdin as JSON
cat examples/suboptimal.html | node bin/cli.js --format json -

# Emit GitHub Actions annotations and enforce a minimum score
node bin/cli.js --format github --fail-below 85 --origin https://example.com examples/suboptimal.html
```

### Library API (ESM + TypeScript types)

```js
import { readFileSync } from "node:fs";
import { lintResourceHints, formatReport } from "resource-hints-lint";

const html = readFileSync("examples/optimal.html", "utf8");
const report = lintResourceHints(html, {
  source: "examples/optimal.html",
  origin: "https://example.com",
  strict: true,
});

console.log(formatReport(report, "text"));
```

## CLI Options

| Flag | Description |
| --- | --- |
| `--format <text\|json\|github>` | Output format (default: `text`) |
| `--origin <url>` | Document origin to flag redundant self-origin preconnects |
| `--max-preloads <n>` | Preload budget threshold (default: `6`) |
| `--max-preconnects <n>` | Preconnect budget threshold (default: `4`) |
| `--strict` | Exit `1` on warnings as well as errors |
| `--fail-below <score>` | Exit `1` when score falls below threshold (`0–100`) |
| `-v, --version` | Print CLI version |

Exit codes: `0` pass, `1` lint failure or score threshold unmet, `2` CLI usage / I/O error.

## Development

```bash
npm run lint
npm test
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md), [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md), and [SECURITY.md](SECURITY.md).

## License

MIT License © 2026 [MGH.CO](https://mghdotco.ir). Built as part of the open-source web performance and Core Web Vitals toolkit at [MGH.CO](https://mghdotco.ir).
