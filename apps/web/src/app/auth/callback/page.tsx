'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { t } from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
import { createClient } from '@/lib/supabase/client';

export default function AuthCallbackPage() {
  const router = useRouter();
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    const finishSignIn = async () => {
      const code = new URLSearchParams(window.location.search).get('code');
      const supabase = createClient();
      if (!code || !supabase) {
        if (active) setError(true);
        return;
      }
      const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);
      if (exchangeError) {
        if (active) setError(true);
        return;
      }
      const { data: { user } } = await supabase.auth.getUser();
      const { data: profile } = user
        ? await supabase.from('profiles').select('role').eq('id', user.id).maybeSingle()
        : { data: null };
      router.replace(profile?.role === 'admin' ? '/admin' : '/onboarding');
      router.refresh();
    };
    void finishSignIn();
    return () => { active = false; };
  }, [router]);

  return (
    <main className="grid min-h-screen place-items-center px-4" style={{ backgroundColor: colors.ivory50, color: colors.ink900 }}>
      <section className="w-full max-w-md rounded-2xl border p-8 text-center" style={{ backgroundColor: colors.ivory100, borderColor: colors.sage200 }}>
        {error ? (
          <>
            <h1 className="text-xl font-semibold">{t('en', 'googleSignInError')}</h1>
            <Link href="/login" className="mt-5 inline-flex min-h-[44px] items-center rounded-lg px-4 font-semibold" style={{ backgroundColor: colors.forest700, color: colors.ivory50 }}>{t('en', 'signIn')}</Link>
          </>
        ) : (
          <p role="status" className="text-base">Completing sign-in…</p>
        )}
      </section>
    </main>
  );
}
