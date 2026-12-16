/**
 * Safe, clean renderer for structured Notion-synced blocks.
 * Uses local vendored DOMPurify + strict URL scheme allowlisting.
 */

import DOMPurify from "./vendor/purify.es.mjs";

let sanitizerHookConfigured = false;
function ensureSanitizerHook() {
  if (sanitizerHookConfigured) return;
  sanitizerHookConfigured = true;
  DOMPurify.addHook("uponSanitizeAttribute", (node, data) => {
    const attr = (data.attrName || "").toLowerCase();
    const val = String(data.attrValue || "").trim();
    if (node.tagName === "IFRAME" && attr === "src") {
      if (!/^https:\/\/www\.youtube\.com\/embed\/[a-zA-Z0-9_-]{11}(\?[^#\s]*)?$/.test(val)) {
        data.keepAttr = false;
      }
      return;
    }
    if (attr === "href" || attr === "src" || attr === "data-zoom-src") {
      if (/^(javascript|data|vbscript):/i.test(val) || val.startsWith("//")) {
        data.keepAttr = false;
      }
    }
  });
}

export function safeUrl(url) {
  const raw = String(url ?? "").trim();
  if (!raw) return "";
  if (/^#[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_.-]+)*$/.test(raw)) return raw;
  if (raw.startsWith("//")) return "";
  if (
    raw.startsWith("./") ||
    raw.startsWith("assets/") ||
    (raw.startsWith("/") && !raw.startsWith("//"))
  ) {
    return raw;
  }
  if (/^https?:\/\/[^\s"'<>]+$/i.test(raw)) return raw;
  return "";
}

export function sanitizeHtml(html) {
  ensureSanitizerHook();
  return DOMPurify.sanitize(String(html ?? ""), {
    ADD_TAGS: ["iframe"],
    ADD_ATTR: [
      "allow",
      "allowfullscreen",
      "loading",
      "target",
      "rel",
      "data-zoom-src",
      "data-zoom-alt",
      "aria-hidden"
    ]
  });
}

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Formats safe markdown-style inline tokens: **bold**, *italic*, `code`, [label](url).
 */
export function formatInline(raw) {
  let out = escapeHtml(raw);
  // Links: [label](url)
  out = out.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, url) => {
    const cleanUrl = safeUrl(url);
    if (!cleanUrl) return label;
    if (cleanUrl.startsWith("#")) {
      return `<a href="${escapeHtml(cleanUrl)}" class="inline-link">${label}</a>`;
    }
    return `<a href="${escapeHtml(cleanUrl)}" target="_blank" rel="noopener noreferrer" class="inline-link">${label}</a>`;
  });
  // Bold **...**
  out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  // Italic *...*
  out = out.replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>");
  // Code `...`
  out = out.replace(/`([^`]+)`/g, "<code>$1</code>");
  return out;
}

export function extractYouTubeId(urlOrId) {
  if (!urlOrId) return "";
  if (/^[a-zA-Z0-9_-]{11}$/.test(urlOrId)) return urlOrId;
  try {
    const u = new URL(urlOrId);
    if (u.hostname.includes("youtu.be")) {
      return u.pathname.replace("/", "").slice(0, 11);
    }
    const v = u.searchParams.get("v");
    if (v) return v.slice(0, 11);
  } catch {
    return "";
  }
  return "";
}

export function renderBlocks(blocks = []) {
  if (!Array.isArray(blocks) || blocks.length === 0) return "";
  return sanitizeHtml(blocks.map(renderBlock).join("\n"));
}

function renderBlock(block) {
  if (!block || !block.type) return "";

  switch (block.type) {
    case "heading": {
      const lvl = [1, 2, 3].includes(block.level) ? block.level : 2;
      return `<h${lvl}>${formatInline(block.text)}</h${lvl}>`;
    }

    case "paragraph":
      return `<p>${formatInline(block.text)}</p>`;

    case "quote":
      return `<blockquote class="notion-quote">${formatInline(block.text)}${
        block.author ? ` <span class="quote-author">- ${escapeHtml(block.author)}</span>` : ""
      }</blockquote>`;

    case "list": {
      const tag = block.ordered ? "ol" : "ul";
      const items = (block.items || [])
        .map((item) => `<li>${formatInline(item)}</li>`)
        .join("");
      return `<${tag}>${items}</${tag}>`;
    }

    case "callout": {
      const color = escapeHtml(block.color || "gray");
      const icon = escapeHtml(block.icon || "💡");
      const titleHtml = block.title ? `<strong>${formatInline(block.title)}</strong>` : "";
      const inner = (block.blocks || []).map(renderBlock).join("\n");
      return `
        <div class="notion-callout ${color}">
          <span class="callout-icon" aria-hidden="true">${icon}</span>
          <div class="callout-content">
            ${titleHtml}
            ${inner}
          </div>
        </div>
      `;
    }

    case "toggle": {
      const color = block.color ? ` ${escapeHtml(block.color)}` : "";
      const inner = (block.blocks || []).map(renderBlock).join("\n");
      return `
        <details class="notion-toggle${color}">
          <summary>${formatInline(block.title || "Details")}</summary>
          <div class="notion-toggle-body">${inner}</div>
        </details>
      `;
    }

    case "table": {
      const headers = (block.headers || [])
        .map((h) => `<th>${formatInline(h)}</th>`)
        .join("");
      const rows = (block.rows || [])
        .map(
          (row) =>
            `<tr>${row.map((cell) => `<td>${formatInline(cell)}</td>`).join("")}</tr>`
        )
        .join("");
      return `
        <div class="table-scroll">
          <table class="notion-table">
            ${headers ? `<thead><tr>${headers}</tr></thead>` : ""}
            <tbody>${rows}</tbody>
          </table>
        </div>
      `;
    }

    case "columns": {
      const cols = (block.items || [])
        .map((colBlocks) => `<div class="notion-col">${(colBlocks || []).map(renderBlock).join("\n")}</div>`)
        .join("");
      return `<div class="notion-columns">${cols}</div>`;
    }

    case "video": {
      const ytId = extractYouTubeId(block.youtubeId || block.url);
      if (!ytId) return "";
      return `
        <div class="video-frame">
          <iframe
            src="https://www.youtube.com/embed/${escapeHtml(ytId)}"
            title="${escapeHtml(block.title || "Product Training Video")}"
            loading="lazy"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
            allowfullscreen
          ></iframe>
        </div>
      `;
    }

    case "downloads": {
      const items = (block.items || [])
        .map((d) => {
          const href = safeUrl(d.url);
          if (!href) return "";
          return `
          <a class="download-card" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">
            <span>
              <strong>${escapeHtml(d.label)}</strong>
              ${d.note ? `<br><small style="color:var(--ink-subtle);font-weight:400;">${escapeHtml(d.note)}</small>` : ""}
            </span>
            <span aria-hidden="true">📥</span>
          </a>
        `;
        })
        .join("");
      return `<div class="downloads-grid">${items}</div>`;
    }

    case "image": {
      const src = safeUrl(block.src);
      if (!src) return "";
      return `<img class="notion-image" data-zoom-src="${escapeHtml(src)}" data-zoom-alt="${escapeHtml(block.alt || "Visual diagram")}" src="${escapeHtml(src)}" alt="${escapeHtml(block.alt || "Visual diagram")}" loading="lazy" />`;
    }

    case "divider":
      return `<hr class="notion-divider" />`;

    default:
      return "";
  }
}
