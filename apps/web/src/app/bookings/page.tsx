'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  DEMO_BOOKINGS,
  formatPaiseToInr,
  getBookingStatusTranslationKey,
  getNearbyAlternatives,
  isContactUnlocked,
  reportCreateSchema,
  reviewCreateSchema,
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
import { readOfflineDrafts, removeOfflineDraft, saveOfflineDraft } from '@/lib/offline-drafts';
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
  const [userId, setUserId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<OfflineBookingDraft[]>([]);
  const [bookings, setBookings] = useState<BookingWithEquipment[]>([]);
  const [unlockedContacts, setUnlockedContacts] = useState<Record<string, PrivateContact>>({});
  const [loading, setLoading] = useState(true);
  const [usingDemoData, setUsingDemoData] = useState(!configured);
  const [isOnline, setIsOnline] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Review & Report states
  const [reviewRating, setReviewRating] = useState<Record<string, number>>({});
  const [reviewComment, setReviewComment] = useState<Record<string, string>>({});
  const [reportTargetId, setReportTargetId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('late_arrival');
  const [reportDetails, setReportDetails] = useState('');
  const autoSyncing = useRef(false);

  const loadBookings = useCallback(async () => {
    setDrafts(readOfflineDrafts());
    const supabase = createClient();

    if (!supabase) {
      setUserId(null);
      setBookings([...DEMO_BOOKINGS]);
      setUsingDemoData(true);
      setLoading(false);
      return;
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setUserId(null);
      setBookings([...DEMO_BOOKINGS]);
      setUsingDemoData(true);
      setLoading(false);
      return;
    }

    setUserId(user.id);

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
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) {
      setError(t(lang, 'draftNeedsSignIn'));
      return;
    }
    if (draft.farmer_id && draft.farmer_id !== user.id) {
      setError(t(lang, 'draftAccountMismatch'));
      return;
    }
    let draftToSync = draft;
    if (!draft.farmer_id) {
      if (!window.confirm(t(lang, 'draftClaimConfirm'))) return;
      draftToSync = { ...draft, farmer_id: user.id };
      try {
        saveOfflineDraft(draftToSync);
        setDrafts(readOfflineDrafts());
      } catch {
        setError(t(lang, 'offlineDraftStorageError'));
        return;
      }
    }
    setBusyId(draft.idempotency_key);
    setError(null);

    const { error: rpcError } = await supabase.rpc('create_booking_request', {
      p_equipment_id: draftToSync.equipment_id,
      p_idempotency_key: draftToSync.idempotency_key,
      p_time_range: `[${draftToSync.start_iso},${draftToSync.end_iso})`,
      p_pricing_unit: draftToSync.pricing_unit,
      p_quantity: draftToSync.quantity,
      p_delivery_required: draftToSync.delivery_required,
      p_work_type: draftToSync.work_type,
      p_plot_village: draftToSync.plot_village,
      p_plot_lat: null,
      p_plot_lng: null,
      p_farmer_notes: draftToSync.farmer_notes || null,
      p_farmer_id: null,
    });

    setBusyId(null);

    if (rpcError) {
      setError(rpcError.message);
      return;
    }

    setDrafts(removeOfflineDraft(draft.idempotency_key));
    setNotice(t(lang, 'offlineDraftSynced'));
    await loadBookings();
  };

  const syncQueuedDrafts = useCallback(async () => {
    if (!userId || typeof navigator === 'undefined' || !navigator.onLine || autoSyncing.current) return;
    autoSyncing.current = true;
    let synced = 0;
    try {
      const supabase = createClient();
      if (!supabase) return;
      const { data: { user } } = await supabase.auth.getUser();
      if (!user || user.id !== userId) return;
      for (const draft of readOfflineDrafts()) {
        if (draft.farmer_id !== user.id) continue;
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
        if (rpcError) {
          setError(rpcError.message.includes('EQUIPMENT_BLOCKED_FOR_WINDOW') || rpcError.message.includes('SLOT_ALREADY_BOOKED')
            ? t(lang, 'unavailableWindowError')
            : rpcError.message.includes('BOOKING_START_MUST_BE_FUTURE')
              ? t(lang, 'invalidSearchWindow')
              : rpcError.message);
          break;
        }
        removeOfflineDraft(draft.idempotency_key);
        synced += 1;
      }
      setDrafts(readOfflineDrafts());
      if (synced > 0) {
        setNotice(t(lang, 'offlineDraftSynced'));
        await loadBookings();
      }
    } finally {
      autoSyncing.current = false;
    }
  }, [lang, loadBookings, userId]);

  useEffect(() => {
    const onOnline = () => { setIsOnline(true); void syncQueuedDrafts(); };
    const onOffline = () => setIsOnline(false);
    setIsOnline(navigator.onLine);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    void syncQueuedDrafts();
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [syncQueuedDrafts]);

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

  const handleReviewSubmit = async (booking: BookingWithEquipment) => {
    setError(null);
    setNotice(null);
    const rating = reviewRating[booking.id] ?? 5;
    const comment = reviewComment[booking.id]?.trim() || null;

    const parsed = reviewCreateSchema.safeParse({
      booking_id: booking.id,
      rating,
      comment,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid review');
      return;
    }

    const supabase = createClient();
    if (!supabase || !userId || usingDemoData) {
      setNotice(`${t(lang, 'reviewSavedNotice')} (Demo Preview)`);
      return;
    }

    setBusyId(booking.id);
    const { error: revError } = await supabase.from('reviews').insert({
      booking_id: parsed.data.booking_id,
      reviewer_id: userId,
      reviewee_id: booking.owner_id,
      rating: parsed.data.rating,
      comment: parsed.data.comment ?? null,
    });
    setBusyId(null);

    if (revError) {
      setError(revError.message);
      return;
    }
    setNotice(t(lang, 'reviewSavedNotice'));
  };

  const handleReportSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!reportTargetId) return;
    setError(null);
    setNotice(null);

    const parsed = reportCreateSchema.safeParse({
      target_type: 'booking',
      target_id: reportTargetId,
      reason: reportReason,
      details: reportDetails.trim() || null,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid report');
      return;
    }

    const supabase = createClient();
    if (!supabase || !userId || usingDemoData) {
      setNotice(`${t(lang, 'reportSavedNotice')} (Demo Preview)`);
      setReportTargetId(null);
      setReportDetails('');
      return;
    }

    const { error: repError } = await supabase.from('reports').insert({
      booking_id: parsed.data.target_id,
      reporter_id: userId,
      reason_code: parsed.data.reason,
      details: parsed.data.details ?? null,
    });

    if (repError) {
      setError(repError.message);
      return;
    }

    setNotice(t(lang, 'reportSavedNotice'));
    setReportTargetId(null);
    setReportDetails('');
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

        {!isOnline && (
          <div role="status" className="rounded-xl border p-4 text-base font-semibold" style={{ backgroundColor: colors.statusWarningBg, borderColor: colors.gold500, color: colors.statusWarning }}>
            {t(lang, 'offlineDraftBanner')} · {drafts.length} {t(lang, 'offlineDraftsCount')}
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

        {notice && (
          <p
            role="status"
            className="rounded-xl p-4 text-base font-medium"
            style={{ backgroundColor: colors.statusSuccessBg, color: colors.statusSuccess }}
          >
            {notice}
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
                  {!userId ? (
                    <Link href="/login" className="min-h-[44px] inline-flex items-center rounded-lg px-4 py-2 text-base font-semibold" style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}>
                      {t(lang, 'signIn')}
                    </Link>
                  ) : !draft.farmer_id || draft.farmer_id === userId ? (
                    <button
                      type="button"
                      disabled={busyId === draft.idempotency_key}
                      onClick={() => handleSyncDraft(draft)}
                      className="min-h-[44px] rounded-lg px-4 py-2 text-base font-semibold"
                      style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
                    >
                      {t(lang, 'syncDraftNow')}
                    </button>
                  ) : <p className="text-sm">{t(lang, 'draftAccountMismatch')}</p>}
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

        {reportTargetId && (
          <form
            onSubmit={handleReportSubmit}
            className="rounded-xl border p-5 space-y-3"
            style={{ backgroundColor: colors.ivory100, borderColor: colors.statusDanger }}
          >
            <h2 className="text-lg font-semibold">{t(lang, 'reportIssueDrawerTitle')}</h2>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="min-h-[44px] w-full rounded-lg border px-3 py-2 text-base"
              style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
            >
              <option value="late_arrival">Owner / Equipment Late</option>
              <option value="equipment_condition">Equipment Breakdown / Condition</option>
              <option value="pricing_dispute">Extra Charge Requested</option>
              <option value="other">Other</option>
            </select>
            <textarea
              rows={2}
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="Describe the issue briefly..."
              className="w-full rounded-lg border px-3 py-2 text-base"
              style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
            />
            <div className="flex gap-3">
              <button
                type="submit"
                className="min-h-[44px] rounded-lg px-4 py-2 text-base font-semibold"
                style={{ backgroundColor: colors.statusDanger, color: colors.ivory50 }}
              >
                {t(lang, 'submitReportBtn')}
              </button>
              <button
                type="button"
                onClick={() => setReportTargetId(null)}
                className="min-h-[44px] rounded-lg border px-4 py-2 text-base font-medium"
                style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
              >
                Cancel
              </button>
            </div>
          </form>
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
              const showRentalPass =
                booking.status === 'accepted' || booking.status === 'in_progress';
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
                  className="rounded-xl border p-5 space-y-4"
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

                  <div>
                    <h2 className="text-xl font-semibold">
                      {booking.equipment?.title ?? booking.work_type}
                    </h2>
                    <p className="text-base" style={{ color: colors.sage600 }}>
                      {booking.work_type} · {booking.plot_village} ·{' '}
                      {formatPaiseToInr(booking.all_in_price_paise)}
                    </p>
                  </div>

                  {showRentalPass && (
                    <div
                      className="rounded-xl border p-4 space-y-2"
                      style={{
                        backgroundColor: colors.forest900,
                        borderColor: colors.gold500,
                        color: colors.ivory50,
                      }}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-bold uppercase" style={{ color: colors.gold500 }}>
                          {t(lang, 'rentalPassTitle')}
                        </span>
                        <span className="text-base font-bold tabular-nums">{booking.booking_code}</span>
                      </div>
                      <p className="text-sm" style={{ color: colors.sage200 }}>
                        {booking.price_breakdown.operator_included
                          ? t(lang, 'operatorIncluded')
                          : 'No Operator'}{' '}
                        ·{' '}
                        {booking.price_breakdown.fuel_included
                          ? t(lang, 'fuelIncluded')
                          : t(lang, 'fuelExtra')}
                      </p>
                      <p className="text-base font-semibold tabular-nums">
                        {t(lang, 'totalAllInLabel')}: {formatPaiseToInr(booking.all_in_price_paise)} ·{' '}
                        {booking.plot_village}
                      </p>
                    </div>
                  )}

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
                        {contact?.phone_e164 ?? (usingDemoData ? '+91 98000 00201 (Demo Owner)' : t(lang, 'contactUnavailable'))}
                        {contact?.whatsapp_e164 ? ` · WhatsApp: ${contact.whatsapp_e164}` : ''}
                      </p>
                    </div>
                  ) : (
                    <p className="text-sm" style={{ color: colors.sage600 }}>
                      {t(lang, 'contactLockedNotice')}
                    </p>
                  )}

                  {booking.status === 'completed' && (
                    <div
                      className="rounded-lg border p-4 space-y-3"
                      style={{ backgroundColor: colors.ivory50, borderColor: colors.sage200 }}
                    >
                      <h3 className="text-base font-semibold">{t(lang, 'rateAndReviewTitle')}</h3>
                      <div className="flex flex-wrap gap-2">
                        {[1, 2, 3, 4, 5].map((star) => {
                          const selected = (reviewRating[booking.id] ?? 5) === star;
                          return (
                            <button
                              key={star}
                              type="button"
                              onClick={() =>
                                setReviewRating((prev) => ({ ...prev, [booking.id]: star }))
                              }
                              className="min-h-[44px] min-w-[44px] rounded-lg border px-3 text-base font-bold"
                              style={{
                                backgroundColor: selected ? colors.gold500 : colors.ivory100,
                                borderColor: colors.gold500,
                                color: colors.ink900,
                              }}
                            >
                              {star} ★
                            </button>
                          );
                        })}
                      </div>
                      <input
                        type="text"
                        value={reviewComment[booking.id] ?? ''}
                        onChange={(e) =>
                          setReviewComment((prev) => ({ ...prev, [booking.id]: e.target.value }))
                        }
                        placeholder="Punctuality & equipment condition feedback..."
                        className="min-h-[44px] w-full rounded-lg border px-3 py-2 text-base"
                        style={{ backgroundColor: colors.ivory100, borderColor: colors.sage600 }}
                      />
                      <button
                        type="button"
                        disabled={busyId === booking.id}
                        onClick={() => handleReviewSubmit(booking)}
                        className="min-h-[44px] rounded-lg px-4 py-2 text-base font-semibold"
                        style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
                      >
                        {t(lang, 'submitReviewBtn')}
                      </button>
                    </div>
                  )}

                  <div className="flex flex-wrap gap-3 pt-1">
                    {!usingDemoData &&
                      (booking.status === 'pending' || booking.status === 'accepted') && (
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
                    {!usingDemoData && booking.status === 'in_progress' && (
                      <button
                        type="button"
                        disabled={busyId === booking.id}
                        onClick={() => handleTransition(booking.id, 'completed')}
                        className="min-h-[44px] rounded-lg px-4 py-2 text-base font-semibold"
                        style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
                      >
                        {t(lang, 'markCompletedBtn')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setReportTargetId(booking.id)}
                      className="min-h-[44px] rounded-lg border px-4 py-2 text-sm font-medium"
                      style={{
                        backgroundColor: colors.ivory50,
                        borderColor: colors.sage600,
                        color: colors.ink900,
                      }}
                    >
                      {t(lang, 'reportIssueDrawerTitle')}
                    </button>
                  </div>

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
