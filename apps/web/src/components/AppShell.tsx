'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Bell,
  Bookmark,
  CalendarCheck,
  CheckCheck,
  ChevronDown,
  Compass,
  Download,
  Home,
  LogIn,
  LogOut,
  Repeat,
  ShieldCheck,
  Tractor,
  User,
  UserPlus,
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

interface AppShellProps {
  initialLang: PreferredLanguage;
  children: ReactNode;
}

interface NavItem {
  href: string;
  label: string;
  icon: typeof Home;
}

function readCookieLang(): PreferredLanguage {
  if (typeof document === 'undefined') return 'en';
  const match = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${LANGUAGE_COOKIE_NAME}=`));
  return normalizeLanguage(match?.split('=')[1]);
}

export function AppShell({ initialLang, children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [lang, setLang] = useState<PreferredLanguage>(initialLang);
  const [authReady, setAuthReady] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [userName, setUserName] = useState<string | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const [modeBusy, setModeBusy] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const notifRef = useRef<HTMLDivElement | null>(null);
  const accountRef = useRef<HTMLDivElement | null>(null);
  const moreRef = useRef<HTMLDivElement | null>(null);

  const loadShellContext = useCallback(async () => {
    const supabase = createClient();
    if (!supabase) {
      setUserId(null);
      setUserName(null);
      setRole(null);
      setNotifications([]);
      setAuthReady(true);
      return;
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setUserId(null);
      setUserName(null);
      setRole(null);
      setNotifications([]);
      setAuthReady(true);
      return;
    }

    setUserId(user.id);
    const [{ data: profile }, { data: notifRows }] = await Promise.all([
      supabase
        .from('profiles')
        .select('role, full_name, preferred_language')
        .eq('id', user.id)
        .maybeSingle(),
      supabase
        .from('notifications')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
        .limit(10),
    ]);

    const resolvedRole = (profile?.role as UserRole | undefined) ?? 'farmer';
    setRole(resolvedRole);
    setUserName(
      profile?.full_name ||
        (typeof user.user_metadata?.full_name === 'string' ? user.user_metadata.full_name : null) ||
        user.email ||
        user.phone ||
        'Account'
    );
    setNotifications((notifRows as AppNotification[] | null) ?? []);
    setAuthReady(true);
  }, []);

  useEffect(() => {
    setLang(readCookieLang());
    setMoreOpen(false);
    setAccountOpen(false);
    setNotifOpen(false);
    void loadShellContext();
  }, [loadShellContext, pathname]);

  useEffect(() => {
    const supabase = createClient();
    if (!supabase) return;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      void loadShellContext();
    });
    return () => subscription.unsubscribe();
  }, [loadShellContext]);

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
      const target = event.target as Node;
      if (notifRef.current && !notifRef.current.contains(target)) {
        setNotifOpen(false);
      }
      if (accountRef.current && !accountRef.current.contains(target)) {
        setAccountOpen(false);
      }
      if (moreRef.current && !moreRef.current.contains(target)) {
        setMoreOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const unreadCount = notifications.filter((item) => !item.is_read).length;

  const handleMarkAllRead = async () => {
    if (!userId) return;
    setNotifications((prev) => prev.map((item) => ({ ...item, is_read: true })));
    const supabase = createClient();
    if (!supabase) return;
    await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', userId)
      .eq('is_read', false);
  };

  const handleToggleMode = async () => {
    if (!userId || (role !== 'farmer' && role !== 'owner')) return;
    const nextRole: 'farmer' | 'owner' = role === 'owner' ? 'farmer' : 'owner';
    const supabase = createClient();
    if (!supabase) return;
    setModeBusy(true);
    const { error } = await supabase.from('profiles').update({ role: nextRole }).eq('id', userId);
    setModeBusy(false);
    if (!error) {
      setRole(nextRole);
      setAccountOpen(false);
      router.refresh();
      router.push(nextRole === 'owner' ? '/owner/equipment' : '/explore');
    }
  };

  const handleSignOut = async () => {
    const supabase = createClient();
    if (!supabase) return;
    await supabase.auth.signOut();
    setUserId(null);
    setRole(null);
    setUserName(null);
    setNotifications([]);
    setAccountOpen(false);
    setMoreOpen(false);
    router.push('/');
    router.refresh();
  };

  // Strict auth- and role-based desktop navigation (max 4 primary links + optional Tools dropdown so navbar never overflows or scrolls)
  const navLinks: NavItem[] = [
    { href: '/', label: t(lang, 'tabHome'), icon: Home },
    { href: '/explore', label: t(lang, 'tabExplore'), icon: Compass },
  ];

  const workspaceMenuLinks: NavItem[] = [];

  if (userId) {
    navLinks.push({ href: '/bookings', label: t(lang, 'tabBookings'), icon: CalendarCheck });

    if (role === 'admin') {
      navLinks.push({ href: '/admin', label: t(lang, 'navAdmin'), icon: ShieldCheck });
      workspaceMenuLinks.push(
        { href: '/coordinator', label: t(lang, 'navCoordinator'), icon: Users },
        { href: '/owner/equipment', label: t(lang, 'navOwnerHub'), icon: Tractor },
        { href: '/owner/bookings', label: t(lang, 'ownerBookingsTitle'), icon: CalendarCheck },
        { href: '/saved', label: t(lang, 'tabSaved'), icon: Bookmark }
      );
    } else if (role === 'coordinator') {
      navLinks.push({ href: '/coordinator', label: t(lang, 'navCoordinator'), icon: Users });
    } else if (role === 'owner') {
      navLinks.push({ href: '/owner/equipment', label: t(lang, 'navOwnerHub'), icon: Tractor });
    } else {
      navLinks.push({ href: '/saved', label: t(lang, 'tabSaved'), icon: Bookmark });
    }
  }

  // Strict auth- and role-based mobile bottom tabs
  const mobileTabs: NavItem[] = !userId
    ? [
        { href: '/', label: t(lang, 'tabHome'), icon: Home },
        { href: '/explore', label: t(lang, 'tabExplore'), icon: Compass },
        { href: '/download', label: 'APK', icon: Download },
        { href: '/login', label: t(lang, 'signIn'), icon: LogIn },
      ]
    : role === 'owner'
      ? [
          { href: '/', label: t(lang, 'tabHome'), icon: Home },
          { href: '/explore', label: t(lang, 'tabExplore'), icon: Compass },
          { href: '/owner/equipment', label: t(lang, 'navOwnerHub'), icon: Tractor },
          { href: '/owner/bookings', label: t(lang, 'tabBookings'), icon: CalendarCheck },
          { href: '/onboarding', label: t(lang, 'tabProfile'), icon: User },
        ]
      : role === 'coordinator'
        ? [
            { href: '/', label: t(lang, 'tabHome'), icon: Home },
            { href: '/explore', label: t(lang, 'tabExplore'), icon: Compass },
            { href: '/coordinator', label: t(lang, 'navCoordinator'), icon: Users },
            { href: '/bookings', label: t(lang, 'tabBookings'), icon: CalendarCheck },
            { href: '/onboarding', label: t(lang, 'tabProfile'), icon: User },
          ]
        : role === 'admin'
          ? [
              { href: '/', label: t(lang, 'tabHome'), icon: Home },
              { href: '/explore', label: t(lang, 'tabExplore'), icon: Compass },
              { href: '/admin', label: t(lang, 'navAdmin'), icon: ShieldCheck },
              { href: '/coordinator', label: t(lang, 'navCoordinator'), icon: Users },
              { href: '/onboarding', label: t(lang, 'tabProfile'), icon: User },
            ]
          : [
              { href: '/', label: t(lang, 'tabHome'), icon: Home },
              { href: '/explore', label: t(lang, 'tabExplore'), icon: Compass },
              { href: '/bookings', label: t(lang, 'tabBookings'), icon: CalendarCheck },
              { href: '/saved', label: t(lang, 'tabSaved'), icon: Bookmark },
              { href: '/onboarding', label: t(lang, 'tabProfile'), icon: User },
            ];

  const isActive = (href: string) =>
    href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`);

  const isWorkspaceActive = workspaceMenuLinks.some((item) => isActive(item.href));

  const roleBadgeLabel =
    role === 'admin'
      ? t(lang, 'navAdmin')
      : role === 'coordinator'
        ? t(lang, 'navCoordinator')
        : role === 'owner'
          ? t(lang, 'roleOwner')
          : t(lang, 'roleFarmer');

  const moreMenuLabel =
    lang === 'mr' ? 'अधिक' : lang === 'hi' ? 'अधिक' : lang === 'gu' ? 'વધુ' : 'More';

  return (
    <div
      className="min-h-screen flex flex-col pb-20 md:pb-0"
      style={{ backgroundColor: colors.ivory50, color: colors.ink900 }}
    >
      <header
        className="sticky top-0 z-40 border-b backdrop-blur-md"
        style={{
          backgroundColor: 'rgba(20, 51, 38, 0.97)',
          borderColor: 'rgba(220, 229, 221, 0.16)',
          color: colors.ivory50,
        }}
      >
        <div className="mx-auto max-w-[1280px] h-16 px-3 sm:px-5 flex items-center justify-between gap-2 sm:gap-4">
          {/* Left: Brand + Clean Non-Scrolling Primary Nav */}
          <div className="flex items-center gap-3 lg:gap-5 min-w-0">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 min-h-[44px]"
              aria-label="Khetrio Home"
            >
              <img
                src="/khetrio-logo.png"
                alt="Khetrio"
                width={38}
                height={38}
                className="w-9 h-9 rounded-lg object-cover shrink-0 shadow-sm ring-1 ring-amber-400/40"
              />
              <span
                className="font-serif text-xl font-bold tracking-tight"
                style={{ color: colors.ivory50 }}
              >
                Khetrio
              </span>
            </Link>

            <nav
              className="hidden md:flex items-center gap-0.5 lg:gap-1"
              aria-label="Primary navigation"
            >
              {navLinks.map((item) => {
                const active = isActive(item.href);
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className="inline-flex items-center gap-1.5 h-10 px-2.5 lg:px-3 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
                    style={{
                      backgroundColor: active ? colors.forest700 : 'transparent',
                      color: active ? colors.gold100 : 'rgba(251, 249, 244, 0.88)',
                    }}
                  >
                    <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}

              {workspaceMenuLinks.length > 0 && (
                <div className="relative" ref={moreRef}>
                  <button
                    type="button"
                    onClick={() => {
                      setMoreOpen((open) => !open);
                      setAccountOpen(false);
                      setNotifOpen(false);
                    }}
                    aria-expanded={moreOpen}
                    aria-haspopup="menu"
                    className="inline-flex items-center gap-1.5 h-10 px-2.5 lg:px-3 rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
                    style={{
                      backgroundColor:
                        moreOpen || isWorkspaceActive ? colors.forest700 : 'transparent',
                      color:
                        moreOpen || isWorkspaceActive
                          ? colors.gold100
                          : 'rgba(251, 249, 244, 0.88)',
                    }}
                  >
                    <span>{moreMenuLabel}</span>
                    <ChevronDown className="w-3.5 h-3.5 opacity-85" aria-hidden="true" />
                  </button>

                  {moreOpen && (
                    <div
                      role="menu"
                      className="absolute left-0 mt-2 w-56 rounded-xl border shadow-xl p-1.5 z-50 space-y-0.5"
                      style={{
                        backgroundColor: colors.ivory50,
                        borderColor: colors.sage200,
                        color: colors.ink900,
                      }}
                    >
                      {workspaceMenuLinks.map((item) => {
                        const active = isActive(item.href);
                        const Icon = item.icon;
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            role="menuitem"
                            onClick={() => setMoreOpen(false)}
                            className="w-full min-h-[42px] px-3 rounded-lg flex items-center gap-2.5 text-sm font-semibold transition-colors"
                            style={{
                              backgroundColor: active ? colors.forest700 : 'transparent',
                              color: active ? colors.ivory50 : colors.ink900,
                            }}
                          >
                            <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                            <span>{item.label}</span>
                          </Link>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </nav>
          </div>

          {/* Right: Compact Utility Controls (always single row) */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Compact Download APK Icon Button */}
            <Link
              href="/download"
              title={t(lang, 'getAndroidApp')}
              aria-label={t(lang, 'getAndroidApp')}
              className="inline-flex items-center justify-center gap-1.5 h-10 px-2.5 sm:px-3 rounded-lg text-sm font-bold whitespace-nowrap shrink-0 transition-opacity hover:opacity-95"
              style={{ backgroundColor: colors.gold500, color: colors.ink900 }}
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline text-xs font-extrabold tracking-wide uppercase">
                APK
              </span>
            </Link>

            {/* Compact Language Dropdown */}
            <LanguageSwitcher currentLang={lang} onChange={setLang} compact />

            {/* Authenticated Controls OR Sign In / Sign Up */}
            {authReady && userId ? (
              <>
                {/* Notifications Bell (real Supabase notifications only) */}
                <div className="relative" ref={notifRef}>
                  <button
                    type="button"
                    onClick={() => {
                      setNotifOpen((open) => !open);
                      setAccountOpen(false);
                      setMoreOpen(false);
                    }}
                    aria-label={t(lang, 'notificationsTitle')}
                    aria-expanded={notifOpen}
                    className="relative inline-flex items-center justify-center h-10 w-10 rounded-lg border transition-colors"
                    style={{
                      backgroundColor: notifOpen ? colors.forest700 : 'rgba(255,255,255,0.06)',
                      borderColor: 'rgba(220,229,221,0.28)',
                      color: colors.ivory50,
                    }}
                  >
                    <Bell className="w-4 h-4" aria-hidden="true" />
                    {unreadCount > 0 && (
                      <span
                        className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full text-[11px] font-bold grid place-items-center tabular-nums"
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
                      className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border shadow-xl p-4 space-y-3 z-50"
                      style={{
                        backgroundColor: colors.ivory50,
                        borderColor: colors.sage200,
                        color: colors.ink900,
                      }}
                    >
                      <div
                        className="flex items-center justify-between gap-2 pb-2 border-b"
                        style={{ borderColor: colors.sage200 }}
                      >
                        <p className="text-base font-semibold">{t(lang, 'notificationsTitle')}</p>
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
                        <p className="text-sm py-4 text-center" style={{ color: colors.sage600 }}>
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

                {/* User Account Dropdown */}
                <div className="relative" ref={accountRef}>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountOpen((open) => !open);
                      setNotifOpen(false);
                      setMoreOpen(false);
                    }}
                    aria-expanded={accountOpen}
                    aria-label="Account menu"
                    className="inline-flex items-center gap-1.5 h-10 px-2.5 rounded-lg border text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
                    style={{
                      backgroundColor: accountOpen ? colors.forest700 : 'rgba(255,255,255,0.06)',
                      borderColor: 'rgba(220,229,221,0.28)',
                      color: colors.ivory50,
                    }}
                  >
                    <User className="w-4 h-4 shrink-0" style={{ color: colors.gold500 }} aria-hidden="true" />
                    <span className="hidden xl:inline max-w-[120px] truncate">{userName}</span>
                    <ChevronDown className="w-3.5 h-3.5 opacity-80" aria-hidden="true" />
                  </button>

                  {accountOpen && (
                    <div
                      role="menu"
                      className="absolute right-0 mt-2 w-60 rounded-xl border shadow-xl p-2 z-50 space-y-1"
                      style={{
                        backgroundColor: colors.ivory50,
                        borderColor: colors.sage200,
                        color: colors.ink900,
                      }}
                    >
                      <div className="px-3 py-2 border-b" style={{ borderColor: colors.sage200 }}>
                        <p className="text-sm font-bold truncate">{userName}</p>
                        <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: colors.forest700 }}>
                          {roleBadgeLabel}
                        </p>
                      </div>

                      {(role === 'farmer' || role === 'owner') && (
                        <button
                          type="button"
                          disabled={modeBusy}
                          onClick={() => void handleToggleMode()}
                          className="w-full min-h-[42px] px-3 rounded-lg flex items-center gap-2 text-sm font-semibold text-left hover:opacity-90 disabled:opacity-60"
                          style={{ backgroundColor: colors.ivory100, color: colors.forest900 }}
                        >
                          <Repeat className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>
                            {role === 'owner'
                              ? t(lang, 'switchRoleToFarmer')
                              : t(lang, 'switchRoleToOwner')}
                          </span>
                        </button>
                      )}

                      {role !== 'farmer' && (
                        <Link
                          href="/saved"
                          onClick={() => setAccountOpen(false)}
                          className="w-full min-h-[42px] px-3 rounded-lg flex items-center gap-2 text-sm font-semibold"
                          style={{ color: colors.ink900 }}
                        >
                          <Bookmark className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>{t(lang, 'tabSaved')}</span>
                        </Link>
                      )}

                      {(role === 'owner' || role === 'admin') && (
                        <Link
                          href="/owner/bookings"
                          onClick={() => setAccountOpen(false)}
                          className="w-full min-h-[42px] px-3 rounded-lg flex items-center gap-2 text-sm font-semibold"
                          style={{ color: colors.ink900 }}
                        >
                          <CalendarCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>{t(lang, 'ownerBookingsTitle')}</span>
                        </Link>
                      )}

                      {role === 'admin' && (
                        <Link
                          href="/admin"
                          onClick={() => setAccountOpen(false)}
                          className="w-full min-h-[42px] px-3 rounded-lg flex items-center gap-2 text-sm font-semibold"
                          style={{ color: colors.ink900 }}
                        >
                          <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>{t(lang, 'adminConsoleTitle')}</span>
                        </Link>
                      )}

                      <Link
                        href="/onboarding"
                        onClick={() => setAccountOpen(false)}
                        className="w-full min-h-[42px] px-3 rounded-lg flex items-center gap-2 text-sm font-semibold"
                        style={{ color: colors.ink900 }}
                      >
                        <User className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{t(lang, 'tabProfile')}</span>
                      </Link>

                      <button
                        type="button"
                        onClick={() => void handleSignOut()}
                        className="w-full min-h-[42px] px-3 rounded-lg flex items-center gap-2 text-sm font-semibold text-left"
                        style={{ color: colors.statusDanger }}
                      >
                        <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>{t(lang, 'signOut')}</span>
                      </button>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="flex items-center gap-1.5">
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 h-10 px-3 rounded-lg border text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
                  style={{
                    backgroundColor: 'rgba(255,255,255,0.06)',
                    borderColor: 'rgba(220,229,221,0.28)',
                    color: colors.ivory50,
                  }}
                >
                  <LogIn className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{t(lang, 'signIn')}</span>
                </Link>
                <Link
                  href="/login?mode=signup"
                  className="hidden sm:inline-flex items-center gap-1.5 h-10 px-3 rounded-lg text-sm font-bold whitespace-nowrap shrink-0 transition-colors"
                  style={{ backgroundColor: colors.ivory50, color: colors.forest900 }}
                >
                  <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {lang === 'mr'
                      ? 'नोंदणी करा'
                      : lang === 'hi'
                        ? 'साइन अप'
                        : lang === 'gu'
                          ? 'નોંધણી'
                          : 'Sign Up'}
                  </span>
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="flex-1">{children}</div>

      {/* Role-aware Mobile Web Bottom Navigation */}
      <nav
        aria-label="Mobile navigation"
        className={`md:hidden fixed bottom-0 inset-x-0 z-40 border-t grid shadow-[0_-4px_12px_rgba(20,51,38,0.08)] ${
          mobileTabs.length === 4 ? 'grid-cols-4' : 'grid-cols-5'
        }`}
        style={{ backgroundColor: colors.ivory50, borderColor: colors.sage200 }}
      >
        {mobileTabs.map((tab) => {
          const active = isActive(tab.href);
          const Icon = tab.icon;
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className="flex flex-col items-center justify-center min-h-[60px] px-1 py-1.5 text-[11px] font-bold gap-1"
              style={{ color: active ? colors.forest900 : colors.sage600 }}
            >
              <span
                className="inline-flex items-center justify-center w-10 h-7 rounded-lg transition-colors"
                style={{ backgroundColor: active ? colors.sage200 : 'transparent' }}
              >
                <Icon className="w-5 h-5" aria-hidden="true" />
              </span>
              <span className="truncate max-w-full">{tab.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
