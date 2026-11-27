import React, { useState, useEffect } from 'react';

export default function BookingModal({
  isOpen,
  onClose,
  cart,
  cartDisplayTitle,
  dayObj,
  periodObj,
  slotBookings,
  isAdmin,
  onCreateBooking,
  onCancelBooking,
}) {
  const [teacherName, setTeacherName] = useState('');
  const [classSubject, setClassSubject] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [isRecurring, setIsRecurring] = useState(false);
  const [confirmingBookingId, setConfirmingBookingId] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const bookedSum = slotBookings.reduce(
    (sum, b) => sum + (Number(b.quantity) || 0),
    0
  );
  const available = Math.max(0, (cart?.totalComputers || 0) - bookedSum);

  useEffect(() => {
    if (isOpen) {
      setTeacherName('');
      setClassSubject('');
      setQuantity(1);
      setIsRecurring(false);
      setConfirmingBookingId(null);
      setSubmitting(false);
      setDeletingId(null);
      setErrorMsg('');
    }
  }, [isOpen, cart?.id, dayObj?.index, periodObj?.id]);

  useEffect(() => {
    if (available > 0 && quantity > available) {
      setQuantity(available);
    } else if (available > 0 && quantity < 1) {
      setQuantity(1);
    }
  }, [available, quantity]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !cart || !dayObj || !periodObj) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!teacherName.trim() || !classSubject.trim()) {
      setErrorMsg('נא להזין שם מורה וכיתה + מקצוע.');
      return;
    }

    setSubmitting(true);
    try {
      await onCreateBooking({
        teacherName: teacherName.trim(),
        classSubject: classSubject.trim(),
        quantity: Number(quantity),
        isRecurring: Boolean(isAdmin && isRecurring),
      });
      setSubmitting(false);
      onClose();
    } catch (err) {
      setErrorMsg(err?.message || 'אירעה שגיאה בשמירת ההזמנה.');
      setSubmitting(false);
    }
  };

  const handleConfirmCancel = async (booking, mode = 'week') => {
    setErrorMsg('');
    setDeletingId(booking.id);
    try {
      await onCancelBooking(booking, mode);
      setConfirmingBookingId(null);
    } catch (err) {
      setErrorMsg(err?.message || 'אירעה שגיאה בביטול ההזמנה.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white w-full max-w-md rounded-2xl border border-slate-200 shadow-xl overflow-hidden max-h-[90vh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* כותרת החלונית */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3 bg-slate-50/60">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {dayObj.label} (<bdi>{dayObj.shortDate}</bdi>) · {periodObj.label}
              {periodObj.hours && (
                <span dir="ltr" className="font-normal text-slate-500 text-sm mr-1.5">
                  ({periodObj.hours})
                </span>
              )}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {cartDisplayTitle} · מיקום: {cart.location} ·{' '}
              <span className="font-semibold text-slate-700">
                פנויים: {available} מתוך {cart.totalComputers}
              </span>
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="סגור חלונית"
            className="text-slate-400 hover:text-slate-700 px-2 py-0.5 rounded-lg text-lg leading-none"
          >
            ✕
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-5">
          {errorMsg && (
            <div className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
              {errorMsg}
            </div>
          )}

          {/* חלק עליון: רשימת הזמנות קיימות */}
          <div>
            <h3 className="text-xs font-semibold text-slate-500 mb-2">
              הזמנות קיימות בשיעור זה
            </h3>

            {slotBookings.length === 0 ? (
              <p className="text-sm text-slate-400 bg-slate-50 border border-slate-100 rounded-lg px-3 py-2.5">
                אין הזמנות קיימות לשיעור זה.
              </p>
            ) : (
              <ul className="space-y-2">
                {slotBookings.map((booking) => {
                  const isConfirming = confirmingBookingId === booking.id;
                  return (
                    <li
                      key={booking.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/60 px-3 py-2.5 text-sm"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-slate-800 leading-snug">
                          {booking.isRecurring && (
                            <span className="inline-block text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 rounded px-1.5 py-0.5 ml-1.5 align-middle">
                              קבוע
                            </span>
                          )}
                          <span className="font-semibold">
                            {booking.teacherName}
                          </span>
                          {' • '}
                          <span>{booking.classSubject}</span>
                          {' • '}
                          <span className="font-medium text-slate-600">
                            {booking.quantity} מחשבים
                          </span>
                        </div>

                        {!isConfirming && (
                          <button
                            type="button"
                            onClick={() => setConfirmingBookingId(booking.id)}
                            className="shrink-0 text-xs text-rose-600 hover:text-rose-700 hover:bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1 transition-colors"
                          >
                            ביטול הזמנה
                          </button>
                        )}
                      </div>

                      {isConfirming && (
                        <div className="mt-2.5 pt-2.5 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-medium text-rose-700">
                            {booking.isRecurring
                              ? isAdmin
                                ? `ביטול שיבוץ קבוע של ${booking.teacherName}:`
                                : `האם לבטל את השיבוץ הקבוע של ${booking.teacherName} לשבוע זה בלבד?`
                              : `האם לבטל את ההזמנה של ${booking.teacherName}?`}
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {booking.isRecurring && isAdmin ? (
                              <>
                                <button
                                  type="button"
                                  disabled={deletingId === booking.id}
                                  onClick={() => handleConfirmCancel(booking, 'week')}
                                  className="text-xs font-medium bg-amber-600 hover:bg-amber-700 text-white rounded-lg px-2.5 py-1 transition-colors disabled:opacity-50"
                                >
                                  {deletingId === booking.id ? 'מבטל...' : 'לשבוע זה בלבד'}
                                </button>
                                <button
                                  type="button"
                                  disabled={deletingId === booking.id}
                                  onClick={() => handleConfirmCancel(booking, 'permanent')}
                                  className="text-xs font-medium bg-rose-600 hover:bg-rose-700 text-white rounded-lg px-2.5 py-1 transition-colors disabled:opacity-50"
                                >
                                  {deletingId === booking.id ? 'מוחק...' : 'מחק קבוע'}
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                disabled={deletingId === booking.id}
                                onClick={() => handleConfirmCancel(booking, 'week')}
                                className="text-xs font-medium bg-rose-600 hover:bg-rose-700 text-white rounded-lg px-2.5 py-1 transition-colors disabled:opacity-50"
                              >
                                {deletingId === booking.id
                                  ? 'מבטל...'
                                  : booking.isRecurring
                                  ? 'כן, בטל לשבוע זה'
                                  : 'כן, בטל'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setConfirmingBookingId(null)}
                              className="text-xs text-slate-600 hover:bg-slate-200/70 bg-white border border-slate-200 rounded-lg px-2.5 py-1 transition-colors"
                            >
                              חזור
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* חלק תחתון: טופס הזמנה חדשה (מוצג רק אם נותרו מחשבים פנויים > 0) */}
          {available > 0 ? (
            <form
              onSubmit={handleSubmit}
              className="pt-4 border-t border-slate-200 space-y-3.5"
            >
              <h3 className="text-xs font-semibold text-slate-500">
                {slotBookings.length > 0
                  ? `הזמנת מחשבים נוספים (נותרו ${available} פנויים)`
                  : 'הזמנה חדשה'}
              </h3>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  שם המורה
                </label>
                <input
                  type="text"
                  required
                  value={teacherName}
                  onChange={(e) => setTeacherName(e.target.value)}
                  placeholder="לדוגמה: רונית כהן"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  כיתה + מקצוע
                </label>
                <input
                  type="text"
                  required
                  value={classSubject}
                  onChange={(e) => setClassSubject(e.target.value)}
                  placeholder="לדוגמה: ט'2 מדעים"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  כמות מחשבים
                </label>
                <div className="flex items-center gap-2">
                  <select
                    value={quantity}
                    onChange={(e) => setQuantity(Number(e.target.value))}
                    className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:border-slate-800"
                  >
                    {Array.from({ length: available }, (_, idx) => idx + 1).map(
                      (num) => (
                        <option key={num} value={num}>
                          {num} {num === 1 ? 'מחשב' : 'מחשבים'}
                        </option>
                      )
                    )}
                  </select>

                  <button
                    type="button"
                    onClick={() => setQuantity(available)}
                    className={`shrink-0 rounded-lg px-3 py-2 text-sm font-medium border transition-colors ${
                      quantity === available
                        ? 'bg-slate-800 text-white border-slate-800'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200'
                    }`}
                  >
                    הכל ({available})
                  </button>
                </div>
              </div>

              {isAdmin && (
                <label className="flex items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50/70 px-3 py-2 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isRecurring}
                    onChange={(e) => setIsRecurring(e.target.checked)}
                    className="h-4 w-4 rounded border-indigo-300 text-indigo-600 focus:ring-indigo-500"
                  />
                  <span className="text-xs font-medium text-indigo-900">
                    שיבוץ קבוע (חוזר אוטומטית בכל שבוע)
                  </span>
                </label>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-medium text-sm py-2.5 transition-colors disabled:opacity-50"
              >
                {submitting ? 'שומר הזמנה...' : 'שמור הזמנה'}
              </button>
            </form>
          ) : (
            <div className="pt-4 border-t border-slate-200">
              <p className="text-xs text-slate-500 bg-slate-100 rounded-lg px-3 py-2.5 text-center">
                לא נותרו מחשבים פנויים בעגלה זו בשיעור המבוקש.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
