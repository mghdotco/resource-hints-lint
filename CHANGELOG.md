# Changelog

All notable changes to `resource-hints-lint` are documented in this file.

## [1.0.0] - 2026-12-31

### Added

- Zero-dependency HTML tokenizer tracking `<link>`, `<script>`, `<img>`, `<head>` scope, inline `@font-face` blocks, and 1-based line numbers.
- Core Web Vitals & resource-hint rule engine covering `preload`, `preconnect`, `dns-prefetch`, `modulepreload`, `fetchpriority`, `loading="lazy"` LCP traps, CLS dimensions, render-blocking head scripts, and `font-display`.
- `text`, `json`, and `github` Actions annotation formatters with `--strict` and `--fail-below` gates.
- TypeScript declarations (`index.d.ts`), examples, and `node:test` test suite.
