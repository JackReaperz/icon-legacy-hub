import { APP_META } from "./config.js";
import { portalService, isLiveFirebaseConfigured } from "./firebase-service.js";
import { QUIZZES } from "./quiz-data.js";
import { escapeHtml, formatInline, renderBlocks } from "./notion-renderer.js";

const THEME_KEY = "il_hub_theme";
const SIDEBAR_KEY = "il_hub_sidebar_collapsed";

const THEMES = [
  { id: "midnight", label: "Midnight" },
  { id: "emerald", label: "Emerald" },
  { id: "alabaster", label: "Alabaster" },
  { id: "sand", label: "Paper" }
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
  theme: getSavedTheme(),
  sidebarCollapsed: getSavedSidebarCollapsed(),
  mobileDrawerOpen: false,
  route: "#home",
  searchQuery: "",
  productSegment: "All",
  conceptCategory: "All",
  allUsers: [],
  adminFilter: "all",
  quizSession: null,
  loginError: ""
};

const rootEl = document.getElementById("app");
const lightboxRoot = document.getElementById("lightbox-root");
const toastRoot = document.getElementById("toast-root");

function showToast(msg) {
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  toastRoot.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

function openLightbox(src, alt = "Visual") {
  if (!lightboxRoot || !src) return;
  lightboxRoot.innerHTML = `
    <div class="lightbox-overlay" id="lightbox-overlay" role="dialog" aria-modal="true">
      <img src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" />
      <div class="lightbox-bar">
        <span>${escapeHtml(alt)}</span>
        <button type="button" class="btn btn-secondary btn-sm" id="lightbox-close">Close (Esc)</button>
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
  if (e.key === "Escape" && lightboxRoot && lightboxRoot.innerHTML) {
    lightboxRoot.innerHTML = "";
  }
});

function renderThemeSwitcher() {
  return `
    <div class="theme-switcher" role="group" aria-label="Color theme">
      ${THEMES.map(
        (t) => `
        <button
          type="button"
          class="theme-pill ${state.theme === t.id ? "active" : ""}"
          data-theme-pick="${escapeHtml(t.id)}"
          title="Switch to ${escapeHtml(t.label)} palette"
          aria-pressed="${state.theme === t.id}"
        >
          <span class="theme-swatch ${escapeHtml(t.id)}" aria-hidden="true"></span>
          <span class="theme-pill-label">${escapeHtml(t.label)}</span>
        </button>
      `
      ).join("")}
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

function navigate(route) {
  state.mobileDrawerOpen = false;
  state.searchQuery = "";
  if (window.location.hash === route) {
    state.route = route;
    render();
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
  const next = { ...(state.user.completedLessons || {}) };
  if (next[key]) {
    delete next[key];
    showToast(`Unmarked "${label}"`);
  } else {
    next[key] = new Date().toISOString();
    showToast(`Marked "${label}" complete!`);
  }
  state.user = await portalService.updateOwnProgress(state.user.uid, {
    completedLessons: next
  });
  render();
}

async function toggleBookmark(key, label) {
  if (!state.user) return;
  const current = new Set(state.user.bookmarks || []);
  if (current.has(key)) {
    current.delete(key);
    showToast(`Removed bookmark: ${label}`);
  } else {
    current.add(key);
    showToast(`Saved bookmark: ${label}`);
  }
  state.user = await portalService.updateOwnProgress(state.user.uid, {
    bookmarks: Array.from(current)
  });
  render();
}

async function toggleDayCheck(dayKey, checked) {
  if (!state.user) return;
  const next = { ...(state.user.first7Days || {}), [dayKey]: checked };
  state.user = await portalService.updateOwnProgress(state.user.uid, {
    first7Days: next
  });
  showToast(checked ? "Day milestone checked off!" : "Day milestone unchecked");
  render();
}

function buildSearchResults(query) {
  const q = query.trim().toLowerCase();
  if (!q || !state.hub) return [];
  const results = [];

  for (const mod of state.hub.modules || []) {
    if (mod.title.toLowerCase().includes(q) || mod.summary.toLowerCase().includes(q)) {
      results.push({
        icon: mod.icon || "📘",
        title: mod.title,
        subtitle: `Module • ${mod.track}`,
        route: `#module/${mod.slug}`
      });
    }
  }

  for (const prod of state.hub.products || []) {
    if (
      prod.name.toLowerCase().includes(q) ||
      prod.segment.toLowerCase().includes(q) ||
      prod.summary.toLowerCase().includes(q)
    ) {
      results.push({
        icon: "📦",
        title: prod.name,
        subtitle: `Product Academy • ${prod.segment}`,
        route: `#product/${prod.slug}`
      });
    }
  }

  for (const con of state.hub.concepts || []) {
    if (
      con.name.toLowerCase().includes(q) ||
      con.bestFor.toLowerCase().includes(q) ||
      con.keyQuestion.toLowerCase().includes(q)
    ) {
      results.push({
        icon: "🌱",
        title: con.name,
        subtitle: `Concept • ${con.bestFor}`,
        route: `#concept/${con.slug}`
      });
    }
  }

  for (const quiz of QUIZZES) {
    if (quiz.title.toLowerCase().includes(q) || quiz.description.toLowerCase().includes(q)) {
      results.push({
        icon: "📝",
        title: quiz.title,
        subtitle: "LMS Quiz",
        route: "#quizzes"
      });
    }
  }

  return results.slice(0, 8);
}

/* ---------------- LOGIN VIEW ---------------- */

function renderLogin() {
  const isLive = isLiveFirebaseConfigured();
  const demoUsers = isLive ? [] : portalService.getDemoUserSummaries();

  rootEl.innerHTML = `
    <div class="login-shell">
      <div class="login-topbar">
        ${renderThemeSwitcher()}
      </div>

      <div class="login-card">
        <div class="login-header">
          <div class="brand-emblem">IL</div>
          <div>
            <h1>Icon Legacy <span class="serif-accent">Knowledge Hub</span></h1>
            <p>Great Eastern Takaful • Agent Wiki &amp; LMS Portal</p>
          </div>
        </div>

        ${
          isLive
            ? `<div class="mode-banner live">
                 <span>🔒</span>
                 <div><strong>Private Agency Portal</strong><br>Sign in with the email and password assigned by Unit Manager Mushir or Jayhan.</div>
               </div>`
            : `<div class="mode-banner demo">
                 <span>✨</span>
                 <div><strong>Local Demo Mode Active</strong><br>Test the full portal using a sample profile below.</div>
               </div>`
        }

        <form id="login-form">
          <div class="field-group">
            <label for="login-email">Agent Email</label>
            <input id="login-email" class="input" type="email" placeholder="agent@iconlegacy.my" required />
          </div>
          <div class="field-group">
            <label for="login-password">Password</label>
            <input id="login-password" class="input" type="password" placeholder="Enter your password" ${isLive ? "required" : ""} />
          </div>
          <button type="submit" class="btn btn-primary btn-block">Sign In to Knowledge Hub →</button>
        </form>

        ${state.loginError ? `<div class="login-error">${escapeHtml(state.loginError)}</div>` : ""}

        ${
          !isLive
            ? `
            <div class="demo-divider">Or 1-Click Demo Login</div>
            <div class="demo-accounts">
              ${demoUsers
                .map(
                  (u) => `
                <button type="button" class="demo-account-btn" data-demo-uid="${escapeHtml(u.uid)}">
                  <div>
                    <strong>${escapeHtml(u.displayName)}</strong>
                    <span>${escapeHtml(u.email)} • ${u.active === false ? "Revoked" : u.role === "admin" ? "Manager / Admin" : "Agent"}</span>
                  </div>
                  <span class="pill ${u.active === false ? "pill-red" : u.role === "admin" ? "pill-amber" : "pill-emerald"}">
                    ${u.active === false ? "Revoked" : u.role === "admin" ? "Admin" : "Enter →"}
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
          Need an account or password reset? Contact <strong>Unit Manager Mushir</strong> or <strong>Jayhan</strong>.
        </p>
      </div>
    </div>
  `;

  wireThemeSwitcher();

  document.getElementById("login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    state.loginError = "";
    const email = document.getElementById("login-email").value;
    const password = document.getElementById("login-password").value;
    try {
      state.user = await portalService.signInWithEmail(email, password);
      if (state.user.role === "admin") {
        state.allUsers = await portalService.listAllUsers();
      }
      render();
    } catch (err) {
      state.loginError = err.message || "Unable to sign in.";
      renderLogin();
    }
  });

  document.querySelectorAll("[data-demo-uid]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      state.loginError = "";
      try {
        state.user = await portalService.signInDemoAccount(btn.dataset.demoUid);
        if (state.user.role === "admin") {
          state.allUsers = await portalService.listAllUsers();
        }
        render();
      } catch (err) {
        state.loginError = err.message || "Unable to enter demo account.";
        renderLogin();
      }
    });
  });
}

/* ---------------- SHELL & NAVIGATION ---------------- */

function renderSidebar() {
  const modules = state.hub?.modules || [];
  const isAdmin = state.user?.role === "admin";
  const r = state.route;

  return `
    <div class="sidebar-backdrop ${state.mobileDrawerOpen ? "open" : ""}" id="sidebar-backdrop"></div>
    <aside class="sidebar ${state.mobileDrawerOpen ? "mobile-open" : ""}" aria-label="Main Navigation">
      <div class="sidebar-brand">
        <div class="sidebar-brand-left">
          <div class="brand-emblem sm">IL</div>
          <div class="sidebar-brand-text">
            <strong>Icon Legacy</strong>
            <span>Knowledge Hub</span>
          </div>
        </div>
        <button type="button" class="icon-btn" id="sidebar-collapse-inner" title="Collapse sidebar" aria-label="Collapse sidebar">«</button>
      </div>

      <div class="sidebar-scroll">
        <div class="nav-section-label">Workspace</div>
        <button class="nav-item ${r === "#home" ? "active" : ""}" data-route="#home">
          <span class="nav-item-left"><span>🏠</span><span class="nav-item-label">Home &amp; First 7 Days</span></span>
        </button>
        <button class="nav-item ${r === "#quizzes" ? "active" : ""}" data-route="#quizzes">
          <span class="nav-item-left"><span>📝</span><span class="nav-item-label">Knowledge Checks</span></span>
          ${state.user?.quizScores?.["evolusi-knowledge-check"]?.passed ? `<span class="nav-check">✓</span>` : ""}
        </button>
        ${
          isAdmin
            ? `<button class="nav-item ${r === "#admin" ? "active" : ""}" data-route="#admin">
                 <span class="nav-item-left"><span>🛡️</span><span class="nav-item-label">Manager &amp; Admin</span></span>
                 <span class="pill pill-amber">Admin</span>
               </button>`
            : ""
        }

        <div class="nav-section-label">Live Modules (5)</div>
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
                ${done ? `<span class="nav-check" title="Completed">✓</span>` : ""}
              </button>
            `;
          })
          .join("")}

        <div class="nav-section-label">Everyday Tools</div>
        ${(state.hub?.home?.everydayTools || [])
          .map((t) =>
            t.external
              ? `<a class="nav-item" href="${escapeHtml(t.url)}" target="_blank" rel="noopener noreferrer">
                   <span class="nav-item-left"><span>${escapeHtml(t.icon)}</span><span class="nav-item-label">${escapeHtml(t.name)}</span></span>
                   <span style="font-size:0.72rem;color:var(--ink-subtle);">↗</span>
                 </a>`
              : ""
          )
          .join("")}
      </div>

      <div class="sidebar-footer">
        <div class="user-chip">
          <div class="user-chip-info">
            <strong>${escapeHtml(state.user.displayName)}</strong>
            <span>${escapeHtml(state.user.track || "agent")} • ${state.user.role === "admin" ? "Admin" : "Agent"}</span>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" id="logout-btn">Log out</button>
        </div>
      </div>
    </aside>
  `;
}

function renderTopbar() {
  const isLive = isLiveFirebaseConfigured();
  return `
    <header class="topbar">
      <div class="topbar-left">
        <button type="button" class="icon-btn" id="menu-toggle" aria-label="Toggle navigation sidebar" title="Expand / collapse sidebar">☰</button>
        <div class="search-box">
          <span class="search-icon">🔍</span>
          <input
            id="global-search"
            class="search-input"
            type="search"
            placeholder="Search products, scripts, concepts, objections…"
            value="${escapeHtml(state.searchQuery)}"
            autocomplete="off"
          />
          <div id="search-results-slot"></div>
        </div>
      </div>
      <div class="topbar-right">
        ${renderThemeSwitcher()}
        <span class="pill ${isLive ? "pill-emerald" : "pill-amber"} hide-mobile">
          ${isLive ? "● Live" : "● Demo"}
        </span>
      </div>
    </header>
  `;
}

function renderMobileBottomNav() {
  const r = state.route;
  return `
    <nav class="mobile-bottom-nav" aria-label="Quick Mobile Navigation">
      <button class="mobile-nav-btn ${r === "#home" ? "active" : ""}" data-route="#home">
        <span class="ico">🏠</span><span>Home</span>
      </button>
      <button class="mobile-nav-btn ${r.includes("product") ? "active" : ""}" data-route="#module/product-academy">
        <span class="ico">📚</span><span>Products</span>
      </button>
      <button class="mobile-nav-btn ${r.includes("prospecting") || r.includes("objection") || r.includes("concept") ? "active" : ""}" data-route="#module/prospecting-scripts">
        <span class="ico">🎯</span><span>Scripts</span>
      </button>
      <button class="mobile-nav-btn ${r === "#quizzes" || r === "#admin" ? "active" : ""}" data-route="${state.user?.role === "admin" ? "#admin" : "#quizzes"}">
        <span class="ico">${state.user?.role === "admin" ? "🛡️" : "📝"}</span><span>${state.user?.role === "admin" ? "Admin" : "Quiz"}</span>
      </button>
    </nav>
  `;
}

/* ---------------- PAGE VIEWS ---------------- */

function renderHomeView() {
  const h = state.hub.home;
  const f7 = getFirst7Progress(state.user, state.hub);
  const f7Pct = Math.round((f7.checked / f7.total) * 100);
  const completedCount = getCompletedCount(state.user);
  const totalLessons = getTotalTrackableLessons(state.hub);
  const lessonPct = Math.round((completedCount / totalLessons) * 100);
  const evolusiScore = state.user?.quizScores?.["evolusi-knowledge-check"];

  return `
    <section class="editorial-spread">
      <div>
        <div class="breadcrumb"><span>⭐ Icon Legacy • Knowledge Hub</span></div>
        <h1 class="editorial-hero-title">Welcome back, <span class="serif-accent">${escapeHtml(state.user.displayName.split(" ")[0])}</span></h1>
        <p class="editorial-subtitle">${formatInline(h.introText)}</p>
        <div style="display:flex;gap:12px;flex-wrap:wrap;">
          <button class="btn btn-primary" data-route="#module/sales-mindset">Start Here: Sales &amp; Mindset →</button>
          <button class="btn btn-secondary" data-route="#module/product-academy">Explore Product Academy</button>
        </div>

        <div class="editorial-letter">
          <div class="editorial-letter-label">${escapeHtml(h.managerWelcome.label)}</div>
          <h3>${escapeHtml(h.managerWelcome.headline)}</h3>
          ${h.managerWelcome.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}
          <div class="editorial-letter-sign">${escapeHtml(h.managerWelcome.signOff)}</div>
        </div>
      </div>

      <div class="editorial-metrics-col">
        <div class="editorial-metric">
          <div class="stat-label">First 7 Days Roadmap</div>
          <div class="stat-value">${f7.checked} / ${f7.total} <span class="serif-accent" style="font-size:1.55rem;">days</span></div>
          <div class="progress-track"><div class="progress-fill" style="width:${f7Pct}%"></div></div>
        </div>
        <div class="editorial-metric">
          <div class="stat-label">Lessons &amp; Products Read</div>
          <div class="stat-value">${completedCount} / ${totalLessons}</div>
          <div class="progress-track"><div class="progress-fill" style="width:${lessonPct}%"></div></div>
        </div>
        <div class="editorial-metric">
          <div class="stat-label">Evolusi Knowledge Check</div>
          <div class="stat-value">${evolusiScore ? `${evolusiScore.bestScore}%` : "Not taken"}</div>
          <div style="font-size:0.84rem;color:var(--ink-muted);">
            ${evolusiScore?.passed ? "✅ Passed (80%+ required)" : `<a href="#quizzes">Take the 8-question quiz →</a>`}
          </div>
        </div>
      </div>
    </section>

    <div class="section-block">
      <div class="section-header">
        <h2>Live Knowledge Hub <span class="serif-accent">Modules</span></h2>
        <p>Approved ✅ Live Curriculum</p>
      </div>
      <div class="module-cards">
        ${(state.hub.modules || [])
          .map((m) => {
            const done = isCompleted(`module:${m.slug}`);
            return `
              <button type="button" class="module-card media-card" data-route="#module/${escapeHtml(m.slug)}">
                ${
                  m.image
                    ? `<div class="media-card-thumb">
                         <img src="${escapeHtml(m.image)}" alt="${escapeHtml(m.title)} cover" loading="lazy" />
                       </div>`
                    : ""
                }
                <div class="media-card-body">
                  <div>
                    <div class="module-card-head">
                      <span class="pill pill-gray">${escapeHtml(m.track)}</span>
                      <span class="pill ${done ? "pill-emerald" : "pill-gray"}">${done ? "✓ Completed" : m.status}</span>
                    </div>
                    <h3>${escapeHtml(m.icon)} ${escapeHtml(m.title)}</h3>
                    <p>${escapeHtml(m.summary)}</p>
                  </div>
                  <div class="module-card-foot">
                    <span>Module ${m.order}</span>
                    <span style="color:var(--accent);font-weight:600;">Open →</span>
                  </div>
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
               <h2>Your First 7 Days <span class="serif-accent">at a Glance</span></h2>
               <p>Click visual to enlarge</p>
             </div>
             <div class="hero-visual-frame">
               <img
                 src="${escapeHtml(h.roadmapImage)}"
                 alt="Your First 7 Days at Icon Legacy"
                 data-zoom-src="${escapeHtml(h.roadmapImage)}"
                 data-zoom-alt="Your First 7 Days at Icon Legacy"
               />
               <div class="visual-caption">
                 <span>🗺️ Icon Legacy Week 1 Visual Map</span>
                 <span>Click image to enlarge</span>
               </div>
             </div>
           </div>`
        : ""
    }

    <div class="grid-2 section-block">
      <div class="card">
        <h2 class="card-title">✅ Your First 7 Days Checklist</h2>
        <p style="font-size:0.86rem;color:var(--ink-muted);margin-top:0;margin-bottom:18px;">
          Tick each day as you complete it — progress saves directly to your agent profile.
        </p>
        <div class="roadmap-list">
          ${h.first7Days
            .map((d) => {
              const checked = Boolean(state.user?.first7Days?.[d.key]);
              return `
                <div class="roadmap-item ${checked ? "done" : ""}">
                  <input type="checkbox" class="roadmap-checkbox" data-day-key="${escapeHtml(d.key)}" ${checked ? "checked" : ""} aria-label="Mark ${escapeHtml(d.day)} complete" />
                  <div class="roadmap-body">
                    <div class="roadmap-top">
                      <span class="roadmap-day">${escapeHtml(d.day)} — ${escapeHtml(d.focus)}</span>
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
          <h2 class="card-title">🎥 Featured Training</h2>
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
          <h2 class="card-title">🆘 When You Get Stuck</h2>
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
            <strong>Rookie Reminders</strong>
            <blockquote class="notion-quote">"${escapeHtml(h.rookieReminders.quote)}" — ${escapeHtml(h.rookieReminders.author)}</blockquote>
            <ul>
              ${h.rookieReminders.points.map((pt) => `<li>${formatInline(pt)}</li>`).join("")}
            </ul>
          </div>
        </div>
      </div>
    </div>

    <div class="section-block">
      <div class="section-header">
        <h2>Everyday <span class="serif-accent">Agent Tools</span></h2>
        <p>Quoting, Tracking &amp; Recall</p>
      </div>
      <div class="downloads-grid">
        ${h.everydayTools
          .map((t) =>
            t.external
              ? `<a class="download-card" href="${escapeHtml(t.url)}" target="_blank" rel="noopener noreferrer">
                   <span><strong>${escapeHtml(t.icon)} ${escapeHtml(t.name)}</strong><br><small style="color:var(--ink-subtle);font-weight:400;">${escapeHtml(t.desc)}</small></span>
                   <span>↗</span>
                 </a>`
              : `<button type="button" class="download-card" style="cursor:pointer;text-align:left;" data-route="${escapeHtml(t.url)}">
                   <span><strong>${escapeHtml(t.icon)} ${escapeHtml(t.name)}</strong><br><small style="color:var(--ink-subtle);font-weight:400;">${escapeHtml(t.desc)}</small></span>
                   <span>→</span>
                 </button>`
          )
          .join("")}
      </div>
    </div>
  `;
}

function renderModuleView(slug) {
  const mod = (state.hub.modules || []).find((m) => m.slug === slug);
  if (!mod) {
    return `<div class="card"><h2>Module not found</h2><p><a href="#home">← Back to Home</a></p></div>`;
  }

  const lessonKey = `module:${mod.slug}`;
  const done = isCompleted(lessonKey);
  const bookmarked = isBookmarked(lessonKey);

  let extraSection = "";
  if (mod.slug === "product-academy") {
    const segments = ["All", "Medical", "Hibah", "Savings", "Critical Illness"];
    const filtered = (state.hub.products || []).filter(
      (p) => state.productSegment === "All" || p.segment === state.productSegment
    );
    extraSection = `
      <div class="section-block">
        <div class="section-header">
          <h2>Product Library <span class="serif-accent">(${filtered.length} Plans)</span></h2>
          <p>Benefits, scripts, slides &amp; PDS</p>
        </div>
        <div class="filter-bar">
          ${segments
            .map(
              (seg) => `<button type="button" class="filter-chip ${state.productSegment === seg ? "active" : ""}" data-seg="${escapeHtml(seg)}">${escapeHtml(seg)}</button>`
            )
            .join("")}
        </div>
        <div class="module-cards">
          ${filtered
            .map((p) => {
              const pDone = isCompleted(`product:${p.slug}`);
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
                        <span class="pill pill-blue">${escapeHtml(p.segment)}</span>
                        <span class="pill ${pDone ? "pill-emerald" : "pill-gray"}">${pDone ? "✓ Done" : "Open"}</span>
                      </div>
                      <h3>${escapeHtml(p.name)}</h3>
                      <p>${escapeHtml(p.summary)}</p>
                    </div>
                    <div class="module-card-foot">
                      <span>${p.youtubeId ? "🎥 Video + Guide" : "📄 Slides + Guide"}</span>
                      <span style="color:var(--accent);font-weight:600;">Read Plan →</span>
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
          <h2>Concept Library <span class="serif-accent">(${filtered.length} Visuals)</span></h2>
          <p>Draw the problem before pitching</p>
        </div>
        <div class="filter-bar">
          ${categories
            .map(
              (cat) => `<button type="button" class="filter-chip ${state.conceptCategory === cat ? "active" : ""}" data-cat="${escapeHtml(cat)}">${escapeHtml(cat)}</button>`
            )
            .join("")}
        </div>
        <div class="module-cards">
          ${filtered
            .map((c) => {
              const cDone = isCompleted(`concept:${c.slug}`);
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
                        <span class="pill ${cDone ? "pill-emerald" : "pill-gray"}">${cDone ? "✓ Done" : "Open"}</span>
                      </div>
                      <h3>${escapeHtml(c.name)}</h3>
                      <p><strong>Key Question:</strong> ${escapeHtml(c.keyQuestion)}</p>
                    </div>
                    <div class="module-card-foot">
                      <span>${escapeHtml(c.category)}</span>
                      <span style="color:var(--accent);font-weight:600;">Learn Concept →</span>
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
        <a href="#home">Home</a> <span>›</span> <span>${escapeHtml(mod.title)}</span>
      </div>
      <div class="page-hero-top">
        <div>
          <h1 class="page-title">${escapeHtml(mod.icon)} ${escapeHtml(mod.title)}</h1>
          <p class="page-subtitle">${escapeHtml(mod.summary)}</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-secondary btn-sm" id="bookmark-btn" data-key="${escapeHtml(lessonKey)}" data-label="${escapeHtml(mod.title)}">
            ${bookmarked ? "★ Bookmarked" : "☆ Bookmark"}
          </button>
          <button type="button" class="btn ${done ? "btn-secondary" : "btn-primary"} btn-sm" id="complete-btn" data-key="${escapeHtml(lessonKey)}" data-label="${escapeHtml(mod.title)}">
            ${done ? "✓ Completed" : "Mark Lesson Complete"}
          </button>
        </div>
      </div>
    </section>

    ${
      mod.image
        ? `<div class="hero-visual-frame">
             <img
               src="${escapeHtml(mod.image)}"
               alt="${escapeHtml(mod.title)} cover"
               data-zoom-src="${escapeHtml(mod.image)}"
               data-zoom-alt="${escapeHtml(mod.title)}"
             />
           </div>`
        : ""
    }

    <div class="lesson-body">
      ${renderBlocks(mod.blocks)}
    </div>

    ${extraSection}

    <div class="grid-2 section-block">
      <button type="button" class="btn btn-secondary" data-route="#home">⬅️ Back to Home</button>
      ${
        nextMod
          ? `<button type="button" class="btn btn-primary" data-route="#module/${escapeHtml(nextMod.slug)}">Next: ${escapeHtml(nextMod.title)} ➡️</button>`
          : `<button type="button" class="btn btn-primary" data-route="#quizzes">Take Knowledge Check Quiz 📝</button>`
      }
    </div>
  `;
}

function renderProductView(slug) {
  const p = (state.hub.products || []).find((item) => item.slug === slug);
  if (!p) {
    return `<div class="card"><h2>Product not found</h2><p><a href="#module/product-academy">← Back to Product Academy</a></p></div>`;
  }
  const key = `product:${p.slug}`;
  const done = isCompleted(key);
  const bookmarked = isBookmarked(key);

  return `
    <section class="page-hero">
      <div class="breadcrumb">
        <a href="#home">Home</a> <span>›</span>
        <a href="#module/product-academy">Product Academy</a> <span>›</span>
        <span>${escapeHtml(p.name)}</span>
      </div>
      <div class="page-hero-top">
        <div>
          <span class="pill pill-blue" style="margin-bottom:10px;">${escapeHtml(p.segment)}</span>
          <h1 class="page-title">${escapeHtml(p.name)}</h1>
          <p class="page-subtitle">${escapeHtml(p.summary)}</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-secondary btn-sm" id="bookmark-btn" data-key="${escapeHtml(key)}" data-label="${escapeHtml(p.name)}">
            ${bookmarked ? "★ Bookmarked" : "☆ Bookmark"}
          </button>
          <button type="button" class="btn ${done ? "btn-secondary" : "btn-primary"} btn-sm" id="complete-btn" data-key="${escapeHtml(key)}" data-label="${escapeHtml(p.name)}">
            ${done ? "✓ Completed" : "Mark Plan Studied"}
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
               <span>📘 ${escapeHtml(p.name)} Visual Card</span>
               <span>Click image to enlarge</span>
             </div>
           </div>`
        : ""
    }

    <div class="lesson-body">
      ${
        p.youtubeId
          ? `<h2>🎥 Product Training Video</h2>
             <div class="video-frame">
               <iframe src="https://www.youtube.com/embed/${escapeHtml(p.youtubeId)}" title="${escapeHtml(p.name)} Training" loading="lazy" allowfullscreen></iframe>
             </div>`
          : ""
      }
      ${
        p.downloads && p.downloads.length
          ? `<h2>📎 Slides, PDS &amp; Brochure</h2>
             <div class="downloads-grid">
               ${p.downloads
                 .map(
                   (d) => `
                   <a class="download-card" href="${escapeHtml(d.url)}" target="_blank" rel="noopener noreferrer">
                     <span><strong>${escapeHtml(d.label)}</strong>${d.note ? `<br><small style="color:var(--ink-subtle);font-weight:400;">${escapeHtml(d.note)}</small>` : ""}</span>
                     <span>📥</span>
                   </a>`
                 )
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
                 <strong>Ready to test your Evolusi recall?</strong>
                 <p>Complete the built-in 8-question Knowledge Check and save your score directly to your agent profile.</p>
                 <div><button type="button" class="btn btn-primary btn-sm" data-route="#quizzes">Open Evolusi Knowledge Check →</button></div>
               </div>
             </div>`
          : ""
      }
    </div>

    <div style="margin-top:32px;">
      <button type="button" class="btn btn-secondary" data-route="#module/product-academy">⬅️ Back to Product Academy</button>
    </div>
  `;
}

function renderConceptView(slug) {
  const c = (state.hub.concepts || []).find((item) => item.slug === slug);
  if (!c) {
    return `<div class="card"><h2>Concept not found</h2><p><a href="#module/concept-selling">← Back to Concept Selling</a></p></div>`;
  }
  const key = `concept:${c.slug}`;
  const done = isCompleted(key);
  const bookmarked = isBookmarked(key);

  return `
    <section class="page-hero">
      <div class="breadcrumb">
        <a href="#home">Home</a> <span>›</span>
        <a href="#module/concept-selling">Concept Selling</a> <span>›</span>
        <span>${escapeHtml(c.name)}</span>
      </div>
      <div class="page-hero-top">
        <div>
          <span class="pill pill-purple" style="margin-bottom:10px;">${escapeHtml(c.category)} • ${escapeHtml(c.bestFor)}</span>
          <h1 class="page-title">🌱 ${escapeHtml(c.name)}</h1>
          <p class="page-subtitle"><strong>Key Question:</strong> ${escapeHtml(c.keyQuestion)}</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-secondary btn-sm" id="bookmark-btn" data-key="${escapeHtml(key)}" data-label="${escapeHtml(c.name)}">
            ${bookmarked ? "★ Bookmarked" : "☆ Bookmark"}
          </button>
          <button type="button" class="btn ${done ? "btn-secondary" : "btn-primary"} btn-sm" id="complete-btn" data-key="${escapeHtml(key)}" data-label="${escapeHtml(c.name)}">
            ${done ? "✓ Practised" : "Mark Concept Practised"}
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
               <span>✏️ Client Presentation Drawing — ${escapeHtml(c.name)}</span>
               <span>Click image to enlarge</span>
             </div>
           </div>`
        : ""
    }

    <div class="lesson-body">
      ${renderBlocks(c.blocks)}
    </div>

    <div style="margin-top:32px;">
      <button type="button" class="btn btn-secondary" data-route="#module/concept-selling">⬅️ Back to Concept Selling</button>
    </div>
  `;
}

/* ---------------- QUIZZES VIEW ---------------- */

function renderQuizzesView() {
  const quiz = QUIZZES[0];
  const saved = state.user?.quizScores?.[quiz.id];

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

  return `
    <section class="page-hero">
      <div class="breadcrumb"><a href="#home">Home</a> <span>›</span> <span>Knowledge Checks</span></div>
      <div class="page-hero-top">
        <div>
          <h1 class="page-title">📝 ${escapeHtml(quiz.title)}</h1>
          <p class="page-subtitle">${escapeHtml(quiz.description)}</p>
        </div>
        ${
          saved
            ? `<div class="pill ${saved.passed ? "pill-emerald" : "pill-amber"}">
                 Best Score: ${saved.bestScore}% (${saved.attempts} ${saved.attempts === 1 ? "attempt" : "attempts"})
               </div>`
            : `<div class="pill pill-gray">Pass Mark: ${quiz.passMark}%</div>`
        }
      </div>
    </section>

    ${
      sess.submitted
        ? `<div class="notion-callout ${passed ? "green" : "yellow"}" style="margin-bottom:24px;">
             <span class="callout-icon">${passed ? "🎉" : "📚"}</span>
             <div class="callout-content">
               <strong>You scored ${correctCount} / ${totalQ} (${pct}%) — ${passed ? "Passed!" : "Keep Practising (Need 80%+)"}</strong>
               <p>${passed ? "Your score has been saved to your agent profile and is visible in the Manager Dashboard." : "Review the explanations below, revisit i-Great Evo (Evolusi), and try again."}</p>
               <div style="display:flex;gap:10px;flex-wrap:wrap;">
                 <button type="button" class="btn btn-primary btn-sm" id="retry-quiz-btn">Retake Quiz</button>
                 <button type="button" class="btn btn-secondary btn-sm" data-route="#product/igreat-evo-evolusi">Review Evolusi Lesson</button>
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
              <div style="font-size:0.72rem;font-weight:700;color:var(--accent);text-transform:uppercase;letter-spacing:0.1em;">Question ${idx + 1} of ${totalQ}</div>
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
             <button type="button" class="btn btn-primary" id="submit-quiz-btn">Submit Answers &amp; Save Score →</button>
           </div>`
        : ""
    }
  `;
}

/* ---------------- MANAGER & ADMIN VIEW ---------------- */

function renderAdminView() {
  if (state.user?.role !== "admin") {
    return `<div class="card"><h2>Manager Access Only</h2><p>This area is restricted to Unit Manager Mushir and Jayhan.</p></div>`;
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

  return `
    <section class="page-hero">
      <div class="breadcrumb"><a href="#home">Home</a> <span>›</span> <span>Manager &amp; Admin Dashboard</span></div>
      <div class="page-hero-top">
        <div>
          <h1 class="page-title">🛡️ Manager &amp; <span class="serif-accent">Admin Control</span></h1>
          <p class="page-subtitle">Monitor First 7 Days completion, check Evolusi quiz scores, and revoke or reactivate agent portal access in 1 click.</p>
        </div>
        <span class="pill pill-amber">Managers: Jayhan &amp; Mushir</span>
      </div>
    </section>

    <div class="stats-grid">
      <div class="stat-card">
        <div class="stat-label">Active Team Accounts</div>
        <div class="stat-value">${activeCount} / ${users.length}</div>
        <div style="font-size:0.8rem;color:var(--ink-subtle);">Revoked accounts are blocked immediately</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Evolusi Quiz Passed</div>
        <div class="stat-value">${passedEvolusiCount} / ${users.length}</div>
        <div style="font-size:0.8rem;color:var(--ink-subtle);">80% pass mark</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Content Sync Source</div>
        <div class="stat-value" style="font-size:1.55rem;">Notion ✅ Live</div>
        <div style="font-size:0.8rem;color:var(--ink-subtle);">Coming Soon &amp; Prototype stay hidden</div>
      </div>
    </div>

    <div class="filter-bar">
      <button type="button" class="filter-chip ${state.adminFilter === "all" ? "active" : ""}" data-admin-filter="all">All (${users.length})</button>
      <button type="button" class="filter-chip ${state.adminFilter === "active" ? "active" : ""}" data-admin-filter="active">Active (${activeCount})</button>
      <button type="button" class="filter-chip ${state.adminFilter === "revoked" ? "active" : ""}" data-admin-filter="revoked">Revoked (${users.length - activeCount})</button>
      <button type="button" class="filter-chip ${state.adminFilter === "rookie" ? "active" : ""}" data-admin-filter="rookie">Rookies</button>
    </div>

    <div class="table-scroll" style="margin-bottom:28px;">
      <table class="notion-table">
        <thead>
          <tr>
            <th>Agent</th>
            <th>Track / Role</th>
            <th>First 7 Days</th>
            <th>Lessons Done</th>
            <th>Evolusi Quiz</th>
            <th>Portal Access</th>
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
                  <td><strong>${f7.checked} / ${f7.total}</strong> days</td>
                  <td>${doneCount} completed</td>
                  <td>
                    ${
                      qz
                        ? `<span class="pill ${qz.passed ? "pill-emerald" : "pill-amber"}">${qz.bestScore}% ${qz.passed ? "Passed" : "Retry"}</span>`
                        : `<span style="color:var(--ink-subtle);">—</span>`
                    }
                  </td>
                  <td>
                    ${
                      isSelf
                        ? `<span class="pill pill-emerald">Current Admin</span>`
                        : `<button type="button" class="switch-btn ${isActive ? "active" : "revoked"}" data-toggle-uid="${escapeHtml(u.uid)}" data-next-active="${!isActive}">
                             ${isActive ? "● Active (Click to Revoke)" : "✕ Revoked (Click to Restore)"}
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

    <div class="card">
      <h2 class="card-title">➕ Register / Initialize Agent Profile</h2>
      <p style="font-size:0.86rem;color:var(--ink-muted);margin-top:0;">
        ${
          isLiveFirebaseConfigured()
            ? "First create the user's email & password inside Firebase Authentication Console, copy their UID, and paste it below to create their portal profile."
            : "In Demo Mode you can add a test agent right here to preview how onboarding & access revocation work."
        }
      </p>
      <form id="admin-add-form" style="display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));align-items:end;">
        ${
          isLiveFirebaseConfigured()
            ? `<div class="field-group" style="margin:0;">
                 <label for="new-uid">Firebase Auth UID</label>
                 <input id="new-uid" class="input" type="text" placeholder="Paste UID from Firebase" required />
               </div>`
            : ""
        }
        <div class="field-group" style="margin:0;">
          <label for="new-name">Display Name</label>
          <input id="new-name" class="input" type="text" placeholder="e.g. Farah (Rookie)" required />
        </div>
        <div class="field-group" style="margin:0;">
          <label for="new-email">Agent Email</label>
          <input id="new-email" class="input" type="email" placeholder="farah@iconlegacy.my" required />
        </div>
        <div class="field-group" style="margin:0;">
          <label for="new-track">Track</label>
          <select id="new-track" class="input">
            <option value="rookie">Rookie</option>
            <option value="veteran">Veteran</option>
            <option value="manager">Manager</option>
          </select>
        </div>
        <div class="field-group" style="margin:0;">
          <label for="new-role">Role</label>
          <select id="new-role" class="input">
            <option value="agent">Agent</option>
            <option value="admin">Admin</option>
          </select>
        </div>
        <button type="submit" class="btn btn-primary">Create Profile</button>
      </form>
    </div>
  `;
}

/* ---------------- MAIN RENDER & EVENTS ---------------- */

function renderCurrentPage() {
  const r = state.route;
  if (r === "#home" || !r) return renderHomeView();
  if (r === "#quizzes") return renderQuizzesView();
  if (r === "#admin") return renderAdminView();
  if (r.startsWith("#module/")) return renderModuleView(r.replace("#module/", ""));
  if (r.startsWith("#product/")) return renderProductView(r.replace("#product/", ""));
  if (r.startsWith("#concept/")) return renderConceptView(r.replace("#concept/", ""));
  return renderHomeView();
}

function updateSearchPopover() {
  const slot = document.getElementById("search-results-slot");
  if (!slot) return;
  const results = buildSearchResults(state.searchQuery);
  if (!state.searchQuery.trim()) {
    slot.innerHTML = "";
    return;
  }
  if (results.length === 0) {
    slot.innerHTML = `<div class="search-results-pop"><div style="padding:12px 14px;color:var(--ink-subtle);font-size:0.85rem;">No matching live modules, products, or concepts.</div></div>`;
    return;
  }
  slot.innerHTML = `
    <div class="search-results-pop">
      ${results
        .map(
          (res) => `
          <button type="button" class="search-result-item" data-route="${escapeHtml(res.route)}">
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
    btn.addEventListener("click", () => navigate(btn.dataset.route));
  });
}

function render() {
  if (!state.user) {
    renderLogin();
    return;
  }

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
  `;

  wireThemeSwitcher();

  document.querySelectorAll("[data-route]").forEach((el) => {
    el.addEventListener("click", () => navigate(el.dataset.route));
  });

  document.querySelectorAll("[data-zoom-src]").forEach((img) => {
    img.addEventListener("click", () => openLightbox(img.dataset.zoomSrc, img.dataset.zoomAlt));
  });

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
      toggleDayCheck(e.target.dataset.dayKey, e.target.checked);
    });
  });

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
      const quiz = QUIZZES[0];
      const sess = state.quizSession;
      if (Object.keys(sess.answers).length < quiz.questions.length) {
        showToast("Please answer all 8 questions before submitting.");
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
      showToast(`Quiz saved: ${score}%`);
      render();
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  const retryQuizBtn = document.getElementById("retry-quiz-btn");
  if (retryQuizBtn) {
    retryQuizBtn.addEventListener("click", () => {
      state.quizSession = { quizId: QUIZZES[0].id, answers: {}, submitted: false };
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
      showToast(nextActive ? "Agent access restored!" : "Agent access revoked.");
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
        showToast(`Profile created for ${displayName}`);
        render();
      } catch (err) {
        showToast(err.message || "Failed to create profile.");
      }
    });
  }
}

async function boot() {
  try {
    const [hubRes] = await Promise.all([
      fetch("./data/hub-content.json"),
      portalService.init()
    ]);
    state.hub = await hubRes.json();
    state.user = await portalService.getCurrentSession();
    if (state.user && state.user.role === "admin") {
      state.allUsers = await portalService.listAllUsers();
    }
    state.route = getRoute();
    window.addEventListener("hashchange", () => {
      state.route = getRoute();
      render();
      window.scrollTo({ top: 0, behavior: "instant" });
    });
    render();
  } catch (err) {
    rootEl.innerHTML = `<div class="boot-screen"><div class="card"><h2>Could not load Knowledge Hub</h2><p>${escapeHtml(err.message)}</p></div></div>`;
  }
}

boot();
