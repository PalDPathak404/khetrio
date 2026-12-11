'use client';

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { CheckCircle2, Lock, ShieldAlert, Users } from 'lucide-react';
import {
  GUJARAT_LOCATION_PRESETS,
  buildIndiaTimeRange,
  calculateAllInPricePaise,
  formatPaiseToInr,
  generateIdempotencyKey,
  getIndiaDateInputValue,
  t,
  type EquipmentListingItem,
  type PreferredLanguage,
  type PricingUnit,
} from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
import { LANGUAGE_CHANGE_EVENT } from '@/components/LanguageSwitcher';
import { LANGUAGE_COOKIE_NAME, normalizeLanguage } from '@/lib/language';
import { createClient } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/supabase/env';

function readCookieLang(): PreferredLanguage {
  if (typeof document === 'undefined') return 'en';
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${LANGUAGE_COOKIE_NAME}=`));
  return normalizeLanguage(match?.split('=')[1]);
}

interface FarmerProfileOption {
  id: string;
  full_name: string;
  village: string | null;
}

export default function CoordinatorPage() {
  const configured = isSupabaseConfigured();
  const [lang, setLang] = useState<PreferredLanguage>('en');
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState<string | null>(null);
  const [isCoordinatorOrAdmin, setIsCoordinatorOrAdmin] = useState(false);
  const [equipmentList, setEquipmentList] = useState<EquipmentListingItem[]>([]);
  const [farmers, setFarmers] = useState<FarmerProfileOption[]>([]);
  const [farmerId, setFarmerId] = useState<string>('');
  const [equipmentId, setEquipmentId] = useState<string>('');
  const [pricingUnit, setPricingUnit] = useState<PricingUnit>('hourly');
  const [quantity, setQuantity] = useState('3');
  const [dateStr, setDateStr] = useState(() => getIndiaDateInputValue(1));
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('11:00');
  const [plotVillage, setPlotVillage] = useState('Baramati');
  const [workType, setWorkType] = useState('Cotton stubble rotavation');
  const [deliveryRequired, setDeliveryRequired] = useState(true);
  const [farmerNotes, setFarmerNotes] = useState('');
  const [consentChecked, setConsentChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setLang(readCookieLang());
    const onLang = (e: Event) => {
      const detail = (e as CustomEvent<PreferredLanguage>).detail;
      if (detail) setLang(detail);
    };
    window.addEventListener(LANGUAGE_CHANGE_EVENT, onLang);

    const supabase = createClient();
    if (!supabase) {
      setLoading(false);
      return () => window.removeEventListener(LANGUAGE_CHANGE_EVENT, onLang);
    }

    void (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        setUserId(null);
        setIsCoordinatorOrAdmin(false);
        setLoading(false);
        return;
      }

      setUserId(user.id);
      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .maybeSingle();

      const allowed = profile?.role === 'coordinator' || profile?.role === 'admin';
      setIsCoordinatorOrAdmin(allowed);

      if (allowed) {
        const [{ data: eqRows }, { data: farmerRows }] = await Promise.all([
          supabase.from('equipment').select('*').eq('is_active', true).limit(50),
          supabase
            .from('profiles')
            .select('id, full_name, village')
            .eq('role', 'farmer')
            .order('full_name', { ascending: true })
            .limit(100),
        ]);

        const list = ((eqRows ?? []) as EquipmentListingItem[]).map((eq) => ({
          ...eq,
          distance_km: eq.distance_km ?? 0,
          is_available_for_window: null,
        }));
        setEquipmentList(list);
        if (list.length > 0) {
          setEquipmentId(list[0]!.id);
        }

        const farmerList = (farmerRows ?? []) as FarmerProfileOption[];
        setFarmers(farmerList);
        if (farmerList.length > 0) {
          setFarmerId(farmerList[0]!.id);
        }
      }

      setLoading(false);
    })();

    return () => window.removeEventListener(LANGUAGE_CHANGE_EVENT, onLang);
  }, []);

  const selectedEquipment = useMemo(
    () => equipmentList.find((item) => item.id === equipmentId) ?? equipmentList[0] ?? null,
    [equipmentList, equipmentId]
  );

  const unitRatePaise = useMemo(() => {
    if (!selectedEquipment) return 0;
    if (pricingUnit === 'hourly') return selectedEquipment.hourly_rate_paise ?? 0;
    if (pricingUnit === 'daily') return selectedEquipment.daily_rate_paise ?? 0;
    return selectedEquipment.per_acre_rate_paise ?? 0;
  }, [selectedEquipment, pricingUnit]);

  const breakdown = useMemo(() => {
    const qty = Number(quantity);
    if (!selectedEquipment || unitRatePaise <= 0 || !Number.isFinite(qty) || qty <= 0) return null;
    return calculateAllInPricePaise({
      pricing_unit: pricingUnit,
      unit_rate_paise: unitRatePaise,
      quantity: qty,
      delivery_required: deliveryRequired,
      delivery_fee_paise: selectedEquipment.delivery_fee_paise,
      operator_included: selectedEquipment.operator_included,
      fuel_included: selectedEquipment.fuel_included,
    });
  }, [selectedEquipment, pricingUnit, unitRatePaise, quantity, deliveryRequired]);

  const timeRange = buildIndiaTimeRange(dateStr, startTime, endTime);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!consentChecked) {
      setError('Farmer verbal consent confirmation is required before submitting an assisted booking.');
      return;
    }
    if (!selectedEquipment) {
      setError('Select an active machine before submitting.');
      return;
    }
    if (!farmerId.trim()) {
      setError('Select or enter a valid Farmer Profile UUID.');
      return;
    }
    if (!timeRange) {
      setError(t(lang, 'invalidSearchWindow'));
      return;
    }

    const supabase = createClient();
    if (!supabase || !isCoordinatorOrAdmin) {
      setError(t(lang, 'coordinatorRoleNotice'));
      return;
    }

    setBusy(true);
    const { data, error: rpcError } = await supabase.rpc('create_booking_request', {
      p_equipment_id: selectedEquipment.id,
      p_idempotency_key: generateIdempotencyKey(),
      p_time_range: timeRange,
      p_pricing_unit: pricingUnit,
      p_quantity: Number(quantity),
      p_delivery_required: deliveryRequired,
      p_work_type: workType.trim(),
      p_plot_village: plotVillage.trim(),
      p_plot_lat: null,
      p_plot_lng: null,
      p_farmer_notes: `[Village Access consent confirmed] ${farmerNotes.trim()}`.trim(),
      p_farmer_id: farmerId.trim(),
    });
    setBusy(false);

    if (rpcError) {
      setError(rpcError.message);
      return;
    }

    const code = (data as { booking_code?: string } | null)?.booking_code ?? '';
    setNotice(`Assisted booking submitted${code ? ` (${code})` : ''}.`);
  };

  return (
    <main className="mx-auto max-w-[900px] px-4 py-8 sm:px-6 space-y-6">
      <div className="border-b pb-4" style={{ borderColor: colors.sage200 }}>
        <div className="flex items-center gap-2 text-sm font-semibold" style={{ color: colors.forest700 }}>
          <Users className="w-4 h-4" aria-hidden="true" />
          <span>Village Access</span>
        </div>
        <h1 className="mt-1 text-2xl sm:text-3xl font-semibold" style={{ color: colors.forest900 }}>
          {t(lang, 'coordinatorTitle')}
        </h1>
        <p className="mt-1 text-base" style={{ color: colors.sage600 }}>
          {t(lang, 'coordinatorSubtitle')}
        </p>
      </div>

      {error && (
        <p role="alert" className="rounded-xl p-4 text-base font-medium" style={{ backgroundColor: colors.statusDangerBg, color: colors.statusDanger }}>
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="rounded-xl p-4 text-base font-medium flex items-center gap-2" style={{ backgroundColor: colors.statusSuccessBg, color: colors.statusSuccess }}>
          <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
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
          className="h-56 animate-pulse rounded-xl border"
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
            href="/login?next=/coordinator"
            className="min-h-[48px] inline-flex items-center justify-center rounded-lg px-5 py-2.5 text-base font-bold"
            style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
          >
            {t(lang, 'signIn')}
          </Link>
        </section>
      ) : !isCoordinatorOrAdmin ? (
        <section
          className="rounded-xl border p-8 text-center space-y-4"
          style={{
            backgroundColor: colors.statusWarningBg,
            borderColor: colors.gold500,
            color: colors.statusWarning,
          }}
        >
          <ShieldAlert className="w-8 h-8 mx-auto" aria-hidden="true" />
          <h2 className="text-xl font-bold" style={{ color: colors.ink900 }}>
            Coordinator Access Restricted
          </h2>
          <p className="text-base" style={{ color: colors.ink900 }}>
            {t(lang, 'coordinatorRoleNotice')}
          </p>
          <Link
            href="/"
            className="min-h-[48px] inline-flex items-center justify-center rounded-lg px-5 py-2.5 text-base font-bold"
            style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
          >
            {t(lang, 'backHome')}
          </Link>
        </section>
      ) : equipmentList.length === 0 ? (
        <section
          className="rounded-xl border p-8 text-center space-y-3"
          style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
        >
          <p className="text-lg font-medium">No active equipment listings found in Supabase.</p>
          <p className="text-base" style={{ color: colors.sage600 }}>
            Once equipment owners publish machines, they will appear here for Village Access assisted bookings.
          </p>
        </section>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border p-6 space-y-5"
          style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-sm font-semibold">{t(lang, 'coordinatorFarmerIdLabel')}</span>
              {farmers.length > 0 ? (
                <select
                  value={farmerId}
                  onChange={(e) => setFarmerId(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border px-3 text-base"
                  style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                >
                  {farmers.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.full_name}
                      {f.village ? ` (${f.village})` : ''}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={farmerId}
                  onChange={(e) => setFarmerId(e.target.value)}
                  required
                  placeholder="Enter Farmer Profile UUID"
                  className="min-h-[44px] w-full rounded-lg border px-3 text-base font-mono"
                  style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                />
              )}
            </label>

            <label className="block space-y-1">
              <span className="text-sm font-semibold">{t(lang, 'equipmentCategory')}</span>
              <select
                value={equipmentId}
                onChange={(e) => setEquipmentId(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border px-3 text-base"
                style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
              >
                {equipmentList.map((eq) => (
                  <option key={eq.id} value={eq.id}>
                    {eq.title} — {eq.village} ({formatPaiseToInr(eq.hourly_rate_paise)}/hr)
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-sm font-semibold">{t(lang, 'plotVillageLabel')}</span>
              <select
                value={plotVillage}
                onChange={(e) => setPlotVillage(e.target.value)}
                className="min-h-[44px] w-full rounded-lg border px-3 text-base"
                style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
              >
                {GUJARAT_LOCATION_PRESETS.map((preset) => (
                  <option key={preset.id} value={preset.village}>
                    {preset.village} ({preset.taluka})
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-sm font-semibold">{t(lang, 'workTypeLabel')}</span>
              <input
                type="text"
                value={workType}
                onChange={(e) => setWorkType(e.target.value)}
                required
                className="min-h-[44px] w-full rounded-lg border px-3 text-base"
                style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
              />
            </label>

            <label className="block space-y-1">
              <span className="text-sm font-semibold">{t(lang, 'pricingUnitLabel')}</span>
              <select
                value={pricingUnit}
                onChange={(e) => setPricingUnit(e.target.value as PricingUnit)}
                className="min-h-[44px] w-full rounded-lg border px-3 text-base"
                style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
              >
                {selectedEquipment?.hourly_rate_paise && <option value="hourly">{t(lang, 'pricingHourly')}</option>}
                {selectedEquipment?.per_acre_rate_paise && <option value="per_acre">{t(lang, 'pricingPerAcre')}</option>}
                {selectedEquipment?.daily_rate_paise && <option value="daily">{t(lang, 'pricingDaily')}</option>}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-sm font-semibold">{t(lang, 'quantityLabel')}</span>
              <input
                type="number"
                min="0.5"
                step="0.5"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                required
                className="min-h-[44px] w-full rounded-lg border px-3 text-base tabular-nums"
                style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
              />
            </label>

            <label className="block space-y-1">
              <span className="text-sm font-semibold">{t(lang, 'searchWindowLabel')}</span>
              <input
                type="date"
                value={dateStr}
                onChange={(e) => setDateStr(e.target.value)}
                required
                className="min-h-[44px] w-full rounded-lg border px-3 text-base tabular-nums"
                style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
              />
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="block space-y-1">
                <span className="text-sm font-semibold">{t(lang, 'searchStartTime')}</span>
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  required
                  className="min-h-[44px] w-full rounded-lg border px-3 text-base tabular-nums"
                  style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-sm font-semibold">{t(lang, 'searchEndTime')}</span>
                <input
                  type="time"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  required
                  className="min-h-[44px] w-full rounded-lg border px-3 text-base tabular-nums"
                  style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                />
              </label>
            </div>
          </div>

          <label className="flex items-center gap-3 min-h-[44px] text-base font-medium">
            <input
              type="checkbox"
              checked={deliveryRequired}
              onChange={(e) => setDeliveryRequired(e.target.checked)}
              className="w-5 h-5"
            />
            <span>{t(lang, 'deliveryRequiredLabel')}</span>
          </label>

          <label className="block space-y-1">
            <span className="text-sm font-semibold">{t(lang, 'farmerNotesLabel')}</span>
            <input
              type="text"
              value={farmerNotes}
              onChange={(e) => setFarmerNotes(e.target.value)}
              placeholder="Landmark / approach road"
              className="min-h-[44px] w-full rounded-lg border px-3 text-base"
              style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
            />
          </label>

          {breakdown && (
            <div className="rounded-lg border p-4 space-y-1.5 tabular-nums" style={{ backgroundColor: colors.ivory50, borderColor: colors.sage200 }}>
              <p className="text-sm font-semibold" style={{ color: colors.sage600 }}>
                {t(lang, 'allInPriceTitle')}
              </p>
              <p className="text-base">
                {t(lang, 'baseChargeLabel')}: {formatPaiseToInr(breakdown.base_paise)} ·{' '}
                {t(lang, 'deliveryFeeLabel')}: {formatPaiseToInr(breakdown.delivery_fee_paise)}
              </p>
              <p className="text-xl font-bold" style={{ color: colors.forest900 }}>
                {t(lang, 'totalAllInLabel')}: {formatPaiseToInr(breakdown.all_in_price_paise)}
              </p>
            </div>
          )}

          <label
            className="rounded-lg border p-4 flex items-start gap-3 text-base font-medium cursor-pointer"
            style={{ backgroundColor: colors.gold100, borderColor: colors.gold500 }}
          >
            <input
              type="checkbox"
              checked={consentChecked}
              onChange={(e) => setConsentChecked(e.target.checked)}
              className="w-5 h-5 mt-1 shrink-0"
            />
            <span>{t(lang, 'coordinatorConsentLabel')}</span>
          </label>

          <button
            type="submit"
            disabled={busy}
            className="min-h-[48px] w-full rounded-lg px-5 py-3 text-base font-bold disabled:opacity-60"
            style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
          >
            {busy ? t(lang, 'sendingRequest') : t(lang, 'coordinatorSubmit')}
          </button>
        </form>
      )}
    </main>
  );
}
