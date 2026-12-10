'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { BookmarkX, MapPin, ShieldCheck } from 'lucide-react';
import {
  DEMO_EQUIPMENT_CATALOG,
  computeFairRateComparison,
  formatPaiseToInr,
  getAvailabilityPulseStatus,
  t,
  type EquipmentListingItem,
  type PreferredLanguage,
} from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
import { LANGUAGE_CHANGE_EVENT } from '@/components/LanguageSwitcher';
import { LANGUAGE_COOKIE_NAME, normalizeLanguage } from '@/lib/language';
import { fetchSavedEquipmentIds, toggleSavedEquipmentId } from '@/lib/saved-equipment';
import { createClient } from '@/lib/supabase/client';

function readCookieLang(): PreferredLanguage {
  if (typeof document === 'undefined') return 'gu';
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${LANGUAGE_COOKIE_NAME}=`));
  return normalizeLanguage(match?.split('=')[1]);
}

export default function SavedEquipmentPage() {
  const [lang, setLang] = useState<PreferredLanguage>('gu');
  const [items, setItems] = useState<EquipmentListingItem[]>([]);
  const [usingLocal, setUsingLocal] = useState(true);
  const [loading, setLoading] = useState(true);

  const loadSaved = useCallback(async () => {
    setLoading(true);
    const { ids, usingLocal: localMode } = await fetchSavedEquipmentIds();
    setUsingLocal(localMode);

    if (ids.length === 0) {
      setItems([]);
      setLoading(false);
      return;
    }

    const supabase = createClient();
    if (supabase && !localMode) {
      const { data } = await supabase.from('equipment').select('*').in('id', ids);
      if (data && data.length > 0) {
        const mapped: EquipmentListingItem[] = (data as EquipmentListingItem[]).map((eq) => ({
          ...eq,
          distance_km: eq.distance_km ?? 0,
          is_available_for_window: null,
        }));
        setItems(mapped);
        setLoading(false);
        return;
      }
    }

    const matched = DEMO_EQUIPMENT_CATALOG.filter((item) => ids.includes(item.id));
    setItems(matched);
    setLoading(false);
  }, []);

  useEffect(() => {
    setLang(readCookieLang());
    const onLang = (e: Event) => {
      const detail = (e as CustomEvent<PreferredLanguage>).detail;
      if (detail) setLang(detail);
    };
    window.addEventListener(LANGUAGE_CHANGE_EVENT, onLang);
    void loadSaved();
    return () => window.removeEventListener(LANGUAGE_CHANGE_EVENT, onLang);
  }, [loadSaved]);

  const handleRemove = async (equipmentId: string) => {
    await toggleSavedEquipmentId(equipmentId, true);
    setItems((prev) => prev.filter((item) => item.id !== equipmentId));
  };

  return (
    <main className="mx-auto max-w-[1040px] px-4 py-8 sm:px-6 space-y-6">
      <div className="border-b pb-4" style={{ borderColor: colors.sage200 }}>
        <h1 className="text-2xl sm:text-3xl font-semibold" style={{ color: colors.forest900 }}>
          {t(lang, 'savedTitle')}
        </h1>
        <p className="mt-1 text-base" style={{ color: colors.sage600 }}>
          {t(lang, 'savedSubtitle')}
        </p>
      </div>

      {usingLocal && (
        <div
          role="status"
          className="rounded-xl border p-4 text-sm font-semibold"
          style={{
            backgroundColor: colors.statusWarningBg,
            borderColor: colors.gold500,
            color: colors.statusWarning,
          }}
        >
          DEMO DATA / Local device bookmarks active. Sign in with Supabase configured to sync across Web and Android.
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[1, 2].map((s) => (
            <div
              key={s}
              className="h-44 animate-pulse rounded-xl border"
              style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <section
          className="rounded-xl border p-8 text-center space-y-4"
          style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
        >
          <p className="text-lg">{t(lang, 'savedEmpty')}</p>
          <Link
            href="/explore"
            className="min-h-[48px] inline-flex items-center justify-center rounded-lg px-5 py-2.5 text-base font-bold"
            style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
          >
            {t(lang, 'exploreTitle')}
          </Link>
        </section>
      ) : (
        <section className="grid gap-5 md:grid-cols-2">
          {items.map((item) => {
            const pulse = getAvailabilityPulseStatus(item.availability_confirmed_at);
            const fairRate = computeFairRateComparison(item, DEMO_EQUIPMENT_CATALOG);
            return (
              <article
                key={item.id}
                className="rounded-xl border p-5 space-y-3"
                style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-xl font-semibold" style={{ color: colors.forest900 }}>
                      {item.title}
                    </h2>
                    <p className="text-sm flex items-center gap-1.5 mt-0.5" style={{ color: colors.sage600 }}>
                      <MapPin className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>
                        {item.village}, {item.taluka} · {item.brand_model}
                      </span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRemove(item.id)}
                    aria-label={`Remove ${item.title}`}
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border"
                    style={{ backgroundColor: colors.ivory50, borderColor: colors.sage200, color: colors.statusDanger }}
                  >
                    <BookmarkX className="w-5 h-5" />
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-sm tabular-nums">
                  <span className="font-bold text-lg" style={{ color: colors.forest900 }}>
                    {formatPaiseToInr(item.hourly_rate_paise)}
                    {t(lang, 'perHour')}
                  </span>
                  {item.equipment_verified_at && (
                    <span className="inline-flex items-center gap-1 font-semibold" style={{ color: colors.statusSuccess }}>
                      <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                      {t(lang, 'verifiedBadge')}
                    </span>
                  )}
                  <span style={{ color: pulse.status === 'fresh' ? colors.statusSuccess : colors.statusWarning }}>
                    {pulse.status === 'fresh' ? t(lang, 'pulseFresh') : t(lang, 'pulseRecent')}
                  </span>
                </div>

                {fairRate && (
                  <p className="text-sm tabular-nums" style={{ color: colors.sage600 }}>
                    {t(lang, 'fairRateTitle')}: {formatPaiseToInr(fairRate.peerMedianPaise)} peer median
                  </p>
                )}

                <div className="flex gap-2 pt-2">
                  <Link
                    href={`/equipment/${item.id}`}
                    className="min-h-[44px] flex-1 inline-flex items-center justify-center rounded-lg border px-4 text-base font-semibold"
                    style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600 }}
                  >
                    {t(lang, 'viewDetails')}
                  </Link>
                  <Link
                    href={`/equipment/${item.id}/book`}
                    className="min-h-[44px] flex-1 inline-flex items-center justify-center rounded-lg px-4 text-base font-bold"
                    style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
                  >
                    {t(lang, 'requestBooking')}
                  </Link>
                </div>
              </article>
            );
          })}
        </section>
      )}
    </main>
  );
}
