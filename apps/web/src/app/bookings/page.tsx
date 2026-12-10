'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  CheckCircle2,
  CloudOff,
  Flag,
  Lock,
  MessageCircle,
  Phone,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Star,
  Trash2,
  Users,
} from 'lucide-react';
import {
  findRescueAlternatives,
  formatPaiseToInr,
  getBookingStatusTranslationKey,
  isContactUnlocked,
  reportCreateSchema,
  reviewCreateSchema,
  t,
  type BookingStatus,
  type BookingWithEquipment,
  type EquipmentListingItem,
  type OfflineBookingDraft,
  type PreferredLanguage,
  type PrivateContact,
} from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
import { LANGUAGE_CHANGE_EVENT } from '@/components/LanguageSwitcher';
import { RentalPassQr } from '@/components/RentalPassQr';
import { LANGUAGE_COOKIE_NAME, normalizeLanguage } from '@/lib/language';
import { readOfflineDrafts, removeOfflineDraft, saveOfflineDraft } from '@/lib/offline-drafts';
import { createClient } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/supabase/env';

const KHET_CLUSTER_STORAGE_KEY = 'khetrio_khetcluster_opt_in_v1';

function readCookieLang(): PreferredLanguage {
  if (typeof document === 'undefined') return 'gu';
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${LANGUAGE_COOKIE_NAME}=`));
  return normalizeLanguage(match?.split('=')[1]);
}

function sanitizePhoneHref(phone: string): string {
  return phone.replace(/[^+\d]/g, '');
}

function sanitizeWhatsappNumber(phone: string): string {
  return phone.replace(/\D/g, '');
}

export default function FarmerBookingsPage() {
  const configured = isSupabaseConfigured();
  const [lang, setLang] = useState<PreferredLanguage>('gu');
  const [userId, setUserId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<OfflineBookingDraft[]>([]);
  const [bookings, setBookings] = useState<BookingWithEquipment[]>([]);
  const [activeCatalog, setActiveCatalog] = useState<EquipmentListingItem[]>([]);
  const [unlockedContacts, setUnlockedContacts] = useState<Record<string, PrivateContact>>({});
  const [loading, setLoading] = useState(true);
  const [isOnline, setIsOnline] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [clusterOptIn, setClusterOptIn] = useState(false);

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
      setBookings([]);
      setActiveCatalog([]);
      setUnlockedContacts({});
      setLoading(false);
      return;
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setUserId(null);
      setBookings([]);
      setActiveCatalog([]);
      setUnlockedContacts({});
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

    const needsRescue = list.some(
      (b) => b.status === 'rejected' || b.status === 'cancelled_by_owner' || b.status === 'expired'
    );

    const unlockedOwnerIds = Array.from(
      new Set(list.filter((b) => isContactUnlocked(b.status)).map((b) => b.owner_id))
    );

    const [contactsRes, catalogRes] = await Promise.all([
      unlockedOwnerIds.length > 0
        ? supabase.from('private_contacts').select('*').in('user_id', unlockedOwnerIds)
        : Promise.resolve({ data: [] as PrivateContact[] }),
      needsRescue
        ? supabase.from('equipment').select('*').eq('is_active', true).limit(40)
        : Promise.resolve({ data: [] as EquipmentListingItem[] }),
    ]);

    const map: Record<string, PrivateContact> = {};
    for (const c of (contactsRes.data as PrivateContact[] | null) ?? []) {
      map[c.user_id] = c;
    }
    setUnlockedContacts(map);

    const mappedCatalog: EquipmentListingItem[] = (
      (catalogRes.data as EquipmentListingItem[] | null) ?? []
    ).map((eq) => ({
      ...eq,
      distance_km: eq.distance_km ?? 0,
      is_available_for_window: null,
    }));
    setActiveCatalog(mappedCatalog);

    setLoading(false);
  }, []);

  useEffect(() => {
    setLang(readCookieLang());
    try {
      setClusterOptIn(window.localStorage.getItem(KHET_CLUSTER_STORAGE_KEY) === 'true');
    } catch {
      // Ignore storage access errors
    }
    void loadBookings();

    const onLangChange = (ev: Event) => {
      const detail = (ev as CustomEvent<PreferredLanguage>).detail;
      if (detail) setLang(detail);
    };
    window.addEventListener(LANGUAGE_CHANGE_EVENT, onLangChange);
    return () => window.removeEventListener(LANGUAGE_CHANGE_EVENT, onLangChange);
  }, [loadBookings]);

  const handleToggleClusterOptIn = () => {
    const next = !clusterOptIn;
    setClusterOptIn(next);
    try {
      window.localStorage.setItem(KHET_CLUSTER_STORAGE_KEY, String(next));
    } catch {
      // Ignore storage errors
    }
  };

  const handleSyncDraft = async (draft: OfflineBookingDraft) => {
    const supabase = createClient();
    if (!supabase) {
      setError(t(lang, 'supabaseNotConfiguredBody'));
      return;
    }
    const {
      data: { user },
    } = await supabase.auth.getUser();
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
    if (!userId || typeof navigator === 'undefined' || !navigator.onLine || autoSyncing.current)
      return;
    autoSyncing.current = true;
    let synced = 0;
    try {
      const supabase = createClient();
      if (!supabase) return;
      const {
        data: { user },
      } = await supabase.auth.getUser();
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
          setError(
            rpcError.message.includes('EQUIPMENT_BLOCKED_FOR_WINDOW') ||
              rpcError.message.includes('SLOT_ALREADY_BOOKED')
              ? t(lang, 'unavailableWindowError')
              : rpcError.message.includes('BOOKING_START_MUST_BE_FUTURE')
                ? t(lang, 'invalidSearchWindow')
                : rpcError.message
          );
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
    const onOnline = () => {
      setIsOnline(true);
      void syncQueuedDrafts();
    };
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
    if (!supabase || !userId) return;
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
    if (!supabase || !userId) {
      setError(t(lang, 'authRequiredNotice'));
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
    if (!supabase || !userId) {
      setError(t(lang, 'authRequiredNotice'));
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
    <div
      className="min-h-screen px-4 py-6 sm:px-6"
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
            <div>
              <h1 className="text-2xl font-bold sm:text-3xl">{t(lang, 'myBookingsTitle')}</h1>
              <p className="mt-1 text-base" style={{ color: colors.sage200 }}>
                {t(lang, 'contactLockedNotice')}
              </p>
            </div>
            <Link
              href="/explore"
              className="min-h-[44px] inline-flex items-center rounded-lg px-4 py-2 text-base font-semibold"
              style={{ backgroundColor: colors.gold500, color: colors.ink900 }}
            >
              {t(lang, 'exploreTitle')}
            </Link>
          </div>
        </header>

        {!isOnline && (
          <div
            role="status"
            className="rounded-xl border p-4 flex items-center gap-3 text-base font-semibold"
            style={{
              backgroundColor: colors.statusWarningBg,
              borderColor: colors.gold500,
              color: colors.statusWarning,
            }}
          >
            <CloudOff className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>
              DRAFT_OFFLINE (Not yet synced) · {drafts.length} {t(lang, 'offlineDraftsCount')}
            </span>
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

        {/* Offline Booking Drafts Queue */}
        {drafts.length > 0 && (
          <section className="space-y-3" aria-label="Offline Booking Drafts">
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
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-bold uppercase"
                    style={{ backgroundColor: colors.gold500, color: colors.ink900 }}
                  >
                    <CloudOff className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>DRAFT_OFFLINE (Not yet synced)</span>
                  </span>
                  <span className="text-xs font-mono tabular-nums">
                    Key: {draft.idempotency_key.slice(0, 8)}…
                  </span>
                </div>
                <p className="text-lg font-semibold tabular-nums" style={{ color: colors.ink900 }}>
                  {draft.equipment_title} · {formatPaiseToInr(draft.estimated_all_in_paise)}
                </p>
                <p className="text-base" style={{ color: colors.ink900 }}>
                  {draft.work_type} · {draft.plot_village}
                </p>
                <div className="flex flex-wrap gap-3">
                  {!userId ? (
                    <Link
                      href="/login?next=/bookings"
                      className="min-h-[44px] inline-flex items-center rounded-lg px-4 py-2 text-base font-semibold"
                      style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
                    >
                      {t(lang, 'signIn')}
                    </Link>
                  ) : !draft.farmer_id || draft.farmer_id === userId ? (
                    <button
                      type="button"
                      disabled={busyId === draft.idempotency_key}
                      onClick={() => void handleSyncDraft(draft)}
                      className="min-h-[44px] inline-flex items-center gap-2 rounded-lg px-4 py-2 text-base font-semibold disabled:opacity-60"
                      style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
                    >
                      <RefreshCw className="w-4 h-4" aria-hidden="true" />
                      <span>{t(lang, 'syncDraftNow')}</span>
                    </button>
                  ) : (
                    <p className="text-sm">{t(lang, 'draftAccountMismatch')}</p>
                  )}
                  <button
                    type="button"
                    onClick={() => setDrafts(removeOfflineDraft(draft.idempotency_key))}
                    className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-base font-medium"
                    style={{
                      backgroundColor: colors.ivory50,
                      borderColor: colors.sage600,
                      color: colors.ink900,
                    }}
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                    <span>{t(lang, 'discardDraft')}</span>
                  </button>
                </div>
              </article>
            ))}
          </section>
        )}

        {/* Issue Report Drawer */}
        {reportTargetId && (
          <form
            onSubmit={handleReportSubmit}
            className="rounded-xl border p-5 space-y-3"
            style={{ backgroundColor: colors.ivory100, borderColor: colors.statusDanger }}
          >
            <h2 className="inline-flex items-center gap-2 text-lg font-semibold">
              <Flag className="w-5 h-5" style={{ color: colors.statusDanger }} aria-hidden="true" />
              <span>{t(lang, 'reportIssueDrawerTitle')}</span>
            </h2>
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

        {!configured ? (
          <section
            className="rounded-xl border p-6 space-y-2"
            style={{
              backgroundColor: colors.statusWarningBg,
              borderColor: colors.gold500,
              color: colors.statusWarning,
            }}
          >
            <h2 className="text-lg font-semibold">{t(lang, 'supabaseNotConfiguredTitle')}</h2>
            <p className="text-base">{t(lang, 'supabaseNotConfiguredBody')}</p>
          </section>
        ) : loading ? (
          <div
            className="h-48 animate-pulse rounded-xl border"
            style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
          />
        ) : !userId ? (
          <section
            className="rounded-xl border p-8 text-center space-y-4"
            style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
          >
            <Lock className="w-8 h-8 mx-auto" style={{ color: colors.forest700 }} aria-hidden="true" />
            <p className="text-lg font-medium">{t(lang, 'authRequiredNotice')}</p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link
                href="/login?next=/bookings"
                className="min-h-[48px] inline-flex items-center justify-center rounded-lg px-5 py-2.5 text-base font-bold"
                style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
              >
                {t(lang, 'signIn')}
              </Link>
              <Link
                href="/login?mode=signup&next=/bookings"
                className="min-h-[48px] inline-flex items-center justify-center rounded-lg border px-5 py-2.5 text-base font-semibold"
                style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600, color: colors.ink900 }}
              >
                Create Account
              </Link>
            </div>
          </section>
        ) : bookings.length === 0 ? (
          <section
            className="rounded-xl border p-8 text-center space-y-4"
            style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
          >
            <p className="text-lg font-medium">No bookings yet.</p>
            <p className="text-base" style={{ color: colors.sage600 }}>
              Find nearby tractors, rotavators, or sprayers and submit your first booking request.
            </p>
            <Link
              href="/explore"
              className="min-h-[48px] inline-flex items-center justify-center rounded-lg px-5 py-2.5 text-base font-bold"
              style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
            >
              {t(lang, 'exploreTitle')}
            </Link>
          </section>
        ) : (
          <section className="space-y-4">
            {bookings.map((booking) => {
              const contactUnlocked = isContactUnlocked(booking.status);
              const contact = contactUnlocked ? unlockedContacts[booking.owner_id] : undefined;
              const displayPhone = contact?.phone_e164 ?? null;
              const displayWhatsapp = contact?.whatsapp_e164 ?? contact?.phone_e164 ?? null;
              const showRentalPass =
                booking.status === 'accepted' || booking.status === 'in_progress';
              const rescueMatches = findRescueAlternatives(booking, activeCatalog);

              return (
                <article
                  key={booking.id}
                  className="rounded-xl border p-5 space-y-4"
                  style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className="text-sm font-bold font-mono tabular-nums"
                      style={{ color: colors.sage600 }}
                    >
                      {booking.booking_code}
                    </span>
                    <span
                      className="rounded-md border px-3 py-1 text-xs font-bold uppercase"
                      style={{
                        backgroundColor: contactUnlocked
                          ? colors.statusSuccessBg
                          : booking.status === 'cancelled_by_owner' || booking.status === 'rejected'
                            ? colors.statusDangerBg
                            : colors.ivory50,
                        borderColor: contactUnlocked
                          ? colors.statusSuccess
                          : booking.status === 'cancelled_by_owner' || booking.status === 'rejected'
                            ? colors.statusDanger
                            : colors.sage200,
                        color: contactUnlocked
                          ? colors.statusSuccess
                          : booking.status === 'cancelled_by_owner' || booking.status === 'rejected'
                            ? colors.statusDanger
                            : colors.ink900,
                      }}
                    >
                      {t(lang, getBookingStatusTranslationKey(booking.status))}
                    </span>
                  </div>

                  <div>
                    <h2 className="text-xl font-bold">
                      {booking.equipment?.title ?? booking.work_type}
                    </h2>
                    <p className="text-base tabular-nums" style={{ color: colors.sage600 }}>
                      {booking.work_type} · {booking.plot_village} ·{' '}
                      <strong style={{ color: colors.ink900 }}>
                        {formatPaiseToInr(booking.all_in_price_paise)}
                      </strong>
                    </p>
                    {booking.cancellation_reason && (
                      <p className="mt-1 text-sm font-medium" style={{ color: colors.statusDanger }}>
                        {booking.cancellation_reason}
                      </p>
                    )}
                  </div>

                  {/* Khetrio Rental Pass with offline SVG QR */}
                  {showRentalPass && (
                    <div className="space-y-2">
                      <RentalPassQr
                        bookingCode={booking.booking_code}
                        village={booking.plot_village}
                        amountLabel={formatPaiseToInr(booking.all_in_price_paise)}
                        title={t(lang, 'rentalPassTitle')}
                      />
                      <p className="text-xs font-medium px-1" style={{ color: colors.sage600 }}>
                        {booking.price_breakdown.operator_included
                          ? t(lang, 'operatorIncluded')
                          : 'No Operator'}{' '}
                        ·{' '}
                        {booking.price_breakdown.fuel_included
                          ? t(lang, 'fuelIncluded')
                          : t(lang, 'fuelExtra')}
                      </p>
                    </div>
                  )}

                  {/* Zero-trust Contact Privacy Gate */}
                  {contactUnlocked ? (
                    <div
                      className="rounded-xl border p-4 space-y-3"
                      style={{
                        backgroundColor: colors.statusSuccessBg,
                        borderColor: colors.statusSuccess,
                        color: colors.statusSuccess,
                      }}
                    >
                      <p className="inline-flex items-center gap-2 font-semibold text-base">
                        <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                        <span>{t(lang, 'contactUnlockedTitle')}</span>
                      </p>
                      {displayPhone ? (
                        <div className="flex flex-wrap gap-2">
                          <a
                            href={`tel:${sanitizePhoneHref(displayPhone)}`}
                            className="min-h-[44px] inline-flex items-center gap-2 rounded-lg px-4 py-2 text-base font-semibold tabular-nums"
                            style={{ backgroundColor: colors.forest900, color: colors.ivory50 }}
                          >
                            <Phone className="w-4 h-4" aria-hidden="true" />
                            <span>{displayPhone}</span>
                          </a>
                          {displayWhatsapp && (
                            <a
                              href={`https://wa.me/${sanitizeWhatsappNumber(displayWhatsapp)}?text=${encodeURIComponent(`Namaste, regarding Khetrio booking ${booking.booking_code} (${booking.plot_village}).`)}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-base font-semibold"
                              style={{
                                backgroundColor: colors.ivory50,
                                borderColor: colors.forest700,
                                color: colors.forest900,
                              }}
                            >
                              <MessageCircle className="w-4 h-4" aria-hidden="true" />
                              <span>{t(lang, 'whatsappOwner')}</span>
                            </a>
                          )}
                        </div>
                      ) : (
                        <p className="text-base">{t(lang, 'contactUnavailable')}</p>
                      )}
                    </div>
                  ) : (
                    <p
                      className="inline-flex items-center gap-2 text-sm font-medium"
                      style={{ color: colors.sage600 }}
                    >
                      <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{t(lang, 'contactLockedNotice')}</span>
                    </p>
                  )}

                  {/* Rescue Booking Matcher (on rejected / cancelled_by_owner / expired) */}
                  {rescueMatches.length > 0 && (
                    <div
                      className="rounded-xl border p-4 space-y-3"
                      style={{ backgroundColor: colors.gold100, borderColor: colors.gold500 }}
                    >
                      <div className="flex items-start gap-2">
                        <ShieldAlert
                          className="w-5 h-5 shrink-0 mt-0.5"
                          style={{ color: colors.statusWarning }}
                          aria-hidden="true"
                        />
                        <div>
                          <p className="text-base font-bold">{t(lang, 'rescueTitle')}</p>
                          <p className="text-sm" style={{ color: colors.ink900 }}>
                            {t(lang, 'rescueSubtitle')}
                          </p>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {rescueMatches.map((alt) => (
                          <div
                            key={alt.id}
                            className="rounded-lg border p-3 flex flex-col justify-between gap-2"
                            style={{ backgroundColor: colors.ivory50, borderColor: colors.gold500 }}
                          >
                            <div>
                              <p className="text-base font-semibold">{alt.title}</p>
                              <p className="text-sm tabular-nums" style={{ color: colors.sage600 }}>
                                {alt.village} · {formatPaiseToInr(alt.hourly_rate_paise)}
                                {t(lang, 'perHour')}
                              </p>
                            </div>
                            <Link
                              href={`/equipment/${alt.id}/book`}
                              className="min-h-[44px] inline-flex items-center justify-center rounded-lg px-3 py-2 text-sm font-semibold"
                              style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
                            >
                              {t(lang, 'rescueOneTapBook')}
                            </Link>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* 1-5 Star Review Form on Completed Bookings */}
                  {booking.status === 'completed' && (
                    <div
                      className="rounded-xl border p-4 space-y-3"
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
                              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1 rounded-lg border px-3 text-base font-bold tabular-nums"
                              style={{
                                backgroundColor: selected ? colors.gold500 : colors.ivory100,
                                borderColor: colors.gold500,
                                color: colors.ink900,
                              }}
                            >
                              <span>{star}</span>
                              <Star className="w-4 h-4 fill-current" aria-hidden="true" />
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
                        onClick={() => void handleReviewSubmit(booking)}
                        className="min-h-[44px] rounded-lg px-4 py-2 text-base font-semibold"
                        style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
                      >
                        {t(lang, 'submitReviewBtn')}
                      </button>
                    </div>
                  )}

                  {/* Actions */}
                  <div className="flex flex-wrap gap-3 pt-1">
                    {(booking.status === 'pending' || booking.status === 'accepted') && (
                      <button
                        type="button"
                        disabled={busyId === booking.id}
                        onClick={() => void handleTransition(booking.id, 'cancelled_by_farmer')}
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
                      <button
                        type="button"
                        disabled={busyId === booking.id}
                        onClick={() => void handleTransition(booking.id, 'completed')}
                        className="min-h-[44px] rounded-lg px-4 py-2 text-base font-semibold"
                        style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
                      >
                        {t(lang, 'markCompletedBtn')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setReportTargetId(booking.id)}
                      className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium"
                      style={{
                        backgroundColor: colors.ivory50,
                        borderColor: colors.sage600,
                        color: colors.ink900,
                      }}
                    >
                      <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                      <span>{t(lang, 'reportIssueDrawerTitle')}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </section>
        )}

        {/* KhetCluster Voluntary Neighborhood Coordination Card */}
        {userId && (
          <section
            className="rounded-xl border p-5 space-y-3"
            style={{ backgroundColor: colors.ivory100, borderColor: colors.sage600 }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="inline-flex items-center gap-2 text-lg font-bold">
                <Users className="w-5 h-5" style={{ color: colors.forest700 }} aria-hidden="true" />
                <span>{t(lang, 'khetClusterTitle')}</span>
              </h2>
              <span
                className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-bold"
                style={{
                  backgroundColor: colors.statusWarningBg,
                  borderColor: colors.gold500,
                  color: colors.statusWarning,
                }}
              >
                <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t(lang, 'khetClusterBetaTag')}</span>
              </span>
            </div>
            <p className="text-base" style={{ color: colors.sage600 }}>
              {t(lang, 'khetClusterBody')}
            </p>
            <button
              type="button"
              onClick={handleToggleClusterOptIn}
              aria-pressed={clusterOptIn}
              className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-base font-semibold"
              style={{
                backgroundColor: clusterOptIn ? colors.statusSuccessBg : colors.forest700,
                borderColor: clusterOptIn ? colors.statusSuccess : colors.forest700,
                color: clusterOptIn ? colors.statusSuccess : colors.ivory50,
              }}
            >
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>
                {clusterOptIn ? t(lang, 'khetClusterOptedIn') : t(lang, 'khetClusterOptIn')}
              </span>
            </button>
          </section>
        )}
      </div>
    </div>
  );
}
