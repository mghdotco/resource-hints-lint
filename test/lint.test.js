import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { lintResourceHints, formatReport, parseHtml } from "../src/index.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const optimalHtml = readFileSync(join(root, "examples/optimal.html"), "utf8");
const suboptimalHtml = readFileSync(join(root, "examples/suboptimal.html"), "utf8");

describe("parseHtml", () => {
  it("tracks head vs body, ignores comments, and extracts @font-face", () => {
    const html = `<!doctype html>
<html>
<head>
  <!-- <link rel="preload" href="/ignored.js" as="script"> -->
  <link rel="preload" href="/a.woff2" as="font" crossorigin>
  <script defer src="/a.js"></script>
  <style>@font-face { font-family: X; src: url(/a.woff2); }</style>
</head>
<body>
  <script src="/body.js"></script>
  <img src="/pic.webp" width="100" height="50">
</body>
</html>`;
    const doc = parseHtml(html);
    assert.equal(doc.links.length, 1);
    assert.equal(doc.links[0].inHead, true);
    assert.equal(doc.scripts.length, 2);
    assert.equal(doc.scripts[0].inHead, true);
    assert.equal(doc.scripts[1].inHead, false);
    assert.equal(doc.images.length, 1);
    assert.equal(doc.fontFaces.length, 1);
  });
});

describe("lintResourceHints", () => {
  it("passes optimal example with 100 A+ in strict mode", () => {
    const rep = lintResourceHints(optimalHtml, {
      source: "examples/optimal.html",
      origin: "https://example.com",
      strict: true,
    });
    assert.equal(rep.valid, true, JSON.stringify(rep.findings));
    assert.equal(rep.score, 100);
    assert.equal(rep.grade, "A+");
    assert.equal(rep.findings.length, 0);
  });

  it("detects resource-hint and Core Web Vitals traps on suboptimal example", () => {
    const rep = lintResourceHints(suboptimalHtml, {
      source: "examples/suboptimal.html",
      origin: "https://example.com",
    });
    assert.equal(rep.valid, false);
    const rules = new Set(rep.findings.map((f) => f.rule));
    for (const want of [
      "preconnect-self-origin",
      "preconnect-duplicate",
      "preconnect-excessive-count",
      "dns-prefetch-redundant",
      "deprecated-subresource-rel",
      "preload-missing-as",
      "preload-duplicate",
      "preload-fetchpriority-conflict",
      "preload-font-missing-crossorigin",
      "preload-font-legacy-format",
      "preload-invalid-as",
      "modulepreload-missing-href",
      "render-blocking-head-script",
      "font-face-missing-display",
      "lazy-loaded-lcp-candidate",
      "img-missing-dimensions",
    ]) {
      assert.ok(rules.has(want), `expected rule ${want}, got ${[...rules].join(", ")}`);
    }

    const gh = formatReport(rep, "github");
    assert.match(gh, /^::(error|warning|notice) file=examples\/suboptimal\.html,line=\d+::/m);
    const json = JSON.parse(formatReport(rep, "json"));
    assert.equal(json.valid, false);
  });

  it("flags preloaded image with loading=lazy and missing fetchpriority=high", () => {
    const html = `<html><head><link rel="preload" as="image" href="/banner.webp"></head><body><img src="/banner.webp" loading="lazy" width="800" height="400"></body></html>`;
    const rep = lintResourceHints(html);
    const rules = new Set(rep.findings.map((f) => f.rule));
    assert.ok(rules.has("lazy-loaded-lcp-candidate"));
    assert.ok(rules.has("missing-lcp-fetchpriority"));
  });

  it("runs CLI cleanly on stdin and optimal/suboptimal files", () => {
    const cli = join(root, "bin/cli.js");
    const out = execFileSync(process.execPath, [cli, "--strict", "examples/optimal.html"], {
      cwd: root,
      encoding: "utf8",
    });
    assert.match(out, /^PASS examples\/optimal\.html — score 100\/100 \(A\+\)/);

    const stdinOut = execFileSync(process.execPath, [cli, "--format", "json", "-"], {
      cwd: root,
      input: optimalHtml,
      encoding: "utf8",
    });
    assert.equal(JSON.parse(stdinOut).source, "stdin");

    let exitCode = 0;
    try {
      execFileSync(process.execPath, [cli, "--fail-below", "90", "examples/suboptimal.html"], {
        cwd: root,
        stdio: "pipe",
      });
    } catch (err) {
      exitCode = err.status;
    }
    assert.equal(exitCode, 1);
  });
});
