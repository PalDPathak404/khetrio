'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  DEMO_BOOKINGS,
  formatPaiseToInr,
  getBookingStatusTranslationKey,
  getNearbyAlternatives,
  isContactUnlocked,
  t,
  type BookingStatus,
  type BookingWithEquipment,
  type OfflineBookingDraft,
  type PreferredLanguage,
  type PrivateContact,
} from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
import { LanguageSwitcher } from '@/components/LanguageSwitcher';
import { LANGUAGE_COOKIE_NAME, normalizeLanguage } from '@/lib/language';
import { readOfflineDrafts, removeOfflineDraft } from '@/lib/offline-drafts';
import { createClient } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/supabase/env';

function readCookieLang(): PreferredLanguage {
  if (typeof document === 'undefined') return 'gu';
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${LANGUAGE_COOKIE_NAME}=`));
  return normalizeLanguage(match?.split('=')[1]);
}

export default function FarmerBookingsPage() {
  const configured = isSupabaseConfigured();
  const [lang, setLang] = useState<PreferredLanguage>('gu');
  const [drafts, setDrafts] = useState<OfflineBookingDraft[]>([]);
  const [bookings, setBookings] = useState<BookingWithEquipment[]>([]);
  const [unlockedContacts, setUnlockedContacts] = useState<Record<string, PrivateContact>>({});
  const [loading, setLoading] = useState(true);
  const [usingDemoData, setUsingDemoData] = useState(!configured);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadBookings = useCallback(async () => {
    setDrafts(readOfflineDrafts());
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
      .eq('farmer_id', user.id)
      .order('created_at', { ascending: false });

    if (fetchError) {
      setError(fetchError.message);
      setLoading(false);
      return;
    }

    const list = (data as BookingWithEquipment[]) ?? [];
    setBookings(list);
    setUsingDemoData(false);

    const unlockedOwnerIds = Array.from(
      new Set(list.filter((b) => isContactUnlocked(b.status)).map((b) => b.owner_id))
    );

    if (unlockedOwnerIds.length > 0) {
      const { data: contacts } = await supabase
        .from('private_contacts')
        .select('*')
        .in('user_id', unlockedOwnerIds);

      const map: Record<string, PrivateContact> = {};
      for (const c of (contacts as PrivateContact[] | null) ?? []) {
        map[c.user_id] = c;
      }
      setUnlockedContacts(map);
    } else {
      setUnlockedContacts({});
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    setLang(readCookieLang());
    loadBookings();
  }, [loadBookings]);

  const handleSyncDraft = async (draft: OfflineBookingDraft) => {
    const supabase = createClient();
    if (!supabase) {
      setError(t(lang, 'supabaseNotConfiguredBody'));
      return;
    }
    setBusyId(draft.idempotency_key);
    setError(null);

    const { error: rpcError } = await supabase.rpc('create_booking_request', {
      p_equipment_id: draft.equipment_id,
      p_idempotency_key: draft.idempotency_key,
      p_time_range: `[${draft.start_iso},${draft.end_iso})`,
      p_pricing_unit: draft.pricing_unit,
      p_quantity: draft.quantity,
      p_delivery_required: draft.delivery_required,
      p_work_type: draft.work_type,
      p_plot_village: draft.plot_village,
      p_plot_lat: null,
      p_plot_lng: null,
      p_farmer_notes: draft.farmer_notes || null,
      p_farmer_id: null,
    });

    setBusyId(null);

    if (rpcError) {
      setError(rpcError.message);
      return;
    }

    setDrafts(removeOfflineDraft(draft.idempotency_key));
    await loadBookings();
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
    await loadBookings();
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
            <h1 className="text-2xl font-semibold sm:text-3xl">{t(lang, 'myBookingsTitle')}</h1>
            <div className="flex flex-wrap gap-2">
              <Link
                href="/explore"
                className="min-h-[44px] inline-flex items-center rounded-lg border px-4 py-2 text-base font-medium"
                style={{ borderColor: colors.sage600, color: colors.ivory50 }}
              >
                {t(lang, 'exploreTitle')}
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

        {drafts.length > 0 && (
          <section className="space-y-3">
            {drafts.map((draft) => (
              <article
                key={draft.idempotency_key}
                className="rounded-xl border p-5 space-y-3"
                style={{
                  backgroundColor: colors.statusWarningBg,
                  borderColor: colors.gold500,
                  color: colors.statusWarning,
                }}
              >
                <p className="text-sm font-bold">{t(lang, 'offlineDraftBanner')}</p>
                <p className="text-lg font-semibold" style={{ color: colors.ink900 }}>
                  {draft.equipment_title} · {formatPaiseToInr(draft.estimated_all_in_paise)}
                </p>
                <p className="text-base" style={{ color: colors.ink900 }}>
                  {draft.work_type} · {draft.plot_village}
                </p>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    disabled={busyId === draft.idempotency_key}
                    onClick={() => handleSyncDraft(draft)}
                    className="min-h-[44px] rounded-lg px-4 py-2 text-base font-semibold"
                    style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
                  >
                    {t(lang, 'syncDraftNow')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDrafts(removeOfflineDraft(draft.idempotency_key))}
                    className="min-h-[44px] rounded-lg border px-4 py-2 text-base font-medium"
                    style={{
                      backgroundColor: colors.ivory50,
                      borderColor: colors.sage600,
                      color: colors.ink900,
                    }}
                  >
                    {t(lang, 'discardDraft')}
                  </button>
                </div>
              </article>
            ))}
          </section>
        )}

        {loading ? (
          <div
            className="h-48 animate-pulse rounded-xl border"
            style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
          />
        ) : (
          <section className="space-y-4">
            {bookings.map((booking) => {
              const contact = isContactUnlocked(booking.status)
                ? unlockedContacts[booking.owner_id]
                : undefined;
              const showAlternatives =
                booking.status === 'rejected' || booking.status === 'expired';
              const alternatives = showAlternatives
                ? getNearbyAlternatives(
                    booking.equipment?.category ?? 'rotavator',
                    booking.equipment_id
                  )
                : [];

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
                      style={{
                        backgroundColor: isContactUnlocked(booking.status)
                          ? colors.statusSuccessBg
                          : colors.ivory50,
                        color: isContactUnlocked(booking.status)
                          ? colors.statusSuccess
                          : colors.ink900,
                      }}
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
                      <p>
                        {contact?.phone_e164 ?? '+91 98000 00201 (Demo Owner)'}
                        {contact?.whatsapp_e164 ? ` · WhatsApp: ${contact.whatsapp_e164}` : ''}
                      </p>
                    </div>
                  ) : (
                    <p className="text-sm" style={{ color: colors.sage600 }}>
                      {t(lang, 'contactLockedNotice')}
                    </p>
                  )}

                  {!usingDemoData && (
                    <div className="flex flex-wrap gap-3 pt-1">
                      {(booking.status === 'pending' || booking.status === 'accepted') && (
                        <button
                          type="button"
                          disabled={busyId === booking.id}
                          onClick={() => handleTransition(booking.id, 'cancelled_by_farmer')}
                          className="min-h-[44px] rounded-lg border px-4 py-2 text-base font-medium"
                          style={{
                            backgroundColor: colors.ivory50,
                            borderColor: colors.statusDanger,
                            color: colors.statusDanger,
                          }}
                        >
                          {t(lang, 'cancelBookingBtn')}
                        </button>
                      )}
                      {booking.status === 'in_progress' && (
                        <>
                          <button
                            type="button"
                            disabled={busyId === booking.id}
                            onClick={() => handleTransition(booking.id, 'completed')}
                            className="min-h-[44px] rounded-lg px-4 py-2 text-base font-semibold"
                            style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
                          >
                            {t(lang, 'markCompletedBtn')}
                          </button>
                          <button
                            type="button"
                            disabled={busyId === booking.id}
                            onClick={() => handleTransition(booking.id, 'disputed')}
                            className="min-h-[44px] rounded-lg border px-4 py-2 text-base font-medium"
                            style={{
                              backgroundColor: colors.ivory50,
                              borderColor: colors.statusDanger,
                              color: colors.statusDanger,
                            }}
                          >
                            {t(lang, 'reportIssueBtn')}
                          </button>
                        </>
                      )}
                    </div>
                  )}

                  {alternatives.length > 0 && (
                    <div
                      className="rounded-lg border p-4 space-y-2"
                      style={{ backgroundColor: colors.ivory50, borderColor: colors.gold500 }}
                    >
                      <p className="text-base font-semibold">{t(lang, 'nearbyAlternativesTitle')}</p>
                      <div className="flex flex-wrap gap-2">
                        {alternatives.map((alt) => (
                          <Link
                            key={alt.id}
                            href={`/equipment/${alt.id}`}
                            className="min-h-[44px] inline-flex items-center rounded-lg border px-3 py-2 text-sm font-semibold"
                            style={{
                              backgroundColor: colors.gold100,
                              borderColor: colors.gold500,
                              color: colors.ink900,
                            }}
                          >
                            {alt.title} ({alt.distance_km.toFixed(1)} km)
                          </Link>
                        ))}
                      </div>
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

