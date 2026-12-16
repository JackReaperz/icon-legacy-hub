/**
 * Icon Legacy Knowledge Hub & LMS — Configuration
 *
 * 1. DEMO MODE (Automatic):
 *    Leave apiKey empty ("") to run in automatic Local Demo Mode
 *    (persists progress in browser localStorage with 3 sample profiles).
 *
 * 2. LIVE FIREBASE MODE:
 *    Create a Firebase project (Spark Free Plan), enable Email/Password Auth
 *    and Cloud Firestore, paste your Web App config below, and publish
 *    firestore.rules from this repo.
 */
export const FIREBASE_CONFIG = {
  apiKey: "",
  authDomain: "",
  projectId: "",
  storageBucket: "",
  messagingSenderId: "",
  appId: ""
};

/**
 * Manager / Admin emails (for quick reference & SETUP.md).
 * Actual permissions in Live Mode are enforced by Firestore `role === 'admin'`.
 */
export const ADMIN_EMAILS = [
  "jayhan@iconlegacy.my",
  "mushir@iconlegacy.my"
];

export const APP_META = {
  agencyName: "Icon Legacy",
  subtitle: "Great Eastern Takaful Knowledge Hub & LMS",
  igpUrl: "http://igreatpartner.greateasterntakaful.com/",
  shootingListUrl: "https://docs.google.com/spreadsheets/d/1TYirLC7j8F3UYO8gO90-BQrH58Go5tYQ/edit?usp=sharing",
  lifeSimUrl: "https://adulting-life-happens.inboxmunch.chatgpt.site"
};
