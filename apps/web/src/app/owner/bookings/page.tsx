'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  DEMO_BOOKINGS,
  formatPaiseToInr,
  getBookingStatusTranslationKey,
  isContactUnlocked,
  t,
  type BookingStatus,
  type BookingWithEquipment,
  type PreferredLanguage,
  type PrivateContact,
} from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { LANGUAGE_COOKIE_NAME, normalizeLanguage } from '@/lib/language';
import { createClient } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/supabase/env';

function readCookieLang(): PreferredLanguage {
  if (typeof document === 'undefined') return 'gu';
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${LANGUAGE_COOKIE_NAME}=`));
  return normalizeLanguage(match?.split('=')[1]);
}

export default function OwnerBookingsPage() {
  const configured = isSupabaseConfigured();
  const [lang, setLang] = useState<PreferredLanguage>('gu');
  const [bookings, setBookings] = useState<BookingWithEquipment[]>([]);
  const [farmerContacts, setFarmerContacts] = useState<Record<string, PrivateContact>>({});
  const [loading, setLoading] = useState(true);
  const [usingDemoData, setUsingDemoData] = useState(!configured);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadInbox = useCallback(async () => {
    const supabase = createClient();
    if (!supabase) {
      setBookings([...DEMO_BOOKINGS]);
      setUsingDemoData(true);
      setLoading(false);
      return;
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setBookings([...DEMO_BOOKINGS]);
      setUsingDemoData(true);
      setLoading(false);
      return;
    }

    const { data, error: fetchError } = await supabase
      .from('bookings')
      .select('*, equipment(id, title, category, village, brand_model)')
      .eq('owner_id', user.id)
      .order('created_at', { ascending: false });

    if (fetchError) {
      setError(fetchError.message);
      setLoading(false);
      return;
    }

    const list = (data as BookingWithEquipment[]) ?? [];
    setBookings(list);
    setUsingDemoData(false);

    const unlockedFarmerIds = Array.from(
      new Set(list.filter((b) => isContactUnlocked(b.status)).map((b) => b.farmer_id))
    );

    if (unlockedFarmerIds.length > 0) {
      const { data: contacts } = await supabase
        .from('private_contacts')
        .select('*')
        .in('user_id', unlockedFarmerIds);

      const map: Record<string, PrivateContact> = {};
      for (const c of (contacts as PrivateContact[] | null) ?? []) {
        map[c.user_id] = c;
      }
      setFarmerContacts(map);
    } else {
      setFarmerContacts({});
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    setLang(readCookieLang());
    loadInbox();
  }, [loadInbox]);

  const handleAccept = async (bookingId: string) => {
    const supabase = createClient();
    if (!supabase) return;
    setBusyId(bookingId);
    setError(null);

    const { error: rpcError } = await supabase.rpc('accept_booking', {
      p_booking_id: bookingId,
    });

    setBusyId(null);

    if (rpcError) {
      if (rpcError.message.includes('SLOT_ALREADY_BOOKED') || rpcError.code === '23P01') {
        setError(t(lang, 'slotConflictError'));
      } else {
        setError(rpcError.message);
      }
      return;
    }
    await loadInbox();
  };

  const handleTransition = async (bookingId: string, nextStatus: BookingStatus) => {
    const supabase = createClient();
    if (!supabase) return;
    setBusyId(bookingId);
    setError(null);

    const { error: rpcError } = await supabase.rpc('transition_booking_status', {
      p_booking_id: bookingId,
      p_next_status: nextStatus,
      p_reason: null,
    });

    setBusyId(null);

    if (rpcError) {
      setError(rpcError.message);
      return;
    }
    await loadInbox();
  };

  return (
    <main
      className="min-h-screen px-4 py-8 sm:px-6"
      style={{ backgroundColor: colors.ivory50, color: colors.ink900 }}
    >
      <div className="mx-auto max-w-4xl space-y-6">
        <header
          className="rounded-xl border p-6"
          style={{
            backgroundColor: colors.forest900,
            borderColor: colors.forest700,
            color: colors.ivory50,
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h1 className="text-2xl font-semibold sm:text-3xl">{t(lang, 'ownerBookingsTitle')}</h1>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/owner/equipment"
                className="min-h-[44px] inline-flex items-center rounded-lg border px-4 py-2 text-base font-medium"
                style={{ borderColor: colors.sage600, color: colors.ivory50 }}
              >
                {t(lang, 'ownerEquipmentTitle')}
              </Link>
              <Link
                href="/"
                className="min-h-[44px] inline-flex items-center rounded-lg border px-4 py-2 text-base font-medium"
                style={{ borderColor: colors.sage600, color: colors.ivory50 }}
              >
                {t(lang, 'backHome')}
              </Link>
            </div>
          </div>
          <div className="mt-4">
            <LanguageSwitcher currentLang={lang} onChange={setLang} />
          </div>
        </header>

        {usingDemoData && (
          <div
            className="rounded-xl border p-4 text-base font-medium"
            style={{
              backgroundColor: colors.statusWarningBg,
              borderColor: colors.gold500,
              color: colors.statusWarning,
            }}
          >
            {t(lang, 'demoDataBanner')}
          </div>
        )}

        {error && (
          <p
            role="alert"
            className="rounded-xl p-4 text-base font-medium"
            style={{ backgroundColor: colors.statusDangerBg, color: colors.statusDanger }}
          >
            {error}
          </p>
        )}

        {loading ? (
          <div
            className="h-48 animate-pulse rounded-xl border"
            style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
          />
        ) : (
          <section className="space-y-4">
            {bookings.map((booking) => {
              const farmerContact = isContactUnlocked(booking.status)
                ? farmerContacts[booking.farmer_id]
                : undefined;

              return (
                <article
                  key={booking.id}
                  className="rounded-xl border p-5 space-y-3"
                  style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold" style={{ color: colors.sage600 }}>
                      {booking.booking_code}
                    </span>
                    <span
                      className="rounded-full px-3 py-1 text-xs font-bold uppercase"
                      style={{ backgroundColor: colors.ivory50, color: colors.ink900 }}
                    >
                      {t(lang, getBookingStatusTranslationKey(booking.status))}
                    </span>
                  </div>

                  <h2 className="text-xl font-semibold">
                    {booking.equipment?.title ?? booking.work_type}
                  </h2>
                  <p className="text-base" style={{ color: colors.sage600 }}>
                    {booking.work_type} · {booking.plot_village} ·{' '}
                    {formatPaiseToInr(booking.all_in_price_paise)}
                  </p>

                  {isContactUnlocked(booking.status) ? (
                    <div
                      className="rounded-lg border p-3 text-base"
                      style={{
                        backgroundColor: colors.statusSuccessBg,
                        borderColor: colors.statusSuccess,
                        color: colors.statusSuccess,
                      }}
                    >
                      <p className="font-semibold">{t(lang, 'contactUnlockedTitle')}</p>
                      <p>{farmerContact?.phone_e164 ?? (usingDemoData ? '+91 98000 00101 (Demo Farmer)' : t(lang, 'contactUnavailable'))}</p>
                    </div>
                  ) : (
                    <p className="text-sm" style={{ color: colors.sage600 }}>
                      {t(lang, 'contactLockedNotice')}
                    </p>
                  )}

                  {!usingDemoData && (
                    <div className="flex flex-wrap gap-3 pt-1">
                      {booking.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            disabled={busyId === booking.id}
                            onClick={() => handleAccept(booking.id)}
                            className="min-h-[44px] rounded-lg px-4 py-2 text-base font-semibold"
                            style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
                          >
                            {t(lang, 'acceptBookingBtn')}
                          </button>
                          <button
                            type="button"
                            disabled={busyId === booking.id}
                            onClick={() => handleTransition(booking.id, 'rejected')}
                            className="min-h-[44px] rounded-lg border px-4 py-2 text-base font-medium"
                            style={{
                              backgroundColor: colors.ivory50,
                              borderColor: colors.statusDanger,
                              color: colors.statusDanger,
                            }}
                          >
                            {t(lang, 'rejectBookingBtn')}
                          </button>
                        </>
                      )}
                      {booking.status === 'accepted' && (
                        <button
                          type="button"
                          disabled={busyId === booking.id}
                          onClick={() => handleTransition(booking.id, 'in_progress')}
                          className="min-h-[44px] rounded-lg px-4 py-2 text-base font-semibold"
                          style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
                        >
                          {t(lang, 'startWorkBtn')}
                        </button>
                      )}
                      {booking.status === 'in_progress' && (
                        <button
                          type="button"
                          disabled={busyId === booking.id}
                          onClick={() => handleTransition(booking.id, 'completed')}
                          className="min-h-[44px] rounded-lg px-4 py-2 text-base font-semibold"
                          style={{ backgroundColor: colors.forest900, color: colors.ivory50 }}
                        >
                          {t(lang, 'markCompletedBtn')}
                        </button>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </section>
        )}
      </div>
    </main>
  );
}

