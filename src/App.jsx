import React, { useState, useEffect, useMemo } from 'react';
import { DEFAULT_CARTS, DEFAULT_ADMIN_PIN } from './firebaseConfig';
import { PERIODS } from './constants/schedule';
import {
  getActiveWeekId,
  shiftWeekId,
  getWeekDaysWithDates,
  formatWeekHeaderRange,
  getDefaultMobileDayIndex,
} from './utils/weekUtils';
import {
  getStorageMode,
  checkFirebaseHealth,
  getEffectiveWeekBookings,
  subscribeToSettings,
  saveSettings,
  subscribeToWeekBookings,
  createBooking,
  createRecurringBooking,
  removeBooking,
  removeRecurringBooking,
} from './services/storageService';
import Header from './components/Header';
import CartTabs, { formatCartTabTitle } from './components/CartTabs';
import ScheduleBoard from './components/ScheduleBoard';
import BookingModal from './components/BookingModal';
import AdminPinModal from './components/AdminPinModal';
import AdminToolbar from './components/AdminToolbar';
import ConfirmDeleteModal from './components/ConfirmDeleteModal';

export default function App() {
  const [activeWeekId, setActiveWeekId] = useState(() => getActiveWeekId());
  const [displayedWeekId, setDisplayedWeekId] = useState(() => getActiveWeekId());

  const [carts, setCarts] = useState(DEFAULT_CARTS);
  const [adminPin, setAdminPin] = useState(DEFAULT_ADMIN_PIN);
  const [recurringBookings, setRecurringBookings] = useState([]);
  const [selectedCartId, setSelectedCartId] = useState(DEFAULT_CARTS[0].id);

  const [rawWeekBookings, setRawWeekBookings] = useState([]);
  const [mobileDayIndex, setMobileDayIndex] = useState(() =>
    getDefaultMobileDayIndex(getActiveWeekId(), getActiveWeekId())
  );

  const [activeSlot, setActiveSlot] = useState(null); // { dayIndex, periodId }
  const [isAdmin, setIsAdmin] = useState(false);
  const [isPinModalOpen, setIsPinModalOpen] = useState(false);
  const [adminBookingToDelete, setAdminBookingToDelete] = useState(null);
  const [syncError, setSyncError] = useState('');

  const storageMode = getStorageMode();

  // בדיקה אוטומטית כל 30 שניות האם הגיע חמישי 16:00 למעבר שבוע אוטומטי
  useEffect(() => {
    const interval = setInterval(() => {
      const latestActive = getActiveWeekId();
      setActiveWeekId((prevActive) => {
        if (prevActive !== latestActive) {
          setDisplayedWeekId((prevDisplayed) =>
            prevDisplayed === prevActive ? latestActive : prevDisplayed
          );
          setMobileDayIndex(getDefaultMobileDayIndex(latestActive, latestActive));
          return latestActive;
        }
        return prevActive;
      });
    }, 30000);

    return () => clearInterval(interval);
  }, []);

  // בדיקת חיבור והרשאות מול Firebase בעליית האפליקציה
  useEffect(() => {
    let active = true;
    checkFirebaseHealth().then((result) => {
      if (!active) return;
      if (!result.ok && result.message) {
        setSyncError(result.message);
      } else {
        setSyncError('');
      }
    });
    return () => {
      active = false;
    };
  }, []);

  // סנכרון הגדרות העגלות, קוד ה-PIN והשיבוצים הקבועים בזמן אמת
  useEffect(() => {
    const unsubscribe = subscribeToSettings((settings) => {
      setCarts(settings.carts);
      setAdminPin(settings.adminPin);
      setRecurringBookings(settings.recurringBookings || []);
    });
    return () => unsubscribe();
  }, []);

  // סנכרון ההזמנות של השבוע המוצג כרגע בזמן אמת
  useEffect(() => {
    const unsubscribe = subscribeToWeekBookings(
      displayedWeekId,
      (weekBookings) => {
        setRawWeekBookings(weekBookings);
      },
      (err) => {
        if (err?.code === 'permission-denied') {
          setSyncError(
            'חסרות הרשאות ב-Firebase Firestore: יש להיכנס ל-Firestore Database -> Rules וללחוץ Publish על חוקי הגישה.'
          );
        }
      }
    );
    return () => unsubscribe();
  }, [displayedWeekId]);

  const bookings = useMemo(
    () =>
      getEffectiveWeekBookings(
        displayedWeekId,
        rawWeekBookings,
        recurringBookings
      ),
    [displayedWeekId, rawWeekBookings, recurringBookings]
  );

  const weekDays = useMemo(
    () => getWeekDaysWithDates(displayedWeekId),
    [displayedWeekId]
  );

  const weekRangeText = useMemo(
    () => formatWeekHeaderRange(displayedWeekId),
    [displayedWeekId]
  );

  const selectedCartIndex = useMemo(() => {
    const idx = carts.findIndex((c) => c.id === selectedCartId);
    return idx >= 0 ? idx : 0;
  }, [carts, selectedCartId]);

  const selectedCart = carts[selectedCartIndex] || carts[0];
  const selectedCartTitle = formatCartTabTitle(selectedCart, selectedCartIndex);

  const handleAdminButtonClick = () => {
    if (isAdmin) {
      setIsAdmin(false);
      setDisplayedWeekId(activeWeekId);
      setMobileDayIndex(getDefaultMobileDayIndex(activeWeekId, activeWeekId));
    } else {
      setIsPinModalOpen(true);
    }
  };

  const activeModalDayObj = activeSlot
    ? weekDays.find((d) => d.index === activeSlot.dayIndex)
    : null;

  const activeModalPeriodObj = activeSlot
    ? PERIODS.find((p) => p.id === activeSlot.periodId)
    : null;

  const activeSlotBookings = useMemo(() => {
    if (!activeSlot || !selectedCart) return [];
    return bookings.filter(
      (b) =>
        b.cartId === selectedCart.id &&
        Number(b.dayIndex) === Number(activeSlot.dayIndex) &&
        b.periodId === activeSlot.periodId
    );
  }, [bookings, activeSlot, selectedCart]);

  const handleCreateBooking = async ({
    teacherName,
    classSubject,
    quantity,
    isRecurring,
  }) => {
    if (!activeSlot || !selectedCart) return;
    if (isRecurring && isAdmin) {
      await createRecurringBooking({
        weekId: displayedWeekId,
        cartId: selectedCart.id,
        dayIndex: activeSlot.dayIndex,
        periodId: activeSlot.periodId,
        teacherName,
        classSubject,
        quantity,
        maxComputers: selectedCart.totalComputers,
        onSyncError: (msg) => setSyncError(msg),
      });
      return;
    }

    await createBooking({
      weekId: displayedWeekId,
      cartId: selectedCart.id,
      dayIndex: activeSlot.dayIndex,
      periodId: activeSlot.periodId,
      teacherName,
      classSubject,
      quantity,
      maxComputers: selectedCart.totalComputers,
      onSyncError: (msg) => setSyncError(msg),
    });
  };

  const handleRemoveBooking = async (bookingOrId, mode = 'week') => {
    const booking =
      typeof bookingOrId === 'object' && bookingOrId !== null
        ? bookingOrId
        : { id: bookingOrId };

    if (mode === 'permanent' && booking.recurringId && isAdmin) {
      await removeRecurringBooking({
        recurringId: booking.recurringId,
        onSyncError: (msg) => setSyncError(msg),
      });
      return;
    }

    await removeBooking({
      weekId: displayedWeekId,
      bookingId: booking.id,
      booking,
      onSyncError: (msg) => setSyncError(msg),
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-800">
      <Header
        weekRangeText={weekRangeText}
        isViewingActiveWeek={displayedWeekId === activeWeekId}
        isAdmin={isAdmin}
        onAdminButtonClick={handleAdminButtonClick}
      />

      <main className="flex-1 w-full max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-4">
        {syncError && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs sm:text-sm text-rose-800">
            {syncError}
          </div>
        )}

        {isAdmin && (
          <AdminToolbar
            carts={carts}
            adminPin={adminPin}
            displayedWeekId={displayedWeekId}
            activeWeekId={activeWeekId}
            weekRangeText={weekRangeText}
            storageMode={storageMode}
            onPrevWeek={() => {
              const prev = shiftWeekId(displayedWeekId, -1);
              setDisplayedWeekId(prev);
              setMobileDayIndex(getDefaultMobileDayIndex(prev, activeWeekId));
            }}
            onNextWeek={() => {
              const next = shiftWeekId(displayedWeekId, 1);
              setDisplayedWeekId(next);
              setMobileDayIndex(getDefaultMobileDayIndex(next, activeWeekId));
            }}
            onResetActiveWeek={() => {
              setDisplayedWeekId(activeWeekId);
              setMobileDayIndex(getDefaultMobileDayIndex(activeWeekId, activeWeekId));
            }}
            onSaveSettings={saveSettings}
          />
        )}

        <CartTabs
          carts={carts}
          selectedCartId={selectedCart.id}
          onSelectCart={setSelectedCartId}
        />

        <ScheduleBoard
          weekDays={weekDays}
          selectedCart={selectedCart}
          bookings={bookings}
          mobileDayIndex={mobileDayIndex}
          onSelectMobileDay={setMobileDayIndex}
          onCellClick={(dayIndex, periodId) =>
            setActiveSlot({ dayIndex, periodId })
          }
          isAdmin={isAdmin}
          onDeleteFromBoard={(booking) => setAdminBookingToDelete(booking)}
        />
      </main>

      {activeSlot && (
        <BookingModal
          key={`${selectedCart.id}-${activeSlot.dayIndex}-${activeSlot.periodId}`}
          isOpen={true}
          onClose={() => setActiveSlot(null)}
          cart={selectedCart}
          cartDisplayTitle={selectedCartTitle}
          dayObj={activeModalDayObj}
          periodObj={activeModalPeriodObj}
          slotBookings={activeSlotBookings}
          isAdmin={isAdmin}
          onCreateBooking={handleCreateBooking}
          onCancelBooking={handleRemoveBooking}
        />
      )}

      <AdminPinModal
        isOpen={isPinModalOpen}
        onClose={() => setIsPinModalOpen(false)}
        expectedPin={adminPin}
        onSuccess={() => setIsAdmin(true)}
      />

      <ConfirmDeleteModal
        booking={adminBookingToDelete}
        onClose={() => setAdminBookingToDelete(null)}
        onConfirm={handleRemoveBooking}
      />
    </div>
  );
}
