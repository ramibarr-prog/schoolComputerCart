import { initializeApp, getApps } from 'firebase/app';
import {
  initializeFirestore,
  getFirestore,
  doc,
  collection,
  onSnapshot,
  setDoc,
  deleteDoc,
} from 'firebase/firestore';
import {
  firebaseConfig,
  DEFAULT_CARTS,
  DEFAULT_ADMIN_PIN,
  isFirebaseConfigured,
} from '../firebaseConfig';

const LOCAL_SETTINGS_KEY = 'school_carts_settings_v1';
const LOCAL_BOOKINGS_PREFIX = 'school_carts_bookings_v1_';
const LOCAL_SYNC_EVENT = 'school-carts-local-update';

let db = null;
let activeMode = 'local';
const liveBookingsByWeek = new Map();

if (isFirebaseConfigured()) {
  try {
    const isNewApp = getApps().length === 0;
    const app = isNewApp ? initializeApp(firebaseConfig) : getApps()[0];
    db = isNewApp
      ? initializeFirestore(app, { experimentalForceLongPolling: true })
      : getFirestore(app);
    activeMode = 'firebase';
  } catch (err) {
    console.warn('שגיאה באתחול Firebase, עובר אוטומטית למצב LocalStorage:', err);
    db = null;
    activeMode = 'local';
  }
}

function waitWithTimeout(promise, ms = 3500) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        resolve('timeout');
      }
    }, ms);

    promise.then(
      (val) => {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          resolve(val);
        }
      },
      (err) => {
        clearTimeout(timer);
        if (!settled) {
          settled = true;
          reject(err);
        } else {
          console.error('שגיאת סנכרון ברקע מול Firebase:', err);
        }
      }
    );
  });
}

function formatFirebaseError(err, fallbackMsg) {
  if (err?.code === 'permission-denied') {
    return 'חסרות הרשאות ב-Firebase Firestore. יש להיכנס ל-Firestore Database -> Rules ולפרסם הרשאות קריאה וכתיבה.';
  }
  return err?.message || fallbackMsg;
}

export function getStorageMode() {
  return activeMode;
}

/**
 * מוודא שתמיד קיימות 3 עגלות תקינות וקוד PIN תקין
 */
function normalizeSettings(raw) {
  const rawCarts = Array.isArray(raw?.carts) ? raw.carts : [];
  const carts = DEFAULT_CARTS.map((defaultCart, idx) => {
    const found =
      rawCarts.find((c) => c && c.id === defaultCart.id) || rawCarts[idx] || {};
    const parsedCount = Number(found.totalComputers);
    return {
      id: defaultCart.id,
      name:
        typeof found.name === 'string' && found.name.trim()
          ? found.name.trim()
          : defaultCart.name,
      location:
        typeof found.location === 'string' && found.location.trim()
          ? found.location.trim()
          : defaultCart.location,
      totalComputers:
        Number.isFinite(parsedCount) && parsedCount >= 0
          ? Math.floor(parsedCount)
          : defaultCart.totalComputers,
    };
  });

  const adminPin =
    typeof raw?.adminPin === 'string' && raw.adminPin.trim().length > 0
      ? raw.adminPin.trim()
      : DEFAULT_ADMIN_PIN;

  return { carts, adminPin };
}

function readLocalSettings() {
  try {
    const raw = localStorage.getItem(LOCAL_SETTINGS_KEY);
    return normalizeSettings(raw ? JSON.parse(raw) : null);
  } catch {
    return normalizeSettings(null);
  }
}

function readLocalBookings(weekId) {
  try {
    const raw = localStorage.getItem(`${LOCAL_BOOKINGS_PREFIX}${weekId}`);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => ({
        ...item,
        dayIndex: Number(item.dayIndex),
        quantity: Number(item.quantity),
        createdAt: Number(item.createdAt) || 0,
      }))
      .sort((a, b) => a.createdAt - b.createdAt);
  } catch {
    return [];
  }
}

function notifyLocalListeners() {
  window.dispatchEvent(new CustomEvent(LOCAL_SYNC_EVENT));
}

/**
 * האזנה בזמן אמת להגדרות העגלות וקוד הניהול
 */
export function subscribeToSettings(onUpdate, onError) {
  if (activeMode === 'firebase' && db) {
    const settingsRef = doc(db, 'settings', 'schoolConfig');
    return onSnapshot(
      settingsRef,
      (snapshot) => {
        if (snapshot.exists()) {
          onUpdate(normalizeSettings(snapshot.data()));
        } else {
          onUpdate(normalizeSettings(null));
        }
      },
      (err) => {
        console.error('שגיאה בקריאת הגדרות מ-Firestore:', err);
        if (onError) onError(err);
        onUpdate(readLocalSettings());
      }
    );
  }

  // גיבוי אוטומטי: LocalStorage
  onUpdate(readLocalSettings());

  const handleStorageChange = () => {
    onUpdate(readLocalSettings());
  };

  window.addEventListener('storage', handleStorageChange);
  window.addEventListener(LOCAL_SYNC_EVENT, handleStorageChange);

  return () => {
    window.removeEventListener('storage', handleStorageChange);
    window.removeEventListener(LOCAL_SYNC_EVENT, handleStorageChange);
  };
}

/**
 * שמירת הגדרות עגלות וקוד PIN (רכז תקשוב)
 */
export async function saveSettings({ carts, adminPin }) {
  const normalized = normalizeSettings({ carts, adminPin });

  if (activeMode === 'firebase' && db) {
    const settingsRef = doc(db, 'settings', 'schoolConfig');
    try {
      await waitWithTimeout(
        setDoc(
          settingsRef,
          {
            carts: normalized.carts,
            adminPin: normalized.adminPin,
            updatedAt: Date.now(),
          },
          { merge: true }
        )
      );
    } catch (err) {
      throw new Error(formatFirebaseError(err, 'שגיאה בשמירת ההגדרות ב-Firebase.'));
    }
    return normalized;
  }

  localStorage.setItem(LOCAL_SETTINGS_KEY, JSON.stringify(normalized));
  notifyLocalListeners();
  return normalized;
}

/**
 * האזנה בזמן אמת להזמנות של שבוע מסוים (לפי weekId).
 * היסטוריית שבועות קודמים נשמרת במלואה תחת weeks/{weekId}/bookings ולא נמחקת לעולם.
 */
export function subscribeToWeekBookings(weekId, onUpdate, onError) {
  if (activeMode === 'firebase' && db) {
    const bookingsCol = collection(db, 'weeks', weekId, 'bookings');
    return onSnapshot(
      bookingsCol,
      (snapshot) => {
        const list = snapshot.docs
          .map((docSnap) => {
            const data = docSnap.data();
            return {
              id: docSnap.id,
              weekId,
              cartId: data.cartId,
              dayIndex: Number(data.dayIndex),
              periodId: data.periodId,
              teacherName: data.teacherName || '',
              classSubject: data.classSubject || '',
              quantity: Number(data.quantity) || 1,
              createdAt: Number(data.createdAt) || 0,
            };
          })
          .sort((a, b) => a.createdAt - b.createdAt);
        liveBookingsByWeek.set(weekId, list);
        onUpdate(list);
      },
      (err) => {
        console.error('שגיאה בקריאת הזמנות מ-Firestore:', err);
        if (onError) onError(err);
      }
    );
  }

  // גיבוי אוטומטי: LocalStorage (נשמר בנפרד לכל שבוע כדי לשמור היסטוריה גם מקומית)
  onUpdate(readLocalBookings(weekId));

  const handleStorageChange = () => {
    onUpdate(readLocalBookings(weekId));
  };

  window.addEventListener('storage', handleStorageChange);
  window.addEventListener(LOCAL_SYNC_EVENT, handleStorageChange);

  return () => {
    window.removeEventListener('storage', handleStorageChange);
    window.removeEventListener(LOCAL_SYNC_EVENT, handleStorageChange);
  };
}

/**
 * יצירת הזמנה חדשה תוך וידוא שאין חריגה מכמות המחשבים הפנויים בעגלה באותו שיעור
 */
export async function createBooking({
  weekId,
  cartId,
  dayIndex,
  periodId,
  teacherName,
  classSubject,
  quantity,
  maxComputers,
}) {
  const cleanTeacher = teacherName.trim();
  const cleanClassSubject = classSubject.trim();
  const requestedQty = Math.floor(Number(quantity));

  if (!cleanTeacher || !cleanClassSubject) {
    throw new Error('נא למלא שם מורה וכיתה/מקצוע.');
  }
  if (!Number.isFinite(requestedQty) || requestedQty < 1) {
    throw new Error('כמות המחשבים חייבת להיות לפחות 1.');
  }

  const bookingPayload = {
    weekId,
    cartId,
    dayIndex: Number(dayIndex),
    periodId,
    teacherName: cleanTeacher,
    classSubject: cleanClassSubject,
    quantity: requestedQty,
    createdAt: Date.now(),
  };

  if (activeMode === 'firebase' && db) {
    const currentWeekBookings = liveBookingsByWeek.get(weekId) || [];
    const alreadyBooked = currentWeekBookings
      .filter(
        (b) =>
          b.cartId === cartId &&
          Number(b.dayIndex) === Number(dayIndex) &&
          b.periodId === periodId
      )
      .reduce((sum, b) => sum + (Number(b.quantity) || 0), 0);

    const availableNow = Math.max(0, Number(maxComputers) - alreadyBooked);
    if (requestedQty > availableNow) {
      throw new Error(
        availableNow === 0
          ? 'כל המחשבים בעגלה זו כבר נתפסו לשיעור זה.'
          : `נותרו כעת ${availableNow} מחשבים פנויים בלבד בשיעור זה.`
      );
    }

    const bookingsCol = collection(db, 'weeks', weekId, 'bookings');
    const bookingRef = doc(bookingsCol);

    // מעדכן מיד את הזיכרון החי למניעת הזמנה כפולה בלחיצות מהירות
    const optimisticRecord = { id: bookingRef.id, ...bookingPayload };
    liveBookingsByWeek.set(weekId, [...currentWeekBookings, optimisticRecord]);

    try {
      await waitWithTimeout(setDoc(bookingRef, bookingPayload));
    } catch (err) {
      liveBookingsByWeek.set(weekId, currentWeekBookings);
      throw new Error(formatFirebaseError(err, 'אירעה שגיאה בשמירת ההזמנה.'));
    }

    return optimisticRecord;
  }

  // LocalStorage
  const currentList = readLocalBookings(weekId);
  const alreadyBooked = currentList
    .filter(
      (b) =>
        b.cartId === cartId &&
        Number(b.dayIndex) === Number(dayIndex) &&
        b.periodId === periodId
    )
    .reduce((sum, b) => sum + (Number(b.quantity) || 0), 0);

  const availableNow = Math.max(0, Number(maxComputers) - alreadyBooked);
  if (requestedQty > availableNow) {
    throw new Error(
      availableNow === 0
        ? 'כל המחשבים בעגלה זו כבר נתפסו לשיעור זה.'
        : `נותרו כעת ${availableNow} מחשבים פנויים בלבד בשיעור זה.`
    );
  }

  const id =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const newRecord = { id, ...bookingPayload };
  const updatedList = [...currentList, newRecord];
  localStorage.setItem(
    `${LOCAL_BOOKINGS_PREFIX}${weekId}`,
    JSON.stringify(updatedList)
  );
  notifyLocalListeners();
  return newRecord;
}

/**
 * ביטול / מחיקת הזמנה קיימת
 */
export async function removeBooking({ weekId, bookingId }) {
  if (activeMode === 'firebase' && db) {
    const prevWeekBookings = liveBookingsByWeek.get(weekId) || [];
    liveBookingsByWeek.set(
      weekId,
      prevWeekBookings.filter((b) => b.id !== bookingId)
    );

    const bookingRef = doc(db, 'weeks', weekId, 'bookings', bookingId);
    try {
      await waitWithTimeout(deleteDoc(bookingRef));
    } catch (err) {
      liveBookingsByWeek.set(weekId, prevWeekBookings);
      throw new Error(formatFirebaseError(err, 'אירעה שגיאה בביטול ההזמנה.'));
    }
    return;
  }

  const currentList = readLocalBookings(weekId);
  const updatedList = currentList.filter((b) => b.id !== bookingId);
  localStorage.setItem(
    `${LOCAL_BOOKINGS_PREFIX}${weekId}`,
    JSON.stringify(updatedList)
  );
  notifyLocalListeners();
}
