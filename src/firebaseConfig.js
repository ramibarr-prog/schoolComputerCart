/**
 * קובץ הגדרות המערכת וחיבור ל-Firebase Firestore
 * =================================================
 * 1. כדי לעבוד עם מסד נתונים משותף בזמן אמת (Firebase), הדביקו כאן את פרטי ה-firebaseConfig
 *    מתוך Firebase Console -> Project Settings -> Your apps (Web App).
 * 2. לחלופין ניתן להגדיר אותם ב-GitHub תחת Settings -> Secrets and variables -> Actions.
 * 3. כל עוד השדות ריקים, המערכת פועלת אוטומטית במצב גיבוי מקומי (LocalStorage)
 *    כך שניתן לבדוק ולהשתמש בה מיידית ללא כל הגדרה מוקדמת.
 */

export const firebaseConfig = {
  apiKey:
    import.meta.env.VITE_FIREBASE_API_KEY ||
    'AIzaSyC72up037hBZuGJ1sF-Uo9-gvO_xEa_WVA',
  authDomain:
    import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ||
    'computercarts-c3485.firebaseapp.com',
  projectId:
    import.meta.env.VITE_FIREBASE_PROJECT_ID || 'computercarts-c3485',
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ||
    'computercarts-c3485.firebasestorage.app',
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '527834085209',
  appId:
    import.meta.env.VITE_FIREBASE_APP_ID ||
    '1:527834085209:web:996ff2969b7916cdc87e48',
};

// שם המערכת שמוצג בכותרת העליונה
export const SCHOOL_SYSTEM_TITLE = 'הזמנת עגלות מחשבים';

// קוד PIN ברירת מחדל לכניסה למצב רכז תקשוב (ניתן לשינוי גם מתוך ממשק הניהול ונשמר ב-Firestore)
export const DEFAULT_ADMIN_PIN = '1234';

// הגדרות ברירת מחדל ל-3 עגלות המחשבים
export const DEFAULT_CARTS = [
  {
    id: 'cart-1',
    name: "שכבות ט' + י'",
    location: "חדר צוות י'",
    totalComputers: 13,
  },
  {
    id: 'cart-2',
    name: 'עגלה 2',
    location: '[להשלים]',
    totalComputers: 13,
  },
  {
    id: 'cart-3',
    name: 'עגלה 3',
    location: '[להשלים]',
    totalComputers: 13,
  },
];

/**
 * בודק האם הוזנו פרטי חיבור תקינים ל-Firebase
 */
export function isFirebaseConfigured() {
  const { apiKey, projectId } = firebaseConfig;
  if (!apiKey || !projectId) return false;
  if (apiKey.includes('YOUR_') || projectId.includes('YOUR_')) return false;
  return apiKey.trim().length > 5 && projectId.trim().length > 2;
}
