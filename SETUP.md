# Icon Legacy Knowledge Hub & LMS — 5-Minute Setup Guide

Your portal is already live in **Demo Mode** so you and Mushir can preview every feature right away. Follow the two short steps below whenever you're ready to switch on **real agent logins** and **1-click Notion syncing**.

---

## Part 1: Turn On Real Agent Logins & Progress Saving (Firebase — RM0/month)

1. Go to [Firebase Console](https://console.firebase.google.com/) and click **Create a project** (name it e.g. `icon-legacy-hub`).
2. Inside the new project:
   - **Enable Login:** Left menu → **Build → Authentication → Get started** → Turn on **Email/Password** (leave "Email link" off, and do not add public sign-up).
   - **Enable Database:** Left menu → **Build → Firestore Database → Create database** → Start in **Production mode** → Choose `asia-southeast1` (Singapore).
   - **Paste Security Rules:** Open the **Rules** tab inside Firestore Database, paste the contents of `firestore.rules` from this folder, and click **Publish**.
3. **Connect Your Website:**
   - Click the ⚙️ gear icon (top left) → **Project settings** → Under **Your apps**, click the **`</>` (Web)** icon, give it a nickname (`icon-legacy-hub`), and copy the `firebaseConfig` object.
   - Open `js/config.js` in this repo and paste those 6 values into `FIREBASE_CONFIG`. Commit & push!
4. **Create You & Mushir as Admins (first time):**
   - In Firebase Console → **Authentication → Users → Add user**, add your email + password and Mushir's email + password. Copy each user's **User UID**.
   - In **Firestore Database → Start collection** → name it `users`:
     - Document ID = *(paste your User UID)*
     - Fields: `email` (string), `displayName` (string, e.g. `Jayhan`), `role` (string: `admin`), `track` (string: `manager`), `active` (boolean: `true`).
   - Repeat for Mushir (`role`: `admin`, `track`: `manager`, `active`: `true`).

### How to Add or Remove Agents Later (Zero Coding)
- **Add a new agent:** Create their email & password in Firebase Authentication, copy their UID, then open the **Manager & Admin** tab inside this website and use the **Register Agent Profile** form at the bottom.
- **Remove an agent who quits:** Open the **Manager & Admin** tab inside this website and click **Active (Click to Revoke)** next to their name. They are locked out immediately.

---

## Part 2: Turn On 1-Click Notion Sync (Optional — RM0/month)

Right now the portal already has all 5 `✅ Live` modules, 8 products, and 10 concepts pre-loaded. To make edits in Notion automatically update this website:

1. Go to [notion.so/profile/integrations](https://www.notion.so/profile/integrations) → **New integration**.
   - Name: `Icon Legacy Hub Sync`
   - Capabilities: **Read content** only (safe, cannot edit or delete your Notion).
   - Copy the **Internal Integration Secret** (`ntn_...` or `secret_...`).
2. Open your **`Icon Legacy : Knowledge Hub`** page in Notion → click `•••` (top right) → **Connections** → add `Icon Legacy Hub Sync`.
3. Open this GitHub repository → **Settings → Secrets and variables → Actions → New repository secret**:
   - Name: `NOTION_TOKEN`
   - Value: *(paste the secret)*
4. Whenever you edit a lesson or flip a `🚧 Coming Soon` module to `✅ Live` in Notion, either wait for the automatic 2:00 AM nightly sync or click **Actions → Sync Notion Knowledge Hub → Run workflow**!

---

## Note on Public GitHub Pages vs Private Hosting

- **GitHub Pages (Public Repo):** Free forever. Because the repo is public, the static files are technically public (just like a public Notion share link), while **all agent accounts, passwords, quiz scores, and manager controls stay 100% locked inside Firebase**.
- **If you ever want the training text private too:** We can deploy the exact same folder to **Firebase Hosting** (still RM0/month) and set your GitHub repo to **Private**.
