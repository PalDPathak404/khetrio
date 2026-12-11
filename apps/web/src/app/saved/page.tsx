'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { BookmarkX, Lock, MapPin, ShieldCheck } from 'lucide-react';
import {
  computeFairRateComparison,
  formatPaiseToInr,
  getAvailabilityPulseStatus,
  t,
  type EquipmentListingItem,
  type EquipmentMediaRow,
  type PreferredLanguage,
} from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
import { EquipmentCardMedia } from '@/components/EquipmentMediaGallery';
import { LANGUAGE_CHANGE_EVENT } from '@/components/LanguageSwitcher';
import { fetchEquipmentMediaMap, getPublicSupabaseUrl } from '@/lib/equipment-media';
import { LANGUAGE_COOKIE_NAME, normalizeLanguage } from '@/lib/language';
import { fetchSavedEquipmentIds, toggleSavedEquipmentId } from '@/lib/saved-equipment';
import { createClient } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/supabase/env';

function readCookieLang(): PreferredLanguage {
  if (typeof document === 'undefined') return 'en';
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${LANGUAGE_COOKIE_NAME}=`));
  return normalizeLanguage(match?.split('=')[1]);
}

export default function SavedEquipmentPage() {
  const configured = isSupabaseConfigured();
  const [lang, setLang] = useState<PreferredLanguage>('en');
  const [items, setItems] = useState<EquipmentListingItem[]>([]);
  const [mediaMap, setMediaMap] = useState<Record<string, EquipmentMediaRow[]>>({});
  const [peerCatalog, setPeerCatalog] = useState<EquipmentListingItem[]>([]);
  const [authenticated, setAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadSaved = useCallback(async () => {
    setLoading(true);
    setError(null);

    const { ids, authenticated: isAuthed } = await fetchSavedEquipmentIds();
    setAuthenticated(isAuthed);

    if (!isAuthed || ids.length === 0) {
      setItems([]);
      setPeerCatalog([]);
      setLoading(false);
      return;
    }

    const supabase = createClient();
    if (!supabase) {
      setItems([]);
      setLoading(false);
      return;
    }

    const [{ data: savedRows, error: savedError }, { data: activeRows }] = await Promise.all([
      supabase.from('equipment').select('*').in('id', ids),
      supabase.from('equipment').select('*').eq('is_active', true).limit(100),
    ]);

    let resolvedSaved: EquipmentListingItem[] = ((savedRows ?? []) as EquipmentListingItem[]).map(
      (eq) => ({
        ...eq,
        distance_km: eq.distance_km ?? 0,
        is_available_for_window: null,
      })
    );
    let resolvedPeers: EquipmentListingItem[] = ((activeRows ?? []) as EquipmentListingItem[]).map(
      (eq) => ({
        ...eq,
        distance_km: eq.distance_km ?? 0,
        is_available_for_window: null,
      })
    );

    if (savedError || resolvedSaved.length < ids.length) {
      const { data: rpcRows } = await supabase.rpc('search_nearby_equipment', {
        p_lat: 22.1194,
        p_lng: 70.7939,
        p_radius_km: 500,
        p_category: null,
        p_requested_range: null,
      });
      if (Array.isArray(rpcRows)) {
        const rpcTyped = rpcRows as EquipmentListingItem[];
        const byId = new Map<string, EquipmentListingItem>(
          resolvedSaved.map((item) => [item.id, item])
        );
        for (const row of rpcTyped) {
          if (ids.includes(row.id) && !byId.has(row.id)) {
            byId.set(row.id, row);
          }
        }
        resolvedSaved = ids
          .map((id) => byId.get(id))
          .filter((item): item is EquipmentListingItem => Boolean(item));
        if (resolvedPeers.length === 0) {
          resolvedPeers = rpcTyped;
        }
      } else if (savedError) {
        setError(savedError.message);
      }
    }

    setItems(resolvedSaved);
    setPeerCatalog(resolvedPeers);
    if (resolvedSaved.length > 0) {
      const fetchedMedia = await fetchEquipmentMediaMap(
        supabase,
        resolvedSaved.map((item) => item.id)
      );
      setMediaMap(fetchedMedia);
    } else {
      setMediaMap({});
    }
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
    const result = await toggleSavedEquipmentId(equipmentId, true);
    if (result.error) {
      setError(result.error);
      return;
    }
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

      {error && (
        <p
          role="alert"
          className="rounded-xl p-4 text-base font-medium"
          style={{ backgroundColor: colors.statusDangerBg, color: colors.statusDanger }}
        >
          {error}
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
        <div className="grid gap-4 md:grid-cols-2">
          {[1, 2].map((s) => (
            <div
              key={s}
              className="h-44 animate-pulse rounded-xl border"
              style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
            />
          ))}
        </div>
      ) : !authenticated ? (
        <section
          className="rounded-xl border p-8 text-center space-y-4"
          style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
        >
          <Lock className="w-8 h-8 mx-auto" style={{ color: colors.forest700 }} aria-hidden="true" />
          <p className="text-lg font-medium">{t(lang, 'authRequiredNotice')}</p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link
              href="/login?next=/saved"
              className="min-h-[48px] inline-flex items-center justify-center rounded-lg px-5 py-2.5 text-base font-bold"
              style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
            >
              {t(lang, 'signIn')}
            </Link>
            <Link
              href="/login?mode=signup&next=/saved"
              className="min-h-[48px] inline-flex items-center justify-center rounded-lg border px-5 py-2.5 text-base font-semibold"
              style={{ backgroundColor: colors.ivory50, borderColor: colors.sage600, color: colors.ink900 }}
            >
              Create Account
            </Link>
          </div>
        </section>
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
            const fairRate = computeFairRateComparison(item, peerCatalog);
            return (
              <article
                key={item.id}
                className="rounded-xl border p-4 sm:p-5 space-y-3"
                style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}
              >
                <EquipmentCardMedia
                  equipmentId={item.id}
                  category={item.category}
                  title={item.title}
                  mediaRows={mediaMap[item.id]}
                  supabaseUrl={getPublicSupabaseUrl()}
                  href={`/equipment/${item.id}`}
                />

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
