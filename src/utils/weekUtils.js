import { DAYS } from '../constants/schedule';

/**
 * ממיר אובייקט Date למחרוזת מזהה שבוע בפורמט YYYY-MM-DD (תאריך יום ראשון של אותו שבוע)
 */
export function formatDateToWeekId(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * ממיר מזהה שבוע (YYYY-MM-DD) חזרה לאובייקט Date בשעה 12:00 בצהריים (למניעת קפיצות שעון קיץ/חורף)
 */
export function parseWeekIdToSunday(weekId) {
  const [year, month, day] = weekId.split('-').map(Number);
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

/**
 * מחשב אוטומטית את מזהה השבוע הפעיל:
 * מיום חמישי בשעה 16:00 ועד יום חמישי הבא בשעה 15:59,
 * הלוח מציג ושומר הזמנות לשבוע הלימודים הקרוב (א'-ה').
 */
export function getActiveWeekId(now = new Date()) {
  const dayOfWeek = now.getDay(); // 0 = ראשון ... 4 = חמישי, 5 = שישי, 6 = שבת
  const hour = now.getHours();

  const isAfterThursdayRollover = dayOfWeek > 4 || (dayOfWeek === 4 && hour >= 16);
  const daysDeltaToSunday = isAfterThursdayRollover ? 7 - dayOfWeek : -dayOfWeek;

  const targetSunday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate(),
    12,
    0,
    0,
    0
  );
  targetSunday.setDate(targetSunday.getDate() + daysDeltaToSunday);

  return formatDateToWeekId(targetSunday);
}

/**
 * מזיז מזהה שבוע קדימה או אחורה במספר שבועות (לדפדוף במצב רכז תקשוב)
 */
export function shiftWeekId(weekId, weeksDelta) {
  const sunday = parseWeekIdToSunday(weekId);
  sunday.setDate(sunday.getDate() + weeksDelta * 7);
  return formatDateToWeekId(sunday);
}

/**
 * מעצב תאריך קצר לתצוגה, למשל "29.11" או "3.12"
 */
export function formatShortDayMonth(date) {
  return `${date.getDate()}.${date.getMonth() + 1}`;
}

/**
 * מחזיר את 5 ימי הלימודים (א'-ה') של השבוע המבוקש יחד עם התאריכים שלהם
 */
export function getWeekDaysWithDates(weekId) {
  const sunday = parseWeekIdToSunday(weekId);
  return DAYS.map((day) => {
    const d = new Date(sunday);
    d.setDate(sunday.getDate() + day.index);
    return {
      ...day,
      dateObj: d,
      shortDate: formatShortDayMonth(d),
    };
  });
}

/**
 * מחזיר תיאור קריא של השבוע לכותרת העליונה, למשל: "שבוע א' 29.11 – ה' 3.12"
 */
export function formatWeekHeaderRange(weekId) {
  const days = getWeekDaysWithDates(weekId);
  const sundayStr = days[0].shortDate;
  const thursdayStr = days[4].shortDate;
  return `שבוע א' ${sundayStr} – ה' ${thursdayStr}`;
}

/**
 * קובע איזה יום יוצג כברירת מחדל בתצוגת מובייל יומית:
 * אם צופים בשבוע הפעיל וכרגע ימים א'-ה' לפני חמישי 16:00 — מציג את היום הנוכחי. אחרת יום א'.
 */
export function getDefaultMobileDayIndex(weekId, activeWeekId, now = new Date()) {
  if (weekId !== activeWeekId) return 0;
  const day = now.getDay();
  const hour = now.getHours();
  if (day >= 0 && day <= 4 && !(day === 4 && hour >= 16)) {
    return day;
  }
  return 0;
}
