import React, { useState, useEffect } from 'react';

export default function ConfirmDeleteModal({
  booking,
  onClose,
  onConfirm,
}) {
  const [deleting, setDeleting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (!booking) return;
    setErrorMsg('');
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [booking, onClose]);

  if (!booking) return null;

  const handleDelete = async (mode = 'week') => {
    setDeleting(true);
    setErrorMsg('');
    try {
      await onConfirm(booking, mode);
      onClose();
    } catch (err) {
      setErrorMsg(err?.message || 'שגיאה במחיקת ההזמנה. נסו שוב.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      onClick={onClose}
    >
      <div
        className="bg-white w-full max-w-sm rounded-2xl border border-slate-200 shadow-xl p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          <h3 className="text-base font-bold text-slate-900">
            {booking.isRecurring
              ? `ביטול שיבוץ קבוע של ${booking.teacherName}`
              : `האם לבטל את ההזמנה של ${booking.teacherName}?`}
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            {booking.classSubject} • {booking.quantity} מחשבים
          </p>
        </div>

        {errorMsg && (
          <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
            {errorMsg}
          </p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="text-xs font-medium text-slate-600 hover:bg-slate-100 border border-slate-200 rounded-lg px-3.5 py-2"
          >
            ביטול
          </button>
          {booking.isRecurring ? (
            <>
              <button
                type="button"
                disabled={deleting}
                onClick={() => handleDelete('week')}
                className="text-xs font-medium bg-amber-600 hover:bg-amber-700 text-white rounded-lg px-3.5 py-2 transition-colors disabled:opacity-50"
              >
                {deleting ? 'מבטל...' : 'לשבוע זה בלבד'}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => handleDelete('permanent')}
                className="text-xs font-medium bg-rose-600 hover:bg-rose-700 text-white rounded-lg px-3.5 py-2 transition-colors disabled:opacity-50"
              >
                {deleting ? 'מוחק...' : 'מחק קבוע (לכל השבועות)'}
              </button>
            </>
          ) : (
            <button
              type="button"
              disabled={deleting}
              onClick={() => handleDelete('week')}
              className="text-xs font-medium bg-rose-600 hover:bg-rose-700 text-white rounded-lg px-3.5 py-2 transition-colors disabled:opacity-50"
            >
              {deleting ? 'מוחק...' : 'מחק הזמנה'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
