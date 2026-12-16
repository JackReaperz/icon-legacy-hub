/**
 * Icon Legacy Knowledge Hub & LMS — Configuration
 *
 * Connected to Firebase project: icon-legacy-hub
 */
export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyB7xD58gV9LOA8GFiaWQJ5H_pYaKhUcgsQ",
  authDomain: "icon-legacy-hub.firebaseapp.com",
  projectId: "icon-legacy-hub",
  storageBucket: "icon-legacy-hub.firebasestorage.app",
  messagingSenderId: "500218780044",
  appId: "1:500218780044:web:e58bb7b1079bdf78a89ea9"
};

/**
 * Manager / Admin emails (for quick reference).
 * Actual permissions are enforced by Firestore `role === 'admin'`.
 */
export const ADMIN_EMAILS = [
  "jayhan@iconlegacy.my",
  "mushir@iconlegacy.my"
];

export const APP_META = {
  agencyName: "Icon Legacy",
  subtitle: "Great Eastern Takaful Knowledge Hub & LMS",
  igpUrl: "http://igreatpartner.greateasterntakaful.com/",
  shootingListUrl: "https://docs.google.com/spreadsheets/d/1TYirLC7j8F3UYO8gO90-BQrH58Go5tYQ/edit?usp=sharing"
};
