/**
 * Sanitization, hyperlink formatting, and plain-text preview helpers for BNXmail Casbox messages.
 */

const DANGEROUS_ELEMENTS = new Set([
  "script",
  "style",
  "iframe",
  "object",
  "embed",
  "applet",
  "noscript",
  "svg",
  "math",
  "form",
  "input",
  "button",
  "textarea",
  "select",
  "option",
  "base",
  "meta",
  "link",
  "title",
  "head",
  "template",
]);

const ALLOWED_ELEMENTS = new Set([
  "p",
  "br",
  "div",
  "span",
  "b",
  "strong",
  "i",
  "em",
  "u",
  "s",
  "strike",
  "del",
  "ins",
  "blockquote",
  "pre",
  "code",
  "ul",
  "ol",
  "li",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "hr",
  "sub",
  "sup",
  "a",
  "img",
  "table",
  "thead",
  "tbody",
  "tr",
  "th",
  "td",
]);

const BLOCK_ELEMENT_TAGS = new Set([
  "p",
  "div",
  "ul",
  "ol",
  "li",
  "blockquote",
  "pre",
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "table",
  "hr",
]);

const ALLOWED_STYLE_PROPERTIES = new Set([
  "color",
  "background-color",
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "text-decoration",
  "text-decoration-line",
  "text-align",
  "margin",
  "margin-top",
  "margin-bottom",
  "margin-left",
  "padding",
  "padding-left",
  "list-style-type",
]);

const ALLOWED_QL_CLASSES = new Set([
  "ql-align-center",
  "ql-align-right",
  "ql-align-justify",
  "ql-indent-1",
  "ql-indent-2",
  "ql-indent-3",
  "ql-indent-4",
  "ql-indent-5",
  "ql-indent-6",
  "ql-indent-7",
  "ql-indent-8",
  "ql-font-serif",
  "ql-font-monospace",
  "ql-size-small",
  "ql-size-large",
  "ql-size-huge",
]);

const RICH_HTML_TAG_REGEX =
  /<\/?(p|br|div|span|b|strong|i|em|u|s|strike|del|ins|blockquote|pre|code|ul|ol|li|h[1-6]|hr|sub|sup|a|img|table|thead|tbody|tr|th|td)(?=[\s>/])/i;

const PLAIN_URL_REGEX = /((?:https?:\/\/|www\.)[^\s<>"'`]+)/gi;

export const escapeCasboxHtml = (text) => {
  if (typeof text !== "string") return "";
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
};

export const decodeBasicHtmlEntities = (str) => {
  if (typeof str !== "string") return "";
  return str
    .replace(/&#(\d+);?/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : "";
    })
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : "";
    })
    .replace(/&nbsp;/gi, " ")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&amp;/gi, "&");
};

/**
 * Checks whether an href string uses an explicitly allowed safe scheme.
 * Blocks javascript:, vbscript:, data:, file:, blob:, about:, and protocol-relative URLs.
 */
export const isSafeCasboxHref = (rawHref) => {
  if (typeof rawHref !== "string") return false;
  const decoded = decodeBasicHtmlEntities(rawHref).trim();
  if (!decoded) return false;

  // Remove ASCII control characters and whitespace before scheme inspection
  // eslint-disable-next-line no-control-regex
  const compact = decoded.replace(/[\u0000-\u0020\u007F]+/g, "");
  if (!compact || compact.startsWith("//")) return false;

  if (/^(javascript|vbscript|data|file|blob|about):/i.test(compact)) {
    return false;
  }

  if (/^https?:\/\/\S+/i.test(compact)) {
    return true;
  }

  if (/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+$/i.test(compact)) {
    return true;
  }

  if (/^tel:[+0-9().\-\s]+$/i.test(decoded)) {
    return true;
  }

  return false;
};

export const isSafeCasboxImageSrc = (rawSrc) => {
  if (typeof rawSrc !== "string") return false;
  const decoded = decodeBasicHtmlEntities(rawSrc).trim();
  if (!decoded) return false;
  // eslint-disable-next-line no-control-regex
  const compact = decoded.replace(/[\u0000-\u0020\u007F]+/g, "");
  if (/^https?:\/\/\S+/i.test(compact)) return true;
  // Allow raster data URIs only (never SVG or HTML)
  if (/^data:image\/(?:png|jpe?g|gif|webp);base64,[a-z0-9+/=]+$/i.test(compact)) {
    return true;
  }
  return false;
};

export const hasCasboxRichHtml = (content) => {
  if (typeof content !== "string" || !content) return false;
  return RICH_HTML_TAG_REGEX.test(content);
};

const sanitizeStyleValue = (rawStyle) => {
  if (typeof rawStyle !== "string" || !rawStyle.trim()) return "";
  const safeDeclarations = [];

  for (const part of rawStyle.split(";")) {
    const colonIndex = part.indexOf(":");
    if (colonIndex === -1) continue;

    const prop = part.slice(0, colonIndex).trim().toLowerCase();
    const val = part.slice(colonIndex + 1).trim();
    if (!prop || !val || !ALLOWED_STYLE_PROPERTIES.has(prop)) continue;

    if (/(?:expression|javascript|vbscript|data:|-moz-binding|@import|url\s*\()/i.test(val)) {
      continue;
    }

    safeDeclarations.push(`${prop}: ${val}`);
  }

  return safeDeclarations.join("; ");
};

const splitTrailingUrlPunctuation = (rawUrl) => {
  let cleanUrl = rawUrl;
  let trailing = "";

  while (/[.,;:!?'"\])}>]$/.test(cleanUrl)) {
    const lastChar = cleanUrl.slice(-1);
    if (lastChar === ")") {
      const openCount = (cleanUrl.match(/\(/g) || []).length;
      const closeCount = (cleanUrl.match(/\)/g) || []).length;
      if (closeCount <= openCount) break;
    }
    trailing = lastChar + trailing;
    cleanUrl = cleanUrl.slice(0, -1);
  }

  return { cleanUrl, trailing };
};

const linkifyPlainSegment = (text, { convertNewlines = true, forCompose = false } = {}) => {
  if (typeof text !== "string" || !text) return "";

  let html = "";
  let lastIndex = 0;
  PLAIN_URL_REGEX.lastIndex = 0;

  let match;
  while ((match = PLAIN_URL_REGEX.exec(text)) !== null) {
    const before = text.slice(lastIndex, match.index);
    html += escapeCasboxHtml(before);

    const { cleanUrl, trailing } = splitTrailingUrlPunctuation(match[0]);
    const hrefCandidate = /^https?:\/\//i.test(cleanUrl) ? cleanUrl : `https://${cleanUrl}`;

    if (cleanUrl && isSafeCasboxHref(hrefCandidate)) {
      const escapedHref = escapeCasboxHtml(hrefCandidate);
      const escapedLabel = escapeCasboxHtml(cleanUrl);
      const classAttr = forCompose ? "" : ' class="casbox-link"';
      html += `<a href="${escapedHref}" target="_blank" rel="noopener noreferrer"${classAttr}>${escapedLabel}</a>`;
    } else {
      html += escapeCasboxHtml(cleanUrl);
    }

    html += escapeCasboxHtml(trailing);
    lastIndex = match.index + match[0].length;
  }

  html += escapeCasboxHtml(text.slice(lastIndex));

  if (convertNewlines) {
    html = html.replace(/\r?\n/g, "<br />");
  }

  return html;
};

const isWebUrl = (href) => /^https?:\/\//i.test((href || "").trim());

const sanitizeDomNode = (doc, node, options) => {
  const { addLinkClass = false, insideLinkOrCode = false, convertInlineNewlines = false } = options;

  if (node.nodeType === 3) {
    // Text node
    const text = node.nodeValue || "";
    if (!text) return null;

    if (!insideLinkOrCode && (PLAIN_URL_REGEX.test(text) || (convertInlineNewlines && /\r?\n/.test(text)))) {
      PLAIN_URL_REGEX.lastIndex = 0;
      const span = doc.createElement("span");
      span.innerHTML = linkifyPlainSegment(text, {
        convertNewlines: convertInlineNewlines,
        forCompose: !addLinkClass,
      });
      const frag = doc.createDocumentFragment();
      while (span.firstChild) {
        frag.appendChild(span.firstChild);
      }
      return frag;
    }

    return doc.createTextNode(text);
  }

  if (node.nodeType !== 1) {
    return null;
  }

  const tag = node.tagName.toLowerCase();

  if (DANGEROUS_ELEMENTS.has(tag)) {
    return null;
  }

  if (!ALLOWED_ELEMENTS.has(tag)) {
    const frag = doc.createDocumentFragment();
    Array.from(node.childNodes).forEach((child) => {
      const cleaned = sanitizeDomNode(doc, child, options);
      if (cleaned) frag.appendChild(cleaned);
    });
    return frag;
  }

  if (tag === "a") {
    const rawHref = node.getAttribute("href") || "";
    const trimmedHref = decodeBasicHtmlEntities(rawHref).trim();

    if (!isSafeCasboxHref(trimmedHref)) {
      // Unwrap unsafe or empty links while keeping visible display text
      const frag = doc.createDocumentFragment();
      Array.from(node.childNodes).forEach((child) => {
        const cleaned = sanitizeDomNode(doc, child, { ...options, insideLinkOrCode: true });
        if (cleaned) frag.appendChild(cleaned);
      });
      return frag;
    }

    const cleanA = doc.createElement("a");
    cleanA.setAttribute("href", trimmedHref);

    if (isWebUrl(trimmedHref)) {
      cleanA.setAttribute("target", "_blank");
      cleanA.setAttribute("rel", "noopener noreferrer");
    }

    if (addLinkClass) {
      cleanA.setAttribute("class", "casbox-link");
    }

    Array.from(node.childNodes).forEach((child) => {
      const cleaned = sanitizeDomNode(doc, child, { ...options, insideLinkOrCode: true });
      if (cleaned) cleanA.appendChild(cleaned);
    });

    if (!cleanA.textContent && !cleanA.querySelector("img")) {
      return null;
    }

    return cleanA;
  }

  if (tag === "img") {
    const rawSrc = node.getAttribute("src") || "";
    if (!isSafeCasboxImageSrc(rawSrc)) {
      return null;
    }
    const cleanImg = doc.createElement("img");
    cleanImg.setAttribute("src", rawSrc.trim());
    const alt = node.getAttribute("alt");
    if (alt) cleanImg.setAttribute("alt", alt);
    const width = node.getAttribute("width");
    if (width && /^\d+(?:px|%)?$/.test(width.trim())) cleanImg.setAttribute("width", width.trim());
    const height = node.getAttribute("height");
    if (height && /^\d+(?:px|%)?$/.test(height.trim())) cleanImg.setAttribute("height", height.trim());
    const style = sanitizeStyleValue(node.getAttribute("style") || "");
    if (style) cleanImg.setAttribute("style", style);
    return cleanImg;
  }

  const cleanEl = doc.createElement(tag);

  const safeStyle = sanitizeStyleValue(node.getAttribute("style") || "");
  if (safeStyle) {
    cleanEl.setAttribute("style", safeStyle);
  }

  const rawClass = node.getAttribute("class") || "";
  if (rawClass) {
    const keptClasses = rawClass
      .split(/\s+/)
      .filter((cls) => ALLOWED_QL_CLASSES.has(cls));
    if (keptClasses.length > 0) {
      cleanEl.setAttribute("class", keptClasses.join(" "));
    }
  }

  const nextInsideLinkOrCode = insideLinkOrCode || tag === "pre" || tag === "code";
  Array.from(node.childNodes).forEach((child) => {
    const cleaned = sanitizeDomNode(doc, child, {
      ...options,
      insideLinkOrCode: nextInsideLinkOrCode,
    });
    if (cleaned) cleanEl.appendChild(cleaned);
  });

  return cleanEl;
};

/**
 * Pure-JS attribute/tag sanitizer fallback for non-DOM environments (e.g., Node tests / SSR).
 */
const sanitizeHtmlFallback = (rawHtml, { addLinkClass = false, convertInlineNewlines = false } = {}) => {
  if (typeof rawHtml !== "string" || !rawHtml) return "";

  let cleaned = rawHtml
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<iframe\b[^>]*>[\s\S]*?<\/iframe>/gi, "")
    .replace(/<object\b[^>]*>[\s\S]*?<\/object>/gi, "")
    .replace(/<embed\b[^>]*\/?>/gi, "")
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, "")
    .replace(/<form\b[^>]*>[\s\S]*?<\/form>/gi, "");

  // Process anchor tags carefully while preserving inner display text
  cleaned = cleaned.replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (_, attrs, inner) => {
    const hrefMatch =
      attrs.match(/\bhref\s*=\s*"([^"]*)"/i) ||
      attrs.match(/\bhref\s*=\s*'([^']*)'/i) ||
      attrs.match(/\bhref\s*=\s*([^\s>]+)/i);

    const decodedHref = decodeBasicHtmlEntities(hrefMatch ? hrefMatch[1] : "").trim();
    const safeInner = sanitizeHtmlFallback(inner, { addLinkClass, convertInlineNewlines: false });

    if (!isSafeCasboxHref(decodedHref)) {
      return safeInner;
    }

    const escapedHref = escapeCasboxHtml(decodedHref);
    const targetAttrs = isWebUrl(decodedHref) ? ' target="_blank" rel="noopener noreferrer"' : "";
    const classAttr = addLinkClass ? ' class="casbox-link"' : "";
    return `<a href="${escapedHref}"${targetAttrs}${classAttr}>${safeInner}</a>`;
  });

  // Strip unsafe tags and unsafe attributes on surviving allowed tags
  cleaned = cleaned.replace(/<\/?([a-z][a-z0-9]*)\b([^>]*)>/gi, (full, tagName, attrs) => {
    const tag = tagName.toLowerCase();
    if (!ALLOWED_ELEMENTS.has(tag)) return "";
    if (full.startsWith("</")) return `</${tag}>`;
    if (tag === "a") return full; // already processed above
    if (tag === "br" || tag === "hr") return `<${tag} />`;

    if (tag === "img") {
      const srcMatch =
        attrs.match(/\bsrc\s*=\s*"([^"]*)"/i) ||
        attrs.match(/\bsrc\s*=\s*'([^']*)'/i);
      const rawSrc = srcMatch ? srcMatch[1] : "";
      if (!isSafeCasboxImageSrc(rawSrc)) return "";
      return `<img src="${escapeCasboxHtml(rawSrc.trim())}" />`;
    }

    const styleMatch =
      attrs.match(/\bstyle\s*=\s*"([^"]*)"/i) ||
      attrs.match(/\bstyle\s*=\s*'([^']*)'/i);
    const safeStyle = styleMatch ? sanitizeStyleValue(styleMatch[1]) : "";
    return safeStyle ? `<${tag} style="${escapeCasboxHtml(safeStyle)}">` : `<${tag}>`;
  });

  if (convertInlineNewlines) {
    cleaned = cleaned.replace(/\r?\n/g, "<br />");
  }

  return cleaned;
};

const hasBlockHtmlTags = (html) =>
  /<(p|div|ul|ol|li|blockquote|pre|h[1-6]|table|hr)(?=[\s>/])/i.test(html || "");

/**
 * Sanitizes rich-text HTML composed in Quill before sending a Casbox message.
 * Preserves valid hyperlinks (`href`, custom display text), rich text, and safe styles.
 */
export const sanitizeOutgoingCasboxHtml = (rawHtml) => {
  if (typeof rawHtml !== "string" || !rawHtml) return "";

  if (typeof DOMParser !== "undefined") {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(rawHtml, "text/html");
      const container = doc.createElement("div");

      Array.from(doc.body.childNodes).forEach((child) => {
        const cleaned = sanitizeDomNode(doc, child, {
          addLinkClass: false,
          insideLinkOrCode: false,
          convertInlineNewlines: false,
        });
        if (cleaned) container.appendChild(cleaned);
      });

      return container.innerHTML.trim();
    } catch (e) {
      // Fallback below
    }
  }

  return sanitizeHtmlFallback(rawHtml, { addLinkClass: false, convertInlineNewlines: false }).trim();
};

/**
 * Formats any Casbox message body (rich HTML, mixed text+HTML, or plain text with URLs)
 * into sanitized HTML with clickable blue underlined external links opening in a new tab.
 */
export const formatCasboxMessageHtml = (rawBody) => {
  if (typeof rawBody !== "string" || !rawBody) return "";

  if (!hasCasboxRichHtml(rawBody)) {
    // Even if there are no safe tags, strip raw dangerous blocks (e.g. literal <script> strings) safely by escaping
    return linkifyPlainSegment(rawBody, { convertNewlines: true, forCompose: false });
  }

  const convertInlineNewlines = !hasBlockHtmlTags(rawBody);

  if (typeof DOMParser !== "undefined") {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(rawBody, "text/html");
      const container = doc.createElement("div");

      Array.from(doc.body.childNodes).forEach((child) => {
        const cleaned = sanitizeDomNode(doc, child, {
          addLinkClass: true,
          insideLinkOrCode: false,
          convertInlineNewlines,
        });
        if (cleaned) container.appendChild(cleaned);
      });

      return container.innerHTML;
    } catch (e) {
      // Fallback below
    }
  }

  return sanitizeHtmlFallback(rawBody, {
    addLinkClass: true,
    convertInlineNewlines,
  });
};

/**
 * Extracts clean readable plain text from Casbox HTML or plain text without raw HTML markup.
 * Preserves link display text cleanly for previews, notifications, search, and reply quotes.
 */
export const extractCasboxPlainText = (rawBody) => {
  if (typeof rawBody !== "string" || !rawBody) return "";
  const trimmed = rawBody.trim();
  if (!trimmed) return "";

  if (!/<[a-z/!][^>]*>/i.test(trimmed)) {
    return decodeBasicHtmlEntities(trimmed).replace(/\s+/g, " ").trim();
  }

  if (typeof DOMParser !== "undefined") {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(trimmed, "text/html");
      doc.querySelectorAll("script, style, noscript, svg").forEach((el) => el.remove());
      doc.querySelectorAll("br").forEach((br) => br.replaceWith(" "));
      doc.querySelectorAll("p, div, li, blockquote, tr, h1, h2, h3, h4, h5, h6").forEach((block) => {
        block.append(" ");
      });
      const text = doc.body.textContent || "";
      return text.replace(/\s+/g, " ").trim();
    } catch (e) {
      // Fallback below
    }
  }

  const stripped = trimmed
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/(p|div|li|tr|blockquote|h[1-6])>/gi, " ")
    .replace(/<[^>]+>/g, " ");

  return decodeBasicHtmlEntities(stripped).replace(/\s+/g, " ").trim();
};

/**
 * Returns true when composed HTML contains meaningful visible text or safe inline media.
 */
export const hasCasboxVisibleContent = (rawHtml) => {
  if (typeof rawHtml !== "string" || !rawHtml.trim()) return false;
  if (extractCasboxPlainText(rawHtml).length > 0) return true;
  return /<(img|hr)\b/i.test(sanitizeOutgoingCasboxHtml(rawHtml));
};

/**
 * Prepares a Casbox message body for loading into the FloatingCompose Quill editor
 * (e.g., when forwarding from the detail view), preserving hyperlinks and formatting.
 */
export const prepareCasboxForwardBodyForCompose = (rawBody) => {
  if (typeof rawBody !== "string" || !rawBody.trim()) return "";

  if (!hasCasboxRichHtml(rawBody)) {
    const linked = linkifyPlainSegment(rawBody, { convertNewlines: false, forCompose: true });
    return linked
      .split(/\r?\n/)
      .map((line) => (line ? `<p>${line}</p>` : "<p><br></p>"))
      .join("");
  }

  return sanitizeOutgoingCasboxHtml(rawBody);
};
