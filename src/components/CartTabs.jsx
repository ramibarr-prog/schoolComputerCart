import React from 'react';

export function formatCartTabTitle(cart, index) {
  const num = index + 1;
  if (cart.name.startsWith('עגלה')) {
    return cart.name;
  }
  return `עגלה ${num}: ${cart.name}`;
}

export default function CartTabs({ carts, selectedCartId, onSelectCart }) {
  return (
    <nav aria-label="בחירת עגלת מחשבים" className="grid grid-cols-3 gap-2 sm:gap-3">
      {carts.map((cart, index) => {
        const isSelected = cart.id === selectedCartId;
        const title = formatCartTabTitle(cart, index);

        return (
          <button
            key={cart.id}
            type="button"
            onClick={() => onSelectCart(cart.id)}
            className={`text-right rounded-xl px-2.5 sm:px-4 py-2.5 sm:py-3 border transition-all ${
              isSelected
                ? 'bg-white border-slate-800 ring-1 ring-slate-800 shadow-sm'
                : 'bg-white/70 border-slate-200 hover:bg-white hover:border-slate-300 text-slate-600'
            }`}
          >
            <div
              className={`text-xs sm:text-base font-semibold leading-snug truncate ${
                isSelected ? 'text-slate-900' : 'text-slate-700'
              }`}
              title={title}
            >
              {title}
            </div>
            <div className="mt-1 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-0.5 sm:gap-2 text-[11px] sm:text-xs text-slate-500">
              <span className="truncate" title={`מיקום: ${cart.location}`}>
                מיקום: {cart.location}
              </span>
              <span
                className={`shrink-0 font-medium ${
                  cart.totalComputers > 0 ? 'text-slate-600' : 'text-rose-600'
                }`}
              >
                {cart.totalComputers} מחשבים<span className="hidden sm:inline"> תקינים</span>
              </span>
            </div>
          </button>
        );
      })}
    </nav>
  );
}
