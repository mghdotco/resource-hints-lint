import { parseHtml } from "./parser.js";

export const VALID_AS_VALUES = new Set([
  "audio",
  "document",
  "embed",
  "fetch",
  "font",
  "image",
  "object",
  "script",
  "style",
  "track",
  "video",
  "worker",
]);

const VALID_FETCH_PRIORITIES = new Set(["high", "low", "auto"]);
const GOOD_FONT_DISPLAY = new Set(["swap", "optional", "fallback"]);

function attrStr(attrs, key) {
  const val = attrs[key];
  return typeof val === "string" ? val : "";
}

function normalizeOrigin(raw) {
  try {
    return new URL(raw).origin.toLowerCase();
  } catch {
    return null;
  }
}

function letterGrade(score) {
  if (score >= 95) return "A+";
  if (score >= 90) return "A";
  if (score >= 80) return "B";
  if (score >= 70) return "C";
  if (score >= 60) return "D";
  return "F";
}

/**
 * Lint HTML resource hints, script loading attributes, image LCP/CLS traps,
 * and inline @font-face font-display declarations.
 */
export function lintResourceHints(html, options = {}) {
  const source = options.source ?? "input.html";
  const strict = Boolean(options.strict);
  const maxPreloads = options.maxPreloads ?? 6;
  const maxPreconnects = options.maxPreconnects ?? 4;
  const pageOrigin = options.origin ? normalizeOrigin(options.origin) : null;

  const doc = parseHtml(html);
  const findings = [];
  const add = (rule, severity, line, message, fix, impact) => {
    findings.push({ rule, severity, line, message, fix, impact });
  };

  let preloads = 0;
  let preconnects = 0;
  let dnsPrefetches = 0;
  let modulePreloads = 0;
  let hasHighPriority = false;

  const preloadedHrefs = new Set();
  const preloadedImages = new Set();
  const preconnectOrigins = new Set();
  const dnsPrefetchEntries = [];

  for (const link of doc.links) {
    const relTokens = attrStr(link.attrs, "rel")
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    const href = attrStr(link.attrs, "href");
    const fetchPriority = attrStr(link.attrs, "fetchpriority").toLowerCase();

    if (fetchPriority) {
      if (!VALID_FETCH_PRIORITIES.has(fetchPriority)) {
        add(
          "invalid-fetchpriority",
          "error",
          link.line,
          `Invalid fetchpriority "${fetchPriority}" on <link>.`,
          'Use "high", "low", or "auto".',
          8,
        );
      } else if (fetchPriority === "high") {
        hasHighPriority = true;
      }
    }

    if (relTokens.includes("subresource")) {
      add(
        "deprecated-subresource-rel",
        "warning",
        link.line,
        'Deprecated rel="subresource" is not supported by modern browsers.',
        'Replace with rel="preload" and an explicit `as` attribute.',
        5,
      );
    }

    if (relTokens.includes("preload")) {
      preloads++;
      const asVal = attrStr(link.attrs, "as").toLowerCase();
      const mimeType = attrStr(link.attrs, "type").toLowerCase();

      if (!href) {
        add(
          "preload-missing-href",
          "error",
          link.line,
          '<link rel="preload"> is missing an href attribute.',
          "Provide the exact resource URL to preload.",
          12,
        );
      } else if (preloadedHrefs.has(href)) {
        add(
          "preload-duplicate",
          "warning",
          link.line,
          `Duplicate preload for "${href}".`,
          "Keep only one <link rel=\"preload\"> declaration per resource URL.",
          6,
        );
      } else {
        preloadedHrefs.add(href);
        if (asVal === "image") preloadedImages.add(href);
      }

      if (!asVal) {
        add(
          "preload-missing-as",
          "error",
          link.line,
          `<link rel="preload"> for "${href || "(empty)"}" is missing the required \`as\` attribute.`,
          'Add an explicit `as` attribute (e.g., as="image", as="font", as="style", as="script").',
          15,
        );
      } else if (!VALID_AS_VALUES.has(asVal)) {
        add(
          "preload-invalid-as",
          "error",
          link.line,
          `Invalid preload \`as="${asVal}"\` destination.`,
          `Use a valid Fetch destination such as: ${[...VALID_AS_VALUES].join(", ")}.`,
          12,
        );
      }

      if (asVal === "font") {
        if (!("crossorigin" in link.attrs)) {
          add(
            "preload-font-missing-crossorigin",
            "error",
            link.line,
            `Font preload "${href}" is missing the \`crossorigin\` attribute (triggers double download).`,
            'Add `crossorigin` (even for same-origin fonts) and prefer WOFF2.',
            14,
          );
        }
        if (
          /\.(ttf|otf|eot)(\?|#|$)/i.test(href) ||
          (mimeType && mimeType !== "font/woff2")
        ) {
          add(
            "preload-font-legacy-format",
            "warning",
            link.line,
            `Font preload "${href}" uses a non-WOFF2 format (${mimeType || "legacy extension"}).`,
            'Convert and preload WOFF2 with `type="font/woff2"`.',
            5,
          );
        }
      }

      if (fetchPriority === "low") {
        add(
          "preload-fetchpriority-conflict",
          "warning",
          link.line,
          `Preloaded resource "${href}" has conflicting fetchpriority="low".`,
          'Remove preload if the resource is low priority, or raise fetchpriority to "high"/"auto".',
          6,
        );
      }
    }

    if (relTokens.includes("modulepreload")) {
      modulePreloads++;
      if (!href) {
        add(
          "modulepreload-missing-href",
          "error",
          link.line,
          '<link rel="modulepreload"> is missing an href attribute.',
          "Specify the ES module URL to preload.",
          10,
        );
      }
    }

    if (relTokens.includes("preconnect")) {
      preconnects++;
      const origin = normalizeOrigin(href);
      if (!origin || !/^https?:\/\//i.test(href)) {
        add(
          "preconnect-invalid-href",
          "error",
          link.line,
          `<link rel="preconnect"> href "${href}" must be an absolute http(s) origin.`,
          'Use an origin URL like "https://fonts.gstatic.com".',
          10,
        );
      } else {
        if (pageOrigin && origin === pageOrigin) {
          add(
            "preconnect-self-origin",
            "info",
            link.line,
            `Unnecessary preconnect to the document's own origin (${origin}).`,
            "Remove self-origin preconnects; the browser is already connected.",
            2,
          );
        }
        if (preconnectOrigins.has(origin)) {
          add(
            "preconnect-duplicate",
            "warning",
            link.line,
            `Duplicate preconnect to origin ${origin}.`,
            "Keep only one preconnect hint per third-party origin.",
            5,
          );
        } else {
          preconnectOrigins.add(origin);
        }
      }
    }

    if (relTokens.includes("dns-prefetch")) {
      dnsPrefetches++;
      const normalized = href.startsWith("//") ? `https:${href}` : href;
      const origin = normalizeOrigin(normalized);
      if (!origin) {
        add(
          "dns-prefetch-invalid-href",
          "warning",
          link.line,
          `<link rel="dns-prefetch"> href "${href}" is not a valid host/origin URL.`,
          'Use a valid origin like "https://cdn.example.com" or "//cdn.example.com".',
          5,
        );
      } else {
        dnsPrefetchEntries.push({ origin, line: link.line });
      }
    }
  }

  for (const dp of dnsPrefetchEntries) {
    if (preconnectOrigins.has(dp.origin)) {
      add(
        "dns-prefetch-redundant",
        "info",
        dp.line,
        `dns-prefetch for ${dp.origin} duplicates an active preconnect.`,
        "Keep dns-prefetch only if you intentionally need legacy fallback support.",
        1,
      );
    }
  }

  if (preloads > maxPreloads) {
    add(
      "preload-excessive-count",
      "warning",
      doc.links[0]?.line ?? 1,
      `Found ${preloads} preload hints (recommended budget: <= ${maxPreloads}).`,
      "Preload only LCP and critical render-path assets to avoid starving the browser queue.",
      8,
    );
  }

  if (preconnects > maxPreconnects) {
    add(
      "preconnect-excessive-count",
      "warning",
      doc.links[0]?.line ?? 1,
      `Found ${preconnects} preconnect hints (recommended budget: <= ${maxPreconnects}).`,
      "Limit preconnects to the top 2–4 critical third-party origins.",
      8,
    );
  }

  let headScripts = 0;
  for (const script of doc.scripts) {
    if (!script.inHead) continue;
    const src = attrStr(script.attrs, "src");
    const type = attrStr(script.attrs, "type").toLowerCase();
    if (!src) continue;
    headScripts++;

    const isModule = type === "module";
    const isDeferred = "defer" in script.attrs || "async" in script.attrs;
    const isDataBlock =
      type === "application/ld+json" ||
      type === "application/json" ||
      type === "importmap" ||
      type === "speculationrules";
    if (!isModule && !isDeferred && !isDataBlock) {
      add(
        "render-blocking-head-script",
        "warning",
        script.line,
        `External <script src="${src}"> in <head> blocks HTML parsing.`,
        "Add `defer`, `async`, or `type=\"module\"`, or move it before </body>.",
        10,
      );
    }
  }

  for (const img of doc.images) {
    const src = attrStr(img.attrs, "src");
    const loading = attrStr(img.attrs, "loading").toLowerCase();
    const fetchPriority = attrStr(img.attrs, "fetchpriority").toLowerCase();

    if (fetchPriority) {
      if (!VALID_FETCH_PRIORITIES.has(fetchPriority)) {
        add(
          "invalid-fetchpriority",
          "error",
          img.line,
          `Invalid fetchpriority="${fetchPriority}" on <img>.`,
          'Use "high", "low", or "auto".',
          8,
        );
      } else if (fetchPriority === "high") {
        hasHighPriority = true;
      }
    }

    if (loading === "lazy" && fetchPriority === "high") {
      add(
        "lazy-loaded-lcp-candidate",
        "error",
        img.line,
        `Image "${src}" sets both loading="lazy" and fetchpriority="high".`,
        'Remove loading="lazy" from above-the-fold LCP images.',
        15,
      );
    } else if (loading === "lazy" && src && preloadedImages.has(src)) {
      add(
        "lazy-loaded-lcp-candidate",
        "error",
        img.line,
        `Preloaded image "${src}" also has loading="lazy" on its <img> element.`,
        'Remove loading="lazy" so the preloaded LCP asset is painted immediately.',
        15,
      );
    }

    const hasWidth = "width" in img.attrs;
    const hasHeight = "height" in img.attrs;
    if (!hasWidth || !hasHeight) {
      add(
        "img-missing-dimensions",
        "warning",
        img.line,
        `Image "${src || "(inline)"}" is missing explicit width and/or height attributes (CLS risk).`,
        "Set intrinsic `width` and `height` (or CSS aspect-ratio) to reserve layout space.",
        6,
      );
    }
  }

  for (const ff of doc.fontFaces) {
    const displayMatch = /font-display\s*:\s*([a-z-]+)/i.exec(ff.body);
    if (!displayMatch) {
      add(
        "font-face-missing-display",
        "warning",
        ff.line,
        "@font-face block is missing `font-display` (risks invisible text / FOIT).",
        "Add `font-display: swap;` (or `optional` / `fallback`).",
        5,
      );
    } else if (!GOOD_FONT_DISPLAY.has(displayMatch[1].toLowerCase())) {
      add(
        "font-face-missing-display",
        "info",
        ff.line,
        `@font-face uses \`font-display: ${displayMatch[1]}\`, which can delay visible text.`,
        "Prefer `swap`, `optional`, or `fallback` for faster perceived render.",
        2,
      );
    }
  }

  if (preloadedImages.size > 0 && !hasHighPriority) {
    add(
      "missing-lcp-fetchpriority",
      "info",
      doc.links.find((l) => attrStr(l.attrs, "as").toLowerCase() === "image")?.line ?? 1,
      "Preloaded image found without fetchpriority=\"high\".",
      'Add `fetchpriority="high"` to your LCP image and its preload hint.',
      3,
    );
  }

  let penalty = 0;
  let errors = 0;
  let warnings = 0;
  let info = 0;
  for (const f of findings) {
    penalty += f.impact;
    if (f.severity === "error") errors++;
    else if (f.severity === "warning") warnings++;
    else info++;
  }

  const score = Math.max(0, Math.min(100, 100 - penalty));
  const valid = errors === 0 && (!strict || warnings === 0);

  return {
    source,
    score,
    grade: letterGrade(score),
    valid,
    errors,
    warnings,
    info,
    stats: {
      preloads,
      preconnects,
      dnsPrefetches,
      modulePreloads,
      images: doc.images.length,
      headScripts,
      fontFaces: doc.fontFaces.length,
    },
    findings,
  };
}
