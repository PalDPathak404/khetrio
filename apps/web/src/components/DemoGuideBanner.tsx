'use client';

import { useState } from 'react';
import Link from 'next/link';
import { t, type PreferredLanguage } from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';

export function DemoGuideBanner({ lang }: { lang: PreferredLanguage }) {
  const [open, setOpen] = useState(true);

  return (
    <section
      className="rounded-xl border p-5 space-y-3"
      style={{ backgroundColor: colors.gold100, borderColor: colors.gold500, color: colors.ink900 }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">{t(lang, 'demoGuideTitle')}</h2>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="min-h-[44px] rounded-lg border px-3 py-2 text-sm font-semibold"
          style={{ backgroundColor: colors.ivory50, borderColor: colors.gold500 }}
        >
          {t(lang, 'demoGuideToggle')}
        </button>
      </div>

      {open && (
        <div className="space-y-3">
          <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-sm font-medium">
            <li>1. Explore &amp; Voice Search (Gujarati / Hindi / English)</li>
            <li>2. Request Booking &amp; Offline Draft Sync</li>
            <li>3. Switch to Owner Mode &amp; Accept (Overlap Lock)</li>
            <li>4. Contact Unlock, Rental Pass &amp; Review</li>
          </ol>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/explore"
              className="min-h-[44px] inline-flex items-center rounded-lg px-4 py-2 text-sm font-semibold"
              style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
            >
              1. {t(lang, 'exploreTitle')}
            </Link>
            <Link
              href="/bookings"
              className="min-h-[44px] inline-flex items-center rounded-lg border px-4 py-2 text-sm font-semibold"
              style={{ backgroundColor: colors.ivory50, borderColor: colors.forest700 }}
            >
              2. {t(lang, 'myBookingsTitle')}
            </Link>
            <Link
              href="/owner/bookings"
              className="min-h-[44px] inline-flex items-center rounded-lg border px-4 py-2 text-sm font-semibold"
              style={{ backgroundColor: colors.ivory50, borderColor: colors.forest700 }}
            >
              3. {t(lang, 'ownerBookingsTitle')}
            </Link>
          </div>
        </div>
      )}
    </section>
  );
}

