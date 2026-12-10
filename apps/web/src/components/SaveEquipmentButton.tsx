'use client';

import { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Bookmark, BookmarkCheck } from 'lucide-react';
import { t, type PreferredLanguage } from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
import { fetchSavedEquipmentIds, toggleSavedEquipmentId } from '@/lib/saved-equipment';

interface SaveEquipmentButtonProps {
  equipmentId: string;
  lang: PreferredLanguage;
}

export function SaveEquipmentButton({ equipmentId, lang }: SaveEquipmentButtonProps) {
  const router = useRouter();
  const pathname = usePathname();
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void fetchSavedEquipmentIds().then(({ ids, authenticated }) => {
      if (active) setSaved(authenticated && ids.includes(equipmentId));
    });
    return () => {
      active = false;
    };
  }, [equipmentId]);

  const handleToggle = async () => {
    setBusy(true);
    const result = await toggleSavedEquipmentId(equipmentId, saved);
    setBusy(false);
    if (result.requiresAuth) {
      router.push(`/login?next=${encodeURIComponent(pathname || '/explore')}`);
      return;
    }
    if (!result.error) {
      setSaved(result.saved);
    }
  };

  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => void handleToggle()}
      aria-pressed={saved}
      className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-base font-semibold transition-colors disabled:opacity-60"
      style={{
        backgroundColor: saved ? colors.gold100 : colors.ivory50,
        borderColor: saved ? colors.gold500 : colors.sage600,
        color: colors.ink900,
      }}
    >
      {saved ? (
        <BookmarkCheck className="w-5 h-5" style={{ color: colors.forest700 }} aria-hidden="true" />
      ) : (
        <Bookmark className="w-5 h-5" style={{ color: colors.sage600 }} aria-hidden="true" />
      )}
      <span>{saved ? t(lang, 'savedEquipment') : t(lang, 'saveEquipment')}</span>
    </button>
  );
}
