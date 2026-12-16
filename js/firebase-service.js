import { FIREBASE_CONFIG } from "./config.js";

const DEMO_STORAGE_KEY = "il_hub_demo_state_v1";

function createSeedDemoState() {
  const now = new Date().toISOString();
  return {
    currentUid: null,
    users: {
      "demo-aina": {
        uid: "demo-aina",
        email: "aina@iconlegacy.my",
        displayName: "Aina (Rookie Agent)",
        role: "agent",
        track: "rookie",
        active: true,
        first7Days: {
          day1: true,
          day2: true,
          day3: false,
          day4: false,
          day5: false,
          day6: false,
          day7: false
        },
        completedLessons: {
          "module:sales-mindset": now,
          "product:igreat-evo-evolusi": now
        },
        quizScores: {},
        bookmarks: ["product:igreat-evo-evolusi", "module:prospecting-scripts"],
        lastActiveAt: now
      },
      "demo-hafiz": {
        uid: "demo-hafiz",
        email: "hafiz@iconlegacy.my",
        displayName: "Hafiz (Veteran Agent)",
        role: "agent",
        track: "veteran",
        active: true,
        first7Days: {
          day1: true,
          day2: true,
          day3: true,
          day4: true,
          day5: true,
          day6: true,
          day7: true
        },
        completedLessons: {
          "module:sales-mindset": now,
          "module:product-academy": now,
          "module:prospecting-scripts": now,
          "module:concept-selling": now,
          "module:objection-handling": now
        },
        quizScores: {
          "evolusi-knowledge-check": {
            bestScore: 88,
            lastScore: 88,
            attempts: 1,
            passed: true,
            updatedAt: now
          }
        },
        bookmarks: ["product:igreat-chinta", "concept:circle-of-life"],
        lastActiveAt: now
      },
      "demo-jayhan": {
        uid: "demo-jayhan",
        email: "jayhan@iconlegacy.my",
        displayName: "Jayhan (Admin)",
        role: "admin",
        track: "manager",
        active: true,
        first7Days: {
          day1: true,
          day2: true,
          day3: true,
          day4: true,
          day5: true,
          day6: true,
          day7: true
        },
        completedLessons: {
          "module:sales-mindset": now,
          "module:product-academy": now
        },
        quizScores: {
          "evolusi-knowledge-check": {
            bestScore: 100,
            lastScore: 100,
            attempts: 1,
            passed: true,
            updatedAt: now
          }
        },
        bookmarks: [],
        lastActiveAt: now
      },
      "demo-mushir": {
        uid: "demo-mushir",
        email: "mushir@iconlegacy.my",
        displayName: "Mushir (Unit Manager)",
        role: "admin",
        track: "manager",
        active: true,
        first7Days: {
          day1: true,
          day2: true,
          day3: true,
          day4: true,
          day5: true,
          day6: true,
          day7: true
        },
        completedLessons: {
          "module:sales-mindset": now,
          "module:product-academy": now,
          "module:prospecting-scripts": now,
          "module:concept-selling": now,
          "module:objection-handling": now
        },
        quizScores: {
          "evolusi-knowledge-check": {
            bestScore: 100,
            lastScore: 100,
            attempts: 1,
            passed: true,
            updatedAt: now
          }
        },
        bookmarks: [],
        lastActiveAt: now
      }
    }
  };
}

function loadDemoState() {
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (!raw) {
      const seed = createSeedDemoState();
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.users) return createSeedDemoState();
    return parsed;
  } catch {
    return createSeedDemoState();
  }
}

function saveDemoState(state) {
  localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state));
}

export function isLiveFirebaseConfigured() {
  return Boolean(
    FIREBASE_CONFIG &&
      FIREBASE_CONFIG.apiKey &&
      FIREBASE_CONFIG.projectId &&
      !FIREBASE_CONFIG.apiKey.includes("YOUR_")
  );
}

function normalizeTimestamp(val) {
  if (val && typeof val.toDate === "function") {
    return val.toDate().toISOString();
  }
  return String(val || "");
}

class PortalService {
  constructor() {
    this.isLive = isLiveFirebaseConfigured();
    this.app = null;
    this.auth = null;
    this.db = null;
    this.fs = null;
    this.authMod = null;
    this.unsubSessionWatch = null;
  }

  stopWatchingSession() {
    if (typeof this.unsubSessionWatch === "function") {
      try {
        this.unsubSessionWatch();
      } catch {}
    }
    this.unsubSessionWatch = null;
  }

  watchOwnSession(uid, onRevoked) {
    this.stopWatchingSession();
    if (!this.isLive || !uid || !this.fs || !this.db) return;
    const ref = this.fs.doc(this.db, "users", uid);
    this.unsubSessionWatch = this.fs.onSnapshot(
      ref,
      async (snap) => {
        if (!snap.exists() || snap.data().active === false) {
          this.stopWatchingSession();
          try {
            await this.authMod.signOut(this.auth);
          } catch {}
          if (typeof onRevoked === "function") onRevoked();
        }
      },
      () => {}
    );
  }

  async init() {
    if (!this.isLive) return;
    const [appMod, authMod, fsMod] = await Promise.all([
      import("https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js"),
      import("https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js")
    ]);
    this.app = appMod.initializeApp(FIREBASE_CONFIG);
    this.auth = authMod.getAuth(this.app);
    this.db = fsMod.getFirestore(this.app);
    this.authMod = authMod;
    this.fs = fsMod;
  }

  async getCurrentSession() {
    if (!this.isLive) {
      const state = loadDemoState();
      if (!state.currentUid) return null;
      const profile = state.users[state.currentUid];
      if (!profile || profile.active === false) {
        state.currentUid = null;
        saveDemoState(state);
        return null;
      }
      return profile;
    }

    return new Promise((resolve) => {
      const unsub = this.authMod.onAuthStateChanged(this.auth, async (user) => {
        unsub();
        if (!user) {
          resolve(null);
          return;
        }
        try {
          const snap = await this.fs.getDoc(this.fs.doc(this.db, "users", user.uid));
          if (!snap.exists()) {
            await this.authMod.signOut(this.auth);
            resolve(null);
            return;
          }
          const data = snap.data();
          if (data.active === false) {
            await this.authMod.signOut(this.auth);
            resolve(null);
            return;
          }
          resolve({ uid: user.uid, ...data });
        } catch {
          resolve(null);
        }
      });
    });
  }

  async signInWithEmail(email, password) {
    const normalizedEmail = String(email || "").trim().toLowerCase();
    if (!this.isLive) {
      const state = loadDemoState();
      const found = Object.values(state.users).find(
        (u) => u.email.toLowerCase() === normalizedEmail
      );
      if (!found) {
        throw new Error(
          "Account not found in Demo Mode. Use one of the demo buttons below (e.g. aina@iconlegacy.my or jayhan@iconlegacy.my)."
        );
      }
      if (found.active === false) {
        throw new Error(
          "Your Icon Legacy portal access has been deactivated. Please contact Unit Manager Mushir or Jayhan."
        );
      }
      state.currentUid = found.uid;
      found.lastActiveAt = new Date().toISOString();
      saveDemoState(state);
      return found;
    }

    const cred = await this.authMod.signInWithEmailAndPassword(
      this.auth,
      normalizedEmail,
      password
    );
    const snap = await this.fs.getDoc(this.fs.doc(this.db, "users", cred.user.uid));
    if (!snap.exists()) {
      await this.authMod.signOut(this.auth);
      throw new Error(
        "Your login exists, but your agent profile has not been activated yet. Ask Jayhan or Mushir to activate your profile."
      );
    }
    const data = snap.data();
    if (data.active === false) {
      await this.authMod.signOut(this.auth);
      throw new Error(
        "Your Icon Legacy portal access has been deactivated. Please contact Unit Manager Mushir or Jayhan."
      );
    }
    return { uid: cred.user.uid, ...data };
  }

  async signInDemoAccount(uid) {
    const state = loadDemoState();
    const user = state.users[uid];
    if (!user) throw new Error("Demo user not found.");
    if (user.active === false) {
      throw new Error(
        `${user.displayName}'s access is currently Revoked. Log in as Jayhan or Mushir to reactivate them.`
      );
    }
    state.currentUid = uid;
    user.lastActiveAt = new Date().toISOString();
    saveDemoState(state);
    return user;
  }

  async signOut() {
    this.stopWatchingSession();
    if (!this.isLive) {
      const state = loadDemoState();
      state.currentUid = null;
      saveDemoState(state);
      return;
    }
    await this.authMod.signOut(this.auth);
  }

  async updateOwnProgress(uid, patch) {
    const now = new Date().toISOString();
    if (!this.isLive) {
      const state = loadDemoState();
      const user = state.users[uid];
      if (!user || user.active === false) {
        throw new Error("Account is inactive.");
      }
      Object.assign(user, patch, { lastActiveAt: now });
      saveDemoState(state);
      return user;
    }

    const allowedPatch = {};
    if (patch.first7Days !== undefined) allowedPatch.first7Days = patch.first7Days;
    if (patch.completedLessons !== undefined) allowedPatch.completedLessons = patch.completedLessons;
    if (patch.quizScores !== undefined) allowedPatch.quizScores = patch.quizScores;
    if (patch.bookmarks !== undefined) allowedPatch.bookmarks = patch.bookmarks;
    allowedPatch.lastActiveAt = now;

    await this.fs.updateDoc(this.fs.doc(this.db, "users", uid), allowedPatch);
    const snap = await this.fs.getDoc(this.fs.doc(this.db, "users", uid));
    return { uid, ...snap.data() };
  }

  async listAllUsers() {
    if (!this.isLive) {
      const state = loadDemoState();
      return Object.values(state.users);
    }
    const qSnap = await this.fs.getDocs(this.fs.collection(this.db, "users"));
    return qSnap.docs.map((d) => ({ uid: d.id, ...d.data() }));
  }

  async adminUpdateUser(targetUid, patch) {
    const now = new Date().toISOString();
    if (!this.isLive) {
      const state = loadDemoState();
      const user = state.users[targetUid];
      if (!user) throw new Error("User not found.");
      Object.assign(user, patch, { lastActiveAt: now });
      saveDemoState(state);
      return user;
    }

    const safePatch = { lastActiveAt: now };
    if (patch.displayName !== undefined) safePatch.displayName = patch.displayName;
    if (patch.role !== undefined) safePatch.role = patch.role;
    if (patch.track !== undefined) safePatch.track = patch.track;
    if (patch.active !== undefined) safePatch.active = patch.active;

    await this.fs.updateDoc(this.fs.doc(this.db, "users", targetUid), safePatch);
    const snap = await this.fs.getDoc(this.fs.doc(this.db, "users", targetUid));
    return { uid: targetUid, ...snap.data() };
  }

  async adminCreateUserProfile(targetUid, profileData) {
    const now = new Date().toISOString();
    const docData = {
      email: String(profileData.email || "").trim().toLowerCase(),
      displayName: String(profileData.displayName || "").trim(),
      role: profileData.role === "admin" ? "admin" : "agent",
      track: ["rookie", "veteran", "manager"].includes(profileData.track)
        ? profileData.track
        : "rookie",
      active: true,
      first7Days: {
        day1: false,
        day2: false,
        day3: false,
        day4: false,
        day5: false,
        day6: false,
        day7: false
      },
      completedLessons: {},
      quizScores: {},
      bookmarks: [],
      lastActiveAt: now
    };

    if (!this.isLive) {
      const state = loadDemoState();
      const id = targetUid || `demo-${Date.now()}`;
      state.users[id] = { uid: id, ...docData };
      saveDemoState(state);
      return state.users[id];
    }

    await this.fs.setDoc(this.fs.doc(this.db, "users", targetUid), docData);
    return { uid: targetUid, ...docData };
  }

  async submitFeedback(user, payload) {
    if (!user || !user.uid) throw new Error("Not signed in.");
    const now = new Date().toISOString();
    const allowedCategories = ["confusing", "outdated", "missing", "bug", "suggestion"];
    const category = allowedCategories.includes(payload?.category) ? payload.category : "suggestion";
    const message = String(payload?.message || "").trim();
    if (message.length < 3 || message.length > 2000) {
      throw new Error("Feedback message must be between 3 and 2000 characters.");
    }

    const docData = {
      uid: String(user.uid),
      authorName: this.isLive
        ? String(user.displayName ?? "")
        : String(user.displayName || user.email || "Agent").trim().slice(0, 120),
      authorEmail: this.isLive
        ? String(user.email ?? "")
        : String(user.email || "agent@iconlegacy.my").trim().toLowerCase().slice(0, 254),
      category,
      pageRoute: String(payload?.pageRoute || "#home").slice(0, 200),
      message,
      status: "new",
      createdAt: now
    };

    if (!this.isLive) {
      const state = loadDemoState();
      const item = { id: `fb-${Date.now()}`, ...docData };
      state.feedback = Array.isArray(state.feedback) ? state.feedback : [];
      state.feedback.unshift(item);
      saveDemoState(state);
      return item;
    }

    const livePayload = {
      ...docData,
      createdAt: this.fs.serverTimestamp()
    };
    const ref = await this.fs.addDoc(this.fs.collection(this.db, "feedback"), livePayload);
    return { id: ref.id, ...docData };
  }

  async listFeedback() {
    if (!this.isLive) {
      const state = loadDemoState();
      const items = Array.isArray(state.feedback) ? state.feedback : [];
      return [...items].sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
    }

    const qSnap = await this.fs.getDocs(this.fs.collection(this.db, "feedback"));
    const items = qSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ...data,
        createdAt: normalizeTimestamp(data.createdAt),
        updatedAt: data.updatedAt ? normalizeTimestamp(data.updatedAt) : ""
      };
    });
    return items.sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
  }

  async adminUpdateFeedbackStatus(feedbackId, nextStatus) {
    const allowed = ["new", "reviewed", "resolved"];
    const status = allowed.includes(nextStatus) ? nextStatus : "reviewed";
    const updatedAt = new Date().toISOString();

    if (!this.isLive) {
      const state = loadDemoState();
      state.feedback = Array.isArray(state.feedback) ? state.feedback : [];
      const target = state.feedback.find((f) => f.id === feedbackId);
      if (!target) throw new Error("Feedback item not found.");
      target.status = status;
      target.updatedAt = updatedAt;
      saveDemoState(state);
      return target;
    }

    await this.fs.updateDoc(this.fs.doc(this.db, "feedback", feedbackId), {
      status,
      updatedAt: this.fs.serverTimestamp()
    });
    return { id: feedbackId, status, updatedAt };
  }

  getDemoUserSummaries() {
    const state = loadDemoState();
    return Object.values(state.users);
  }
}

export const portalService = new PortalService();
