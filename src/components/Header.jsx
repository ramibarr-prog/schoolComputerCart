import React from 'react';
import { SCHOOL_SYSTEM_TITLE } from '../firebaseConfig';

export default function Header({
  weekRangeText,
  isViewingActiveWeek,
  isAdmin,
  onAdminButtonClick,
}) {
  return (
    <header className="bg-white border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 py-3.5 flex items-start sm:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
              {SCHOOL_SYSTEM_TITLE}
            </h1>
            <span className="text-sm sm:text-base font-medium text-slate-600">
              {weekRangeText}
            </span>
            {!isViewingActiveWeek && (
              <span className="text-xs font-medium px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200">
                תצוגת שבוע לא-פעיל
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            הלוח עובר אוטומטית לשבוע הבא בכל חמישי ב-16:00
          </p>
        </div>

        <button
          type="button"
          onClick={onAdminButtonClick}
          className={`shrink-0 text-xs sm:text-sm rounded-lg px-3 py-1.5 border transition-colors ${
            isAdmin
              ? 'bg-slate-800 text-white border-slate-800 hover:bg-slate-700'
              : 'bg-white text-slate-500 border-slate-200 hover:text-slate-800 hover:border-slate-300'
          }`}
        >
          {isAdmin ? 'יציאה מניהול' : 'ניהול (רכז תקשוב)'}
        </button>
      </div>
    </header>
  );
}
