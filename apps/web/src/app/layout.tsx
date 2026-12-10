import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { KHETRIO_APP_META } from '@khetrio/shared';
import { AppShell } from '@/components/AppShell';
import { LANGUAGE_COOKIE_NAME, normalizeLanguage } from '@/lib/language';
import './globals.css';

export const metadata: Metadata = {
  title: `${KHETRIO_APP_META.name} — ${KHETRIO_APP_META.tagline}`,
  description: 'Village-level farm operations and agricultural machinery coordination network.',
  icons: {
    icon: '/khetrio-logo.png',
    apple: '/khetrio-logo.png',
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const initialLang = normalizeLanguage(cookieStore.get(LANGUAGE_COOKIE_NAME)?.value);

  return (
    <html lang={initialLang}>
      <body className="antialiased">
        <AppShell initialLang={initialLang}>{children}</AppShell>
      </body>
    </html>
  );
}
