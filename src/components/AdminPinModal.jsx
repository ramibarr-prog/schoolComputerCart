import React, { useState, useEffect } from 'react';

export default function AdminPinModal({
  isOpen,
  onClose,
  expectedPin,
  onSuccess,
}) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setPin('');
      setError('');
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    if (pin.trim() === expectedPin) {
      onSuccess();
      onClose();
    } else {
      setError('קוד ה-PIN שהוזן שגוי.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      onClick={onClose}
    >
      <div
        className="bg-white w-full max-w-xs rounded-2xl border border-slate-200 shadow-xl p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base font-bold text-slate-900">
            כניסת רכז תקשוב
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="סגור"
            className="text-slate-400 hover:text-slate-700 px-1.5"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              קוד PIN
            </label>
            <input
              type="password"
              inputMode="numeric"
              autoFocus
              value={pin}
              onChange={(e) => {
                setPin(e.target.value);
                setError('');
              }}
              placeholder="הזן קוד גישה"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-center tracking-widest focus:outline-none focus:border-slate-800"
            />
          </div>

          {error && <p className="text-xs text-rose-600">{error}</p>}

          <button
            type="submit"
            className="w-full rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-medium text-sm py-2 transition-colors"
          >
            כניסה לניהול
          </button>
        </form>
      </div>
    </div>
  );
}
