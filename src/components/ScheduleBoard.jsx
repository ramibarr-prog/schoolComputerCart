import React from 'react';
import { PERIODS } from '../constants/schedule';

function TrashIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 20 20"
      fill="currentColor"
      className="w-4 h-4"
      aria-hidden="true"
    >
      <path
        fillRule="evenodd"
        d="M8.75 1A2.75 2.75 0 0 0 6 3.75v.443c-.795.077-1.584.176-2.365.298a.75.75 0 1 0 .23 1.482l.149-.022.841 10.518A2.75 2.75 0 0 0 7.596 19h4.807a2.75 2.75 0 0 0 2.742-2.53l.841-10.52.149.023a.75.75 0 0 0 .23-1.482A41.03 41.03 0 0 0 14 4.193V3.75A2.75 2.75 0 0 0 11.25 1h-2.5ZM10 4c.84 0 1.673.025 2.5.075V3.75c0-.69-.56-1.25-1.25-1.25h-2.5c-.69 0-1.25.56-1.25 1.25v.325C8.327 4.025 9.16 4 10 4ZM8.58 7.72a.75.75 0 0 0-1.5.06l.3 7.5a.75.75 0 1 0 1.5-.06l-.3-7.5Zm4.34.06a.75.75 0 1 0-1.5-.06l-.3 7.5a.75.75 0 1 0 1.5.06l.3-7.5Z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function getAvailabilityBadgeClasses(available, totalComputers) {
  if (available <= 0) {
    return 'bg-slate-100 text-slate-500 border-slate-200';
  }
  if (available < totalComputers) {
    return 'bg-amber-50 text-amber-800 border-amber-200';
  }
  return 'bg-emerald-50 text-emerald-700 border-emerald-200';
}

function SlotContent({
  slotBookings,
  totalComputers,
  isAdmin,
  onDeleteFromBoard,
}) {
  const bookedSum = slotBookings.reduce(
    (sum, b) => sum + (Number(b.quantity) || 0),
    0
  );
  const available = Math.max(0, totalComputers - bookedSum);
  const badgeClasses = getAvailabilityBadgeClasses(available, totalComputers);

  return (
    <div className="flex flex-col min-h-[5rem]">
      <div>
        <span
          className={`inline-block text-[11px] font-medium px-2 py-0.5 rounded-md border ${badgeClasses}`}
        >
          פנויים: {available}
        </span>
      </div>

      {slotBookings.length > 0 && (
        <ul className="mt-2 space-y-1">
          {slotBookings.map((booking) => (
            <li
              key={booking.id}
              className="flex items-start justify-between gap-1.5 text-xs text-slate-700 leading-snug bg-slate-50/90 border border-slate-100 rounded px-1.5 py-1 min-w-0"
            >
              <span className="break-words min-w-0">
                {booking.isRecurring && (
                  <span className="inline-block text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 rounded px-1 py-0.2 ml-1 align-middle">
                    קבוע
                  </span>
                )}
                <span className="font-semibold text-slate-800">
                  {booking.teacherName}
                </span>
                {' • '}
                <span>{booking.classSubject}</span>
                {' • '}
                <span className="text-slate-600 font-medium">
                  {booking.quantity} מחשבים
                </span>
              </span>

              {isAdmin && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDeleteFromBoard(booking);
                  }}
                  title={`מחיקת הזמנה של ${booking.teacherName}`}
                  aria-label={`מחיקת הזמנה של ${booking.teacherName}`}
                  className="shrink-0 p-1 rounded text-rose-600 hover:text-white hover:bg-rose-600 bg-rose-50 border border-rose-200 transition-colors"
                >
                  <TrashIcon />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function ScheduleBoard({
  weekDays,
  selectedCart,
  bookings,
  mobileDayIndex,
  onSelectMobileDay,
  onCellClick,
  isAdmin,
  onDeleteFromBoard,
}) {
  const getSlotBookings = (dayIndex, periodId) =>
    bookings.filter(
      (b) =>
        b.cartId === selectedCart.id &&
        Number(b.dayIndex) === Number(dayIndex) &&
        b.periodId === periodId
    );

  const todayStr = (() => {
    const now = new Date();
    return `${now.getDate()}.${now.getMonth() + 1}.${now.getFullYear()}`;
  })();

  const isDayToday = (dayObj) => {
    const d = dayObj.dateObj;
    return `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}` === todayStr;
  };

  return (
    <section aria-label="לוח שבועי">
      {/* תצוגת מובייל: בחירת יום + רשימת שיעורים */}
      <div className="md:hidden">
        <div className="grid grid-cols-5 gap-1 bg-slate-200/60 p-1 rounded-xl mb-3">
          {weekDays.map((day) => {
            const active = mobileDayIndex === day.index;
            return (
              <button
                key={day.index}
                type="button"
                onClick={() => onSelectMobileDay(day.index)}
                className={`py-2 px-1 rounded-lg text-center transition-colors ${
                  active
                    ? 'bg-white text-slate-900 font-semibold shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <div className="text-xs">{day.label}</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  <bdi>{day.shortDate}</bdi>
                </div>
              </button>
            );
          })}
        </div>

        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 overflow-hidden">
          {PERIODS.map((period) => {
            const slotBookings = getSlotBookings(mobileDayIndex, period.id);
            return (
              <div
                key={period.id}
                role="button"
                tabIndex={0}
                onClick={() => onCellClick(mobileDayIndex, period.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onCellClick(mobileDayIndex, period.id);
                  }
                }}
                className="p-3 flex items-start gap-3 hover:bg-slate-50 active:bg-slate-100/70 cursor-pointer transition-colors"
              >
                <div className="w-24 shrink-0 pt-0.5">
                  <div className="text-sm font-semibold text-slate-800">
                    {period.label}
                  </div>
                  {period.hours && (
                    <div
                      dir="ltr"
                      className="text-xs text-slate-400 text-right mt-0.5"
                    >
                      {period.hours}
                    </div>
                  )}
                </div>

                <div className="flex-1 min-w-0">
                  <SlotContent
                    slotBookings={slotBookings}
                    totalComputers={selectedCart.totalComputers}
                    isAdmin={isAdmin}
                    onDeleteFromBoard={onDeleteFromBoard}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* תצוגת מחשב / טאבלט: טבלה שבועית מלאה */}
      <div className="hidden md:block bg-white border border-slate-200 rounded-xl overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
        <table className="w-full table-fixed border-collapse">
          <thead>
            <tr className="bg-slate-50/80 border-b border-slate-200">
              <th className="w-28 lg:w-32 py-3 px-3 text-right text-xs font-semibold text-slate-500 border-l border-slate-200">
                שיעור
              </th>
              {weekDays.map((day, idx) => {
                const today = isDayToday(day);
                return (
                  <th
                    key={day.index}
                    className={`py-3 px-3 text-right font-semibold text-sm ${
                      idx < weekDays.length - 1 ? 'border-l border-slate-200' : ''
                    } ${today ? 'bg-slate-100/70 text-slate-900' : 'text-slate-700'}`}
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span>{day.label}</span>
                      <span className="text-xs font-normal text-slate-400">
                        <bdi>{day.shortDate}</bdi>
                      </span>
                    </div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {PERIODS.map((period) => (
              <tr key={period.id}>
                <td className="py-3 px-3 align-top bg-slate-50/40 border-l border-slate-200">
                  <div className="text-sm font-semibold text-slate-800">
                    {period.label}
                  </div>
                  {period.hours && (
                    <div
                      dir="ltr"
                      className="text-xs text-slate-400 text-right mt-0.5"
                    >
                      {period.hours}
                    </div>
                  )}
                </td>

                {weekDays.map((day, idx) => {
                  const slotBookings = getSlotBookings(day.index, period.id);
                  return (
                    <td
                      key={day.index}
                      onClick={() => onCellClick(day.index, period.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onCellClick(day.index, period.id);
                        }
                      }}
                      tabIndex={0}
                      role="button"
                      className={`p-2.5 align-top cursor-pointer hover:bg-slate-50/90 focus:outline-none focus:bg-slate-50 transition-colors ${
                        idx < weekDays.length - 1 ? 'border-l border-slate-200' : ''
                      }`}
                    >
                      <SlotContent
                        slotBookings={slotBookings}
                        totalComputers={selectedCart.totalComputers}
                        isAdmin={isAdmin}
                        onDeleteFromBoard={onDeleteFromBoard}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
