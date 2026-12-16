/**
 * Zero-dependency Notion -> GitHub Pages Sync Script (Node 20+)
 *
 * Pulls ONLY "✅ Live" pages from the active Icon Legacy : Knowledge Hub
 * (ignoring "🚧 Coming Soon", "🗄 Hidden", and v2 Prototype pages),
 * downloads Notion-hosted images locally into ./assets/notion/ so links
 * never expire, and writes ./data/hub-content.json.
 */

import fs from "node:fs/promises";
import path from "node:path";

const NOTION_TOKEN = process.env.NOTION_TOKEN;
const NOTION_VERSION = "2022-06-28";

const HUB_DB_ID = "39358ebd289182babdfe81d702902ebe";
const PRODUCTS_DB_ID = "3b458ebd289180398eb0f3663da5c40f";
const CONCEPTS_DB_ID = "65258ebd2891820097d4018864629669";

const ROOT_DIR = process.cwd();
const DATA_PATH = path.join(ROOT_DIR, "data", "hub-content.json");
const ASSETS_DIR = path.join(ROOT_DIR, "assets", "notion");

if (!NOTION_TOKEN) {
  console.error("Missing NOTION_TOKEN environment variable. Skipping sync.");
  process.exit(1);
}

async function notionRequest(endpoint, method = "GET", body = null) {
  const res = await fetch(`https://api.notion.com/v1${endpoint}`, {
    method,
    headers: {
      Authorization: `Bearer ${NOTION_TOKEN}`,
      "Notion-Version": NOTION_VERSION,
      "Content-Type": "application/json"
    },
    body: body ? JSON.stringify(body) : undefined
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Notion API ${method} ${endpoint} failed (${res.status}): ${errText}`);
  }
  return res.json();
}

async function queryDatabase(dbId, filter = undefined) {
  const results = [];
  let cursor = undefined;
  do {
    const payload = { page_size: 100 };
    if (filter) payload.filter = filter;
    if (cursor) payload.start_cursor = cursor;
    const data = await notionRequest(`/databases/${dbId}/query`, "POST", payload);
    results.push(...(data.results || []));
    cursor = data.has_more ? data.next_cursor : undefined;
  } while (cursor);
  return results;
}

async function getBlockChildren(blockId) {
  const blocks = [];
  let cursor = undefined;
  do {
    const q = cursor ? `?page_size=100&start_cursor=${encodeURIComponent(cursor)}` : "?page_size=100";
    const data = await notionRequest(`/blocks/${blockId}/children${q}`);
    for (const b of data.results || []) {
      if (b.has_children && b.type !== "child_database" && b.type !== "child_page") {
        b._children = await getBlockChildren(b.id);
      }
      blocks.push(b);
    }
    cursor = data.has_more ? data.next_cursor : undefined;
  } while (cursor);
  return blocks;
}

function richTextToMarkdown(richText = []) {
  return richText
    .map((t) => {
      let text = t.plain_text || "";
      if (!text) return "";
      if (t.annotations?.code) text = `\`${text}\``;
      if (t.annotations?.bold) text = `**${text}**`;
      if (t.annotations?.italic) text = `*${text}*`;
      const href = t.href || t.text?.link?.url;
      if (href) {
        text = `[${text}](${href})`;
      }
      return text;
    })
    .join("");
}

function mapColor(notionColor = "default") {
  const c = String(notionColor).replace("_background", "");
  const allowed = ["green", "blue", "yellow", "purple", "orange", "red", "pink", "gray"];
  return allowed.includes(c) ? c : "gray";
}

function extractYouTubeId(url = "") {
  const m = String(url).match(/(?:youtu\.be\/|v=|\/embed\/)([a-zA-Z0-9_-]{11})/);
  return m ? m[1] : "";
}

async function downloadNotionImage(url, blockId) {
  try {
    await fs.mkdir(ASSETS_DIR, { recursive: true });
    const res = await fetch(url);
    if (!res.ok) return "";
    const contentType = res.headers.get("content-type") || "image/png";
    let ext = "png";
    if (contentType.includes("svg")) ext = "svg";
    else if (contentType.includes("jpeg") || contentType.includes("jpg")) ext = "jpg";
    else if (contentType.includes("webp")) ext = "webp";
    else if (contentType.includes("gif")) ext = "gif";

    const filename = `${blockId.replace(/-/g, "")}.${ext}`;
    const filePath = path.join(ASSETS_DIR, filename);
    const buffer = Buffer.from(await res.arrayBuffer());
    await fs.writeFile(filePath, buffer);
    return `./assets/notion/${filename}`;
  } catch (err) {
    console.warn(`Could not download image for ${blockId}:`, err.message);
    return "";
  }
}

async function convertBlocks(notionBlocks = []) {
  const out = [];
  let pendingList = null;

  const flushList = () => {
    if (pendingList) {
      out.push(pendingList);
      pendingList = null;
    }
  };

  for (const b of notionBlocks) {
    const t = b.type;
    const data = b[t] || {};

    if (t === "bulleted_list_item" || t === "numbered_list_item") {
      const ordered = t === "numbered_list_item";
      if (!pendingList || pendingList.ordered !== ordered) {
        flushList();
        pendingList = { type: "list", ordered, items: [] };
      }
      const line = richTextToMarkdown(data.rich_text);
      if (line) pendingList.items.push(line);
      continue;
    }
    flushList();

    if (t === "heading_1" || t === "heading_2" || t === "heading_3") {
      const level = Number(t.split("_")[1]);
      const text = richTextToMarkdown(data.rich_text);
      if (data.is_toggleable && b._children?.length) {
        out.push({
          type: "toggle",
          title: text,
          color: mapColor(data.color),
          blocks: await convertBlocks(b._children)
        });
      } else if (text) {
        out.push({ type: "heading", level, text });
      }
    } else if (t === "paragraph") {
      const text = richTextToMarkdown(data.rich_text);
      if (text.trim()) out.push({ type: "paragraph", text });
    } else if (t === "quote") {
      const text = richTextToMarkdown(data.rich_text);
      if (text.trim()) out.push({ type: "quote", text });
    } else if (t === "callout") {
      const text = richTextToMarkdown(data.rich_text);
      const children = b._children ? await convertBlocks(b._children) : [];
      if (text) children.unshift({ type: "paragraph", text });
      out.push({
        type: "callout",
        icon: data.icon?.emoji || "💡",
        color: mapColor(data.color),
        blocks: children
      });
    } else if (t === "toggle") {
      out.push({
        type: "toggle",
        title: richTextToMarkdown(data.rich_text) || "Details",
        color: mapColor(data.color),
        blocks: b._children ? await convertBlocks(b._children) : []
      });
    } else if (t === "column_list" && b._children?.length) {
      const colItems = [];
      for (const col of b._children) {
        colItems.push(col._children ? await convertBlocks(col._children) : []);
      }
      out.push({ type: "columns", items: colItems });
    } else if (t === "table" && b._children?.length) {
      const rows = b._children.map((r) =>
        (r.table_row?.cells || []).map((cell) => richTextToMarkdown(cell))
      );
      const hasHeader = Boolean(data.has_column_header);
      out.push({
        type: "table",
        headers: hasHeader && rows.length ? rows[0] : [],
        rows: hasHeader ? rows.slice(1) : rows
      });
    } else if (t === "video") {
      const url = data.external?.url || data.file?.url || "";
      const ytId = extractYouTubeId(url);
      if (ytId) out.push({ type: "video", youtubeId: ytId, url });
    } else if (t === "image") {
      if (data.type === "external" && data.external?.url) {
        out.push({ type: "image", src: data.external.url, alt: "Lesson visual" });
      } else if (data.type === "file" && data.file?.url) {
        const localSrc = await downloadNotionImage(data.file.url, b.id);
        if (localSrc) out.push({ type: "image", src: localSrc, alt: "Lesson visual" });
      }
    } else if (t === "divider") {
      out.push({ type: "divider" });
    }
  }
  flushList();
  return out;
}

function slugify(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function getTitleProp(props) {
  for (const val of Object.values(props || {})) {
    if (val?.type === "title") {
      return (val.title || []).map((t) => t.plain_text).join("").trim();
    }
  }
  return "Untitled";
}

function getTextProp(prop) {
  if (!prop) return "";
  if (prop.type === "rich_text") return prop.rich_text.map((t) => t.plain_text).join("").trim();
  if (prop.type === "select") return prop.select?.name || "";
  if (prop.type === "status") return prop.status?.name || "";
  return "";
}

async function run() {
  const existingRaw = await fs.readFile(DATA_PATH, "utf8");
  const existing = JSON.parse(existingRaw);

  const liveHubPages = await queryDatabase(HUB_DB_ID, {
    property: "Status",
    select: { equals: "✅ Live" }
  });

  const existingModulesByNotionId = new Map(
    (existing.modules || []).map((m) => [m.notionId?.replace(/-/g, ""), m])
  );

  const syncedModules = [];
  for (const page of liveHubPages) {
    const cleanId = page.id.replace(/-/g, "");
    const title = getTitleProp(page.properties);
    const slug = slugify(title);
    const prev = existingModulesByNotionId.get(cleanId);
    const rawBlocks = await getBlockChildren(page.id);
    const blocks = await convertBlocks(rawBlocks);

    const coverUrl = page.cover?.external?.url || page.cover?.file?.url || "";
    let image = prev?.image || "";
    if (coverUrl) {
      const downloaded = await downloadNotionImage(coverUrl, `hub-cover-${prev?.slug || slug}`);
      if (downloaded) image = downloaded;
    }

    const modEntry = {
      id: prev?.id || slug,
      notionId: page.id,
      slug: prev?.slug || slug,
      title,
      status: "✅ Live",
      icon: page.icon?.emoji || prev?.icon || "📘",
      order: prev?.order ?? syncedModules.length + 1,
      track: prev?.track || "Knowledge Hub",
      summary: prev?.summary || `${title} - synced live from Icon Legacy Notion.`,
      nextSlug: prev?.nextSlug || "",
      blocks
    };
    if (image) modEntry.image = image;
    syncedModules.push(modEntry);
  }
  syncedModules.sort((a, b) => a.order - b.order);

  // Sync Product Academy items
  const productPages = await queryDatabase(PRODUCTS_DB_ID);
  const existingProductsByNotionId = new Map(
    (existing.products || []).map((p) => [p.notionId?.replace(/-/g, ""), p])
  );
  const syncedProducts = [];
  for (const page of productPages) {
    const cleanId = page.id.replace(/-/g, "");
    const name = getTitleProp(page.properties);
    const segment = getTextProp(page.properties?.Segment) || "Takaful";
    const prev = existingProductsByNotionId.get(cleanId);
    const rawBlocks = await getBlockChildren(page.id);
    const blocks = await convertBlocks(rawBlocks);
    const firstVideo = blocks.find((b) => b.type === "video");

    syncedProducts.push({
      id: prev?.id || slugify(name),
      notionId: page.id,
      slug: prev?.slug || slugify(name),
      name,
      segment,
      summary: prev?.summary || `${name} (${segment})`,
      youtubeId: firstVideo?.youtubeId || prev?.youtubeId || "",
      downloads: prev?.downloads || [],
      blocks
    });
  }

  // Sync Concept Selling items
  const conceptPages = await queryDatabase(CONCEPTS_DB_ID);
  const existingConceptsByNotionId = new Map(
    (existing.concepts || []).map((c) => [c.notionId?.replace(/-/g, ""), c])
  );
  const syncedConcepts = [];
  for (const page of conceptPages) {
    const cleanId = page.id.replace(/-/g, "");
    const name = getTitleProp(page.properties);
    const bestFor = getTextProp(page.properties?.["Best For"]) || "Concept";
    const keyQuestion = getTextProp(page.properties?.["Key Question"]) || "";
    const prev = existingConceptsByNotionId.get(cleanId);
    const rawBlocks = await getBlockChildren(page.id);
    const blocks = await convertBlocks(rawBlocks);

    syncedConcepts.push({
      id: prev?.id || slugify(name),
      notionId: page.id,
      slug: prev?.slug || slugify(name),
      name,
      bestFor,
      keyQuestion,
      category: prev?.category || "Sales Concepts",
      isStarter: Boolean(prev?.isStarter),
      blocks
    });
  }

  const nextOutput = {
    meta: {
      ...existing.meta,
      syncedAt: new Date().toISOString(),
      source: "notion-api-sync"
    },
    home: existing.home,
    modules: syncedModules.length ? syncedModules : existing.modules,
    products: syncedProducts.length ? syncedProducts : existing.products,
    concepts: syncedConcepts.length ? syncedConcepts : existing.concepts
  };

  await fs.writeFile(DATA_PATH, JSON.stringify(nextOutput, null, 2) + "\n", "utf8");
  console.log(
    `Synced ${nextOutput.modules.length} live modules, ${nextOutput.products.length} products, and ${nextOutput.concepts.length} concepts.`
  );
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
