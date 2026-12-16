# Icon Legacy Knowledge Hub & LMS — Setup Guide (Plain English)

Your Firebase keys are already saved into `js/config.js`. Now you just need to switch on **Login** and the **Database** inside Firebase Console so you and Mushir can sign in.

---

## Part 1: Turn On Login & Database in Firebase Console (RM0/month)

If you are on the **"Add Firebase to your web app"** screen right now:
- Ignore the `npm install firebase` box (the website already loads Firebase automatically).
- Click the blue **Continue to console** button.

Now do these **3 quick things** inside your `icon-legacy-hub` Firebase project:

### Step A — Turn On Agent Login (Authentication)
1. In the left sidebar, click **Build** → **Authentication** → **Get started**.
2. Open the **Sign-in method** tab (it usually opens here automatically).
3. Click **Email/Password**:
   - Turn ON the top **Email/Password** switch.
   - Leave **Email link (passwordless sign-in)** OFF.
   - Click **Save**.

### Step B — Turn On the Database (Cloud Firestore)
1. In the left sidebar, click **Build** → **Cloud Firestore** → **Create database**.
2. Choose **Standard edition** (free Spark plan) → click **Next**.
3. For Location, pick **`asia-southeast1` (Singapore)** → click **Next**.
4. Choose **Start in production mode** → click **Create**.
5. Once the database finishes creating, click the **Rules** tab at the top.
6. Delete everything in that Rules box, copy-paste the entire contents of `firestore.rules` from this repo, and click **Publish**.

### Step C — Create Jayhan & Mushir as the First Two Admins
1. **Create the login emails & passwords:**
   - Go to **Build** → **Authentication** → **Users** tab → **Add user**.
   - Enter **your email** and a password → click **Add user**.
   - Hover over your new row and copy your **User UID** (long random letters/numbers).
   - Repeat **Add user** for **Mushir**'s email and password, and copy Mushir's **User UID** too.
2. **Give both accounts Admin access in the database:**
   - Go to **Build** → **Cloud Firestore** → **Data** tab → click **+ Start collection**.
   - **Collection ID:** type `users` → click **Next**.
   - **Document ID:** paste **your User UID**.
   - Add these **5 fields** (one by one using **+ Add field**):

     | Field name | Type | Value (example) |
     | :--- | :--- | :--- |
     | `email` | `string` | `jayhan@iconlegacy.my` *(must match Authentication email)* |
     | `displayName` | `string` | `Jayhan` |
     | `role` | `string` | `admin` |
     | `track` | `string` | `manager` |
     | `active` | `boolean` | `true` |

   - Click **Save**.
3. Now click **+ Add document** inside the `users` collection and repeat the same 5 fields for **Mushir** (`Document ID` = Mushir's User UID, `role` = `admin`, `track` = `manager`, `active` = `true`).

Done! Open **https://jackreaperz.github.io/icon-legacy-hub/** and sign in with your email & password.

---

## How to Add or Remove Agents Later (No Coding)

- **To add a new agent:**
  1. In Firebase Console → **Build** → **Authentication** → **Users** → **Add user** (enter their email & password, then copy their **User UID**).
  2. Log into **https://jackreaperz.github.io/icon-legacy-hub/** as Jayhan or Mushir → open **Manager & Admin** → fill in the **Register / Initialize Agent Profile** form at the bottom (paste the UID, name, email, pick `Rookie` or `Veteran`, and `Agent`) → click **Create Profile**.
- **To remove an agent who quits:**
  - Open **Manager & Admin** inside the website and click **Active (Click to Revoke)** next to their name. They are locked out immediately.

---

## Part 2: Turn On 1-Click Notion Sync (Optional — RM0/month)

Right now the portal already has your 5 `✅ Live` modules, 8 products, and 10 concepts loaded. To make future Notion edits update the website automatically:

1. Go to [notion.so/profile/integrations](https://www.notion.so/profile/integrations) → **New integration**.
   - Name: `Icon Legacy Hub Sync`
   - Capabilities: **Read content** only (cannot edit or delete your Notion).
   - Copy the **Internal Integration Secret**.
2. Open **`Icon Legacy : Knowledge Hub`** in Notion → click **`•••`** (top right) → **Connections** → add `Icon Legacy Hub Sync`.
3. Open your GitHub repo (**Settings** → **Secrets and variables** → **Actions** → **New repository secret**):
   - Name: `NOTION_TOKEN`
   - Secret: *(paste the secret)*
4. Whenever you edit Notion, run **Actions → Sync Notion Knowledge Hub → Run workflow** (or let it auto-sync every night at 2:00 AM MYT).
