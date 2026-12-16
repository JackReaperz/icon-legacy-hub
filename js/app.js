import { APP_META } from "./config.js";
import { portalService, isLiveFirebaseConfigured } from "./firebase-service.js";
import { getQuizzes, getQuizById, getQuizForProduct } from "./quiz-data.js";
import { renderMatcherContent, DEFAULT_MATCHER_SELECTIONS } from "./plan-matcher.js";
import { getStrings, formatStr } from "./i18n.js";
import { escapeHtml, formatInline, renderBlocks, extractYouTubeId, safeUrl } from "./notion-renderer.js";
import Fuse from "./vendor/fuse.mjs";

const THEME_KEY = "il_hub_theme";
const SIDEBAR_KEY = "il_hub_sidebar_collapsed";
const LANG_KEY = "il_hub_lang";
const HIDE_WELCOME_VIDEO_KEY = "il_hub_hide_welcome_video";
const LAST_LESSON_KEY = "il_hub_last_lesson";
let activeTocObserver = null;
let searchFuse = null;
let searchDocs = [];

const THEMES = [
  { id: "midnight", labelKey: "midnight" },
  { id: "emerald", labelKey: "emerald" },
  { id: "alabaster", labelKey: "alabaster" },
  { id: "sand", labelKey: "sand" }
];

function getSavedTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (THEMES.some((t) => t.id === saved)) return saved;
    if (saved === "light") return "alabaster";
    return "midnight";
  } catch {
    return "midnight";
  }
}

function getSavedSidebarCollapsed() {
  try {
    return localStorage.getItem(SIDEBAR_KEY) === "true";
  } catch {
    return false;
  }
}

function getSavedLang() {
  try {
    return localStorage.getItem(LANG_KEY) === "bm" ? "bm" : "en";
  } catch {
    return "en";
  }
}

function getSavedHideWelcomeVideo() {
  try {
    return localStorage.getItem(HIDE_WELCOME_VIDEO_KEY) === "true";
  } catch {
    return false;
  }
}

function applyTheme(themeId) {
  const next = THEMES.some((t) => t.id === themeId) ? themeId : "midnight";
  document.documentElement.setAttribute("data-theme", next);
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {}
  state.theme = next;
}

const state = {
  user: null,
  hub: null,
  lang: getSavedLang(),
  langLoading: false,
  hideWelcomeVideo: getSavedHideWelcomeVideo(),
  theme: getSavedTheme(),
  sidebarCollapsed: getSavedSidebarCollapsed(),
  mobileDrawerOpen: false,
  route: "#home",
  searchQuery: "",
  productSegment: "All",
  conceptCategory: "All",
  allUsers: [],
  adminFilter: "all",
  feedbackItems: [],
  feedbackFilter: "all",
  feedbackModalOpen: false,
  matcherSelections: { ...DEFAULT_MATCHER_SELECTIONS },
  activeQuizId: "evolusi-knowledge-check",
  inlineQuizSessions: {},
  quizSession: null,
  loginError: ""
};

const rootEl = document.getElementById("app");
const lightboxRoot = document.getElementById("lightbox-root");
const toastRoot = document.getElementById("toast-root");

function S() {
  return getStrings(state.lang);
}

function showToast(msg) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  toastRoot.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

async function loadHubData(lang) {
  const safeLang = lang === "bm" ? "bm" : "en";
  const urls = [
    `./data/${safeLang}/core.json`,
    `./data/${safeLang}/products-part1.json`,
    `./data/${safeLang}/products-part2.json`,
    `./data/${safeLang}/concepts.json`
  ];
  try {
    const [coreRes, p1Res, p2Res, conRes] = await Promise.all(
      urls.map((url) => fetch(url))
    );
    if (coreRes.ok && p1Res.ok && p2Res.ok && conRes.ok) {
      const [core, p1, p2, con] = await Promise.all([
        coreRes.json(),
        p1Res.json(),
        p2Res.json(),
        conRes.json()
      ]);
      const products1 = Array.isArray(p1) ? p1 : (p1.products || []);
      const products2 = Array.isArray(p2) ? p2 : (p2.products || []);
      const concepts = Array.isArray(con) ? con : (con.concepts || []);
      return {
        ...core,
        products: [...products1, ...products2],
        concepts
      };
    }
  } catch {
    // Fall back to monolithic seed if split files are not yet deployed
  }

  const fallbackRes = await fetch("./data/hub-content.json");
  if (!fallbackRes.ok) {
    throw new Error("Could not load Knowledge Hub data files.");
  }
  return await fallbackRes.json();
}

async function switchLanguage(nextLang) {
  const target = nextLang === "bm" ? "bm" : "en";
  if (target === state.lang || state.langLoading) return;
  state.langLoading = true;
  try {
    const nextHub = await loadHubData(target);
    state.lang = target;
    state.hub = nextHub;
    rebuildSearchIndex();
    try {
      localStorage.setItem(LANG_KEY, target);
    } catch {}
    document.documentElement.setAttribute("lang", target === "bm" ? "ms" : "en");
    const strings = S();
    showToast(target === "bm" ? strings.langSwitcher.switchedBm : strings.langSwitcher.switchedEn);
    render();
  } catch (err) {
    showToast(err.message || "Language switch failed.");
  } finally {
    state.langLoading = false;
  }
}

function openLightbox(src, alt) {
  const s = S();
  const safeAlt = alt || s.lightbox.defaultAlt;
  const cleanSrc = safeUrl(src);
  if (!lightboxRoot || !cleanSrc) return;
  lightboxRoot.innerHTML = `
    <div class="lightbox-overlay" id="lightbox-overlay" role="dialog" aria-modal="true">
      <img src="${escapeHtml(cleanSrc)}" alt="${escapeHtml(safeAlt)}" />
      <div class="lightbox-bar">
        <span>${escapeHtml(safeAlt)}</span>
        <button type="button" class="btn btn-secondary btn-sm" id="lightbox-close">${escapeHtml(s.lightbox.closeBtn)}</button>
      </div>
    </div>
  `;
  const overlay = document.getElementById("lightbox-overlay");
  const closeBtn = document.getElementById("lightbox-close");
  const close = () => {
    lightboxRoot.innerHTML = "";
  };
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay || e.target === closeBtn) close();
  });
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (lightboxRoot && lightboxRoot.innerHTML) {
      lightboxRoot.innerHTML = "";
      return;
    }
    if (state.feedbackModalOpen) {
      state.feedbackModalOpen = false;
      render();
    }
  }
});

function renderLangSwitcher() {
  const s = S();
  return `
    <div class="lang-switcher" role="group" aria-label="${escapeHtml(s.langSwitcher.ariaLabel)}">
      <button
        type="button"
        class="lang-pill ${state.lang === "en" ? "active" : ""}"
        data-lang-pick="en"
        title="${escapeHtml(s.langSwitcher.enTitle)}"
        aria-pressed="${state.lang === "en"}"
      >EN</button>
      <button
        type="button"
        class="lang-pill ${state.lang === "bm" ? "active" : ""}"
        data-lang-pick="bm"
        title="${escapeHtml(s.langSwitcher.bmTitle)}"
        aria-pressed="${state.lang === "bm"}"
      >BM</button>
    </div>
  `;
}

function wireLangSwitcher() {
  document.querySelectorAll("[data-lang-pick]").forEach((btn) => {
    btn.addEventListener("click", () => {
      switchLanguage(btn.dataset.langPick);
    });
  });
}

function renderThemeSwitcher() {
  const s = S();
  return `
    <div class="theme-switcher" role="group" aria-label="${escapeHtml(s.themes.ariaLabel)}">
      ${THEMES.map((t) => {
        const label = s.themes[t.labelKey] || t.id;
        return `
          <button
            type="button"
            class="theme-pill ${state.theme === t.id ? "active" : ""}"
            data-theme-pick="${escapeHtml(t.id)}"
            title="${escapeHtml(formatStr(s.themes.switchTitle, { label }))}"
            aria-pressed="${state.theme === t.id}"
          >
            <span class="theme-swatch ${escapeHtml(t.id)}" aria-hidden="true"></span>
            <span class="theme-pill-label">${escapeHtml(label)}</span>
          </button>
        `;
      }).join("")}
    </div>
  `;
}

function wireThemeSwitcher() {
  document.querySelectorAll("[data-theme-pick]").forEach((btn) => {
    btn.addEventListener("click", () => {
      applyTheme(btn.dataset.themePick);
      render();
    });
  });
}

function toggleSidebar() {
  const isMobile = window.innerWidth <= 960;
  if (isMobile) {
    state.mobileDrawerOpen = !state.mobileDrawerOpen;
    render();
    return;
  }
  state.sidebarCollapsed = !state.sidebarCollapsed;
  try {
    localStorage.setItem(SIDEBAR_KEY, String(state.sidebarCollapsed));
  } catch {}
  const shell = document.querySelector(".app-shell");
  if (shell) {
    shell.classList.toggle("sidebar-collapsed", state.sidebarCollapsed);
  }
}

function getRoute() {
  return window.location.hash || "#home";
}

function saveLastLessonRoute(route) {
  if (!route) return;
  if (
    route.startsWith("#module/") ||
    route.startsWith("#product/") ||
    route.startsWith("#concept/")
  ) {
    try {
      localStorage.setItem(LAST_LESSON_KEY, route);
    } catch {}
  }
}

function getSavedLastLessonRoute() {
  try {
    return localStorage.getItem(LAST_LESSON_KEY) || "";
  } catch {
    return "";
  }
}

function refreshAdminFeedbackInBackground() {
  if (!state.user || state.user.role !== "admin") return;
  portalService
    .listFeedback()
    .then((items) => {
      state.feedbackItems = items;
      if (state.route === "#admin") {
        render();
      } else {
        const badgeEl = document.getElementById("sidebar-admin-badge");
        if (badgeEl) {
          const s = S();
          const newCount = items.filter((f) => (f.status || "new") === "new").length;
          badgeEl.textContent = newCount > 0 ? `${s.sidebar.adminBadge} · ${newCount}` : s.sidebar.adminBadge;
        }
      }
    })
    .catch(() => {});
}

function navigate(route) {
  state.mobileDrawerOpen = false;
  state.searchQuery = "";
  saveLastLessonRoute(route);
  if (window.location.hash === route) {
    state.route = route;
    render();
    if (route === "#admin") refreshAdminFeedbackInBackground();
  } else {
    window.location.hash = route;
  }
}

function getCompletedCount(user) {
  return Object.keys(user?.completedLessons || {}).length;
}

function getFirst7Progress(user, hub) {
  const days = hub?.home?.first7Days || [];
  const checked = days.filter((d) => Boolean(user?.first7Days?.[d.key])).length;
  return { checked, total: days.length || 7 };
}

function getTotalTrackableLessons(hub) {
  if (!hub) return 1;
  return (hub.modules?.length || 0) + (hub.products?.length || 0) + (hub.concepts?.length || 0);
}

function isCompleted(key) {
  return Boolean(state.user?.completedLessons?.[key]);
}

function isBookmarked(key) {
  return (state.user?.bookmarks || []).includes(key);
}

async function toggleLessonComplete(key, label) {
  if (!state.user) return;
  const s = S();
  const next = { ...(state.user.completedLessons || {}) };
  const willComplete = !next[key];
  if (!willComplete) {
    delete next[key];
    showToast(formatStr(s.toasts.unmarked, { label }));
  } else {
    next[key] = new Date().toISOString();
    showToast(formatStr(s.toasts.marked, { label }));
  }
  try {
    state.user = await portalService.updateOwnProgress(state.user.uid, {
      completedLessons: next
    });
    const btn = document.getElementById("complete-btn");
    if (btn) {
      btn.textContent = willComplete ? (btn.dataset.doneText || s.module.completedBadge) : (btn.dataset.todoText || s.module.markComplete);
      btn.classList.toggle("btn-secondary", willComplete);
      btn.classList.toggle("btn-primary", !willComplete);
    }
    if (key.startsWith("module:")) {
      const slug = key.replace("module:", "");
      const navBtn = document.querySelector(`.sidebar [data-route="#module/${slug}"]`);
      if (navBtn) {
        const existingCheck = navBtn.querySelector(".nav-check");
        if (willComplete && !existingCheck) {
          const check = document.createElement("span");
          check.className = "nav-check";
          check.title = s.sidebar.completedTitle;
          check.textContent = "✓";
          navBtn.appendChild(check);
        } else if (!willComplete && existingCheck) {
          existingCheck.remove();
        }
      }
    }
  } catch (err) {
    showToast(err.message || "Could not update progress.");
  }
}

async function toggleBookmark(key, label) {
  if (!state.user) return;
  const s = S();
  const current = new Set(state.user.bookmarks || []);
  const willBookmark = !current.has(key);
  if (!willBookmark) {
    current.delete(key);
    showToast(formatStr(s.toasts.bookmarkRemoved, { label }));
  } else {
    current.add(key);
    showToast(formatStr(s.toasts.bookmarkSaved, { label }));
  }
  try {
    state.user = await portalService.updateOwnProgress(state.user.uid, {
      bookmarks: Array.from(current)
    });
    const btn = document.getElementById("bookmark-btn");
    if (btn) {
      btn.textContent = willBookmark ? (btn.dataset.doneText || s.module.bookmarked) : (btn.dataset.todoText || s.module.bookmark);
    }
  } catch (err) {
    showToast(err.message || "Could not update bookmark.");
  }
}

async function toggleDayCheck(dayKey, checked, checkboxEl) {
  if (!state.user) return;
  const s = S();
  const itemRow = checkboxEl ? checkboxEl.closest(".roadmap-item") : null;
  if (itemRow) {
    itemRow.classList.toggle("done", checked);
  }
  const next = { ...(state.user.first7Days || {}), [dayKey]: checked };
  try {
    state.user = await portalService.updateOwnProgress(state.user.uid, {
      first7Days: next
    });
    const f7 = getFirst7Progress(state.user, state.hub);
    const f7Pct = Math.round((f7.checked / f7.total) * 100);
    const kpiVal = document.getElementById("kpi-first7-value");
    if (kpiVal) {
      kpiVal.innerHTML = `${f7.checked} / ${f7.total} <span class="serif-accent" style="font-size:1.55rem;">${escapeHtml(s.home.kpiDaysUnit)}</span>`;
    }
    const kpiFill = document.getElementById("kpi-first7-fill");
    if (kpiFill) {
      kpiFill.style.width = `${f7Pct}%`;
    }
    showToast(checked ? s.toasts.dayChecked : s.toasts.dayUnchecked);
  } catch (err) {
    if (checkboxEl) checkboxEl.checked = !checked;
    if (itemRow) itemRow.classList.toggle("done", !checked);
    showToast(err.message || "Could not save checklist.");
  }
}

function extractBlocksText(blocks = []) {
  if (!Array.isArray(blocks) || blocks.length === 0) return "";
  const parts = [];
  const walk = (list) => {
    for (const b of list) {
      if (!b || typeof b !== "object") continue;
      if (b.text) parts.push(String(b.text));
      if (b.title) parts.push(String(b.title));
      if (Array.isArray(b.items)) parts.push(b.items.join(" "));
      if (Array.isArray(b.headers)) parts.push(b.headers.join(" "));
      if (Array.isArray(b.rows)) {
        for (const row of b.rows) {
          if (Array.isArray(row)) parts.push(row.join(" "));
        }
      }
      if (Array.isArray(b.blocks)) walk(b.blocks);
      if (Array.isArray(b.columns)) {
        for (const col of b.columns) {
          if (Array.isArray(col)) walk(col);
        }
      }
    }
  };
  walk(blocks);
  return parts
    .join(" ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/\*\*|\*|`/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function estimateReadMinutes(blocks = []) {
  const txt = extractBlocksText(blocks);
  const words = txt ? txt.split(/\s+/).length : 0;
  return Math.max(1, Math.ceil(words / 180));
}

function makeSnippet(text, q) {
  if (!text) return "";
  const idx = text.toLowerCase().indexOf(q);
  if (idx === -1) return "";
  const start = Math.max(0, idx - 24);
  const end = Math.min(text.length, idx + q.length + 48);
  const slice = text.slice(start, end).trim();
  return `${start > 0 ? "..." : ""}${slice}${end < text.length ? "..." : ""}`;
}

function rebuildSearchIndex() {
  if (!state.hub) {
    searchDocs = [];
    searchFuse = null;
    return;
  }
  const s = S();
  const docs = [];

  for (const mod of state.hub.modules || []) {
    docs.push({
      type: "module",
      icon: mod.icon || "📘",
      title: mod.title || "",
      subtitle: `${s.topbar.searchModule} • ${mod.track || ""}`,
      summary: mod.summary || "",
      bodyText: extractBlocksText(mod.blocks),
      route: `#module/${mod.slug}`
    });
  }

  for (const prod of state.hub.products || []) {
    const segKey = prod.segmentKey || prod.segment;
    const segDisplay = prod.segmentLabel || s.productSegments[segKey] || prod.segment || "";
    docs.push({
      type: "product",
      icon: "📦",
      title: prod.name || "",
      subtitle: `${s.topbar.searchProduct} • ${segDisplay}`,
      summary: prod.summary || "",
      bodyText: extractBlocksText(prod.blocks),
      route: `#product/${prod.slug}`
    });
  }

  for (const con of state.hub.concepts || []) {
    const catDisplay = con.categoryLabel || s.conceptCategories[con.category] || con.category || "";
    docs.push({
      type: "concept",
      icon: "🌱",
      title: con.name || "",
      subtitle: `${s.topbar.searchConcept} • ${con.bestFor || catDisplay}`,
      summary: `${con.keyQuestion || ""} ${con.summary || ""}`.trim(),
      bodyText: extractBlocksText(con.blocks),
      route: `#concept/${con.slug}`
    });
  }

  for (const quiz of getQuizzes(state.lang)) {
    docs.push({
      type: "quiz",
      icon: "📝",
      title: quiz.title || "",
      subtitle: s.topbar.searchQuiz,
      summary: quiz.description || "",
      bodyText: (quiz.questions || []).map((qn) => `${qn.prompt} ${qn.explanation || ""}`).join(" "),
      route: "#quizzes",
      quizId: quiz.id
    });
  }

  searchDocs = docs;
  searchFuse = new Fuse(docs, {
    keys: [
      { name: "title", weight: 3 },
      { name: "subtitle", weight: 1.5 },
      { name: "summary", weight: 1.2 },
      { name: "bodyText", weight: 0.7 }
    ],
    threshold: 0.38,
    ignoreLocation: true,
    minMatchCharLength: 2
  });
}

function buildSearchResults(query) {
  const q = query.trim().toLowerCase();
  if (!q || !state.hub) return [];
  if (!searchFuse) rebuildSearchIndex();
  if (!searchFuse) return [];

  return searchFuse.search(q, { limit: 10 }).map(({ item }) => {
    const inTitle = item.title.toLowerCase().includes(q);
    const inBody = !inTitle && item.bodyText.toLowerCase().includes(q);
    return {
      icon: item.icon,
      title: item.title,
      subtitle: inBody
        ? `${item.subtitle.split(" • ")[0]} • ${makeSnippet(item.bodyText, q)}`
        : item.subtitle,
      route: item.route,
      quizId: item.quizId || ""
    };
  });
}

/* ---------------- LOGIN VIEW ---------------- */

function renderLogin() {
  const s = S();
  const isLive = isLiveFirebaseConfigured();
  const demoUsers = isLive ? [] : portalService.getDemoUserSummaries();

  rootEl.innerHTML = `
    <div class="login-shell">
      <div class="login-topbar">
        ${renderLangSwitcher()}
        ${renderThemeSwitcher()}
      </div>

      <div class="login-card">
        <div class="login-header">
          <div class="brand-emblem">IL</div>
          <div>
            <h1>${escapeHtml(s.login.titleMain)} <span class="serif-accent">${escapeHtml(s.login.titleAccent)}</span></h1>
            <p>${escapeHtml(s.login.subtitle)}</p>
          </div>
        </div>

        ${
          isLive
            ? `<div class="mode-banner live">
                 <span>🔒</span>
                 <div><strong>${escapeHtml(s.login.liveBannerTitle)}</strong><br>${escapeHtml(s.login.liveBannerBody)}</div>
               </div>`
            : `<div class="mode-banner demo">
                 <span>✨</span>
                 <div><strong>${escapeHtml(s.login.demoBannerTitle)}</strong><br>${escapeHtml(s.login.demoBannerBody)}</div>
               </div>`
        }

        <form id="login-form">
          <div class="field-group">
            <label for="login-email">${escapeHtml(s.login.emailLabel)}</label>
            <input id="login-email" class="input" type="email" placeholder="${escapeHtml(s.login.emailPlaceholder)}" required />
          </div>
          <div class="field-group">
            <label for="login-password">${escapeHtml(s.login.passwordLabel)}</label>
            <input id="login-password" class="input" type="password" placeholder="${escapeHtml(s.login.passwordPlaceholder)}" ${isLive ? "required" : ""} />
          </div>
          <button type="submit" class="btn btn-primary btn-block">${escapeHtml(s.login.submitBtn)}</button>
        </form>

        ${state.loginError ? `<div class="login-error">${escapeHtml(state.loginError)}</div>` : ""}

        ${
          !isLive
            ? `
            <div class="demo-divider">${escapeHtml(s.login.demoDivider)}</div>
            <div class="demo-accounts">
              ${demoUsers
                .map(
                  (u) => `
                <button type="button" class="demo-account-btn" data-demo-uid="${escapeHtml(u.uid)}">
                  <div>
                    <strong>${escapeHtml(u.displayName)}</strong>
                    <span>${escapeHtml(u.email)} • ${u.active === false ? escapeHtml(s.login.statusRevoked) : u.role === "admin" ? escapeHtml(s.login.roleAdminFull) : escapeHtml(s.login.roleAgent)}</span>
                  </div>
                  <span class="pill ${u.active === false ? "pill-red" : u.role === "admin" ? "pill-amber" : "pill-emerald"}">
                    ${u.active === false ? escapeHtml(s.login.statusRevoked) : u.role === "admin" ? escapeHtml(s.login.badgeAdmin) : escapeHtml(s.login.badgeEnter)}
                  </span>
                </button>
              `
                )
                .join("")}
            </div>
          `
            : ""
        }

        <p class="login-footer-note">
          ${escapeHtml(s.login.footerPrefix)} <strong>Unit Manager Mushir</strong> ${escapeHtml(s.login.footerOr)} <strong>Jayhan</strong>.
        </p>
      </div>
    </div>
  `;

  wireLangSwitcher();
  wireThemeSwitcher();

  document.getElementById("login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    state.loginError = "";
    const email = document.getElementById("login-email").value;
    const password = document.getElementById("login-password").value;
    try {
      state.user = await portalService.signInWithEmail(email, password);
      startSessionWatch();
      if (state.user.role === "admin") {
        const [users, feedback] = await Promise.all([
          portalService.listAllUsers(),
          portalService.listFeedback().catch(() => [])
        ]);
        state.allUsers = users;
        state.feedbackItems = feedback;
      }
      render();
    } catch (err) {
      state.loginError = err.message || s.login.errSignIn;
      renderLogin();
    }
  });

  document.querySelectorAll("[data-demo-uid]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      state.loginError = "";
      try {
        state.user = await portalService.signInDemoAccount(btn.dataset.demoUid);
        if (state.user.role === "admin") {
          const [users, feedback] = await Promise.all([
            portalService.listAllUsers(),
            portalService.listFeedback().catch(() => [])
          ]);
          state.allUsers = users;
          state.feedbackItems = feedback;
        }
        render();
      } catch (err) {
        state.loginError = err.message || s.login.errDemo;
        renderLogin();
      }
    });
  });
}

/* ---------------- SHELL & NAVIGATION ---------------- */

function renderSidebar() {
  const s = S();
  const modules = state.hub?.modules || [];
  const isAdmin = state.user?.role === "admin";
  const r = state.route;
  const newFbCount = isAdmin
    ? (state.feedbackItems || []).filter((f) => (f.status || "new") === "new").length
    : 0;

  return `
    <div class="sidebar-backdrop ${state.mobileDrawerOpen ? "open" : ""}" id="sidebar-backdrop"></div>
    <aside class="sidebar ${state.mobileDrawerOpen ? "mobile-open" : ""}" aria-label="${escapeHtml(s.sidebar.ariaLabel)}">
      <div class="sidebar-brand">
        <div class="sidebar-brand-left">
          <div class="brand-emblem sm">IL</div>
          <div class="sidebar-brand-text">
            <strong>${escapeHtml(s.sidebar.brandTitle)}</strong>
            <span>${escapeHtml(s.sidebar.brandSub)}</span>
          </div>
        </div>
        <button type="button" class="icon-btn" id="sidebar-collapse-inner" title="${escapeHtml(s.sidebar.collapseTitle)}" aria-label="${escapeHtml(s.sidebar.collapseTitle)}">«</button>
      </div>

      <div class="sidebar-scroll">
        <div class="nav-section-label">${escapeHtml(s.sidebar.workspaceSection)}</div>
        <button class="nav-item ${r === "#home" ? "active" : ""}" data-route="#home">
          <span class="nav-item-left"><span>🏠</span><span class="nav-item-label">${escapeHtml(s.sidebar.homeNav)}</span></span>
        </button>
        <button class="nav-item ${r === "#matcher" ? "active" : ""}" data-route="#matcher">
          <span class="nav-item-left"><span>🎯</span><span class="nav-item-label">${escapeHtml(s.sidebar.matcherNav)}</span></span>
        </button>
        <button class="nav-item ${r === "#quizzes" ? "active" : ""}" data-route="#quizzes">
          <span class="nav-item-left"><span>📝</span><span class="nav-item-label">${escapeHtml(s.sidebar.quizzesNav)}</span></span>
          ${state.user?.quizScores?.["evolusi-knowledge-check"]?.passed ? `<span class="nav-check">✓</span>` : ""}
        </button>
        ${
          isAdmin
            ? `<button class="nav-item ${r === "#admin" ? "active" : ""}" data-route="#admin">
                 <span class="nav-item-left"><span>🛡️</span><span class="nav-item-label">${escapeHtml(s.sidebar.adminNav)}</span></span>
                 <span class="pill pill-amber" id="sidebar-admin-badge">${newFbCount > 0 ? `${escapeHtml(s.sidebar.adminBadge)} · ${newFbCount}` : escapeHtml(s.sidebar.adminBadge)}</span>
               </button>`
            : ""
        }

        <div class="nav-section-label">${escapeHtml(formatStr(s.sidebar.liveModulesSection, { count: modules.length }))}</div>
        ${modules
          .map((m) => {
            const active =
              r === `#module/${m.slug}` ||
              (m.slug === "product-academy" && r.startsWith("#product/")) ||
              (m.slug === "concept-selling" && r.startsWith("#concept/"));
            const done = isCompleted(`module:${m.slug}`);
            return `
              <button class="nav-item ${active ? "active" : ""}" data-route="#module/${escapeHtml(m.slug)}">
                <span class="nav-item-left">
                  <span>${escapeHtml(m.icon)}</span>
                  <span class="nav-item-label">${escapeHtml(m.title)}</span>
                </span>
                ${done ? `<span class="nav-check" title="${escapeHtml(s.sidebar.completedTitle)}">✓</span>` : ""}
              </button>
            `;
          })
          .join("")}

        <div class="nav-section-label">${escapeHtml(s.sidebar.toolsSection)}</div>
        ${(state.hub?.home?.everydayTools || [])
          .map((t) => {
            if (!t.external) return "";
            const href = safeUrl(t.url);
            if (!href) return "";
            return `<a class="nav-item" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">
                   <span class="nav-item-left"><span>${escapeHtml(t.icon)}</span><span class="nav-item-label">${escapeHtml(t.name)}</span></span>
                   <span style="font-size:0.72rem;color:var(--ink-subtle);">↗</span>
                 </a>`;
          })
          .join("")}
      </div>

      <div class="sidebar-footer">
        <div class="user-chip">
          <div class="user-chip-info">
            <strong>${escapeHtml(state.user.displayName)}</strong>
            <span>${escapeHtml(state.user.track || "agent")} • ${state.user.role === "admin" ? escapeHtml(s.sidebar.roleAdmin) : escapeHtml(s.sidebar.roleAgent)}</span>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="logout-btn">${escapeHtml(s.sidebar.logoutBtn)}</button>
        </div>
      </div>
    </aside>
  `;
}

function renderTopbar() {
  const s = S();
  const isLive = isLiveFirebaseConfigured();
  return `
    <header class="topbar">
      <div class="topbar-left">
        <button type="button" class="icon-btn" id="menu-toggle" aria-label="${escapeHtml(s.topbar.menuAria)}" title="${escapeHtml(s.topbar.menuTitle)}">☰</button>
        <div class="search-box">
          <span class="search-icon">🔍</span>
          <input
            id="global-search"
            class="search-input"
            type="search"
            placeholder="${escapeHtml(s.topbar.searchPlaceholder)}"
            value="${escapeHtml(state.searchQuery)}"
            autocomplete="off"
          />
          <div id="search-results-slot"></div>
        </div>
      </div>
      <div class="topbar-right">
        ${renderLangSwitcher()}
        ${renderThemeSwitcher()}
        <button type="button" class="btn btn-secondary btn-sm feedback-topbar-btn" id="open-feedback-btn" title="${escapeHtml(s.feedback.btnTitle)}">
          <span aria-hidden="true">💬</span>
          <span class="hide-mobile">${escapeHtml(s.feedback.btnLabel)}</span>
        </button>
        <span class="pill ${isLive ? "pill-emerald" : "pill-amber"} hide-mobile">
          ${isLive ? escapeHtml(s.topbar.statusLive) : escapeHtml(s.topbar.statusDemo)}
        </span>
      </div>
    </header>
  `;
}

function renderMobileBottomNav() {
  const s = S();
  const r = state.route;
  return `
    <nav class="mobile-bottom-nav" aria-label="${escapeHtml(s.mobileNav.ariaLabel)}">
      <button class="mobile-nav-btn ${r === "#home" ? "active" : ""}" data-route="#home">
        <span class="ico">🏠</span><span>${escapeHtml(s.mobileNav.home)}</span>
      </button>
      <button class="mobile-nav-btn ${r.includes("product") ? "active" : ""}" data-route="#module/product-academy">
        <span class="ico">📚</span><span>${escapeHtml(s.mobileNav.products)}</span>
      </button>
      <button class="mobile-nav-btn ${r.includes("prospecting") || r.includes("objection") || r.includes("concept") ? "active" : ""}" data-route="#module/prospecting-scripts">
        <span class="ico">🎯</span><span>${escapeHtml(s.mobileNav.scripts)}</span>
      </button>
      <button class="mobile-nav-btn ${r === "#quizzes" || r === "#admin" ? "active" : ""}" data-route="${state.user?.role === "admin" ? "#admin" : "#quizzes"}">
        <span class="ico">${state.user?.role === "admin" ? "🛡️" : "📝"}</span><span>${state.user?.role === "admin" ? escapeHtml(s.mobileNav.admin) : escapeHtml(s.mobileNav.quiz)}</span>
      </button>
    </nav>
  `;
}

/* ---------------- PAGE VIEWS ---------------- */

function renderWelcomeVideoBlock(h, s) {
  const wv = h.welcomeVideo || {};
  const ytId = extractYouTubeId(wv.youtubeId || wv.url || "");
  const wvTitle = wv.title || s.home.welcomeVideo.heading;
  const wvSubtitle = wv.subtitle || wv.note || "";

  if (state.hideWelcomeVideo) {
    return `
      <div class="welcome-video-block">
        <div class="welcome-video-collapsed-bar">
          <span style="font-size:0.84rem;color:var(--ink-muted);">🎥 ${escapeHtml(s.home.welcomeVideo.hiddenNote)}</span>
          <button type="button" class="btn btn-secondary btn-sm" id="toggle-welcome-video-btn">
            ${escapeHtml(s.home.welcomeVideo.showBtn)}
          </button>
        </div>
      </div>
    `;
  }

  return `
    <div class="welcome-video-block">
      <div class="welcome-video-header">
        <div class="welcome-video-title-wrap">
          <span class="pill pill-emerald">${escapeHtml(s.home.welcomeVideo.badge)}</span>
          <h4 class="welcome-video-title">${escapeHtml(s.home.welcomeVideo.heading)}</h4>
        </div>
        <button type="button" class="btn btn-secondary btn-sm" id="toggle-welcome-video-btn">
          ${escapeHtml(s.home.welcomeVideo.hideBtn)}
        </button>
      </div>
      ${
        ytId
          ? `<div class="video-frame">
               <iframe
                 src="https://www.youtube.com/embed/${escapeHtml(ytId)}"
                 title="${escapeHtml(wvTitle)}"
                 loading="lazy"
                 allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                 allowfullscreen
               ></iframe>
             </div>
             ${wvSubtitle ? `<p style="font-size:0.84rem;color:var(--ink-muted);margin:10px 0 0;">${escapeHtml(wvSubtitle)}</p>` : ""}`
          : `<div class="welcome-video-placeholder">
               <div class="welcome-video-play" aria-hidden="true">▶</div>
               <span class="pill pill-emerald">${escapeHtml(s.home.welcomeVideo.placeholderPill)}</span>
               <strong>${escapeHtml(wv.title || s.home.welcomeVideo.defaultTitle)}</strong>
               <p>${escapeHtml(wvSubtitle || s.home.welcomeVideo.placeholderBody)}</p>
             </div>`
      }
    </div>
  `;
}

function getContinueLearningTarget() {
  const s = S();
  const hub = state.hub;
  if (!hub) return null;

  const resolveRoute = (route) => {
    if (route.startsWith("#module/")) {
      const slug = route.replace("#module/", "");
      const m = (hub.modules || []).find((item) => item.slug === slug);
      if (m) {
        return {
          route,
          key: `module:${m.slug}`,
          title: `${m.icon || "📘"} ${m.title}`,
          summary: m.summary,
          minutes: estimateReadMinutes(m.blocks)
        };
      }
    }
    if (route.startsWith("#product/")) {
      const slug = route.replace("#product/", "");
      const p = (hub.products || []).find((item) => item.slug === slug);
      if (p) {
        return {
          route,
          key: `product:${p.slug}`,
          title: `📦 ${p.name}`,
          summary: p.summary,
          minutes: estimateReadMinutes(p.blocks)
        };
      }
    }
    if (route.startsWith("#concept/")) {
      const slug = route.replace("#concept/", "");
      const c = (hub.concepts || []).find((item) => item.slug === slug);
      if (c) {
        return {
          route,
          key: `concept:${c.slug}`,
          title: `🌱 ${c.name}`,
          summary: c.keyQuestion,
          minutes: estimateReadMinutes(c.blocks)
        };
      }
    }
    return null;
  };

  const savedRoute = getSavedLastLessonRoute();
  if (savedRoute) {
    const resolved = resolveRoute(savedRoute);
    if (resolved && !isCompleted(resolved.key)) {
      return { ...resolved, isResume: true };
    }
  }

  for (const m of hub.modules || []) {
    if (!isCompleted(`module:${m.slug}`)) {
      return {
        route: `#module/${m.slug}`,
        key: `module:${m.slug}`,
        title: `${m.icon || "📘"} ${m.title}`,
        summary: m.summary,
        minutes: estimateReadMinutes(m.blocks),
        isResume: false
      };
    }
  }
  for (const p of hub.products || []) {
    if (!isCompleted(`product:${p.slug}`)) {
      return {
        route: `#product/${p.slug}`,
        key: `product:${p.slug}`,
        title: `📦 ${p.name}`,
        summary: p.summary,
        minutes: estimateReadMinutes(p.blocks),
        isResume: false
      };
    }
  }
  for (const c of hub.concepts || []) {
    if (!isCompleted(`concept:${c.slug}`)) {
      return {
        route: `#concept/${c.slug}`,
        key: `concept:${c.slug}`,
        title: `🌱 ${c.name}`,
        summary: c.keyQuestion,
        minutes: estimateReadMinutes(c.blocks),
        isResume: false
      };
    }
  }

  const evolusiScore = state.user?.quizScores?.["evolusi-knowledge-check"];
  if (!evolusiScore?.passed) {
    const q = getQuizzes(state.lang)[0];
    return {
      route: "#quizzes",
      key: "quiz:evolusi",
      title: `📝 ${q?.title || s.sidebar.quizzesNav}`,
      summary: q?.description || s.home.kpiTakeQuiz,
      minutes: 4,
      isResume: false
    };
  }

  return {
    route: "#module/product-academy",
    key: "done",
    title: s.home.continueLearning.allDoneTitle,
    summary: s.home.continueLearning.allDoneSub,
    minutes: null,
    isResume: false
  };
}

function getPathwayStages(s) {
  const pw = s.home.pathway;
  const f7 = state.user?.first7Days || {};
  const qs = state.user?.quizScores || {};
  const stageMeta = [
    {
      ...pw.stages[0],
      items: [
        { label: state.hub.modules?.[0]?.title || "Sales & Mindset", done: isCompleted("module:sales-mindset"), route: "#module/sales-mindset" },
        { label: pw.stage1ChecklistLabel, done: Boolean(f7.day1 && f7.day2 && f7.day3), scrollId: "home-checklist" }
      ]
    },
    {
      ...pw.stages[1],
      items: [
        { label: "Evolusi", done: isCompleted("product:igreat-evo-evolusi"), route: "#product/igreat-evo-evolusi" },
        { label: "MediShield", done: isCompleted("product:igreat-evo-medishield"), route: "#product/igreat-evo-medishield" },
        { label: "i-Great Yaqeen", done: isCompleted("product:igreat-yaqeen"), route: "#product/igreat-yaqeen" },
        { label: "i-Great Nova", done: isCompleted("product:igreat-nova"), route: "#product/igreat-nova" },
        { label: pw.stage2MatcherLabel, done: isCompleted("module:product-academy"), route: "#matcher" }
      ]
    },
    {
      ...pw.stages[2],
      items: [
        { label: "Circle of Life", done: isCompleted("concept:circle-of-life"), route: "#concept/circle-of-life" },
        { label: "Medical Protection", done: isCompleted("concept:medical-protection"), route: "#concept/medical-protection" },
        { label: "Father's Concept", done: isCompleted("concept:fathers-concept"), route: "#concept/fathers-concept" },
        { label: state.hub.modules?.[3]?.title || "Concept Selling", done: isCompleted("module:concept-selling"), route: "#module/concept-selling" }
      ]
    },
    {
      ...pw.stages[3],
      items: [
        { label: state.hub.modules?.[2]?.title || "Prospecting & Scripts", done: isCompleted("module:prospecting-scripts"), route: "#module/prospecting-scripts" },
        { label: state.hub.modules?.[4]?.title || "Objection Handling", done: isCompleted("module:objection-handling"), route: "#module/objection-handling" },
        { label: pw.stage4QuizEvolusi, done: Boolean(qs["evolusi-knowledge-check"]?.passed), route: "#quizzes" },
        { label: pw.stage4QuizMicro, done: Boolean(qs["micro-medishield"]?.passed), route: "#product/igreat-evo-medishield" }
      ]
    }
  ];

  let foundCurrent = false;
  return stageMeta.map((st) => {
    const doneCount = st.items.filter((it) => it.done).length;
    const totalCount = st.items.length;
    const isComplete = doneCount === totalCount;
    let isCurrent = false;
    if (!isComplete && !foundCurrent) {
      isCurrent = true;
      foundCurrent = true;
    }
    return {
      ...st,
      doneCount,
      totalCount,
      pct: Math.round((doneCount / totalCount) * 100),
      isComplete,
      isCurrent
    };
  });
}

function renderPathwaySection(s) {
  const pw = s.home.pathway;
  const stages = getPathwayStages(s);
  return `
    <div class="section-block">
      <div class="section-header">
        <div>
          <div class="breadcrumb" style="margin-bottom:6px;"><span>🧭 ${escapeHtml(pw.eyebrow)}</span></div>
          <h2>${escapeHtml(pw.headingMain)} <span class="serif-accent">${escapeHtml(pw.headingAccent)}</span></h2>
        </div>
        <p>${escapeHtml(pw.subheading)}</p>
      </div>
      <div class="pathway-grid">
        ${stages
          .map((st) => {
            const stateClass = st.isComplete ? "is-done" : st.isCurrent ? "is-current" : "";
            const badgeText = st.isComplete ? pw.doneBadge : st.isCurrent ? pw.currentBadge : pw.upNextBadge;
            const badgeCls = st.isComplete ? "pill-emerald" : st.isCurrent ? "pill-amber" : "pill-gray";
            return `
              <div class="pathway-stage ${stateClass}">
                <div class="pathway-stage-head">
                  <span class="pathway-stage-num">${escapeHtml(st.num)}</span>
                  <span class="pill ${badgeCls}">${escapeHtml(badgeText)}</span>
                </div>
                <h3>${escapeHtml(st.title)}</h3>
                <p>${escapeHtml(st.desc)}</p>
                <div class="pathway-progress-row">
                  <div class="progress-track" style="margin:0;flex:1;"><div class="progress-fill" style="width:${st.pct}%"></div></div>
                  <span>${escapeHtml(formatStr(pw.progressFmt, { done: st.doneCount, total: st.totalCount }))}</span>
                </div>
                <div class="pathway-chips">
                  ${st.items
                    .map((it) =>
                      it.scrollId
                        ? `<button type="button" class="pathway-chip ${it.done ? "done" : ""}" data-scroll-id="${escapeHtml(it.scrollId)}"><span>${it.done ? "✓" : "→"}</span><span>${escapeHtml(it.label)}</span></button>`
                        : `<button type="button" class="pathway-chip ${it.done ? "done" : ""}" data-route="${escapeHtml(it.route)}"><span>${it.done ? "✓" : "→"}</span><span>${escapeHtml(it.label)}</span></button>`
                    )
                    .join("")}
                </div>
              </div>
            `;
          })
          .join("")}
      </div>
    </div>
  `;
}

function renderHomeView() {
  const s = S();
  const h = state.hub.home;
  const f7 = getFirst7Progress(state.user, state.hub);
  const f7Pct = Math.round((f7.checked / f7.total) * 100);
  const completedCount = getCompletedCount(state.user);
  const totalLessons = getTotalTrackableLessons(state.hub);
  const lessonPct = Math.round((completedCount / totalLessons) * 100);
  const allQuizzes = getQuizzes(state.lang);
  const passedQuizzes = allQuizzes.filter((q) => Boolean(state.user?.quizScores?.[q.id]?.passed)).length;
  const evolusiScore = state.user?.quizScores?.["evolusi-knowledge-check"];
  const nextTarget = getContinueLearningTarget();

  return `
    <section class="editorial-spread">
      <div>
        <div class="breadcrumb"><span>${escapeHtml(s.home.breadcrumb)}</span></div>
        <h1 class="editorial-hero-title">${escapeHtml(s.home.welcomePrefix)} <span class="serif-accent">${escapeHtml(state.user.displayName.split(" ")[0])}</span></h1>
        <p class="editorial-subtitle">${formatInline(h.introText)}</p>
        <div style="display:flex;gap:12px;flex-wrap:wrap;">
          <button class="btn btn-primary" data-route="#module/sales-mindset">${escapeHtml(s.home.startHereBtn)}</button>
          <button class="btn btn-secondary" data-route="#module/product-academy">${escapeHtml(s.home.exploreProductsBtn)}</button>
        </div>

        ${renderWelcomeVideoBlock(h, s)}
      </div>

      <div class="editorial-metrics-col">
        <div class="editorial-metric">
          <div class="stat-label">${escapeHtml(s.home.kpiFirst7)}</div>
          <div class="stat-value" id="kpi-first7-value">${f7.checked} / ${f7.total} <span class="serif-accent" style="font-size:1.55rem;">${escapeHtml(s.home.kpiDaysUnit)}</span></div>
          <div class="progress-track"><div class="progress-fill" id="kpi-first7-fill" style="width:${f7Pct}%"></div></div>
        </div>
        <div class="editorial-metric">
          <div class="stat-label">${escapeHtml(s.home.kpiLessonsRead)}</div>
          <div class="stat-value">${completedCount} / ${totalLessons}</div>
          <div class="progress-track"><div class="progress-fill" style="width:${lessonPct}%"></div></div>
        </div>
        <div class="editorial-metric">
          <div class="stat-label">${escapeHtml(s.home.kpiEvolusi)}</div>
          <div class="stat-value">${passedQuizzes} / ${allQuizzes.length}</div>
          <div style="font-size:0.84rem;color:var(--ink-muted);">
            ${evolusiScore?.passed ? escapeHtml(formatStr(s.home.kpiEvolusiBest, { score: evolusiScore.bestScore })) : `<a href="#quizzes">${escapeHtml(s.home.kpiTakeQuiz)}</a>`}
          </div>
        </div>
      </div>
    </section>

    <section class="editorial-letter-full">
      <div class="editorial-letter-full-inner">
        <div class="editorial-letter-label">${escapeHtml(h.managerWelcome.label)}</div>
        <h3>${escapeHtml(h.managerWelcome.headline)}</h3>
        <div class="editorial-letter-paragraphs">
          ${h.managerWelcome.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}
        </div>
        <div class="editorial-letter-foot">
          <div class="editorial-letter-sign" style="margin-top:0;">${escapeHtml(h.managerWelcome.signOff)}</div>
          <button type="button" class="btn btn-secondary btn-sm" data-open-feedback="1">💬 ${escapeHtml(s.feedback.homeBtnLabel)}</button>
        </div>
      </div>
    </section>

    ${
      nextTarget
        ? `<section class="continue-learning-card">
             <div>
               <div class="continue-learning-eyebrow">
                 <span>${escapeHtml(s.home.continueLearning.eyebrow)}</span>
                 <span style="color:var(--ink-subtle);">•</span>
                 <span style="color:var(--ink-muted);">${escapeHtml(nextTarget.isResume ? s.home.continueLearning.resumeSub : s.home.continueLearning.nextSub)}</span>
                 ${
                   nextTarget.minutes
                     ? `<span class="pill pill-emerald">${escapeHtml(formatStr(s.home.continueLearning.minRead, { min: nextTarget.minutes }))}</span>`
                     : ""
                 }
               </div>
               <h3>${escapeHtml(nextTarget.title)}</h3>
               <p>${escapeHtml(nextTarget.summary)}</p>
             </div>
             <button type="button" class="btn btn-primary" data-route="${escapeHtml(nextTarget.route)}">${escapeHtml(s.home.continueLearning.resumeBtn)}</button>
           </section>`
        : ""
    }

    ${renderPathwaySection(s)}

    <div class="section-block">
      <div class="section-header">
        <h2>${escapeHtml(s.home.modulesHeadingMain)} <span class="serif-accent">${escapeHtml(s.home.modulesHeadingAccent)}</span></h2>
        <p>${escapeHtml(s.home.modulesSubheading)}</p>
      </div>
      <div class="module-cards">
        ${(state.hub.modules || [])
          .map((m) => {
            const done = isCompleted(`module:${m.slug}`);
            return `
              <button type="button" class="module-card" data-route="#module/${escapeHtml(m.slug)}">
                <div>
                  ${
                    m.image
                      ? `<div class="module-card-cover"><img src="${escapeHtml(m.image)}" alt="${escapeHtml(m.title)}" loading="lazy" /></div>`
                      : ""
                  }
                  <div class="module-card-head">
                    <span class="module-icon" aria-hidden="true">${escapeHtml(m.icon)}</span>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end;">
                      <span class="pill pill-gray">${escapeHtml(m.track)}</span>
                      <span class="pill ${done ? "pill-emerald" : "pill-gray"}">${done ? escapeHtml(s.home.completedBadge) : escapeHtml(m.status)}</span>
                    </div>
                  </div>
                  <h3>${escapeHtml(m.title)}</h3>
                  <p>${escapeHtml(m.summary)}</p>
                </div>
                <div class="module-card-foot">
                  <span>${escapeHtml(formatStr(s.home.moduleNumber, { order: m.order }))}</span>
                  <span style="color:var(--accent);font-weight:600;">${escapeHtml(s.home.openModule)}</span>
                </div>
              </button>
            `;
          })
          .join("")}
      </div>
    </div>

    ${
      h.roadmapImage
        ? `<div class="section-block">
             <div class="section-header">
               <h2>${escapeHtml(s.home.glanceHeadingMain)} <span class="serif-accent">${escapeHtml(s.home.glanceHeadingAccent)}</span></h2>
               <p>${escapeHtml(s.home.clickToEnlarge)}</p>
             </div>
             <div class="hero-visual-frame">
               <img
                 src="${escapeHtml(h.roadmapImage)}"
                 alt="${escapeHtml(s.home.week1MapAlt)}"
                 data-zoom-src="${escapeHtml(h.roadmapImage)}"
                 data-zoom-alt="${escapeHtml(s.home.week1MapAlt)}"
               />
               <div class="visual-caption">
                 <span>${escapeHtml(s.home.week1MapCaption)}</span>
                 <span>${escapeHtml(s.home.clickImageEnlarge)}</span>
               </div>
             </div>
           </div>`
        : ""
    }

    <div class="grid-2 section-block">
      <div class="card" id="home-checklist">
        <h2 class="card-title">${escapeHtml(s.home.checklistTitle)}</h2>
        <p style="font-size:0.86rem;color:var(--ink-muted);margin-top:0;margin-bottom:18px;">
          ${escapeHtml(s.home.checklistSubtitle)}
        </p>
        <div class="roadmap-list">
          ${h.first7Days
            .map((d) => {
              const checked = Boolean(state.user?.first7Days?.[d.key]);
              return `
                <div class="roadmap-item ${checked ? "done" : ""}">
                  <input type="checkbox" class="roadmap-checkbox" data-day-key="${escapeHtml(d.key)}" ${checked ? "checked" : ""} aria-label="${escapeHtml(formatStr(s.home.markDayComplete, { day: d.day }))}" />
                  <div class="roadmap-body">
                    <div class="roadmap-top">
                      <span class="roadmap-day">${escapeHtml(d.day)}: ${escapeHtml(d.focus)}</span>
                      <span class="roadmap-target">${escapeHtml(d.target)}</span>
                    </div>
                    <div class="roadmap-title"><a href="${escapeHtml(d.route)}">${escapeHtml(d.whatYouDo)}</a></div>
                  </div>
                </div>
              `;
            })
            .join("")}
        </div>
      </div>

      <div style="display:grid;gap:24px;align-content:start;">
        <div class="card">
          <h2 class="card-title">${escapeHtml(s.home.featuredTrainingTitle)}</h2>
          <p style="font-size:0.86rem;color:var(--ink-muted);margin-top:0;margin-bottom:16px;">${escapeHtml(h.featuredVideo.title)}</p>
          <div class="video-frame">
            <iframe
              src="https://www.youtube.com/embed/${escapeHtml(h.featuredVideo.youtubeId)}"
              title="${escapeHtml(h.featuredVideo.title)}"
              loading="lazy"
              allowfullscreen
            ></iframe>
          </div>
        </div>

        <div class="card">
          <h2 class="card-title">${escapeHtml(s.home.whenStuckTitle)}</h2>
          <div style="display:grid;gap:10px;">
            ${h.whenYouGetStuck
              .map(
                (w) => `
                <button type="button" class="demo-account-btn" data-route="${escapeHtml(w.route)}">
                  <div>
                    <strong>${escapeHtml(w.icon)} ${escapeHtml(w.title)}</strong>
                    <span>${escapeHtml(w.text)}</span>
                  </div>
                  <span style="color:var(--accent);font-weight:700;">→</span>
                </button>
              `
              )
              .join("")}
          </div>
        </div>

        <div class="notion-callout green">
          <span class="callout-icon">🌟</span>
          <div class="callout-content">
            <strong>${escapeHtml(s.home.rookieRemindersTitle)}</strong>
            <blockquote class="notion-quote">"${escapeHtml(h.rookieReminders.quote)}" - ${escapeHtml(h.rookieReminders.author)}</blockquote>
            <ul>
              ${h.rookieReminders.points.map((pt) => `<li>${formatInline(pt)}</li>`).join("")}
            </ul>
          </div>
        </div>
      </div>
    </div>

    <div class="section-block">
      <div class="section-header">
        <h2>${escapeHtml(s.home.toolsHeadingMain)} <span class="serif-accent">${escapeHtml(s.home.toolsHeadingAccent)}</span></h2>
        <p>${escapeHtml(s.home.toolsSubheading)}</p>
      </div>
      <div class="downloads-grid">
        ${h.everydayTools
          .map((t) => {
            if (!t.external) {
              return `<button type="button" class="download-card" style="cursor:pointer;text-align:left;" data-route="${escapeHtml(t.url)}">
                   <span><strong>${escapeHtml(t.icon)} ${escapeHtml(t.name)}</strong><br><small style="color:var(--ink-subtle);font-weight:400;">${escapeHtml(t.desc)}</small></span>
                   <span>→</span>
                 </button>`;
            }
            const href = safeUrl(t.url);
            if (!href) return "";
            return `<a class="download-card" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">
                   <span><strong>${escapeHtml(t.icon)} ${escapeHtml(t.name)}</strong><br><small style="color:var(--ink-subtle);font-weight:400;">${escapeHtml(t.desc)}</small></span>
                   <span>↗</span>
                 </a>`;
          })
          .join("")}
      </div>
    </div>
  `;
}

function renderModuleView(slug) {
  const s = S();
  const mod = (state.hub.modules || []).find((m) => m.slug === slug);
  if (!mod) {
    return `<div class="card"><h2>${escapeHtml(s.module.notFoundTitle)}</h2><p><a href="#home">${escapeHtml(s.module.backToHome)}</a></p></div>`;
  }

  const lessonKey = `module:${mod.slug}`;
  const done = isCompleted(lessonKey);
  const bookmarked = isBookmarked(lessonKey);
  const readMins = estimateReadMinutes(mod.blocks);
  saveLastLessonRoute(`#module/${mod.slug}`);

  let extraSection = "";
  if (mod.slug === "product-academy") {
    const segments = ["All", "Medical", "Hibah", "Savings", "Critical Illness"];
    const filtered = (state.hub.products || []).filter((p) => {
      const segKey = p.segmentKey || p.segment;
      return state.productSegment === "All" || segKey === state.productSegment;
    });
    extraSection = `
      <div class="notion-callout green" style="margin-top:28px;">
        <span class="callout-icon">🎯</span>
        <div class="callout-content" style="display:flex;align-items:center;justify-content:space-between;gap:16px;flex-wrap:wrap;">
          <div>
            <strong>${escapeHtml(s.matcher.academyCalloutTitle)}</strong>
            <p style="margin-top:4px;">${escapeHtml(s.matcher.academyCalloutBody)}</p>
          </div>
          <button type="button" class="btn btn-primary btn-sm" data-route="#matcher">${escapeHtml(s.matcher.academyCalloutBtn)}</button>
        </div>
      </div>
      <div class="section-block">
        <div class="section-header">
          <h2>${escapeHtml(s.module.productLibraryTitle)} <span class="serif-accent">${escapeHtml(formatStr(s.module.productPlansCount, { count: filtered.length }))}</span></h2>
          <p>${escapeHtml(s.module.productLibrarySub)}</p>
        </div>
        <div class="filter-bar">
          ${segments
            .map(
              (seg) => `<button type="button" class="filter-chip ${state.productSegment === seg ? "active" : ""}" data-seg="${escapeHtml(seg)}">${escapeHtml(s.productSegments[seg] || seg)}</button>`
            )
            .join("")}
        </div>
        <div class="module-cards">
          ${filtered
            .map((p) => {
              const pDone = isCompleted(`product:${p.slug}`);
              const segKey = p.segmentKey || p.segment;
              const segDisplay = p.segmentLabel || s.productSegments[segKey] || p.segment;
              return `
                <button type="button" class="module-card media-card" data-route="#product/${escapeHtml(p.slug)}">
                  ${
                    p.image
                      ? `<div class="media-card-thumb">
                           <img src="${escapeHtml(p.image)}" alt="${escapeHtml(p.name)} banner" loading="lazy" />
                         </div>`
                      : ""
                  }
                  <div class="media-card-body">
                    <div>
                      <div class="module-card-head">
                        <span class="pill pill-blue">${escapeHtml(segDisplay)}</span>
                        <span class="pill ${pDone ? "pill-emerald" : "pill-gray"}">${pDone ? escapeHtml(s.module.donePill) : escapeHtml(s.module.openPill)}</span>
                      </div>
                      <h3>${escapeHtml(p.name)}</h3>
                      <p>${escapeHtml(p.summary)}</p>
                    </div>
                    <div class="module-card-foot">
                      <span>${p.youtubeId ? escapeHtml(s.module.videoAndGuide) : escapeHtml(s.module.slidesAndGuide)}</span>
                      <span style="color:var(--accent);font-weight:600;">${escapeHtml(s.module.readPlan)}</span>
                    </div>
                  </div>
                </button>
              `;
            })
            .join("")}
        </div>
      </div>
    `;
  } else if (mod.slug === "concept-selling") {
    const categories = ["All", "Start Here", "Family & Income", "Retirement", "Education", "Advanced / Wealth"];
    const filtered = (state.hub.concepts || []).filter(
      (c) => state.conceptCategory === "All" || c.category === state.conceptCategory
    );
    extraSection = `
      <div class="section-block">
        <div class="section-header">
          <h2>${escapeHtml(s.module.conceptLibraryTitle)} <span class="serif-accent">${escapeHtml(formatStr(s.module.conceptVisualsCount, { count: filtered.length }))}</span></h2>
          <p>${escapeHtml(s.module.conceptLibrarySub)}</p>
        </div>
        <div class="filter-bar">
          ${categories
            .map(
              (cat) => `<button type="button" class="filter-chip ${state.conceptCategory === cat ? "active" : ""}" data-cat="${escapeHtml(cat)}">${escapeHtml(s.conceptCategories[cat] || cat)}</button>`
            )
            .join("")}
        </div>
        <div class="module-cards">
          ${filtered
            .map((c) => {
              const cDone = isCompleted(`concept:${c.slug}`);
              const catDisplay = c.categoryLabel || s.conceptCategories[c.category] || c.category;
              return `
                <button type="button" class="module-card media-card" data-route="#concept/${escapeHtml(c.slug)}">
                  ${
                    c.image
                      ? `<div class="media-card-thumb diagram">
                           <img src="${escapeHtml(c.image)}" alt="${escapeHtml(c.name)} visual diagram" loading="lazy" />
                         </div>`
                      : ""
                  }
                  <div class="media-card-body">
                    <div>
                      <div class="module-card-head">
                        <span class="pill ${c.isStarter ? "pill-emerald" : "pill-purple"}">${escapeHtml(c.bestFor)}</span>
                        <span class="pill ${cDone ? "pill-emerald" : "pill-gray"}">${cDone ? escapeHtml(s.module.donePill) : escapeHtml(s.module.openPill)}</span>
                      </div>
                      <h3>${escapeHtml(c.name)}</h3>
                      <p><strong>${escapeHtml(s.module.keyQuestionLabel)}</strong> ${escapeHtml(c.keyQuestion)}</p>
                    </div>
                    <div class="module-card-foot">
                      <span>${escapeHtml(catDisplay)}</span>
                      <span style="color:var(--accent);font-weight:600;">${escapeHtml(s.module.learnConcept)}</span>
                    </div>
                  </div>
                </button>
              `;
            })
            .join("")}
        </div>
      </div>
    `;
  }

  const nextMod = mod.nextSlug
    ? (state.hub.modules || []).find((m) => m.slug === mod.nextSlug)
    : null;

  return `
    <section class="page-hero">
      <div class="breadcrumb">
        <a href="#home">${escapeHtml(s.module.homeCrumb)}</a> <span>›</span> <span>${escapeHtml(mod.title)}</span>
      </div>
      <div class="page-hero-top">
        <div>
          <h1 class="page-title">${escapeHtml(mod.icon)} ${escapeHtml(mod.title)}</h1>
          <p class="page-subtitle">${escapeHtml(mod.summary)}</p>
          <div style="margin-top:10px;"><span class="pill pill-gray">${escapeHtml(formatStr(s.home.continueLearning.minRead, { min: readMins }))}</span></div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-secondary btn-sm" id="bookmark-btn" data-key="${escapeHtml(lessonKey)}" data-label="${escapeHtml(mod.title)}" data-done-text="${escapeHtml(s.module.bookmarked)}" data-todo-text="${escapeHtml(s.module.bookmark)}">
            ${bookmarked ? escapeHtml(s.module.bookmarked) : escapeHtml(s.module.bookmark)}
          </button>
          <button type="button" class="btn ${done ? "btn-secondary" : "btn-primary"} btn-sm" id="complete-btn" data-key="${escapeHtml(lessonKey)}" data-label="${escapeHtml(mod.title)}" data-done-text="${escapeHtml(s.module.completedBadge)}" data-todo-text="${escapeHtml(s.module.markComplete)}">
            ${done ? escapeHtml(s.module.completedBadge) : escapeHtml(s.module.markComplete)}
          </button>
        </div>
      </div>
    </section>

    <div class="lesson-layout">
      <div class="lesson-main">
        <details class="toc-mobile" id="toc-mobile" hidden></details>
        <div class="lesson-body" id="lesson-body">
          ${renderBlocks(mod.blocks)}
        </div>
      </div>
      <aside class="toc-rail" id="toc-rail" aria-label="${escapeHtml(s.home.toc.heading)}" hidden></aside>
    </div>

    ${extraSection}

    <div class="grid-2 section-block">
      <button type="button" class="btn btn-secondary" data-route="#home">${escapeHtml(s.module.backHomeBtn)}</button>
      ${
        nextMod
          ? `<button type="button" class="btn btn-primary" data-route="#module/${escapeHtml(nextMod.slug)}">${escapeHtml(formatStr(s.module.nextPrefix, { title: nextMod.title }))}</button>`
          : `<button type="button" class="btn btn-primary" data-route="#quizzes">${escapeHtml(s.module.takeQuizBtn)}</button>`
      }
    </div>
  `;
}

function renderInlineQuizInner(quiz) {
  const s = S();
  if (!state.inlineQuizSessions[quiz.id]) {
    state.inlineQuizSessions[quiz.id] = { answers: {}, submitted: false };
  }
  const sess = state.inlineQuizSessions[quiz.id];
  const saved = state.user?.quizScores?.[quiz.id];
  const totalQ = quiz.questions.length;
  let correctCount = 0;
  if (sess.submitted) {
    quiz.questions.forEach((q) => {
      if (sess.answers[q.id] === q.correctIndex) correctCount++;
    });
  }
  const pct = sess.submitted ? Math.round((correctCount / totalQ) * 100) : 0;
  const passed = pct >= quiz.passMark;

  return `
    <div class="inline-quiz-head">
      <div>
        <div class="inline-quiz-eyebrow">⚡ ${escapeHtml(s.quiz.inlineMicroTitle)}</div>
        <h2 style="margin:4px 0 6px;">${escapeHtml(quiz.title)}</h2>
        <p style="margin:0;color:var(--ink-muted);font-size:0.9rem;">${escapeHtml(s.quiz.inlineMicroSub)}</p>
      </div>
      ${
        saved
          ? `<span class="pill ${saved.passed ? "pill-emerald" : "pill-amber"}">${escapeHtml(
              formatStr(s.quiz.bestScore, {
                score: saved.bestScore,
                attempts: saved.attempts,
                unit: saved.attempts === 1 ? s.quiz.attemptSingular : s.quiz.attemptPlural
              })
            )}</span>`
          : `<span class="pill pill-gray">${escapeHtml(formatStr(s.quiz.passMark, { pass: quiz.passMark }))}</span>`
      }
    </div>

    ${
      sess.submitted
        ? `<div class="notion-callout ${passed ? "green" : "yellow"}" style="margin:18px 0;">
             <span class="callout-icon">${passed ? "🎉" : "📚"}</span>
             <div class="callout-content">
               <strong>${escapeHtml(
                 formatStr(s.quiz.resultHeadline, {
                   correct: correctCount,
                   total: totalQ,
                   pct,
                   status: passed ? s.quiz.statusPassed : formatStr(s.quiz.statusRetry, { pass: quiz.passMark })
                 })
               )}</strong>
               <p>${escapeHtml(passed ? s.quiz.passedDesc : s.quiz.retryDesc)}</p>
               <div><button type="button" class="btn btn-secondary btn-sm" id="inline-quiz-retry">${escapeHtml(s.quiz.retakeBtn)}</button></div>
             </div>
           </div>`
        : ""
    }

    <div class="inline-quiz-questions">
      ${quiz.questions
        .map((q, idx) => {
          const picked = sess.answers[q.id];
          return `
            <div class="inline-quiz-q">
              <div class="inline-quiz-qnum">${escapeHtml(formatStr(s.quiz.questionLabel, { num: idx + 1, total: totalQ }))}</div>
              <p class="inline-quiz-prompt">${escapeHtml(q.prompt)}</p>
              <div class="quiz-options">
                ${q.options
                  .map((opt, optIdx) => {
                    let cls = "quiz-option";
                    if (sess.submitted) {
                      if (optIdx === q.correctIndex) cls += " correct";
                      else if (picked === optIdx) cls += " wrong";
                    } else if (picked === optIdx) {
                      cls += " selected";
                    }
                    return `
                      <button
                        type="button"
                        class="${cls}"
                        data-iq-q="${escapeHtml(q.id)}"
                        data-iq-opt="${optIdx}"
                        ${sess.submitted ? "disabled" : ""}
                      >
                        <strong>${String.fromCharCode(65 + optIdx)}.</strong>
                        <span>${escapeHtml(opt)}</span>
                      </button>
                    `;
                  })
                  .join("")}
              </div>
              ${
                sess.submitted
                  ? `<div class="notion-callout ${picked === q.correctIndex ? "green" : "blue"}" style="margin-top:10px;">
                       <span class="callout-icon">${picked === q.correctIndex ? "✅" : "💡"}</span>
                       <div class="callout-content"><p>${escapeHtml(q.explanation)}</p></div>
                     </div>`
                  : ""
              }
            </div>
          `;
        })
        .join("")}
    </div>

    ${
      !sess.submitted
        ? `<div style="margin-top:18px;display:flex;justify-content:flex-end;">
             <button type="button" class="btn btn-primary btn-sm" id="inline-quiz-submit">${escapeHtml(s.quiz.submitBtn)}</button>
           </div>`
        : ""
    }
  `;
}

function renderProductView(slug) {
  const s = S();
  const p = (state.hub.products || []).find((item) => item.slug === slug);
  if (!p) {
    return `<div class="card"><h2>${escapeHtml(s.product.notFoundTitle)}</h2><p><a href="#module/product-academy">${escapeHtml(s.product.backToAcademyLink)}</a></p></div>`;
  }
  const key = `product:${p.slug}`;
  const done = isCompleted(key);
  const bookmarked = isBookmarked(key);
  const segKey = p.segmentKey || p.segment;
  const segDisplay = p.segmentLabel || s.productSegments[segKey] || p.segment;
  const readMins = estimateReadMinutes(p.blocks);
  saveLastLessonRoute(`#product/${p.slug}`);

  return `
    <section class="page-hero">
      <div class="breadcrumb">
        <a href="#home">${escapeHtml(s.product.homeCrumb)}</a> <span>›</span>
        <a href="#module/product-academy">${escapeHtml(s.product.academyCrumb)}</a> <span>›</span>
        <span>${escapeHtml(p.name)}</span>
      </div>
      <div class="page-hero-top">
        <div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
            <span class="pill pill-blue">${escapeHtml(segDisplay)}</span>
            <span class="pill pill-gray">${escapeHtml(formatStr(s.home.continueLearning.minRead, { min: readMins }))}</span>
          </div>
          <h1 class="page-title">${escapeHtml(p.name)}</h1>
          <p class="page-subtitle">${escapeHtml(p.summary)}</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-secondary btn-sm" id="bookmark-btn" data-key="${escapeHtml(key)}" data-label="${escapeHtml(p.name)}" data-done-text="${escapeHtml(s.product.bookmarked)}" data-todo-text="${escapeHtml(s.product.bookmark)}">
            ${bookmarked ? escapeHtml(s.product.bookmarked) : escapeHtml(s.product.bookmark)}
          </button>
          <button type="button" class="btn ${done ? "btn-secondary" : "btn-primary"} btn-sm" id="complete-btn" data-key="${escapeHtml(key)}" data-label="${escapeHtml(p.name)}" data-done-text="${escapeHtml(s.product.completedBadge)}" data-todo-text="${escapeHtml(s.product.markStudied)}">
            ${done ? escapeHtml(s.product.completedBadge) : escapeHtml(s.product.markStudied)}
          </button>
        </div>
      </div>
    </section>

    ${
      p.image
        ? `<div class="hero-visual-frame">
             <img
               src="${escapeHtml(p.image)}"
               alt="${escapeHtml(p.name)} overview banner"
               data-zoom-src="${escapeHtml(p.image)}"
               data-zoom-alt="${escapeHtml(p.name)}"
             />
             <div class="visual-caption">
               <span>${escapeHtml(formatStr(s.product.visualCardCaption, { name: p.name }))}</span>
               <span>${escapeHtml(s.product.clickImageEnlarge)}</span>
             </div>
           </div>`
        : ""
    }

    <div class="lesson-layout">
      <div class="lesson-main">
        <details class="toc-mobile" id="toc-mobile" hidden></details>
        <div class="lesson-body" id="lesson-body">
          ${
            p.youtubeId
              ? `<h2>${escapeHtml(s.product.videoHeading)}</h2>
                 <div class="video-frame">
                   <iframe src="https://www.youtube.com/embed/${escapeHtml(p.youtubeId)}" title="${escapeHtml(p.name)} Training" loading="lazy" allowfullscreen></iframe>
                 </div>`
              : ""
          }
          ${
            p.downloads && p.downloads.length
              ? `<h2>${escapeHtml(s.product.downloadsHeading)}</h2>
                 <div class="downloads-grid">
                   ${p.downloads
                     .map((d) => {
                       const href = safeUrl(d.url);
                       if (!href) return "";
                       return `
                       <a class="download-card" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">
                         <span><strong>${escapeHtml(d.label)}</strong>${d.note ? `<br><small style="color:var(--ink-subtle);font-weight:400;">${escapeHtml(d.note)}</small>` : ""}</span>
                         <span>📥</span>
                       </a>`;
                     })
                     .join("")}
                 </div>`
              : ""
          }
          ${renderBlocks(p.blocks)}
          ${
            p.slug === "igreat-evo-evolusi"
              ? `<div class="notion-callout blue">
                   <span class="callout-icon">📝</span>
                   <div class="callout-content">
                     <strong>${escapeHtml(s.product.evolusiQuizTitle)}</strong>
                     <p>${escapeHtml(s.product.evolusiQuizBody)}</p>
                     <div><button type="button" class="btn btn-primary btn-sm" data-route="#quizzes">${escapeHtml(s.product.evolusiQuizBtn)}</button></div>
                   </div>
                 </div>`
              : (() => {
                  const micro = getQuizForProduct(p.slug, state.lang);
                  if (!micro || !micro.isMicro) return "";
                  return `<section class="inline-quiz-card" id="inline-quiz-root" data-quiz-id="${escapeHtml(micro.id)}">${renderInlineQuizInner(micro)}</section>`;
                })()
          }
        </div>
      </div>
      <aside class="toc-rail" id="toc-rail" aria-label="${escapeHtml(s.home.toc.heading)}" hidden></aside>
    </div>

    <div style="margin-top:32px;">
      <button type="button" class="btn btn-secondary" data-route="#module/product-academy">${escapeHtml(s.product.backToAcademyBtn)}</button>
    </div>
  `;
}

function renderConceptView(slug) {
  const s = S();
  const c = (state.hub.concepts || []).find((item) => item.slug === slug);
  if (!c) {
    return `<div class="card"><h2>${escapeHtml(s.concept.notFoundTitle)}</h2><p><a href="#module/concept-selling">${escapeHtml(s.concept.backToConceptLink)}</a></p></div>`;
  }
  const key = `concept:${c.slug}`;
  const done = isCompleted(key);
  const bookmarked = isBookmarked(key);
  const catDisplay = c.categoryLabel || s.conceptCategories[c.category] || c.category;
  const readMins = estimateReadMinutes(c.blocks);
  saveLastLessonRoute(`#concept/${c.slug}`);

  return `
    <section class="page-hero">
      <div class="breadcrumb">
        <a href="#home">${escapeHtml(s.concept.homeCrumb)}</a> <span>›</span>
        <a href="#module/concept-selling">${escapeHtml(s.concept.conceptCrumb)}</a> <span>›</span>
        <span>${escapeHtml(c.name)}</span>
      </div>
      <div class="page-hero-top">
        <div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
            <span class="pill pill-purple">${escapeHtml(catDisplay)} • ${escapeHtml(c.bestFor)}</span>
            <span class="pill pill-gray">${escapeHtml(formatStr(s.home.continueLearning.minRead, { min: readMins }))}</span>
          </div>
          <h1 class="page-title">🌱 ${escapeHtml(c.name)}</h1>
          <p class="page-subtitle"><strong>${escapeHtml(s.concept.keyQuestionLabel)}</strong> ${escapeHtml(c.keyQuestion)}</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-secondary btn-sm" id="bookmark-btn" data-key="${escapeHtml(key)}" data-label="${escapeHtml(c.name)}" data-done-text="${escapeHtml(s.concept.bookmarked)}" data-todo-text="${escapeHtml(s.concept.bookmark)}">
            ${bookmarked ? escapeHtml(s.concept.bookmarked) : escapeHtml(s.concept.bookmark)}
          </button>
          <button type="button" class="btn ${done ? "btn-secondary" : "btn-primary"} btn-sm" id="complete-btn" data-key="${escapeHtml(key)}" data-label="${escapeHtml(c.name)}" data-done-text="${escapeHtml(s.concept.practisedBadge)}" data-todo-text="${escapeHtml(s.concept.markPractised)}">
            ${done ? escapeHtml(s.concept.practisedBadge) : escapeHtml(s.concept.markPractised)}
          </button>
        </div>
      </div>
    </section>

    ${
      c.image
        ? `<div class="hero-visual-frame">
             <img
               src="${escapeHtml(c.image)}"
               alt="${escapeHtml(c.name)} concept drawing"
               data-zoom-src="${escapeHtml(c.image)}"
               data-zoom-alt="${escapeHtml(c.name)}"
             />
             <div class="visual-caption">
               <span>${escapeHtml(formatStr(s.concept.drawingCaption, { name: c.name }))}</span>
               <span>${escapeHtml(s.concept.clickImageEnlarge)}</span>
             </div>
           </div>`
        : ""
    }

    <div class="lesson-layout">
      <div class="lesson-main">
        <details class="toc-mobile" id="toc-mobile" hidden></details>
        <div class="lesson-body" id="lesson-body">
          ${renderBlocks(c.blocks)}
        </div>
      </div>
      <aside class="toc-rail" id="toc-rail" aria-label="${escapeHtml(s.home.toc.heading)}" hidden></aside>
    </div>

    <div style="margin-top:32px;">
      <button type="button" class="btn btn-secondary" data-route="#module/concept-selling">${escapeHtml(s.concept.backToConceptBtn)}</button>
    </div>
  `;
}

/* ---------------- QUIZZES VIEW ---------------- */

function renderMatcherView() {
  const s = S();
  return `
    <section class="page-hero">
      <div class="breadcrumb"><a href="#home">${escapeHtml(s.matcher.homeCrumb)}</a> <span>›</span> <span>${escapeHtml(s.matcher.crumbTitle)}</span></div>
      <div class="page-hero-top">
        <div>
          <h1 class="page-title">${escapeHtml(s.matcher.titleMain)} <span class="serif-accent">${escapeHtml(s.matcher.titleAccent)}</span></h1>
          <p class="page-subtitle">${escapeHtml(s.matcher.subtitle)}</p>
        </div>
      </div>
    </section>

    <div id="matcher-root">
      ${renderMatcherContent(state.matcherSelections, state.hub.products || [], state.hub.concepts || [], state.lang, s)}
    </div>
  `;
}

function renderQuizzesView() {
  const s = S();
  const quizzes = getQuizzes(state.lang);
  const quiz = getQuizById(state.activeQuizId, state.lang);
  state.activeQuizId = quiz.id;
  const saved = state.user?.quizScores?.[quiz.id];
  const passedTotal = quizzes.filter((q) => Boolean(state.user?.quizScores?.[q.id]?.passed)).length;

  if (!state.quizSession || state.quizSession.quizId !== quiz.id) {
    state.quizSession = { quizId: quiz.id, answers: {}, submitted: false };
  }

  const sess = state.quizSession;
  const totalQ = quiz.questions.length;
  let correctCount = 0;
  if (sess.submitted) {
    quiz.questions.forEach((q) => {
      if (sess.answers[q.id] === q.correctIndex) correctCount++;
    });
  }
  const pct = sess.submitted ? Math.round((correctCount / totalQ) * 100) : 0;
  const passed = pct >= quiz.passMark;
  const linkedProduct = (state.hub?.products || []).find((pr) => pr.slug === quiz.productSlug);

  return `
    <section class="page-hero">
      <div class="breadcrumb"><a href="#home">${escapeHtml(s.quiz.homeCrumb)}</a> <span>›</span> <span>${escapeHtml(s.quiz.crumbTitle)}</span></div>
      <div class="page-hero-top">
        <div>
          <h1 class="page-title">📝 ${escapeHtml(quiz.title)}</h1>
          <p class="page-subtitle">${escapeHtml(quiz.description)}</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
          <div class="pill pill-blue">${escapeHtml(formatStr(s.quiz.allQuizzesPassedFmt, { passed: passedTotal, total: quizzes.length }))}</div>
          ${
            saved
              ? `<div class="pill ${saved.passed ? "pill-emerald" : "pill-amber"}">
                   ${escapeHtml(
                     formatStr(s.quiz.bestScore, {
                       score: saved.bestScore,
                       attempts: saved.attempts,
                       unit: saved.attempts === 1 ? s.quiz.attemptSingular : s.quiz.attemptPlural
                     })
                   )}
                 </div>`
              : `<div class="pill pill-gray">${escapeHtml(formatStr(s.quiz.passMark, { pass: quiz.passMark }))}</div>`
          }
        </div>
      </div>
    </section>

    <div class="section-block" style="margin-top:0;margin-bottom:26px;">
      <div class="stat-label" style="margin-bottom:10px;">${escapeHtml(s.quiz.selectorHeading)}</div>
      <div class="quiz-selector-strip">
        ${quizzes
          .map((q) => {
            const qSaved = state.user?.quizScores?.[q.id];
            const active = q.id === quiz.id;
            return `
              <button type="button" class="quiz-tab-btn ${active ? "active" : ""}" data-select-quiz="${escapeHtml(q.id)}">
                <div class="quiz-tab-top">
                  <span class="pill ${q.isMicro ? "pill-purple" : "pill-blue"}">${q.isMicro ? escapeHtml(s.quiz.microBadge) : escapeHtml(s.quiz.coreBadge)}</span>
                  ${qSaved?.passed ? `<span class="pill pill-emerald">✓ ${qSaved.bestScore}%</span>` : qSaved ? `<span class="pill pill-amber">${qSaved.bestScore}%</span>` : ""}
                </div>
                <strong>${escapeHtml(q.title)}</strong>
              </button>
            `;
          })
          .join("")}
      </div>
    </div>

    ${
      sess.submitted
        ? `<div class="notion-callout ${passed ? "green" : "yellow"}" style="margin-bottom:24px;">
             <span class="callout-icon">${passed ? "🎉" : "📚"}</span>
             <div class="callout-content">
               <strong>${escapeHtml(
                 formatStr(s.quiz.resultHeadline, {
                   correct: correctCount,
                   total: totalQ,
                   pct,
                   status: passed ? s.quiz.statusPassed : formatStr(s.quiz.statusRetry, { pass: quiz.passMark })
                 })
               )}</strong>
               <p>${escapeHtml(passed ? s.quiz.passedDesc : s.quiz.retryDesc)}</p>
               <div style="display:flex;gap:10px;flex-wrap:wrap;">
                 <button type="button" class="btn btn-primary btn-sm" id="retry-quiz-btn">${escapeHtml(s.quiz.retakeBtn)}</button>
                 <button type="button" class="btn btn-secondary btn-sm" data-route="#product/${escapeHtml(quiz.productSlug)}">${escapeHtml(linkedProduct ? formatStr(s.quiz.reviewProductBtn, { title: linkedProduct.name }) : s.quiz.reviewEvolusiBtn)}</button>
               </div>
             </div>
           </div>`
        : ""
    }

    <div style="display:grid;gap:20px;">
      ${quiz.questions
        .map((q, idx) => {
          const picked = sess.answers[q.id];
          return `
            <div class="quiz-card">
              <div style="font-size:0.72rem;font-weight:700;color:var(--accent);text-transform:uppercase;letter-spacing:0.1em;">${escapeHtml(formatStr(s.quiz.questionLabel, { num: idx + 1, total: totalQ }))}</div>
              <h3 style="margin-top:8px;">${escapeHtml(q.prompt)}</h3>
              <div class="quiz-options">
                ${q.options
                  .map((opt, optIdx) => {
                    let cls = "quiz-option";
                    if (sess.submitted) {
                      if (optIdx === q.correctIndex) cls += " correct";
                      else if (picked === optIdx) cls += " wrong";
                    } else if (picked === optIdx) {
                      cls += " selected";
                    }
                    return `
                      <button
                        type="button"
                        class="${cls}"
                        data-q="${escapeHtml(q.id)}"
                        data-opt="${optIdx}"
                        ${sess.submitted ? "disabled" : ""}
                      >
                        <strong>${String.fromCharCode(65 + optIdx)}.</strong>
                        <span>${escapeHtml(opt)}</span>
                      </button>
                    `;
                  })
                  .join("")}
              </div>
              ${
                sess.submitted
                  ? `<div class="notion-callout ${picked === q.correctIndex ? "green" : "blue"}">
                       <span class="callout-icon">${picked === q.correctIndex ? "✅" : "💡"}</span>
                       <div class="callout-content"><p>${escapeHtml(q.explanation)}</p></div>
                     </div>`
                  : ""
              }
            </div>
          `;
        })
        .join("")}
    </div>

    ${
      !sess.submitted
        ? `<div style="margin-top:24px;display:flex;justify-content:flex-end;">
             <button type="button" class="btn btn-primary" id="submit-quiz-btn">${escapeHtml(s.quiz.submitBtn)}</button>
           </div>`
        : ""
    }
  `;
}

/* ---------------- MANAGER & ADMIN VIEW ---------------- */

function renderAdminView() {
  const s = S();
  if (state.user?.role !== "admin") {
    return `<div class="card"><h2>${escapeHtml(s.admin.restrictedTitle)}</h2><p>${escapeHtml(s.admin.restrictedBody)}</p></div>`;
  }

  const users = state.allUsers || [];
  const filtered = users.filter((u) => {
    if (state.adminFilter === "active") return u.active !== false;
    if (state.adminFilter === "revoked") return u.active === false;
    if (state.adminFilter === "rookie") return u.track === "rookie";
    return true;
  });

  const activeCount = users.filter((u) => u.active !== false).length;
  const passedEvolusiCount = users.filter((u) => u.quizScores?.["evolusi-knowledge-check"]?.passed).length;
  const newFbCount = (state.feedbackItems || []).filter((f) => (f.status || "new") === "new").length;

  return `
    <section class="page-hero">
      <div class="breadcrumb"><a href="#home">${escapeHtml(s.admin.homeCrumb)}</a> <span>›</span> <span>${escapeHtml(s.admin.crumbTitle)}</span></div>
      <div class="page-hero-top">
        <div>
          <h1 class="page-title">🛡️ ${escapeHtml(s.admin.titleMain)} <span class="serif-accent">${escapeHtml(s.admin.titleAccent)}</span></h1>
          <p class="page-subtitle">${escapeHtml(s.admin.subtitle)}</p>
        </div>
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;">
          ${
            newFbCount > 0
              ? `<button type="button" class="btn btn-primary btn-sm" id="jump-feedback-btn">${escapeHtml(formatStr(s.feedback.jumpToInbox, { count: newFbCount }))}</button>`
              : ""
          }
          <span class="pill pill-amber">${escapeHtml(s.admin.managersBadge)}</span>
        </div>
      </div>
    </section>

    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-label">${escapeHtml(s.admin.kpiActiveAccounts)}</div>
        <div class="stat-value">${activeCount} / ${users.length}</div>
        <div style="font-size:0.8rem;color:var(--ink-subtle);">${escapeHtml(s.admin.kpiActiveNote)}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">${escapeHtml(s.admin.kpiQuizPassed)}</div>
        <div class="stat-value">${passedEvolusiCount} / ${users.length}</div>
        <div style="font-size:0.8rem;color:var(--ink-subtle);">${escapeHtml(s.admin.kpiQuizNote)}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">${escapeHtml(s.admin.kpiSyncSource)}</div>
        <div class="stat-value" style="font-size:1.55rem;">${escapeHtml(s.admin.kpiSyncVal)}</div>
        <div style="font-size:0.8rem;color:var(--ink-subtle);">${escapeHtml(s.admin.kpiSyncNote)}</div>
      </div>
    </div>

    <div class="filter-bar">
      <button type="button" class="filter-chip ${state.adminFilter === "all" ? "active" : ""}" data-admin-filter="all">${escapeHtml(formatStr(s.admin.filterAll, { count: users.length }))}</button>
      <button type="button" class="filter-chip ${state.adminFilter === "active" ? "active" : ""}" data-admin-filter="active">${escapeHtml(formatStr(s.admin.filterActive, { count: activeCount }))}</button>
      <button type="button" class="filter-chip ${state.adminFilter === "revoked" ? "active" : ""}" data-admin-filter="revoked">${escapeHtml(formatStr(s.admin.filterRevoked, { count: users.length - activeCount }))}</button>
      <button type="button" class="filter-chip ${state.adminFilter === "rookie" ? "active" : ""}" data-admin-filter="rookie">${escapeHtml(s.admin.filterRookie)}</button>
    </div>

    <div class="table-scroll" style="margin-bottom:28px;">
      <table class="notion-table">
        <thead>
          <tr>
            <th>${escapeHtml(s.admin.thAgent)}</th>
            <th>${escapeHtml(s.admin.thTrackRole)}</th>
            <th>${escapeHtml(s.admin.thFirst7)}</th>
            <th>${escapeHtml(s.admin.thLessons)}</th>
            <th>${escapeHtml(s.admin.thQuiz)}</th>
            <th>${escapeHtml(s.admin.thAccess)}</th>
          </tr>
        </thead>
        <tbody>
          ${filtered
            .map((u) => {
              const f7 = getFirst7Progress(u, state.hub);
              const doneCount = getCompletedCount(u);
              const qz = u.quizScores?.["evolusi-knowledge-check"];
              const isSelf = u.uid === state.user.uid;
              const isActive = u.active !== false;
              return `
                <tr>
                  <td>
                    <strong>${escapeHtml(u.displayName)}</strong><br>
                    <small style="color:var(--ink-subtle);">${escapeHtml(u.email)}</small>
                  </td>
                  <td>
                    <span class="pill ${u.role === "admin" ? "pill-amber" : "pill-gray"}">${escapeHtml(u.track || "agent")} (${escapeHtml(u.role)})</span>
                  </td>
                  <td><strong>${f7.checked} / ${f7.total}</strong> ${escapeHtml(s.admin.daysUnit)}</td>
                  <td>${doneCount} ${escapeHtml(s.admin.completedUnit)}</td>
                  <td>
                    ${
                      qz
                        ? `<span class="pill ${qz.passed ? "pill-emerald" : "pill-amber"}">${qz.bestScore}% ${qz.passed ? escapeHtml(s.admin.passedPill) : escapeHtml(s.admin.retryPill)}</span>`
                        : `<span style="color:var(--ink-subtle);">${escapeHtml(s.admin.noScore)}</span>`
                    }
                  </td>
                  <td>
                    ${
                      isSelf
                        ? `<span class="pill pill-emerald">${escapeHtml(s.admin.currentAdmin)}</span>`
                        : `<button type="button" class="switch-btn ${isActive ? "active" : "revoked"}" data-toggle-uid="${escapeHtml(u.uid)}" data-next-active="${!isActive}">
                             ${isActive ? escapeHtml(s.admin.activeBtn) : escapeHtml(s.admin.revokedBtn)}
                           </button>`
                    }
                  </td>
                </tr>
              `;
            })
            .join("")}
        </tbody>
      </table>
    </div>

    ${renderFeedbackInbox(s)}

    <div class="card" style="margin-top:24px;">
      <h2 class="card-title">${escapeHtml(s.admin.addTitle)}</h2>
      <p style="font-size:0.86rem;color:var(--ink-muted);margin-top:0;">
        ${escapeHtml(isLiveFirebaseConfigured() ? s.admin.addDescLive : s.admin.addDescDemo)}
      </p>
      <form id="admin-add-form" style="display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));align-items:end;">
        ${
          isLiveFirebaseConfigured()
            ? `<div class="field-group" style="margin:0;">
                 <label for="new-uid">${escapeHtml(s.admin.uidLabel)}</label>
                 <input id="new-uid" class="input" type="text" placeholder="${escapeHtml(s.admin.uidPlaceholder)}" required />
               </div>`
            : ""
        }
        <div class="field-group" style="margin:0;">
          <label for="new-name">${escapeHtml(s.admin.nameLabel)}</label>
          <input id="new-name" class="input" type="text" placeholder="${escapeHtml(s.admin.namePlaceholder)}" required />
        </div>
        <div class="field-group" style="margin:0;">
          <label for="new-email">${escapeHtml(s.admin.emailLabel)}</label>
          <input id="new-email" class="input" type="email" placeholder="${escapeHtml(s.admin.emailPlaceholder)}" required />
        </div>
        <div class="field-group" style="margin:0;">
          <label for="new-track">${escapeHtml(s.admin.trackLabel)}</label>
          <select id="new-track" class="input">
            <option value="rookie">${escapeHtml(s.admin.trackRookie)}</option>
            <option value="veteran">${escapeHtml(s.admin.trackVeteran)}</option>
            <option value="manager">${escapeHtml(s.admin.trackManager)}</option>
          </select>
        </div>
        <div class="field-group" style="margin:0;">
          <label for="new-role">${escapeHtml(s.admin.roleLabel)}</label>
          <select id="new-role" class="input">
            <option value="agent">${escapeHtml(s.admin.roleAgent)}</option>
            <option value="admin">${escapeHtml(s.admin.roleAdmin)}</option>
          </select>
        </div>
        <button type="submit" class="btn btn-primary">${escapeHtml(s.admin.createProfileBtn)}</button>
      </form>
    </div>
  `;
}

function getFeedbackCategoryLabel(category, s) {
  const map = {
    confusing: s.feedback.catConfusing,
    outdated: s.feedback.catOutdated,
    missing: s.feedback.catMissing,
    bug: s.feedback.catBug,
    suggestion: s.feedback.catSuggestion
  };
  return map[category] || s.feedback.catSuggestion;
}

function renderFeedbackInbox(s) {
  const items = Array.isArray(state.feedbackItems) ? state.feedbackItems : [];
  const newCount = items.filter((f) => (f.status || "new") === "new").length;
  const reviewedCount = items.filter((f) => f.status === "reviewed").length;
  const resolvedCount = items.filter((f) => f.status === "resolved").length;
  const visible = items.filter((f) => {
    const st = f.status || "new";
    if (state.feedbackFilter === "all") return true;
    return st === state.feedbackFilter;
  });

  return `
    <div class="card" id="admin-feedback-inbox" style="margin-bottom:24px;">
      <div class="feedback-inbox-head">
        <div>
          <h2 class="card-title" style="margin-bottom:4px;">${escapeHtml(s.feedback.inboxTitle)}</h2>
          <p style="font-size:0.86rem;color:var(--ink-muted);margin:0;">${escapeHtml(s.feedback.inboxDesc)}</p>
        </div>
        <div class="filter-bar" style="margin:0;align-items:center;">
          <button type="button" class="filter-chip ${state.feedbackFilter === "all" ? "active" : ""}" data-fb-filter="all">${escapeHtml(s.feedback.filterAll)} (${items.length})</button>
          <button type="button" class="filter-chip ${state.feedbackFilter === "new" ? "active" : ""}" data-fb-filter="new">${escapeHtml(s.feedback.filterNew)} (${newCount})</button>
          <button type="button" class="filter-chip ${state.feedbackFilter === "reviewed" ? "active" : ""}" data-fb-filter="reviewed">${escapeHtml(s.feedback.filterReviewed)} (${reviewedCount})</button>
          <button type="button" class="filter-chip ${state.feedbackFilter === "resolved" ? "active" : ""}" data-fb-filter="resolved">${escapeHtml(s.feedback.filterResolved)} (${resolvedCount})</button>
          <button type="button" class="btn btn-secondary btn-sm" id="refresh-feedback-btn">${escapeHtml(s.feedback.refreshBtn)}</button>
        </div>
      </div>
      ${
        visible.length === 0
          ? `<p style="font-size:0.88rem;color:var(--ink-subtle);margin:0;">${escapeHtml(s.feedback.emptyInbox)}</p>`
          : `<div class="feedback-list">
               ${visible
                 .map((item) => {
                   const st = item.status || "new";
                   const statusLabel =
                     st === "resolved"
                       ? s.feedback.statusResolved
                       : st === "reviewed"
                       ? s.feedback.statusReviewed
                       : s.feedback.statusNew;
                   const statusPill =
                     st === "resolved" ? "pill-emerald" : st === "reviewed" ? "pill-gray" : "pill-amber";
                   const dateStr = item.createdAt
                     ? new Date(item.createdAt).toLocaleString(state.lang === "bm" ? "ms-MY" : "en-MY", {
                         day: "2-digit",
                         month: "short",
                         hour: "2-digit",
                         minute: "2-digit"
                       })
                     : "";
                   return `
                     <div class="feedback-card">
                       <div class="feedback-card-top">
                         <div class="feedback-card-author">
                           <strong>${escapeHtml(item.authorName || "Agent")}</strong>
                           <span>${escapeHtml(item.authorEmail || "")}</span>
                         </div>
                         <div class="feedback-card-badges">
                           <span class="pill pill-gray">${escapeHtml(getFeedbackCategoryLabel(item.category, s))}</span>
                           <span class="pill ${statusPill}">${escapeHtml(statusLabel)}</span>
                         </div>
                       </div>
                       <p class="feedback-card-message">${escapeHtml(item.message || "")}</p>
                       <div class="feedback-card-foot">
                         <div class="feedback-card-meta">${escapeHtml(item.pageRoute || "#home")} • ${escapeHtml(dateStr)}</div>
                         <div class="feedback-card-actions">
                           ${
                             st !== "reviewed"
                               ? `<button type="button" class="btn btn-secondary btn-sm" data-fb-id="${escapeHtml(item.id)}" data-fb-status="reviewed">${escapeHtml(s.feedback.markReviewedBtn)}</button>`
                               : ""
                           }
                           ${
                             st !== "resolved"
                               ? `<button type="button" class="btn btn-primary btn-sm" data-fb-id="${escapeHtml(item.id)}" data-fb-status="resolved">${escapeHtml(s.feedback.markResolvedBtn)}</button>`
                               : `<button type="button" class="btn btn-secondary btn-sm" data-fb-id="${escapeHtml(item.id)}" data-fb-status="new">${escapeHtml(s.feedback.markNewBtn)}</button>`
                           }
                         </div>
                       </div>
                     </div>
                   `;
                 })
                 .join("")}
             </div>`
      }
    </div>
  `;
}

function renderFeedbackModal() {
  if (!state.feedbackModalOpen) return "";
  const s = S();
  return `
    <div class="feedback-modal-overlay" id="feedback-backdrop" role="dialog" aria-modal="true" aria-labelledby="feedback-modal-title">
      <div class="feedback-modal">
        <div class="feedback-modal-head">
          <div>
            <h2 id="feedback-modal-title">${escapeHtml(s.feedback.modalTitle)}</h2>
            <p>${escapeHtml(s.feedback.modalSubtitle)}</p>
          </div>
          <button type="button" class="icon-btn" id="close-feedback-btn" aria-label="${escapeHtml(s.feedback.closeAria)}">✕</button>
        </div>
        <form id="feedback-form" style="display:grid;gap:14px;">
          <div style="display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));align-items:end;">
            <div class="field-group" style="margin:0;">
              <label for="feedback-category">${escapeHtml(s.feedback.categoryLabel)}</label>
              <select id="feedback-category" class="input">
                <option value="confusing">${escapeHtml(s.feedback.catConfusing)}</option>
                <option value="outdated">${escapeHtml(s.feedback.catOutdated)}</option>
                <option value="missing">${escapeHtml(s.feedback.catMissing)}</option>
                <option value="bug">${escapeHtml(s.feedback.catBug)}</option>
                <option value="suggestion">${escapeHtml(s.feedback.catSuggestion)}</option>
              </select>
            </div>
            <div class="field-group" style="margin:0;">
              <label>${escapeHtml(s.feedback.pageLabel)}</label>
              <div class="feedback-route-chip">${escapeHtml(state.route || "#home")}</div>
            </div>
          </div>
          <div class="field-group" style="margin:0;">
            <label for="feedback-message">${escapeHtml(s.feedback.messageLabel)}</label>
            <textarea id="feedback-message" class="input" rows="4" maxlength="2000" placeholder="${escapeHtml(s.feedback.messagePlaceholder)}" required></textarea>
          </div>
          <div class="feedback-modal-actions">
            <button type="button" class="btn btn-secondary" id="cancel-feedback-btn">${escapeHtml(s.feedback.cancelBtn)}</button>
            <button type="submit" class="btn btn-primary" id="submit-feedback-btn">${escapeHtml(s.feedback.submitBtn)}</button>
          </div>
        </form>
      </div>
    </div>
  `;
}

/* ---------------- MAIN RENDER & EVENTS ---------------- */

function renderCurrentPage() {
  const r = state.route;
  if (r === "#home" || !r) return renderHomeView();
  if (r === "#matcher") return renderMatcherView();
  if (r === "#quizzes") return renderQuizzesView();
  if (r === "#admin") return renderAdminView();
  if (r.startsWith("#module/")) return renderModuleView(r.replace("#module/", ""));
  if (r.startsWith("#product/")) return renderProductView(r.replace("#product/", ""));
  if (r.startsWith("#concept/")) return renderConceptView(r.replace("#concept/", ""));
  return renderHomeView();
}

function updateSearchPopover() {
  const s = S();
  const slot = document.getElementById("search-results-slot");
  if (!slot) return;
  const results = buildSearchResults(state.searchQuery);
  if (!state.searchQuery.trim()) {
    slot.innerHTML = "";
    return;
  }
  if (results.length === 0) {
    slot.innerHTML = `<div class="search-results-pop"><div style="padding:12px 14px;color:var(--ink-subtle);font-size:0.85rem;">${escapeHtml(s.topbar.noResults)}</div></div>`;
    return;
  }
  slot.innerHTML = `
    <div class="search-results-pop">
      ${results
        .map(
          (res) => `
          <button type="button" class="search-result-item" data-route="${escapeHtml(res.route)}" ${res.quizId ? `data-quiz-id="${escapeHtml(res.quizId)}"` : ""}>
            <span>${escapeHtml(res.icon)}</span>
            <div>
              <strong>${escapeHtml(res.title)}</strong>
              <span>${escapeHtml(res.subtitle)}</span>
            </div>
          </button>
        `
        )
        .join("")}
    </div>
  `;
  slot.querySelectorAll("[data-route]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (btn.dataset.quizId) state.activeQuizId = btn.dataset.quizId;
      navigate(btn.dataset.route);
    });
  });
}

function render() {
  if (!state.user) {
    renderLogin();
    return;
  }

  const s = S();

  rootEl.innerHTML = `
    <div class="app-shell ${state.sidebarCollapsed ? "sidebar-collapsed" : ""}">
      ${renderSidebar()}
      <div class="main-wrap">
        ${renderTopbar()}
        <main class="page-container animate-in">
          ${renderCurrentPage()}
        </main>
      </div>
      ${renderMobileBottomNav()}
    </div>
    ${renderFeedbackModal()}
  `;

  wireLangSwitcher();
  wireThemeSwitcher();

  const openFeedbackBtn = document.getElementById("open-feedback-btn");
  if (openFeedbackBtn) {
    openFeedbackBtn.addEventListener("click", () => {
      state.feedbackModalOpen = true;
      render();
      const ta = document.getElementById("feedback-message");
      if (ta) ta.focus();
    });
  }
  document.querySelectorAll("[data-open-feedback]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.feedbackModalOpen = true;
      render();
      const ta = document.getElementById("feedback-message");
      if (ta) ta.focus();
    });
  });

  const feedbackBackdrop = document.getElementById("feedback-backdrop");
  const closeFeedbackBtn = document.getElementById("close-feedback-btn");
  const cancelFeedbackBtn = document.getElementById("cancel-feedback-btn");
  if (feedbackBackdrop) {
    feedbackBackdrop.addEventListener("click", (e) => {
      if (e.target === feedbackBackdrop) {
        state.feedbackModalOpen = false;
        render();
      }
    });
  }
  if (closeFeedbackBtn) {
    closeFeedbackBtn.addEventListener("click", () => {
      state.feedbackModalOpen = false;
      render();
    });
  }
  if (cancelFeedbackBtn) {
    cancelFeedbackBtn.addEventListener("click", () => {
      state.feedbackModalOpen = false;
      render();
    });
  }

  const feedbackForm = document.getElementById("feedback-form");
  if (feedbackForm) {
    feedbackForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const category = document.getElementById("feedback-category").value;
      const message = document.getElementById("feedback-message").value.trim();
      if (message.length < 3) {
        showToast(s.feedback.errShort);
        return;
      }
      const submitBtn = document.getElementById("submit-feedback-btn");
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = s.feedback.submittingBtn;
      }
      try {
        await portalService.submitFeedback(state.user, {
          category,
          pageRoute: state.route || "#home",
          message
        });
        if (state.user.role === "admin") {
          state.feedbackItems = await portalService.listFeedback().catch(() => state.feedbackItems);
        }
        state.feedbackModalOpen = false;
        showToast(s.feedback.toastSent);
        render();
      } catch (err) {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = s.feedback.submitBtn;
        }
        showToast(err.message || s.feedback.toastFailed);
      }
    });
  }

  document.querySelectorAll("[data-route]").forEach((el) => {
    el.addEventListener("click", () => navigate(el.dataset.route));
  });

  document.querySelectorAll("[data-scroll-id]").forEach((el) => {
    el.addEventListener("click", () => {
      const target = document.getElementById(el.dataset.scrollId);
      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  });

  function bindMatcherEvents() {
    const mRoot = document.getElementById("matcher-root");
    if (!mRoot) return;
    mRoot.querySelectorAll("[data-matcher-dim]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.matcherSelections = {
          ...state.matcherSelections,
          [btn.dataset.matcherDim]: btn.dataset.matcherVal
        };
        mRoot.innerHTML = renderMatcherContent(
          state.matcherSelections,
          state.hub.products || [],
          state.hub.concepts || [],
          state.lang,
          S()
        );
        bindMatcherEvents();
      });
    });
    const resetBtn = document.getElementById("matcher-reset-btn");
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        state.matcherSelections = { ...DEFAULT_MATCHER_SELECTIONS };
        mRoot.innerHTML = renderMatcherContent(
          state.matcherSelections,
          state.hub.products || [],
          state.hub.concepts || [],
          state.lang,
          S()
        );
        bindMatcherEvents();
      });
    }
    mRoot.querySelectorAll("[data-route]").forEach((el) => {
      el.addEventListener("click", () => navigate(el.dataset.route));
    });
  }
  bindMatcherEvents();

  function bindInlineQuizEvents() {
    const iqRoot = document.getElementById("inline-quiz-root");
    if (!iqRoot) return;
    const qId = iqRoot.dataset.quizId;
    const quiz = getQuizById(qId, state.lang);
    if (!quiz) return;
    if (!state.inlineQuizSessions[quiz.id]) {
      state.inlineQuizSessions[quiz.id] = { answers: {}, submitted: false };
    }
    const sess = state.inlineQuizSessions[quiz.id];

    iqRoot.querySelectorAll("[data-iq-q]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (sess.submitted) return;
        sess.answers[btn.dataset.iqQ] = Number(btn.dataset.iqOpt);
        iqRoot.innerHTML = renderInlineQuizInner(quiz);
        bindInlineQuizEvents();
      });
    });

    const submitBtn = document.getElementById("inline-quiz-submit");
    if (submitBtn) {
      submitBtn.addEventListener("click", async () => {
        if (Object.keys(sess.answers).length < quiz.questions.length) {
          showToast(formatStr(S().quiz.answerAllToast, { total: quiz.questions.length }));
          return;
        }
        let correct = 0;
        quiz.questions.forEach((q) => {
          if (sess.answers[q.id] === q.correctIndex) correct++;
        });
        const score = Math.round((correct / quiz.questions.length) * 100);
        const passed = score >= quiz.passMark;
        const prev = state.user?.quizScores?.[quiz.id];
        const nextScores = {
          ...(state.user.quizScores || {}),
          [quiz.id]: {
            bestScore: prev ? Math.max(prev.bestScore, score) : score,
            lastScore: score,
            attempts: (prev?.attempts || 0) + 1,
            passed: Boolean(prev?.passed || passed),
            updatedAt: new Date().toISOString()
          }
        };
        sess.submitted = true;
        state.user = await portalService.updateOwnProgress(state.user.uid, {
          quizScores: nextScores
        });
        if (state.user.role === "admin") {
          state.allUsers = await portalService.listAllUsers().catch(() => state.allUsers);
        }
        showToast(formatStr(S().quiz.savedToast, { score }));
        iqRoot.innerHTML = renderInlineQuizInner(quiz);
        bindInlineQuizEvents();
      });
    }

    const retryBtn = document.getElementById("inline-quiz-retry");
    if (retryBtn) {
      retryBtn.addEventListener("click", () => {
        state.inlineQuizSessions[quiz.id] = { answers: {}, submitted: false };
        iqRoot.innerHTML = renderInlineQuizInner(quiz);
        bindInlineQuizEvents();
      });
    }
  }
  bindInlineQuizEvents();

  document.querySelectorAll("[data-zoom-src]").forEach((img) => {
    img.addEventListener("click", () => openLightbox(img.dataset.zoomSrc, img.dataset.zoomAlt));
  });

  const welcomeVideoToggleBtn = document.getElementById("toggle-welcome-video-btn");
  if (welcomeVideoToggleBtn) {
    welcomeVideoToggleBtn.addEventListener("click", () => {
      state.hideWelcomeVideo = !state.hideWelcomeVideo;
      try {
        localStorage.setItem(HIDE_WELCOME_VIDEO_KEY, String(state.hideWelcomeVideo));
      } catch {}
      showToast(state.hideWelcomeVideo ? s.home.welcomeVideo.toastHidden : s.home.welcomeVideo.toastShown);
      render();
    });
  }

  const menuBtn = document.getElementById("menu-toggle");
  const collapseInner = document.getElementById("sidebar-collapse-inner");
  const backdrop = document.getElementById("sidebar-backdrop");
  if (menuBtn) {
    menuBtn.addEventListener("click", toggleSidebar);
  }
  if (collapseInner) {
    collapseInner.addEventListener("click", toggleSidebar);
  }
  if (backdrop) {
    backdrop.addEventListener("click", () => {
      state.mobileDrawerOpen = false;
      render();
    });
  }

  const logoutBtn = document.getElementById("logout-btn");
  if (logoutBtn) {
    logoutBtn.addEventListener("click", async () => {
      await portalService.signOut();
      state.user = null;
      state.allUsers = [];
      state.feedbackItems = [];
      state.feedbackModalOpen = false;
      state.loginError = "";
      render();
    });
  }

  const searchEl = document.getElementById("global-search");
  if (searchEl) {
    searchEl.addEventListener("input", (e) => {
      state.searchQuery = e.target.value;
      updateSearchPopover();
    });
    updateSearchPopover();
  }

  document.querySelectorAll(".roadmap-checkbox").forEach((cb) => {
    cb.addEventListener("change", (e) => {
      toggleDayCheck(e.target.dataset.dayKey, e.target.checked, e.target);
    });
  });

  const jumpFeedbackBtn = document.getElementById("jump-feedback-btn");
  if (jumpFeedbackBtn) {
    jumpFeedbackBtn.addEventListener("click", () => {
      const box = document.getElementById("admin-feedback-inbox");
      if (box) box.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }

  const refreshFeedbackBtn = document.getElementById("refresh-feedback-btn");
  if (refreshFeedbackBtn) {
    refreshFeedbackBtn.addEventListener("click", async () => {
      try {
        state.feedbackItems = await portalService.listFeedback();
        render();
      } catch (err) {
        showToast(err.message || s.feedback.toastFailed);
      }
    });
  }

  setupInPageToc();

  const completeBtn = document.getElementById("complete-btn");
  if (completeBtn) {
    completeBtn.addEventListener("click", () =>
      toggleLessonComplete(completeBtn.dataset.key, completeBtn.dataset.label)
    );
  }
  const bookmarkBtn = document.getElementById("bookmark-btn");
  if (bookmarkBtn) {
    bookmarkBtn.addEventListener("click", () =>
      toggleBookmark(bookmarkBtn.dataset.key, bookmarkBtn.dataset.label)
    );
  }

  document.querySelectorAll("[data-seg]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.productSegment = btn.dataset.seg;
      render();
    });
  });
  document.querySelectorAll("[data-cat]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.conceptCategory = btn.dataset.cat;
      render();
    });
  });
  document.querySelectorAll("[data-admin-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.adminFilter = btn.dataset.adminFilter;
      render();
    });
  });
  document.querySelectorAll("[data-fb-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.feedbackFilter = btn.dataset.fbFilter;
      render();
    });
  });
  document.querySelectorAll("[data-fb-id]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const id = btn.dataset.fbId;
      const nextStatus = btn.dataset.fbStatus;
      try {
        await portalService.adminUpdateFeedbackStatus(id, nextStatus);
        state.feedbackItems = await portalService.listFeedback().catch(() => state.feedbackItems);
        showToast(s.feedback.toastUpdated);
        render();
      } catch (err) {
        showToast(err.message || s.feedback.toastFailed);
      }
    });
  });

  document.querySelectorAll("[data-select-quiz]").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.activeQuizId = btn.dataset.selectQuiz;
      state.quizSession = null;
      render();
    });
  });

  document.querySelectorAll("[data-q]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (!state.quizSession || state.quizSession.submitted) return;
      state.quizSession.answers[btn.dataset.q] = Number(btn.dataset.opt);
      render();
    });
  });

  const submitQuizBtn = document.getElementById("submit-quiz-btn");
  if (submitQuizBtn) {
    submitQuizBtn.addEventListener("click", async () => {
      const quiz = getQuizById(state.activeQuizId, state.lang);
      const sess = state.quizSession;
      if (Object.keys(sess.answers).length < quiz.questions.length) {
        showToast(formatStr(s.quiz.answerAllToast, { total: quiz.questions.length }));
        return;
      }
      let correct = 0;
      quiz.questions.forEach((q) => {
        if (sess.answers[q.id] === q.correctIndex) correct++;
      });
      const score = Math.round((correct / quiz.questions.length) * 100);
      const passed = score >= quiz.passMark;
      const prev = state.user?.quizScores?.[quiz.id];
      const nextScores = {
        ...(state.user.quizScores || {}),
        [quiz.id]: {
          bestScore: prev ? Math.max(prev.bestScore, score) : score,
          lastScore: score,
          attempts: (prev?.attempts || 0) + 1,
          passed: Boolean(prev?.passed || passed),
          updatedAt: new Date().toISOString()
        }
      };
      sess.submitted = true;
      state.user = await portalService.updateOwnProgress(state.user.uid, {
        quizScores: nextScores
      });
      if (state.user.role === "admin") {
        state.allUsers = await portalService.listAllUsers();
      }
      showToast(formatStr(s.quiz.savedToast, { score }));
      render();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  const retryQuizBtn = document.getElementById("retry-quiz-btn");
  if (retryQuizBtn) {
    retryQuizBtn.addEventListener("click", () => {
      const quiz = getQuizById(state.activeQuizId, state.lang);
      state.quizSession = { quizId: quiz.id, answers: {}, submitted: false };
      render();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  document.querySelectorAll("[data-toggle-uid]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const targetUid = btn.dataset.toggleUid;
      const nextActive = btn.dataset.nextActive === "true";
      await portalService.adminUpdateUser(targetUid, { active: nextActive });
      state.allUsers = await portalService.listAllUsers();
      showToast(nextActive ? s.toasts.accessRestored : s.toasts.accessRevoked);
      render();
    });
  });

  const addForm = document.getElementById("admin-add-form");
  if (addForm) {
    addForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const uidInput = document.getElementById("new-uid");
      const targetUid = uidInput ? uidInput.value.trim() : "";
      const displayName = document.getElementById("new-name").value.trim();
      const email = document.getElementById("new-email").value.trim();
      const track = document.getElementById("new-track").value;
      const role = document.getElementById("new-role").value;
      try {
        await portalService.adminCreateUserProfile(targetUid, {
          displayName,
          email,
          track,
          role
        });
        state.allUsers = await portalService.listAllUsers();
        showToast(formatStr(s.toasts.profileCreated, { name: displayName }));
        render();
      } catch (err) {
        showToast(err.message || s.toasts.profileFailed);
      }
    });
  }
}

function startSessionWatch() {
  if (!state.user?.uid) return;
  portalService.watchOwnSession(state.user.uid, () => {
    state.user = null;
    state.allUsers = [];
    state.feedbackItems = [];
    state.feedbackModalOpen = false;
    state.loginError = S().login.revokedLiveMsg;
    render();
  });
}

async function boot() {
  const s = S();
  const bootTitleEl = document.querySelector(".boot-title");
  if (bootTitleEl) {
    bootTitleEl.textContent = s.boot.entering;
  }
  try {
    const [hubData] = await Promise.all([
      loadHubData(state.lang),
      portalService.init()
    ]);
    state.hub = hubData;
    rebuildSearchIndex();
    state.user = await portalService.getCurrentSession();
    startSessionWatch();
    if (state.user && state.user.role === "admin") {
      const [users, feedback] = await Promise.all([
        portalService.listAllUsers(),
        portalService.listFeedback().catch(() => [])
      ]);
      state.allUsers = users;
      state.feedbackItems = feedback;
    }
    state.route = getRoute();
    window.addEventListener("hashchange", () => {
      state.route = getRoute();
      saveLastLessonRoute(state.route);
      render();
      window.scrollTo({ top: 0, behavior: "instant" });
      if (state.route === "#admin") refreshAdminFeedbackInBackground();
    });
    render();
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }
  } catch (err) {
    rootEl.innerHTML = `<div class="boot-screen"><div class="card"><h2>${escapeHtml(s.boot.errorTitle)}</h2><p>${escapeHtml(err.message)}</p></div></div>`;
  }
}

function setupInPageToc() {
  if (activeTocObserver) {
    activeTocObserver.disconnect();
    activeTocObserver = null;
  }
  const body = document.getElementById("lesson-body");
  const rail = document.getElementById("toc-rail");
  const mobile = document.getElementById("toc-mobile");
  if (!body || !rail || !mobile) return;

  const headings = Array.from(body.querySelectorAll("h2, h3"));
  if (headings.length < 2) {
    rail.hidden = true;
    mobile.hidden = true;
    return;
  }

  const s = S();
  headings.forEach((h, idx) => {
    if (!h.id) h.id = `sec-${idx}`;
  });

  const linksHtml = headings
    .map((h) => {
      const subClass = h.tagName === "H3" ? " sub" : "";
      return `<a href="#${escapeHtml(h.id)}" class="toc-link${subClass}" data-toc-target="${escapeHtml(h.id)}">${escapeHtml(h.textContent.trim())}</a>`;
    })
    .join("");

  rail.innerHTML = `<div class="toc-rail-title">${escapeHtml(s.home.toc.heading)}</div><nav class="toc-list">${linksHtml}</nav>`;
  rail.hidden = false;

  mobile.innerHTML = `<summary>${escapeHtml(formatStr(s.home.toc.mobileSummary, { count: headings.length }))}</summary><nav class="toc-list">${linksHtml}</nav>`;
  mobile.hidden = false;

  const allLinks = Array.from(document.querySelectorAll("[data-toc-target]"));
  allLinks.forEach((link) => {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      const target = document.getElementById(link.dataset.tocTarget);
      if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
      if (mobile.open) mobile.open = false;
    });
  });

  if ("IntersectionObserver" in window) {
    activeTocObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            const id = entry.target.id;
            allLinks.forEach((l) => l.classList.toggle("active", l.dataset.tocTarget === id));
          }
        }
      },
      { rootMargin: "-90px 0px -65% 0px", threshold: 0 }
    );
    headings.forEach((h) => activeTocObserver.observe(h));
  }
}

boot();
