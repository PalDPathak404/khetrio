import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import {
  Bricolage_Grotesque,
  JetBrains_Mono,
  Noto_Sans_Devanagari,
  Plus_Jakarta_Sans,
} from 'next/font/google';
import { KHETRIO_APP_META } from '@khetrio/shared';
import { AppShell } from '@/components/AppShell';
import { LANGUAGE_COOKIE_NAME, normalizeLanguage } from '@/lib/language';
import './globals.css';

const fontDisplay = Bricolage_Grotesque({
  subsets: ['latin'],
  weight: ['500', '600', '700', '800'],
  variable: '--font-display',
  display: 'swap',
});

const fontSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const fontDevanagari = Noto_Sans_Devanagari({
  subsets: ['devanagari', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-devanagari',
  display: 'swap',
});

const fontMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-mono',
  display: 'swap',
});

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
    <html
      lang={initialLang}
      className={`${fontDisplay.variable} ${fontSans.variable} ${fontDevanagari.variable} ${fontMono.variable}`}
    >
      <body className="antialiased">
        <AppShell initialLang={initialLang}>{children}</AppShell>
      </body>
    </html>
  );
}
