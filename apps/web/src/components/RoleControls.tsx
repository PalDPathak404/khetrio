'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { t, type PreferredLanguage, type UserRole } from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
import { createClient } from '@/lib/supabase/client';

interface RoleControlsProps {
  lang: PreferredLanguage;
  userId: string;
  currentRole: UserRole;
}

export function RoleControls({ lang, userId, currentRole }: RoleControlsProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canToggle = currentRole === 'farmer' || currentRole === 'owner';
  const nextRole: 'farmer' | 'owner' = currentRole === 'farmer' ? 'owner' : 'farmer';

  const handleToggleRole = async () => {
    const supabase = createClient();
    if (!supabase || !canToggle) return;
    setBusy(true);
    setError(null);
    const { error: updateError } = await supabase
      .from('profiles')
      .update({ role: nextRole })
      .eq('id', userId);
    setBusy(false);

    if (updateError) {
      setError(updateError.message);
      return;
    }
    router.refresh();
  };

  const handleSignOut = async () => {
    const supabase = createClient();
    if (!supabase) return;
    setBusy(true);
    await supabase.auth.signOut();
    setBusy(false);
    router.refresh();
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3">
        {canToggle && (
          <button
            type="button"
            disabled={busy}
            onClick={handleToggleRole}
            className="min-h-[44px] rounded-lg px-4 py-2 text-base font-semibold disabled:opacity-60"
            style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}
          >
            {nextRole === 'owner' ? t(lang, 'switchRoleToOwner') : t(lang, 'switchRoleToFarmer')}
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={handleSignOut}
          className="min-h-[44px] rounded-lg border px-4 py-2 text-base font-medium disabled:opacity-60"
          style={{
            backgroundColor: colors.ivory50,
            borderColor: colors.sage600,
            color: colors.ink900,
          }}
        >
          {t(lang, 'signOut')}
        </button>
      </div>
      {error && (
        <p
          role="alert"
          className="rounded-lg px-3 py-2 text-sm font-medium"
          style={{ backgroundColor: colors.statusDangerBg, color: colors.statusDanger }}
        >
          {error}
        </p>
      )}
    </div>
  );
}

