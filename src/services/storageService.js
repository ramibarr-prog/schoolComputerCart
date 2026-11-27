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
let latestSettings = null;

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
    return 'חסרות הרשאות ב-Firebase Firestore. יש להיכנס ל-Firebase Console ← Firestore Database ← Rules וללחוץ Publish.';
  }
  if (err?.code === 'not-found') {
    return 'מסד הנתונים Firestore עדיין לא נוצר ב-Firebase. יש להיכנס ל-Build ← Firestore Database וללחוץ Create database.';
  }
  return err?.message || fallbackMsg;
}

/**
 * בדיקה מהירה האם מסד הנתונים Firestore קיים ופתוח לגישה
 */
export async function checkFirebaseHealth() {
  if (activeMode !== 'firebase' || !firebaseConfig.projectId) {
    return { ok: true };
  }
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents/settings/schoolConfig`;
    const res = await fetch(url);
    if (res.ok) {
      return { ok: true };
    }
    const text = await res.text();
    if (res.status === 404) {
      if (text.toLowerCase().includes('database (default) does not exist')) {
        return {
          ok: false,
          message:
            'אין סנכרון לענן: מסד הנתונים Firestore עדיין לא נוצר בפרויקט Firebase. היכנסו ל-Firebase Console ← Build ← Firestore Database ולחצו Create database.',
        };
      }
      // המסד קיים ונגיש, פשוט המסמך schoolConfig עדיין לא נוצר
      return { ok: true };
    }
    if (res.status === 403) {
      return {
        ok: false,
        message:
          'אין סנכרון לענן: Firebase חוסם קריאה וכתיבה (Missing Permissions). היכנסו ל-Firebase Console ← Firestore Database ← Rules, הדביקו את חוקי הגישה ולחצו Publish.',
      };
    }
    return {
      ok: false,
      message: `שגיאת חיבור ל-Firebase (קוד ${res.status}). בדקו את הגדרות Firestore Database.`,
    };
  } catch {
    return {
      ok: false,
      message:
        'לא ניתן להתחבר לשרת Firebase מהרשת הנוכחית. ייתכן שסינון אינטרנט או חומת אש חוסמים את firestore.googleapis.com.',
    };
  }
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

  const rawRecurring = Array.isArray(raw?.recurringBookings)
    ? raw.recurringBookings
    : [];
  const recurringBookings = rawRecurring
    .filter((item) => item && item.id && item.cartId && item.periodId)
    .map((item) => ({
      id: String(item.id),
      cartId: String(item.cartId),
      dayIndex: Number(item.dayIndex),
      periodId: String(item.periodId),
      teacherName: String(item.teacherName || '').trim(),
      classSubject: String(item.classSubject || '').trim(),
      quantity: Math.max(1, Math.floor(Number(item.quantity) || 1)),
      effectiveFromWeekId:
        typeof item.effectiveFromWeekId === 'string'
          ? item.effectiveFromWeekId
          : '',
      createdAt: Number(item.createdAt) || 0,
    }))
    .filter((item) => item.teacherName && item.classSubject);

  return { carts, adminPin, recurringBookings };
}

/**
 * ממזג בין הזמנות השבוע הספציפי לבין השיבוצים הקבועים (ללא אלו שבוטלו נקודתית לשבוע זה)
 */
export function getEffectiveWeekBookings(weekId, rawWeekDocs, recurringBookings) {
  const docs = Array.isArray(rawWeekDocs) ? rawWeekDocs : [];
  const skippedIds = new Set(
    docs
      .filter((d) => d && d.type === 'recurring-skip' && d.recurringId)
      .map((d) => d.recurringId)
  );

  const regularBookings = docs.filter((d) => d && d.type !== 'recurring-skip');

  const activeRecurring = (Array.isArray(recurringBookings) ? recurringBookings : [])
    .filter(
      (r) =>
        (!r.effectiveFromWeekId || weekId >= r.effectiveFromWeekId) &&
        !skippedIds.has(r.id)
    )
    .map((r) => ({
      ...r,
      id: `rec-${r.id}`,
      recurringId: r.id,
      weekId,
      isRecurring: true,
    }));

  return [...activeRecurring, ...regularBookings].sort(
    (a, b) => (Number(a.createdAt) || 0) - (Number(b.createdAt) || 0)
  );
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
        const normalized = snapshot.exists()
          ? normalizeSettings(snapshot.data())
          : normalizeSettings(null);
        latestSettings = normalized;
        onUpdate(normalized);
      },
      (err) => {
        console.error('שגיאה בקריאת הגדרות מ-Firestore:', err);
        if (onError) onError(err);
        const fallback = readLocalSettings();
        latestSettings = fallback;
        onUpdate(fallback);
      }
    );
  }

  // גיבוי אוטומטי: LocalStorage
  const initial = readLocalSettings();
  latestSettings = initial;
  onUpdate(initial);

  const handleStorageChange = () => {
    const updated = readLocalSettings();
    latestSettings = updated;
    onUpdate(updated);
  };

  window.addEventListener('storage', handleStorageChange);
  window.addEventListener(LOCAL_SYNC_EVENT, handleStorageChange);

  return () => {
    window.removeEventListener('storage', handleStorageChange);
    window.removeEventListener(LOCAL_SYNC_EVENT, handleStorageChange);
  };
}

/**
 * שמירת הגדרות עגלות, קוד PIN ושיבוצים קבועים (רכז תקשוב)
 */
export async function saveSettings({ carts, adminPin, recurringBookings }) {
  const current = latestSettings || readLocalSettings();
  const normalized = normalizeSettings({
    carts: carts ?? current.carts,
    adminPin: adminPin ?? current.adminPin,
    recurringBookings: recurringBookings ?? current.recurringBookings,
  });
  latestSettings = normalized;

  if (activeMode === 'firebase' && db) {
    const settingsRef = doc(db, 'settings', 'schoolConfig');
    try {
      await waitWithTimeout(
        setDoc(
          settingsRef,
          {
            carts: normalized.carts,
            adminPin: normalized.adminPin,
            recurringBookings: normalized.recurringBookings,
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
              type: data.type || 'booking',
              recurringId: data.recurringId || '',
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
  onSyncError,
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
    const currentWeekDocs = liveBookingsByWeek.get(weekId) || [];
    const currentRecurring = latestSettings?.recurringBookings || [];
    const effectiveBookings = getEffectiveWeekBookings(
      weekId,
      currentWeekDocs,
      currentRecurring
    );
    const alreadyBooked = effectiveBookings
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

    // מעדכן מיד את הזיכרון החי למניעת הזמנה כפולה ולסגירה מיידית של החלונית
    const optimisticRecord = { id: bookingRef.id, ...bookingPayload };
    liveBookingsByWeek.set(weekId, [...currentWeekDocs, optimisticRecord]);

    // כותב ל-Firestore ברקע (onSnapshot מעדכן את הלוח מיידית) ומדווח מיד אם הענן דוחה את הכתיבה
    setDoc(bookingRef, bookingPayload).catch((err) => {
      console.error('שגיאה בשמירת ההזמנה בענן:', err);
      liveBookingsByWeek.set(weekId, currentWeekDocs);
      if (onSyncError) {
        onSyncError(formatFirebaseError(err, 'שגיאה בשמירת ההזמנה בענן Firebase.'));
      }
    });

    return optimisticRecord;
  }

  // LocalStorage
  const currentList = readLocalBookings(weekId);
  const currentRecurring = (latestSettings || readLocalSettings()).recurringBookings || [];
  const effectiveBookings = getEffectiveWeekBookings(
    weekId,
    currentList,
    currentRecurring
  );
  const alreadyBooked = effectiveBookings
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
 * יצירת שיבוץ קבוע חדש (חוזר בכל שבוע אוטומטית מהשבוע הנבחר ואילך)
 */
export async function createRecurringBooking({
  weekId,
  cartId,
  dayIndex,
  periodId,
  teacherName,
  classSubject,
  quantity,
  maxComputers,
  onSyncError,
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

  const current = latestSettings || readLocalSettings();
  const rawDocs =
    activeMode === 'firebase' && db
      ? liveBookingsByWeek.get(weekId) || []
      : readLocalBookings(weekId);
  const effectiveBookings = getEffectiveWeekBookings(
    weekId,
    rawDocs,
    current.recurringBookings
  );
  const alreadyBooked = effectiveBookings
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
      : `rec-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const newRule = {
    id,
    cartId,
    dayIndex: Number(dayIndex),
    periodId,
    teacherName: cleanTeacher,
    classSubject: cleanClassSubject,
    quantity: requestedQty,
    effectiveFromWeekId: weekId,
    createdAt: Date.now(),
  };

  const nextRecurring = [...(current.recurringBookings || []), newRule];
  saveSettings({
    carts: current.carts,
    adminPin: current.adminPin,
    recurringBookings: nextRecurring,
  }).catch((err) => {
    console.error('שגיאה בשמירת שיבוץ קבוע:', err);
    if (onSyncError) {
      onSyncError(err?.message || 'שגיאה בשמירת שיבוץ קבוע בענן.');
    }
  });

  return newRule;
}

/**
 * ביטול הזמנה רגילה או ביטול חד-פעמי של שיבוץ קבוע לשבוע ספציפי בלבד
 */
export async function removeBooking({ weekId, bookingId, booking, onSyncError }) {
  const isRecurringInstance = Boolean(booking?.isRecurring && booking?.recurringId);

  if (isRecurringInstance) {
    const skipDocId = `skip_${booking.recurringId}`;
    const skipPayload = {
      type: 'recurring-skip',
      recurringId: booking.recurringId,
      weekId,
      createdAt: Date.now(),
    };

    if (activeMode === 'firebase' && db) {
      const prevWeekDocs = liveBookingsByWeek.get(weekId) || [];
      liveBookingsByWeek.set(weekId, [
        ...prevWeekDocs,
        { id: skipDocId, ...skipPayload },
      ]);

      const skipRef = doc(db, 'weeks', weekId, 'bookings', skipDocId);
      setDoc(skipRef, skipPayload).catch((err) => {
        console.error('שגיאה בביטול שיבוץ קבוע לשבוע זה:', err);
        liveBookingsByWeek.set(weekId, prevWeekDocs);
        if (onSyncError) {
          onSyncError(formatFirebaseError(err, 'שגיאה בביטול ההזמנה בענן Firebase.'));
        }
      });
      return;
    }

    const currentList = readLocalBookings(weekId);
    const updatedList = [
      ...currentList.filter((b) => b.id !== skipDocId),
      { id: skipDocId, ...skipPayload },
    ];
    localStorage.setItem(
      `${LOCAL_BOOKINGS_PREFIX}${weekId}`,
      JSON.stringify(updatedList)
    );
    notifyLocalListeners();
    return;
  }

  const targetId = booking?.id || bookingId;

  if (activeMode === 'firebase' && db) {
    const prevWeekBookings = liveBookingsByWeek.get(weekId) || [];
    liveBookingsByWeek.set(
      weekId,
      prevWeekBookings.filter((b) => b.id !== targetId)
    );

    const bookingRef = doc(db, 'weeks', weekId, 'bookings', targetId);
    deleteDoc(bookingRef).catch((err) => {
      console.error('שגיאה במחיקת ההזמנה בענן:', err);
      liveBookingsByWeek.set(weekId, prevWeekBookings);
      if (onSyncError) {
        onSyncError(formatFirebaseError(err, 'שגיאה בביטול ההזמנה בענן Firebase.'));
      }
    });
    return;
  }

  const currentList = readLocalBookings(weekId);
  const updatedList = currentList.filter((b) => b.id !== targetId);
  localStorage.setItem(
    `${LOCAL_BOOKINGS_PREFIX}${weekId}`,
    JSON.stringify(updatedList)
  );
  notifyLocalListeners();
}

/**
 * מחיקה סופית של שיבוץ קבוע (לכל השבועות) - למצב רכז תקשוב בלבד
 */
export async function removeRecurringBooking({ recurringId, onSyncError }) {
  const current = latestSettings || readLocalSettings();
  const nextRecurring = (current.recurringBookings || []).filter(
    (r) => r.id !== recurringId
  );

  saveSettings({
    carts: current.carts,
    adminPin: current.adminPin,
    recurringBookings: nextRecurring,
  }).catch((err) => {
    console.error('שגיאה במחיקת שיבוץ קבוע:', err);
    if (onSyncError) {
      onSyncError(err?.message || 'שגיאה במחיקת שיבוץ קבוע בענן.');
    }
  });
}
