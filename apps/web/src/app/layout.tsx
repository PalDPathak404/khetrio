import type { Metadata } from 'next';
import { KHETRIO_APP_META } from '@khetrio/shared';
import './globals.css';

export const metadata: Metadata = {
  title: `${KHETRIO_APP_META.name} — ${KHETRIO_APP_META.tagline}`,
  description: 'Village-level farm operations and agricultural machinery coordination network.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}

