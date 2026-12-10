'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Banknote,
  CheckCircle2,
  Lock,
  MessageCircle,
  Phone,
  Play,
  ShieldAlert,
  Smartphone,
  XCircle,
} from 'lucide-react';
import {
  formatPaiseToInr,
  getBookingStatusTranslationKey,
  isContactUnlocked,
  t,
  type BookingStatus,
  type BookingWithEquipment,
  type PreferredLanguage,
  type PrivateContact,
  type SettlementStatus,
  type UserRole,
} from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
import { LANGUAGE_CHANGE_EVENT } from '@/components/LanguageSwitcher';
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

function sanitizePhoneHref(phone: string): string {
  return phone.replace(/[^+\d]/g, '');
}

function sanitizeWhatsappNumber(phone: string): string {
  return phone.replace(/\D/g, '');
}

export default function OwnerBookingsPage() {
  const configured = isSupabaseConfigured();
  const [lang, setLang] = useState<PreferredLanguage>('gu');
  const [userId, setUserId] = useState<string | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const [bookings, setBookings] = useState<BookingWithEquipment[]>([]);
  const [farmerContacts, setFarmerContacts] = useState<Record<string, PrivateContact>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadInbox = useCallback(async () => {
    const supabase = createClient();
    if (!supabase) {
      setUserId(null);
      setRole(null);
      setBookings([]);
      setFarmerContacts({});
      setLoading(false);
      return;
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setUserId(null);
      setRole(null);
      setBookings([]);
      setFarmerContacts({});
      setLoading(false);
      return;
    }

    setUserId(user.id);

    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', user.id)
      .maybeSingle();

    const userRole = (profile?.role as UserRole | undefined) ?? null;
    setRole(userRole);

    if (userRole !== 'owner' && userRole !== 'admin') {
      setBookings([]);
      setFarmerContacts({});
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
    void loadInbox();

    const onLangChange = (ev: Event) => {
      const detail = (ev as CustomEvent<PreferredLanguage>).detail;
      if (detail) setLang(detail);
    };
    window.addEventListener(LANGUAGE_CHANGE_EVENT, onLangChange);
    return () => window.removeEventListener(LANGUAGE_CHANGE_EVENT, onLangChange);
  }, [loadInbox]);

  const handleAccept = async (bookingId: string) => {
    const supabase = createClient();
    if (!supabase || !userId) return;
    setBusyId(bookingId);
    setError(null);
    setNotice(null);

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
    if (!supabase || !userId) return;
    setBusyId(bookingId);
    setError(null);
    setNotice(null);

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

  const handleUpdateSettlement = async (bookingId: string, nextSettlement: SettlementStatus) => {
    setError(null);
    setNotice(null);

    const supabase = createClient();
    if (!supabase || !userId) return;
    setBusyId(bookingId);
    const { error: updateError } = await supabase
      .from('bookings')
      .update({ settlement_status: nextSettlement })
      .eq('id', bookingId);
    setBusyId(null);

    if (updateError) {
      setError(updateError.message);
      return;
    }
    setNotice(
      `${t(lang, 'settlementLabel')}: ${
        nextSettlement === 'cash_settled' ? t(lang, 'settlementCash') : t(lang, 'settlementUpi')
      }`
    );
    await loadInbox();
  };

  const settlementText = (status: SettlementStatus): string => {
    if (status === 'cash_settled') return t(lang, 'settlementCash');
    if (status === 'upi_settled') return t(lang, 'settlementUpi');
    return t(lang, 'settlementUnpaid');
  };

  const isOwnerOrAdmin = role === 'owner' || role === 'admin';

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
              <h1 className="text-2xl font-bold sm:text-3xl">{t(lang, 'ownerBookingsTitle')}</h1>
              <p className="mt-1 text-base" style={{ color: colors.sage200 }}>
                {t(lang, 'contactLockedNotice')}
              </p>
            </div>
            <Link
              href="/owner/equipment"
              className="min-h-[44px] inline-flex items-center rounded-lg px-4 py-2 text-base font-semibold"
              style={{ backgroundColor: colors.gold500, color: colors.ink900 }}
            >
              {t(lang, 'ownerEquipmentTitle')}
            </Link>
          </div>
        </header>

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
            <Link
              href="/login?next=/owner/bookings"
              className="min-h-[48px] inline-flex items-center justify-center rounded-lg px-5 py-2.5 text-base font-bold"
              style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
            >
              {t(lang, 'signIn')}
            </Link>
          </section>
        ) : !isOwnerOrAdmin ? (
          <section
            className="rounded-xl border p-8 text-center space-y-4"
            style={{ backgroundColor: colors.ivory100, borderColor: colors.gold500 }}
          >
            <ShieldAlert className="w-8 h-8 mx-auto" style={{ color: colors.statusWarning }} aria-hidden="true" />
            <h2 className="text-xl font-bold">Owner Account Required</h2>
            <p className="text-base" style={{ color: colors.sage600 }}>
              Switch your profile role to Equipment Owner to view and manage incoming booking requests.
            </p>
            <Link
              href="/onboarding"
              className="min-h-[48px] inline-flex items-center justify-center rounded-lg px-5 py-2.5 text-base font-bold"
              style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
            >
              Open Profile &amp; Switch Role
            </Link>
          </section>
        ) : bookings.length === 0 ? (
          <section
            className="rounded-xl border p-8 text-center space-y-4"
            style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
          >
            <p className="text-lg font-medium">No booking requests yet.</p>
            <p className="text-base" style={{ color: colors.sage600 }}>
              Add or confirm your machines in Owner Hub so nearby farmers can request bookings.
            </p>
            <Link
              href="/owner/equipment"
              className="min-h-[48px] inline-flex items-center justify-center rounded-lg px-5 py-2.5 text-base font-bold"
              style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
            >
              {t(lang, 'ownerEquipmentTitle')}
            </Link>
          </section>
        ) : (
          <section className="space-y-4">
            {bookings.map((booking) => {
              const contactUnlocked = isContactUnlocked(booking.status);
              const farmerContact = contactUnlocked ? farmerContacts[booking.farmer_id] : undefined;
              const displayPhone = farmerContact?.phone_e164 ?? null;
              const displayWhatsapp =
                farmerContact?.whatsapp_e164 ?? farmerContact?.phone_e164 ?? null;
              const canMarkSettlement =
                booking.status === 'accepted' ||
                booking.status === 'in_progress' ||
                booking.status === 'completed';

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
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="rounded-md border px-2.5 py-1 text-xs font-bold uppercase"
                        style={{
                          backgroundColor:
                            booking.settlement_status === 'unpaid'
                              ? colors.ivory50
                              : colors.statusSuccessBg,
                          borderColor:
                            booking.settlement_status === 'unpaid'
                              ? colors.sage200
                              : colors.statusSuccess,
                          color:
                            booking.settlement_status === 'unpaid'
                              ? colors.sage600
                              : colors.statusSuccess,
                        }}
                      >
                        {t(lang, 'settlementLabel')}: {settlementText(booking.settlement_status)}
                      </span>
                      <span
                        className="rounded-md border px-3 py-1 text-xs font-bold uppercase"
                        style={{
                          backgroundColor: contactUnlocked ? colors.statusSuccessBg : colors.ivory50,
                          borderColor: contactUnlocked ? colors.statusSuccess : colors.sage200,
                          color: contactUnlocked ? colors.statusSuccess : colors.ink900,
                        }}
                      >
                        {t(lang, getBookingStatusTranslationKey(booking.status))}
                      </span>
                    </div>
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
                  </div>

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
                              href={`https://wa.me/${sanitizeWhatsappNumber(displayWhatsapp)}?text=${encodeURIComponent(`Namaste, confirming Khetrio booking ${booking.booking_code} for ${booking.plot_village}.`)}`}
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
                              <span>WhatsApp</span>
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

                  {/* Workflow Transitions */}
                  <div className="flex flex-wrap gap-3 pt-1">
                    {booking.status === 'pending' && (
                      <>
                        <button
                          type="button"
                          disabled={busyId === booking.id}
                          onClick={() => void handleAccept(booking.id)}
                          className="min-h-[44px] inline-flex items-center gap-2 rounded-lg px-4 py-2 text-base font-semibold"
                          style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
                        >
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                          <span>{t(lang, 'acceptBookingBtn')}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === booking.id}
                          onClick={() => void handleTransition(booking.id, 'rejected')}
                          className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-base font-medium"
                          style={{
                            backgroundColor: colors.ivory50,
                            borderColor: colors.statusDanger,
                            color: colors.statusDanger,
                          }}
                        >
                          <XCircle className="w-4 h-4" aria-hidden="true" />
                          <span>{t(lang, 'rejectBookingBtn')}</span>
                        </button>
                      </>
                    )}
                    {booking.status === 'accepted' && (
                      <button
                        type="button"
                        disabled={busyId === booking.id}
                        onClick={() => void handleTransition(booking.id, 'in_progress')}
                        className="min-h-[44px] inline-flex items-center gap-2 rounded-lg px-4 py-2 text-base font-semibold"
                        style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
                      >
                        <Play className="w-4 h-4" aria-hidden="true" />
                        <span>{t(lang, 'startWorkBtn')}</span>
                      </button>
                    )}
                    {booking.status === 'in_progress' && (
                      <button
                        type="button"
                        disabled={busyId === booking.id}
                        onClick={() => void handleTransition(booking.id, 'completed')}
                        className="min-h-[44px] inline-flex items-center gap-2 rounded-lg px-4 py-2 text-base font-semibold"
                        style={{ backgroundColor: colors.forest900, color: colors.ivory50 }}
                      >
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        <span>{t(lang, 'markCompletedBtn')}</span>
                      </button>
                    )}
                  </div>

                  {/* Offline Cash / UPI Settlement Toggle */}
                  {canMarkSettlement && booking.settlement_status === 'unpaid' && (
                    <div
                      className="rounded-lg border p-3 flex flex-wrap items-center justify-between gap-2"
                      style={{ backgroundColor: colors.ivory50, borderColor: colors.sage200 }}
                    >
                      <span className="text-sm font-semibold" style={{ color: colors.ink900 }}>
                        {t(lang, 'settlementLabel')}:
                      </span>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          disabled={busyId === booking.id}
                          onClick={() => void handleUpdateSettlement(booking.id, 'cash_settled')}
                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-semibold"
                          style={{
                            backgroundColor: colors.ivory100,
                            borderColor: colors.forest700,
                            color: colors.forest900,
                          }}
                        >
                          <Banknote className="w-4 h-4" aria-hidden="true" />
                          <span>{t(lang, 'markCashSettled')}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyId === booking.id}
                          onClick={() => void handleUpdateSettlement(booking.id, 'upi_settled')}
                          className="min-h-[44px] inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-semibold"
                          style={{
                            backgroundColor: colors.gold100,
                            borderColor: colors.gold500,
                            color: colors.ink900,
                          }}
                        >
                          <Smartphone className="w-4 h-4" aria-hidden="true" />
                          <span>{t(lang, 'markUpiSettled')}</span>
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </section>
        )}
      </div>
    </div>
  );
}
