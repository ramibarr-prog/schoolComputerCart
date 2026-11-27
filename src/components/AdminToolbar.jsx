import React, { useState, useEffect } from 'react';

export default function AdminToolbar({
  carts,
  adminPin,
  displayedWeekId,
  activeWeekId,
  weekRangeText,
  storageMode,
  onPrevWeek,
  onNextWeek,
  onResetActiveWeek,
  onSaveSettings,
}) {
  const [isEditingCarts, setIsEditingCarts] = useState(false);
  const [draftCarts, setDraftCarts] = useState(carts);
  const [draftPin, setDraftPin] = useState(adminPin);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');

  useEffect(() => {
    setDraftCarts(carts);
  }, [carts]);

  useEffect(() => {
    setDraftPin(adminPin);
  }, [adminPin]);

  const handleDraftChange = (index, field, value) => {
    setDraftCarts((prev) =>
      prev.map((item, idx) => {
        if (idx !== index) return item;
        if (field === 'totalComputers') {
          if (value === '') return { ...item, totalComputers: '' };
          const num = Math.max(0, Math.min(99, Number(value)));
          return {
            ...item,
            totalComputers: Number.isFinite(num) ? Math.floor(num) : 0,
          };
        }
        return { ...item, [field]: value };
      })
    );
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setStatusMessage('');
    try {
      const sanitizedCarts = draftCarts.map((c) => ({
        ...c,
        totalComputers:
          c.totalComputers === '' ? 0 : Math.max(0, Number(c.totalComputers) || 0),
      }));
      await onSaveSettings({
        carts: sanitizedCarts,
        adminPin: draftPin.trim() || adminPin,
      });
      setStatusMessage('ההגדרות נשמרו בהצלחה');
      setTimeout(() => setStatusMessage(''), 2500);
      setIsEditingCarts(false);
    } catch (err) {
      setStatusMessage(err?.message || 'שגיאה בשמירת ההגדרות');
    } finally {
      setSaving(false);
    }
  };

  const isViewingActive = displayedWeekId === activeWeekId;
  const weekRelationLabel = isViewingActive
    ? 'השבוע הפעיל'
    : displayedWeekId < activeWeekId
    ? 'ארכיון (שבוע עבר)'
    : 'שבוע עתידי';

  return (
    <div className="bg-white border border-slate-300 rounded-xl p-3 sm:p-4 shadow-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {/* דפדוף בין שבועות */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-800 bg-slate-100 px-2.5 py-1 rounded-md">
            מצב רכז תקשוב
          </span>

          <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg p-1">
            <button
              type="button"
              onClick={onPrevWeek}
              className="text-xs font-medium text-slate-700 hover:bg-white hover:shadow-sm px-2.5 py-1 rounded transition-all"
            >
              שבוע קודם
            </button>

            <span className="text-xs text-slate-600 px-2 border-x border-slate-200">
              {weekRangeText}{' '}
              <span className="text-slate-400">({weekRelationLabel})</span>
            </span>

            <button
              type="button"
              onClick={onNextWeek}
              className="text-xs font-medium text-slate-700 hover:bg-white hover:shadow-sm px-2.5 py-1 rounded transition-all"
            >
              שבוע הבא
            </button>
          </div>

          {!isViewingActive && (
            <button
              type="button"
              onClick={onResetActiveWeek}
              className="text-xs font-medium text-slate-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 px-2.5 py-1.5 rounded-lg transition-colors"
            >
              חזרה לשבוע הפעיל
            </button>
          )}
        </div>

        {/* כפתור עריכת עגלות וחיווי חיבור */}
        <div className="flex items-center gap-2.5">
          <span className="text-[11px] text-slate-400 hidden sm:inline">
            {storageMode === 'firebase'
              ? 'מסונכרן מול Firebase'
              : 'שמירה מקומית (LocalStorage)'}
          </span>

          {statusMessage && (
            <span className="text-xs font-medium text-emerald-700">
              {statusMessage}
            </span>
          )}

          <button
            type="button"
            onClick={() => setIsEditingCarts((prev) => !prev)}
            className={`text-xs font-medium px-3 py-1.5 rounded-lg border transition-colors ${
              isEditingCarts
                ? 'bg-slate-800 text-white border-slate-800'
                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
            }`}
          >
            {isEditingCarts ? 'סגירת עריכת עגלות' : 'עריכת עגלות ומלאי'}
          </button>
        </div>
      </div>

      {isEditingCarts && (
        <form
          onSubmit={handleSave}
          className="pt-3 border-t border-slate-200 space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {draftCarts.map((cart, idx) => (
              <div
                key={cart.id}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5"
              >
                <div className="text-xs font-bold text-slate-700">
                  עגלה {idx + 1}
                </div>

                <div>
                  <label className="block text-[11px] text-slate-500 mb-0.5">
                    שם עגלה
                  </label>
                  <input
                    type="text"
                    required
                    value={cart.name}
                    onChange={(e) =>
                      handleDraftChange(idx, 'name', e.target.value)
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm focus:outline-none focus:border-slate-800"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-slate-500 mb-0.5">
                    מיקום
                  </label>
                  <input
                    type="text"
                    required
                    value={cart.location}
                    onChange={(e) =>
                      handleDraftChange(idx, 'location', e.target.value)
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm focus:outline-none focus:border-slate-800"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-slate-500 mb-0.5">
                    כמות מחשבים תקינים
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="99"
                    required
                    value={cart.totalComputers}
                    onChange={(e) =>
                      handleDraftChange(idx, 'totalComputers', e.target.value)
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm focus:outline-none focus:border-slate-800"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-end justify-between gap-3 pt-1">
            <div className="w-44">
              <label className="block text-[11px] text-slate-500 mb-0.5">
                קוד PIN לניהול
              </label>
              <input
                type="text"
                required
                value={draftPin}
                onChange={(e) => setDraftPin(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm focus:outline-none focus:border-slate-800"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setDraftCarts(carts);
                  setDraftPin(adminPin);
                  setIsEditingCarts(false);
                }}
                className="text-xs text-slate-600 hover:bg-slate-100 border border-slate-200 rounded-lg px-3 py-2"
              >
                ביטול
              </button>
              <button
                type="submit"
                disabled={saving}
                className="text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-lg px-4 py-2 transition-colors disabled:opacity-50"
              >
                {saving ? 'שומר...' : 'שמור הגדרות'}
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
