/**
 * Safe, clean renderer for structured Notion-synced blocks.
 */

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
    const cleanUrl = url.trim();
    const isInternal = cleanUrl.startsWith("#");
    const isSafeHttp = /^https?:\/\//i.test(cleanUrl);
    if (!isInternal && !isSafeHttp) return label;
    if (isInternal) {
      return `<a href="${cleanUrl}" class="inline-link">${label}</a>`;
    }
    return `<a href="${cleanUrl}" target="_blank" rel="noopener noreferrer" class="inline-link">${label}</a>`;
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
  return blocks.map(renderBlock).join("\n");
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
        block.author ? ` <span class="quote-author">— ${escapeHtml(block.author)}</span>` : ""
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
      const inner = renderBlocks(block.blocks || []);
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
      const inner = renderBlocks(block.blocks || []);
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
        .map((colBlocks) => `<div class="notion-col">${renderBlocks(colBlocks)}</div>`)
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
        .map(
          (d) => `
          <a class="download-card" href="${escapeHtml(d.url)}" target="_blank" rel="noopener noreferrer">
            <span>
              <strong>${escapeHtml(d.label)}</strong>
              ${d.note ? `<br><small style="color:var(--ink-subtle);font-weight:400;">${escapeHtml(d.note)}</small>` : ""}
            </span>
            <span aria-hidden="true">📥</span>
          </a>
        `
        )
        .join("");
      return `<div class="downloads-grid">${items}</div>`;
    }

    case "image":
      return `<img class="notion-image" data-zoom-src="${escapeHtml(block.src)}" data-zoom-alt="${escapeHtml(block.alt || "Visual diagram")}" src="${escapeHtml(block.src)}" alt="${escapeHtml(block.alt || "Visual diagram")}" loading="lazy" />`;

    case "divider":
      return `<hr class="notion-divider" />`;

    default:
      return "";
  }
}
