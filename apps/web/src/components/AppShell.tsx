'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  Bookmark,
  CalendarCheck,
  CheckCheck,
  Compass,
  Home,
  Repeat,
  ShieldCheck,
  Smartphone,
  Tractor,
  User,
  Users,
} from 'lucide-react';
import {
  t,
  type AppNotification,
  type PreferredLanguage,
  type UserRole,
} from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
import { LANGUAGE_CHANGE_EVENT, LanguageSwitcher } from '@/components/LanguageSwitcher';
import { LANGUAGE_COOKIE_NAME, normalizeLanguage } from '@/lib/language';
import { createClient } from '@/lib/supabase/client';
import { isSupabaseConfigured } from '@/lib/supabase/env';

interface AppShellProps {
  initialLang: PreferredLanguage;
  children: ReactNode;
}

const DEMO_NOTIFICATIONS: readonly AppNotification[] = [
  {
    id: 'demo-notif-1',
    user_id: '11111111-1111-4111-8111-111111111101',
    booking_id: 'cccccccc-cccc-4ccc-8ccc-cccccccccc02',
    title: 'Booking accepted (KHT-100002)',
    body: 'Swaraj 744 FE Heavy Duty Tractor is confirmed. Owner contact and Rental Pass are unlocked.',
    is_read: false,
    created_at: '2026-12-10T09:00:00+05:30',
  },
  {
    id: 'demo-notif-2',
    user_id: '11111111-1111-4111-8111-111111111101',
    booking_id: 'cccccccc-cccc-4ccc-8ccc-cccccccccc04',
    title: 'Rescue replacements ready (KHT-100004)',
    body: 'Owner cancelled Groundnut Digger & Harvester. Tap My Bookings to book a verified nearby replacement.',
    is_read: false,
    created_at: '2026-12-10T08:05:00+05:30',
  },
];

function readCookieLang(): PreferredLanguage {
  if (typeof document === 'undefined') return 'gu';
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${LANGUAGE_COOKIE_NAME}=`));
  return normalizeLanguage(match?.split('=')[1]);
}

export function AppShell({ initialLang, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [lang, setLang] = useState<PreferredLanguage>(initialLang);
  const [userId, setUserId] = useState<string | null>(null);
  const [role, setRole] = useState<UserRole>('farmer');
  const [modeBusy, setModeBusy] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [demoNotifications, setDemoNotifications] = useState(!isSupabaseConfigured());
  const notifRef = useRef<HTMLDivElement | null>(null);

  const loadShellContext = useCallback(async () => {
    const supabase = createClient();
    if (!supabase) {
      setUserId(null);
      setNotifications([...DEMO_NOTIFICATIONS]);
      setDemoNotifications(true);
      return;
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setUserId(null);
      setNotifications([...DEMO_NOTIFICATIONS]);
      setDemoNotifications(true);
      return;
    }

    setUserId(user.id);
    const [{ data: profile }, { data: notifRows, error: notifError }] = await Promise.all([
      supabase.from('profiles').select('role, preferred_language').eq('id', user.id).maybeSingle(),
      supabase
        .from('notifications')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(10),
    ]);

    if (profile?.role) {
      setRole(profile.role as UserRole);
    }

    if (!notifError && notifRows) {
      setNotifications(notifRows as AppNotification[]);
      setDemoNotifications(false);
    } else {
      setNotifications([...DEMO_NOTIFICATIONS]);
      setDemoNotifications(true);
    }
  }, []);

  useEffect(() => {
    setLang(readCookieLang());
    void loadShellContext();
  }, [loadShellContext, pathname]);

  useEffect(() => {
    const onLangEvent = (event: Event) => {
      const custom = event as CustomEvent<PreferredLanguage>;
      if (custom.detail) setLang(custom.detail);
    };
    window.addEventListener(LANGUAGE_CHANGE_EVENT, onLangEvent);
    return () => window.removeEventListener(LANGUAGE_CHANGE_EVENT, onLangEvent);
  }, []);

  useEffect(() => {
    const handleOutside = (event: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const unreadCount = notifications.filter((item) => !item.is_read).length;

  const handleMarkAllRead = async () => {
    setNotifications((prev) => prev.map((item) => ({ ...item, is_read: true })));
    const supabase = createClient();
    if (!supabase || !userId || demoNotifications) return;
    await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', userId)
      .eq('is_read', false);
  };

  const handleToggleMode = async () => {
    const nextRole: 'farmer' | 'owner' = role === 'owner' ? 'farmer' : 'owner';
    const supabase = createClient();
    if (!supabase || !userId) {
      setRole(nextRole);
      router.push(nextRole === 'owner' ? '/owner/equipment' : '/explore');
      return;
    }
    if (role !== 'farmer' && role !== 'owner') return;
    setModeBusy(true);
    const { error } = await supabase.from('profiles').update({ role: nextRole }).eq('id', userId);
    setModeBusy(false);
    if (!error) {
      setRole(nextRole);
      router.refresh();
      router.push(nextRole === 'owner' ? '/owner/equipment' : '/explore');
    }
  };

  const navLinks = [
    { href: '/', label: t(lang, 'tabHome'), icon: Home },
    { href: '/explore', label: t(lang, 'tabExplore'), icon: Compass },
    { href: '/bookings', label: t(lang, 'myBookingsTitle'), icon: CalendarCheck },
    { href: '/saved', label: t(lang, 'tabSaved'), icon: Bookmark },
    { href: '/owner/equipment', label: t(lang, 'navOwnerHub'), icon: Tractor },
    { href: '/coordinator', label: t(lang, 'navCoordinator'), icon: Users },
    ...(role === 'admin' ? [{ href: '/admin', label: t(lang, 'navAdmin'), icon: ShieldCheck }] : []),
  ];

  const mobileTabs = [
    { href: '/', label: t(lang, 'tabHome'), icon: Home },
    { href: '/explore', label: t(lang, 'tabExplore'), icon: Compass },
    { href: '/bookings', label: t(lang, 'tabBookings'), icon: CalendarCheck },
    { href: '/saved', label: t(lang, 'tabSaved'), icon: Bookmark },
    { href: userId ? '/onboarding' : '/login', label: t(lang, 'tabProfile'), icon: User },
  ];

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);

  return (
    <div
      className="min-h-screen flex flex-col pb-20 md:pb-0"
      style={{ backgroundColor: colors.ivory50, color: colors.ink900 }}
    >
      <header
        className="sticky top-0 z-40 border-b"
        style={{ backgroundColor: colors.forest900, borderColor: colors.forest700, color: colors.ivory50 }}
      >
        <div className="mx-auto max-w-[1280px] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-6 min-w-0">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 min-h-[44px]"
              aria-label="Khetrio Home"
            >
              <span
                className="inline-grid place-items-center w-9 h-9 rounded-lg font-serif text-xl font-bold"
                style={{ backgroundColor: colors.gold500, color: colors.ink900 }}
                aria-hidden="true"
              >
                K
              </span>
              <span className="font-serif text-xl font-bold tracking-tight" style={{ color: colors.ivory50 }}>
                Khetrio
              </span>
            </Link>

            <nav className="hidden lg:flex items-center gap-1" aria-label="Primary navigation">
              {navLinks.map((item) => {
                const active = isActive(item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
                    style={{
                      backgroundColor: active ? colors.forest700 : 'transparent',
                      color: active ? colors.gold100 : colors.ivory50,
                    }}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {(role === 'farmer' || role === 'owner') && (
              <button
                type="button"
                disabled={modeBusy}
                onClick={() => void handleToggleMode()}
                className="hidden sm:inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-lg border text-sm font-semibold whitespace-nowrap shrink-0 disabled:opacity-60"
                style={{
                  backgroundColor: colors.forest700,
                  borderColor: colors.sage600,
                  color: colors.ivory50,
                }}
              >
                <Repeat className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{role === 'owner' ? t(lang, 'switchRoleToFarmer') : t(lang, 'switchRoleToOwner')}</span>
              </button>
            )}

            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={() => setNotifOpen((open) => !open)}
                aria-label={t(lang, 'notificationsTitle')}
                aria-expanded={notifOpen}
                className="relative inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-lg border transition-colors"
                style={{
                  backgroundColor: notifOpen ? colors.forest700 : 'transparent',
                  borderColor: colors.sage600,
                  color: colors.ivory50,
                }}
              >
                <Bell className="w-5 h-5" aria-hidden="true" />
                {unreadCount > 0 && (
                  <span
                    className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full text-xs font-bold grid place-items-center tabular-nums"
                    style={{ backgroundColor: colors.gold500, color: colors.ink900 }}
                  >
                    {unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div
                  role="dialog"
                  aria-label={t(lang, 'notificationsTitle')}
                  className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border shadow-lg p-4 space-y-3 z-50"
                  style={{ backgroundColor: colors.ivory50, borderColor: colors.sage200, color: colors.ink900 }}
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: colors.sage200 }}>
                    <div>
                      <p className="text-base font-semibold">{t(lang, 'notificationsTitle')}</p>
                      {demoNotifications && (
                        <p className="text-xs font-medium" style={{ color: colors.statusWarning }}>
                          DEMO DATA
                        </p>
                      )}
                    </div>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleMarkAllRead()}
                        className="inline-flex items-center gap-1 min-h-[36px] px-2.5 rounded-lg text-xs font-semibold"
                        style={{ backgroundColor: colors.ivory100, color: colors.forest900 }}
                      >
                        <CheckCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{t(lang, 'markAllRead')}</span>
                      </button>
                    )}
                  </div>

                  {notifications.length === 0 ? (
                    <p className="text-sm py-3" style={{ color: colors.sage600 }}>
                      {t(lang, 'notificationsEmpty')}
                    </p>
                  ) : (
                    <ul className="space-y-2 max-h-80 overflow-y-auto">
                      {notifications.map((item) => (
                        <li
                          key={item.id}
                          className="rounded-lg border p-3 space-y-1"
                          style={{
                            backgroundColor: item.is_read ? colors.ivory50 : colors.ivory100,
                            borderColor: item.is_read ? colors.sage200 : colors.gold500,
                          }}
                        >
                          <p className="text-sm font-semibold">{item.title}</p>
                          <p className="text-sm" style={{ color: colors.sage600 }}>
                            {item.body}
                          </p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <LanguageSwitcher currentLang={lang} onChange={setLang} compact />

            <Link
              href="/download"
              className="inline-flex items-center gap-1.5 min-h-[44px] px-3.5 rounded-lg text-sm font-bold whitespace-nowrap shrink-0 transition-colors"
              style={{ backgroundColor: colors.gold500, color: colors.ink900 }}
            >
              <Smartphone className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">{t(lang, 'getAndroidApp')}</span>
              <span className="sm:hidden">APK</span>
            </Link>
          </div>
        </div>
      </header>

      <div className="flex-1">{children}</div>

      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t grid grid-cols-5"
        style={{ backgroundColor: colors.ivory50, borderColor: colors.sage200 }}
      >
        {mobileTabs.map((tab) => {
          const active = isActive(tab.href);
          const Icon = tab.icon;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className="flex flex-col items-center justify-center min-h-[58px] px-1 py-1.5 text-xs font-semibold gap-0.5"
              style={{ color: active ? colors.forest900 : colors.sage600 }}
            >
              <Icon className="w-5 h-5" aria-hidden="true" />
              <span className="truncate max-w-full">{tab.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
