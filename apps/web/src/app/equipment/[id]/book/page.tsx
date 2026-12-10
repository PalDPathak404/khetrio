'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import {
  buildIndiaTimeRange,
  bookingRequestInputSchema,
  calculateAllInPricePaise,
  formatPaiseToInr,
  generateIdempotencyKey,
  getIndiaDateInputValue,
  t,
  type Equipment,
  type OfflineBookingDraft,
  type PreferredLanguage,
  type PricingUnit,
} from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
import { LANGUAGE_CHANGE_EVENT } from '@/components/LanguageSwitcher';
import { LANGUAGE_COOKIE_NAME, normalizeLanguage } from '@/lib/language';
import { removeOfflineDraft, saveOfflineDraft } from '@/lib/offline-drafts';
import { createClient } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/supabase/env';

function readCookieLang(): PreferredLanguage {
  if (typeof document === 'undefined') return 'gu';
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${LANGUAGE_COOKIE_NAME}=`));
  return normalizeLanguage(match?.split('=')[1]);
}

export default function BookEquipmentPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const equipmentId = params.id;
  const configured = isSupabaseConfigured();

  const [lang, setLang] = useState<PreferredLanguage>('gu');
  const [equipment, setEquipment] = useState<Equipment | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [farmerId, setFarmerId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [pricingUnit, setPricingUnit] = useState<PricingUnit>('hourly');
  const [quantity, setQuantity] = useState('3');
  const [dateStr, setDateStr] = useState(() => getIndiaDateInputValue(1));
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('11:00');
  const [deliveryRequired, setDeliveryRequired] = useState(true);
  const [workType, setWorkType] = useState('');
  const [plotVillage, setPlotVillage] = useState('');
  const [farmerNotes, setFarmerNotes] = useState('');
  const [idempotencyKey] = useState(() => generateIdempotencyKey());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [savedDraft, setSavedDraft] = useState<OfflineBookingDraft | null>(null);

  useEffect(() => {
    setLang(readCookieLang());
    const onLang = (ev: Event) => {
      const detail = (ev as CustomEvent<PreferredLanguage>).detail;
      if (detail) setLang(detail);
    };
    window.addEventListener(LANGUAGE_CHANGE_EVENT, onLang);

    const search = new URLSearchParams(window.location.search);
    const requestedDate = search.get('date');
    const requestedStart = search.get('start');
    const requestedEnd = search.get('end');
    if (requestedDate && /^\d{4}-\d{2}-\d{2}$/.test(requestedDate)) setDateStr(requestedDate);
    if (requestedStart && /^\d{2}:\d{2}$/.test(requestedStart)) setStartTime(requestedStart);
    if (requestedEnd && /^\d{2}:\d{2}$/.test(requestedEnd)) setEndTime(requestedEnd);

    const supabase = createClient();
    if (!supabase) {
      setLoading(false);
      return () => window.removeEventListener(LANGUAGE_CHANGE_EVENT, onLang);
    }

    (async () => {
      const [{ data: authData }, { data: eqData, error: fetchError }] = await Promise.all([
        supabase.auth.getUser(),
        supabase.from('equipment').select('*').eq('id', equipmentId).maybeSingle(),
      ]);

      setFarmerId(authData.user?.id ?? null);
      if (eqData) {
        const typed = eqData as Equipment;
        setEquipment(typed);
        setPlotVillage(typed.village);
      }
      if (fetchError) setLoadError(fetchError.message);
      setLoading(false);
    })();

    return () => window.removeEventListener(LANGUAGE_CHANGE_EVENT, onLang);
  }, [equipmentId]);

  useEffect(() => {
    if (!equipment) return;
    const currentRate =
      pricingUnit === 'hourly'
        ? equipment.hourly_rate_paise
        : pricingUnit === 'daily'
          ? equipment.daily_rate_paise
          : equipment.per_acre_rate_paise;
    if (!currentRate) {
      const firstAvailable: PricingUnit = equipment.hourly_rate_paise
        ? 'hourly'
        : equipment.daily_rate_paise
          ? 'daily'
          : 'per_acre';
      setPricingUnit(firstAvailable);
    }
  }, [equipment, pricingUnit]);

  const requestedTimeRange = buildIndiaTimeRange(dateStr, startTime, endTime);

  const unitRatePaise = useMemo(() => {
    if (!equipment) return 0;
    if (pricingUnit === 'hourly') return equipment.hourly_rate_paise ?? 0;
    if (pricingUnit === 'daily') return equipment.daily_rate_paise ?? 0;
    return equipment.per_acre_rate_paise ?? 0;
  }, [equipment, pricingUnit]);

  const breakdown = useMemo(() => {
    const qty = Number(quantity);
    if (!equipment || unitRatePaise <= 0 || !Number.isFinite(qty) || qty <= 0) {
      return null;
    }
    return calculateAllInPricePaise({
      pricing_unit: pricingUnit,
      unit_rate_paise: unitRatePaise,
      quantity: qty,
      delivery_required: deliveryRequired,
      delivery_fee_paise: equipment.delivery_fee_paise,
      operator_included: equipment.operator_included,
      fuel_included: equipment.fuel_included,
    });
  }, [equipment, pricingUnit, unitRatePaise, quantity, deliveryRequired]);

  const buildDraftPayload = (): OfflineBookingDraft | null => {
    if (!equipment || !breakdown || !requestedTimeRange) return null;
    return {
      idempotency_key: idempotencyKey,
      farmer_id: farmerId,
      equipment_id: equipment.id,
      equipment_title: equipment.title,
      start_iso: `${dateStr}T${startTime}:00+05:30`,
      end_iso: `${dateStr}T${endTime}:00+05:30`,
      pricing_unit: pricingUnit,
      quantity: Number(quantity),
      delivery_required: deliveryRequired,
      work_type: workType.trim(),
      plot_village: plotVillage.trim(),
      farmer_notes: farmerNotes.trim(),
      estimated_all_in_paise: breakdown.all_in_price_paise,
      status: 'draft_offline',
      created_at: new Date().toISOString(),
    };
  };

  const handleSaveDraft = () => {
    setError(null);
    setNotice(null);
    const draft = buildDraftPayload();
    if (!draft) {
      setError(
        !requestedTimeRange
          ? t(lang, 'invalidSearchWindow')
          : 'Select a valid pricing unit and quantity first.'
      );
      return;
    }
    try {
      saveOfflineDraft(draft);
      setSavedDraft(draft);
      setNotice(t(lang, 'offlineDraftSaved'));
    } catch {
      setError(t(lang, 'offlineDraftStorageError'));
    }
  };

  const submitDraftToServer = async (draft: OfflineBookingDraft) => {
    if (!farmerId) {
      router.push(`/login?next=${encodeURIComponent(`/equipment/${equipmentId}/book`)}`);
      return;
    }

    const parsed = bookingRequestInputSchema.safeParse({
      equipment_id: draft.equipment_id,
      idempotency_key: draft.idempotency_key,
      start_iso: draft.start_iso,
      end_iso: draft.end_iso,
      pricing_unit: draft.pricing_unit,
      quantity: draft.quantity,
      delivery_required: draft.delivery_required,
      work_type: draft.work_type,
      plot_village: draft.plot_village,
      farmer_notes: draft.farmer_notes || null,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid booking request');
      return;
    }

    const supabase = createClient();
    if (!supabase || (typeof navigator !== 'undefined' && !navigator.onLine)) {
      try {
        saveOfflineDraft(draft);
        setSavedDraft(draft);
        setNotice(t(lang, 'offlineDraftSaved'));
      } catch {
        setError(t(lang, 'offlineDraftStorageError'));
      }
      return;
    }

    setBusy(true);
    setError(null);

    const { error: rpcError } = await supabase.rpc('create_booking_request', {
      p_equipment_id: parsed.data.equipment_id,
      p_idempotency_key: parsed.data.idempotency_key,
      p_time_range: `[${parsed.data.start_iso},${parsed.data.end_iso})`,
      p_pricing_unit: parsed.data.pricing_unit,
      p_quantity: parsed.data.quantity,
      p_delivery_required: parsed.data.delivery_required,
      p_work_type: parsed.data.work_type,
      p_plot_village: parsed.data.plot_village,
      p_plot_lat: null,
      p_plot_lng: null,
      p_farmer_notes: parsed.data.farmer_notes ?? null,
      p_farmer_id: null,
    });

    setBusy(false);

    if (rpcError) {
      setError(
        rpcError.message.includes('EQUIPMENT_BLOCKED_FOR_WINDOW') ||
          rpcError.message.includes('SLOT_ALREADY_BOOKED')
          ? t(lang, 'unavailableWindowError')
          : rpcError.message.includes('BOOKING_START_MUST_BE_FUTURE')
            ? t(lang, 'invalidSearchWindow')
            : rpcError.message
      );
      return;
    }

    removeOfflineDraft(draft.idempotency_key);
    router.push('/bookings');
    router.refresh();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const draft = buildDraftPayload();
    if (!draft) {
      setError(
        !requestedTimeRange
          ? t(lang, 'invalidSearchWindow')
          : 'Select a valid pricing unit and quantity first.'
      );
      return;
    }
    await submitDraftToServer(draft);
  };

  return (
    <main
      className="min-h-screen px-4 py-8 sm:px-6"
      style={{ backgroundColor: colors.ivory50, color: colors.ink900 }}
    >
      <div className="mx-auto max-w-2xl space-y-6">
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
              <h1 className="text-2xl font-semibold">{t(lang, 'bookingRequestTitle')}</h1>
              {equipment && (
                <p className="mt-1 text-base" style={{ color: colors.sage200 }}>
                  {equipment.title} · {equipment.village}
                </p>
              )}
            </div>
            <Link
              href={`/equipment/${equipmentId}`}
              className="min-h-[44px] inline-flex items-center rounded-lg border px-4 py-2 text-base font-medium"
              style={{ borderColor: colors.sage600, color: colors.ivory50 }}
            >
              {t(lang, 'viewDetails')}
            </Link>
          </div>
        </header>

        {!configured && (
          <div
            className="rounded-xl border p-4 text-base font-medium"
            style={{
              backgroundColor: colors.statusWarningBg,
              borderColor: colors.gold500,
              color: colors.statusWarning,
            }}
          >
            {t(lang, 'supabaseNotConfiguredBody')}
          </div>
        )}

        {!loading && configured && !farmerId && (
          <section
            className="rounded-xl border p-6 space-y-4"
            style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
          >
            <p className="text-base font-medium">{t(lang, 'authRequiredNotice')}</p>
            <Link
              href={`/login?next=${encodeURIComponent(`/equipment/${equipmentId}/book`)}`}
              className="min-h-[48px] inline-flex items-center rounded-lg px-5 py-3 text-base font-semibold"
              style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
            >
              {t(lang, 'signIn')}
            </Link>
          </section>
        )}

        {loadError && (
          <p
            role="alert"
            className="rounded-xl border p-4 text-base"
            style={{
              backgroundColor: colors.statusWarningBg,
              borderColor: colors.gold500,
              color: colors.statusWarning,
            }}
          >
            {loadError}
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

        {savedDraft && (
          <div
            role="status"
            className="rounded-xl border p-4 space-y-3"
            style={{
              backgroundColor: colors.statusWarningBg,
              borderColor: colors.gold500,
              color: colors.statusWarning,
            }}
          >
            <p className="text-base font-semibold">DRAFT_OFFLINE (Not yet synced)</p>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => void submitDraftToServer(savedDraft)}
                className="min-h-[44px] rounded-lg px-4 py-2 text-base font-semibold"
                style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
              >
                {t(lang, 'syncDraftNow')}
              </button>
              <Link
                href="/bookings"
                className="min-h-[44px] inline-flex items-center rounded-lg border px-4 py-2 text-base font-medium"
                style={{
                  backgroundColor: colors.ivory50,
                  borderColor: colors.sage600,
                  color: colors.ink900,
                }}
              >
                {t(lang, 'myBookingsTitle')}
              </Link>
            </div>
          </div>
        )}

        {loading ? (
          <div
            className="h-64 animate-pulse rounded-xl border"
            style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
          />
        ) : !equipment ? (
          <section
            className="rounded-xl border p-6 space-y-3"
            style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
          >
            <p className="text-base">{t(lang, 'equipmentNotFound')}</p>
            <Link
              href="/explore"
              className="min-h-[44px] inline-flex items-center rounded-lg px-4 py-2 text-base font-semibold"
              style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
            >
              {t(lang, 'exploreTitle')}
            </Link>
          </section>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="rounded-xl border p-6 space-y-5"
            style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
          >
            {error && (
              <p
                role="alert"
                className="rounded-lg p-3 text-base font-medium"
                style={{ backgroundColor: colors.statusDangerBg, color: colors.statusDanger }}
              >
                {error}
              </p>
            )}
            {!requestedTimeRange && (
              <p role="alert" className="text-base font-medium" style={{ color: colors.statusDanger }}>
                {t(lang, 'invalidSearchWindow')}
              </p>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label htmlFor="bk-date" className="block text-sm font-semibold">
                  {t(lang, 'searchWindowLabel')}
                </label>
                <input
                  id="bk-date"
                  type="date"
                  required
                  min={getIndiaDateInputValue()}
                  value={dateStr}
                  onChange={(e) => setDateStr(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base tabular-nums"
                  style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                />
              </div>
              <div>
                <label htmlFor="bk-start" className="block text-sm font-semibold">
                  {t(lang, 'searchStartTime')}
                </label>
                <input
                  id="bk-start"
                  type="time"
                  required
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base tabular-nums"
                  style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                />
              </div>
              <div>
                <label htmlFor="bk-end" className="block text-sm font-semibold">
                  {t(lang, 'searchEndTime')}
                </label>
                <input
                  id="bk-end"
                  type="time"
                  required
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base tabular-nums"
                  style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="bk-unit" className="block text-sm font-semibold">
                  {t(lang, 'pricingUnitLabel')}
                </label>
                <select
                  id="bk-unit"
                  value={pricingUnit}
                  onChange={(e) => setPricingUnit(e.target.value as PricingUnit)}
                  className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base"
                  style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                >
                  {equipment.hourly_rate_paise ? (
                    <option value="hourly">
                      {t(lang, 'pricingHourly')} ({formatPaiseToInr(equipment.hourly_rate_paise)})
                    </option>
                  ) : null}
                  {equipment.daily_rate_paise ? (
                    <option value="daily">
                      {t(lang, 'pricingDaily')} ({formatPaiseToInr(equipment.daily_rate_paise)})
                    </option>
                  ) : null}
                  {equipment.per_acre_rate_paise ? (
                    <option value="per_acre">
                      {t(lang, 'pricingPerAcre')} ({formatPaiseToInr(equipment.per_acre_rate_paise)})
                    </option>
                  ) : null}
                </select>
              </div>
              <div>
                <label htmlFor="bk-qty" className="block text-sm font-semibold">
                  {t(lang, 'quantityLabel')}
                </label>
                <input
                  id="bk-qty"
                  type="number"
                  step="0.5"
                  min="0.5"
                  required
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base tabular-nums"
                  style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="bk-work" className="block text-sm font-semibold">
                  {t(lang, 'workTypeLabel')}
                </label>
                <input
                  id="bk-work"
                  required
                  value={workType}
                  onChange={(e) => setWorkType(e.target.value)}
                  placeholder="e.g. Cotton stubble rotavation"
                  className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base"
                  style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                />
              </div>
              <div>
                <label htmlFor="bk-village" className="block text-sm font-semibold">
                  {t(lang, 'plotVillageLabel')}
                </label>
                <input
                  id="bk-village"
                  required
                  value={plotVillage}
                  onChange={(e) => setPlotVillage(e.target.value)}
                  placeholder="Village name"
                  className="mt-1 min-h-[44px] w-full rounded-lg border px-3 py-2 text-base"
                  style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-base font-medium">
              <input
                type="checkbox"
                checked={deliveryRequired}
                onChange={(e) => setDeliveryRequired(e.target.checked)}
              />
              {t(lang, 'deliveryRequiredLabel')} ({formatPaiseToInr(equipment.delivery_fee_paise)})
            </label>

            <div>
              <label htmlFor="bk-notes" className="block text-sm font-semibold">
                {t(lang, 'farmerNotesLabel')}
              </label>
              <textarea
                id="bk-notes"
                rows={2}
                value={farmerNotes}
                onChange={(e) => setFarmerNotes(e.target.value)}
                className="mt-1 w-full rounded-lg border px-3 py-2 text-base"
                style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
              />
            </div>

            {breakdown && (
              <div
                className="rounded-xl border p-4 space-y-2 tabular-nums"
                style={{ backgroundColor: colors.ivory50, borderColor: colors.sage200 }}
              >
                <h2 className="text-base font-semibold">{t(lang, 'allInPriceTitle')}</h2>
                <div className="flex justify-between text-base">
                  <span>{t(lang, 'baseChargeLabel')}</span>
                  <span>{formatPaiseToInr(breakdown.base_paise)}</span>
                </div>
                <div className="flex justify-between text-base">
                  <span>{t(lang, 'deliveryFeeLabel')}</span>
                  <span>{formatPaiseToInr(breakdown.delivery_fee_paise)}</span>
                </div>
                <div
                  className="flex justify-between border-t pt-2 text-lg font-bold"
                  style={{ borderColor: colors.sage200 }}
                >
                  <span>{t(lang, 'totalAllInLabel')}</span>
                  <span>{formatPaiseToInr(breakdown.all_in_price_paise)}</span>
                </div>
              </div>
            )}

            <div className="booking-submit-bar">
              <div className="booking-submit-total">
                <span>{t(lang, 'totalAllInLabel')}</span>
                <strong>{breakdown ? formatPaiseToInr(breakdown.all_in_price_paise) : '—'}</strong>
              </div>
              <div className="booking-submit-actions">
                <button
                  type="submit"
                  disabled={busy || !requestedTimeRange || !farmerId}
                  className="min-h-[48px] flex-1 rounded-lg px-5 py-3 text-base font-semibold disabled:opacity-60"
                  style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
                >
                  {busy ? t(lang, 'sendingRequest') : t(lang, 'submitBookingRequest')}
                </button>
                <button
                  type="button"
                  onClick={handleSaveDraft}
                  className="min-h-[48px] rounded-lg border px-4 py-3 text-base font-medium"
                  style={{
                    backgroundColor: colors.ivory50,
                    borderColor: colors.sage600,
                    color: colors.ink900,
                  }}
                >
                  {t(lang, 'saveOfflineDraft')}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}
