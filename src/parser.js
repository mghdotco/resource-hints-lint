/**
 * Lightweight, zero-dependency HTML tokenizer extracting <link>, <script>, <img>
 * tags (with 1-based line numbers and <head> tracking) and inline @font-face blocks.
 */

function countLinesUpTo(src, index) {
  let line = 1;
  for (let i = 0; i < index; i++) {
    if (src.charCodeAt(i) === 10) line++;
  }
  return line;
}

function parseAttributes(attrText) {
  const attrs = Object.create(null);
  let i = 0;
  const len = attrText.length;

  while (i < len) {
    while (i < len && /\s/.test(attrText[i])) i++;
    if (i >= len || attrText[i] === "/") break;

    const nameStart = i;
    while (i < len && !/[\s=/>]/.test(attrText[i])) i++;
    const name = attrText.slice(nameStart, i).toLowerCase();
    if (!name) {
      i++;
      continue;
    }

    while (i < len && /\s/.test(attrText[i])) i++;
    if (attrText[i] !== "=") {
      attrs[name] = true;
      continue;
    }

    i++; // skip '='
    while (i < len && /\s/.test(attrText[i])) i++;

    let value = "";
    if (attrText[i] === '"' || attrText[i] === "'") {
      const quote = attrText[i++];
      const valStart = i;
      while (i < len && attrText[i] !== quote) i++;
      value = attrText.slice(valStart, i);
      if (i < len) i++;
    } else {
      const valStart = i;
      while (i < len && !/[\s>]/.test(attrText[i])) i++;
      value = attrText.slice(valStart, i);
    }
    attrs[name] = decodeBasicEntities(value.trim());
  }

  return attrs;
}

function decodeBasicEntities(str) {
  return str
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">");
}

function extractFontFaces(css, baseLine) {
  const blocks = [];
  const regex = /@font-face\s*\{([^}]*)\}/gi;
  let match;
  while ((match = regex.exec(css)) !== null) {
    const offsetLines = countLinesUpTo(css, match.index) - 1;
    blocks.push({
      body: match[1],
      line: baseLine + offsetLines,
    });
  }
  return blocks;
}

/**
 * Parse an HTML string into structured resource-hint, script, image, and font-face entries.
 * @param {string} html
 */
export function parseHtml(html) {
  const src = String(html ?? "").replace(/^\uFEFF/, "");
  const links = [];
  const scripts = [];
  const images = [];
  const fontFaces = [];

  let i = 0;
  const len = src.length;
  let inHead = false;

  while (i < len) {
    const lt = src.indexOf("<", i);
    if (lt === -1) break;

    // Skip HTML comments.
    if (src.startsWith("<!--", lt)) {
      const end = src.indexOf("-->", lt + 4);
      i = end === -1 ? len : end + 3;
      continue;
    }

    // Skip doctype / declarations.
    if (src[lt + 1] === "!" || src[lt + 1] === "?") {
      const end = src.indexOf(">", lt + 2);
      i = end === -1 ? len : end + 1;
      continue;
    }

    const closeBracket = findTagEnd(src, lt + 1);
    if (closeBracket === -1) break;

    const rawTag = src.slice(lt + 1, closeBracket).trim();
    const line = countLinesUpTo(src, lt);
    i = closeBracket + 1;

    if (!rawTag) continue;

    if (rawTag[0] === "/") {
      const closeName = rawTag.slice(1).trim().split(/\s+/)[0]?.toLowerCase();
      if (closeName === "head") inHead = false;
      continue;
    }

    const selfClosing = rawTag.endsWith("/");
    const tagBody = selfClosing ? rawTag.slice(0, -1).trim() : rawTag;
    const wsIdx = tagBody.search(/\s/);
    const name = (wsIdx === -1 ? tagBody : tagBody.slice(0, wsIdx)).toLowerCase();
    const attrText = wsIdx === -1 ? "" : tagBody.slice(wsIdx + 1);
    const attrs = parseAttributes(attrText);

    if (name === "head") {
      inHead = !selfClosing;
    } else if (name === "body") {
      inHead = false;
    } else if (name === "link") {
      links.push({ name, attrs, line, inHead });
    } else if (name === "img") {
      images.push({ name, attrs, line, inHead });
    } else if (name === "script") {
      scripts.push({ name, attrs, line, inHead });
      if (!selfClosing) {
        const end = findRawTextClose(src, i, "script");
        i = end === -1 ? len : end;
      }
    } else if (name === "style" && !selfClosing) {
      const endOpen = src.slice(i);
      const closeMatch = /<\/style\s*>/i.exec(endOpen);
      const css = closeMatch ? endOpen.slice(0, closeMatch.index) : endOpen;
      fontFaces.push(...extractFontFaces(css, line));
      i = closeMatch ? i + closeMatch.index + closeMatch[0].length : len;
    }
  }

  return { links, scripts, images, fontFaces };
}

function findTagEnd(src, start) {
  let quote = null;
  for (let i = start; i < src.length; i++) {
    const ch = src[i];
    if (quote) {
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === ">") {
      return i;
    }
  }
  return -1;
}

function findRawTextClose(src, start, tagName) {
  const re = new RegExp(`</${tagName}\\s*>`, "gi");
  re.lastIndex = start;
  const match = re.exec(src);
  return match ? match.index + match[0].length : -1;
}
