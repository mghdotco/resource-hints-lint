#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { lintResourceHints, formatReport } from "../src/index.js";

const VERSION = "1.0.0";

function printHelp() {
  console.log(`resource-hints-lint v${VERSION} — Zero-dependency HTML resource hints & Core Web Vitals linter.

Usage:
  resource-hints-lint [options] <file | ->

Options:
  --format <text|json|github>  Output format (default: text)
  --origin <url>               Document origin to flag redundant self-origin preconnects
  --max-preloads <n>           Maximum recommended preload hints (default: 6)
  --max-preconnects <n>        Maximum recommended preconnect hints (default: 4)
  --strict                     Exit 1 on warnings as well as errors
  --fail-below <score>         Exit 1 if score is below threshold (0-100)
  -v, --version                Print version
  -h, --help                   Show help

Built by MGH.CO — https://mghdotco.ir`);
}

function parseIntOpt(value, flag) {
  const n = Number.parseInt(value, 10);
  if (!Number.isFinite(n) || n < 0) {
    console.error(`Error: invalid ${flag} value "${value}"`);
    process.exit(2);
  }
  return n;
}

function main() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    printHelp();
    process.exit(2);
  }

  let format = "text";
  let origin;
  let maxPreloads = 6;
  let maxPreconnects = 4;
  let strict = false;
  let failBelow = null;
  let target = null;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "-h" || arg === "--help") {
      printHelp();
      return;
    }
    if (arg === "-v" || arg === "--version") {
      console.log(`resource-hints-lint v${VERSION}`);
      return;
    }
    if (arg === "--strict") {
      strict = true;
    } else if (arg === "--format") {
      format = String(args[++i] ?? "").toLowerCase();
      if (!["text", "json", "github"].includes(format)) {
        console.error(`Error: unsupported format "${format}" (expected text, json, or github)`);
        process.exit(2);
      }
    } else if (arg === "--origin") {
      origin = args[++i];
      if (!origin) {
        console.error("Error: --origin requires a URL value");
        process.exit(2);
      }
    } else if (arg === "--max-preloads") {
      maxPreloads = parseIntOpt(args[++i], "--max-preloads");
    } else if (arg === "--max-preconnects") {
      maxPreconnects = parseIntOpt(args[++i], "--max-preconnects");
    } else if (arg === "--fail-below") {
      failBelow = parseIntOpt(args[++i], "--fail-below");
    } else if (arg.startsWith("-") && arg !== "-") {
      console.error(`Error: unknown option "${arg}"`);
      process.exit(2);
    } else {
      target = arg;
    }
  }

  if (!target) {
    console.error("Error: provide an HTML file path or '-' for stdin");
    process.exit(2);
  }

  let html;
  let source = target;
  try {
    if (target === "-") {
      html = readFileSync(0, "utf8");
      source = "stdin";
    } else {
      html = readFileSync(target, "utf8");
    }
  } catch (err) {
    console.error(`Error reading ${source}: ${err.message}`);
    process.exit(2);
  }

  const report = lintResourceHints(html, {
    source,
    origin,
    strict,
    maxPreloads,
    maxPreconnects,
  });

  const out = formatReport(report, format);
  if (out) console.log(out);

  if (failBelow !== null && report.score < failBelow) {
    process.exit(1);
  }
  if (!report.valid) {
    process.exit(1);
  }
}

main();
