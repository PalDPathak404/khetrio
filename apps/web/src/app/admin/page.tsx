'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  RefreshCw,
  Search,
  ShieldCheck,
  Tractor,
  UserCheck,
  Users,
} from 'lucide-react';
import { t, type PreferredLanguage, type UserRole } from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
import { LANGUAGE_CHANGE_EVENT } from '@/components/LanguageSwitcher';
import { LANGUAGE_COOKIE_NAME, normalizeLanguage } from '@/lib/language';
import { createClient } from '@/lib/supabase/client';

type ProfileRow = {
  id: string;
  role: UserRole;
  full_name: string;
  village: string | null;
  taluka: string | null;
  district: string | null;
  owner_verified_at: string | null;
  created_at: string;
};

type EquipmentRow = {
  id: string;
  owner_id: string;
  title: string;
  brand_model: string;
  village: string;
  equipment_verified_at: string | null;
  is_active: boolean;
};

type ReportRow = {
  id: string;
  booking_id: string | null;
  equipment_id: string | null;
  reporter_id: string;
  reason_code: string;
  details: string | null;
  status: string;
  created_at: string;
};

type Metrics = {
  farmers: number;
  owners: number;
  coordinators: number;
  equipment: number;
  pending: number;
  completed: number;
};

type RoleFilter = 'all' | UserRole;

const ALL_ROLES: UserRole[] = ['farmer', 'owner', 'coordinator', 'admin'];

function readLanguage(): PreferredLanguage {
  if (typeof document === 'undefined') return 'gu';
  const value = document.cookie
    .split('; ')
    .find((row) => row.startsWith(`${LANGUAGE_COOKIE_NAME}=`));
  return normalizeLanguage(value?.split('=')[1]);
}

function getRoleLabel(lang: PreferredLanguage, role: UserRole): string {
  switch (role) {
    case 'admin':
      return t(lang, 'navAdmin');
    case 'coordinator':
      return t(lang, 'navCoordinator');
    case 'owner':
      return t(lang, 'roleOwner');
    case 'farmer':
    default:
      return t(lang, 'roleFarmer');
  }
}

function getRoleBadgeStyle(role: UserRole): { backgroundColor: string; color: string; borderColor: string } {
  switch (role) {
    case 'admin':
      return {
        backgroundColor: colors.forest900,
        color: colors.gold100,
        borderColor: colors.forest700,
      };
    case 'coordinator':
      return {
        backgroundColor: colors.gold100,
        color: colors.forest900,
        borderColor: colors.gold500,
      };
    case 'owner':
      return {
        backgroundColor: colors.sage200,
        color: colors.forest900,
        borderColor: colors.sage600,
      };
    case 'farmer':
    default:
      return {
        backgroundColor: colors.ivory50,
        color: colors.ink900,
        borderColor: colors.sage200,
      };
  }
}

export default function AdminPage() {
  const [lang, setLang] = useState<PreferredLanguage>('gu');
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);

  const [allUsers, setAllUsers] = useState<ProfileRow[]>([]);
  const [draftRoles, setDraftRoles] = useState<Record<string, UserRole>>({});
  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<RoleFilter>('all');

  const [owners, setOwners] = useState<ProfileRow[]>([]);
  const [equipment, setEquipment] = useState<EquipmentRow[]>([]);
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [metrics, setMetrics] = useState<Metrics>({
    farmers: 0,
    owners: 0,
    coordinators: 0,
    equipment: 0,
    pending: 0,
    completed: 0,
  });

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reviewNote, setReviewNote] = useState('');

  const load = useCallback(async () => {
    const supabase = createClient();
    if (!supabase) {
      setLoading(false);
      return;
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setCurrentUserId(null);
      setIsAdmin(false);
      setLoading(false);
      return;
    }

    setCurrentUserId(user.id);

    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('id,role')
      .eq('id', user.id)
      .maybeSingle();

    if (profileError) {
      setError(profileError.message);
      setLoading(false);
      return;
    }

    if (profile?.role !== 'admin') {
      setIsAdmin(false);
      setLoading(false);
      return;
    }

    setIsAdmin(true);

    const [
      usersResult,
      ownersResult,
      equipmentResult,
      reportsResult,
      farmersCount,
      ownersCount,
      coordinatorsCount,
      equipmentCount,
      pendingCount,
      completedCount,
    ] = await Promise.all([
      supabase
        .from('profiles')
        .select('id,role,full_name,village,taluka,district,owner_verified_at,created_at')
        .order('created_at', { ascending: false })
        .limit(200),
      supabase
        .from('profiles')
        .select('id,role,full_name,village,taluka,district,owner_verified_at,created_at')
        .eq('role', 'owner')
        .is('owner_verified_at', null)
        .order('created_at', { ascending: true }),
      supabase
        .from('equipment')
        .select('id,owner_id,title,brand_model,village,equipment_verified_at,is_active')
        .is('equipment_verified_at', null)
        .order('created_at', { ascending: true }),
      supabase
        .from('reports')
        .select('id,booking_id,equipment_id,reporter_id,reason_code,details,status,created_at')
        .in('status', ['open', 'reviewing'])
        .order('created_at', { ascending: true }),
      supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'farmer'),
      supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'owner'),
      supabase
        .from('profiles')
        .select('id', { count: 'exact', head: true })
        .eq('role', 'coordinator'),
      supabase.from('equipment').select('id', { count: 'exact', head: true }).eq('is_active', true),
      supabase.from('bookings').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      supabase
        .from('bookings')
        .select('id', { count: 'exact', head: true })
        .eq('status', 'completed'),
    ]);

    const firstError = [
      usersResult,
      ownersResult,
      equipmentResult,
      reportsResult,
      farmersCount,
      ownersCount,
      coordinatorsCount,
      equipmentCount,
      pendingCount,
      completedCount,
    ].find((result) => result.error)?.error;

    if (firstError) setError(firstError.message);

    const loadedUsers = (usersResult.data ?? []) as ProfileRow[];
    setAllUsers(loadedUsers);
    setDraftRoles(
      loadedUsers.reduce<Record<string, UserRole>>((acc, row) => {
        acc[row.id] = row.role;
        return acc;
      }, {})
    );

    setOwners((ownersResult.data ?? []) as ProfileRow[]);
    setEquipment((equipmentResult.data ?? []) as EquipmentRow[]);
    setReports((reportsResult.data ?? []) as ReportRow[]);
    setMetrics({
      farmers: farmersCount.count ?? 0,
      owners: ownersCount.count ?? 0,
      coordinators: coordinatorsCount.count ?? 0,
      equipment: equipmentCount.count ?? 0,
      pending: pendingCount.count ?? 0,
      completed: completedCount.count ?? 0,
    });
    setLoading(false);
  }, []);

  useEffect(() => {
    setLang(readLanguage());
    const onLang = (ev: Event) => {
      const detail = (ev as CustomEvent<PreferredLanguage>).detail;
      if (detail) setLang(detail);
    };
    window.addEventListener(LANGUAGE_CHANGE_EVENT, onLang);
    void load();
    return () => window.removeEventListener(LANGUAGE_CHANGE_EVENT, onLang);
  }, [load]);

  const roleCounts = useMemo(() => {
    const counts: Record<RoleFilter, number> = {
      all: allUsers.length,
      farmer: 0,
      owner: 0,
      coordinator: 0,
      admin: 0,
    };
    for (const user of allUsers) {
      if (user.role in counts) {
        counts[user.role] += 1;
      }
    }
    return counts;
  }, [allUsers]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return allUsers.filter((row) => {
      if (roleFilter !== 'all' && row.role !== roleFilter) return false;
      if (!q) return true;
      const haystack = [row.full_name, row.village ?? '', row.taluka ?? '', row.district ?? '', row.role]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [allUsers, roleFilter, userSearch]);

  const handleUpdateUserRole = async (targetUser: ProfileRow) => {
    const nextRole = draftRoles[targetUser.id];
    if (!nextRole || nextRole === targetUser.role) return;
    if (targetUser.id === currentUserId) return;

    const supabase = createClient();
    if (!supabase) return;

    setBusyId(`role-${targetUser.id}`);
    setError(null);
    setNotice(null);

    const { error: updateError } = await supabase
      .from('profiles')
      .update({ role: nextRole })
      .eq('id', targetUser.id);

    setBusyId(null);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    setNotice(
      lang === 'gu'
        ? `${targetUser.full_name} ની ભૂમિકા "${getRoleLabel(lang, nextRole)}" તરીકે અપડેટ કરવામાં આવી.`
        : lang === 'hi'
          ? `${targetUser.full_name} की भूमिका "${getRoleLabel(lang, nextRole)}" में अपडेट की गई।`
          : `Updated ${targetUser.full_name} to ${getRoleLabel(lang, nextRole)}.`
    );
    await load();
  };

  const verifyOwner = async (ownerId: string) => {
    const supabase = createClient();
    if (!supabase) return;
    const evidence = reviewNote.trim();
    if (evidence.length < 10) {
      setError(t(lang, 'adminReviewNoteHint'));
      return;
    }
    setBusyId(ownerId);
    setError(null);
    setNotice(null);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setBusyId(null);
      setError(t(lang, 'signIn'));
      return;
    }
    const { error: updateError } = await supabase.from('trust_verifications').insert({
      user_id: ownerId,
      equipment_id: null,
      verification_type: 'owner_profile',
      evidence_summary: evidence,
      reviewer_note: evidence,
      status: 'approved',
      reviewed_by: user.id,
      reviewed_at: new Date().toISOString(),
    });
    setBusyId(null);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setReviewNote('');
    setNotice(t(lang, 'ownerVerified'));
    await load();
  };

  const verifyEquipment = async (equipmentId: string) => {
    const supabase = createClient();
    if (!supabase) return;
    const evidence = reviewNote.trim();
    if (evidence.length < 10) {
      setError(t(lang, 'adminReviewNoteHint'));
      return;
    }
    setBusyId(equipmentId);
    setError(null);
    setNotice(null);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      setBusyId(null);
      setError(t(lang, 'signIn'));
      return;
    }
    const listing = equipment.find((item) => item.id === equipmentId);
    if (!listing) {
      setBusyId(null);
      setError(t(lang, 'equipmentNotFound'));
      return;
    }
    const { error: updateError } = await supabase.from('trust_verifications').insert({
      user_id: listing.owner_id,
      equipment_id: equipmentId,
      verification_type: 'equipment_listing',
      evidence_summary: evidence,
      reviewer_note: evidence,
      status: 'approved',
      reviewed_by: user.id,
      reviewed_at: new Date().toISOString(),
    });
    setBusyId(null);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setReviewNote('');
    setNotice(t(lang, 'equipmentVerified'));
    await load();
  };

  const updateReport = async (reportId: string, status: 'resolved' | 'dismissed') => {
    const supabase = createClient();
    if (!supabase) return;
    setBusyId(reportId);
    setError(null);
    setNotice(null);
    const { error: updateError } = await supabase
      .from('reports')
      .update({ status })
      .eq('id', reportId);
    setBusyId(null);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setNotice(t(lang, 'reportResolved'));
    await load();
  };

  const cardStyle = { backgroundColor: colors.ivory100, borderColor: colors.sage200 };
  const buttonStyle = { backgroundColor: colors.forest700, color: colors.ivory50 };

  const teamSectionTitle =
    lang === 'gu'
      ? 'વપરાશકર્તાઓ અને ભૂમિકા વ્યવસ્થાપન'
      : lang === 'hi'
        ? 'उपयोगकर्ता और भूमिका प्रबंधन'
        : 'User & Role Management';

  const teamSectionSubtitle =
    lang === 'gu'
      ? 'કોઈપણ નોંધાયેલ ખાતાને સીધા અહીંથી ખેડૂત, માલિક, કોઓર્ડિનેટર અથવા એડમિન ઍક્સેસ આપો.'
      : lang === 'hi'
        ? 'किसी भी पंजीकृत खाते को यहीं से किसान, मालिक, कोऑर्डिनेटर या एडमिन भूमिका दें।'
        : 'Assign or update Farmer, Owner, Coordinator, and Admin access for registered users directly here.';

  const searchPlaceholder =
    lang === 'gu'
      ? 'નામ, ગામ અથવા તાલુકા દ્વારા શોધો...'
      : lang === 'hi'
        ? 'नाम, गांव या तालुका से खोजें...'
        : 'Search by name, village, or taluka...';

  const saveRoleLabel =
    lang === 'gu' ? 'સાચવો' : lang === 'hi' ? 'अपडेट करें' : 'Save Role';

  return (
    <main
      className="min-h-screen px-4 py-8 sm:px-6"
      style={{ backgroundColor: colors.ivory50, color: colors.ink900 }}
    >
      <div className="mx-auto max-w-6xl space-y-6">
        <header
          className="rounded-xl border p-6"
          style={{
            backgroundColor: colors.forest900,
            borderColor: colors.forest700,
            color: colors.ivory50,
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p
                className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider"
                style={{ color: colors.gold500 }}
              >
                <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                <span>Khetrio · Gujarat</span>
              </p>
              <h1 className="mt-1 text-2xl font-bold sm:text-3xl">
                {t(lang, 'adminConsoleTitle')}
              </h1>
            </div>
            <div className="flex items-center gap-2">
              {!loading && isAdmin && (
                <button
                  type="button"
                  onClick={() => void load()}
                  className="min-h-[44px] inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold"
                  style={{
                    backgroundColor: 'rgba(255,255,255,0.08)',
                    borderColor: 'rgba(220,229,221,0.32)',
                    color: colors.ivory50,
                  }}
                >
                  <RefreshCw className="w-4 h-4" aria-hidden="true" />
                  <span>{lang === 'gu' ? 'રીફ્રેશ' : lang === 'hi' ? 'रिफ्रेश' : 'Refresh'}</span>
                </button>
              )}
              <Link
                href="/"
                className="min-h-[44px] inline-flex items-center rounded-lg border px-4 py-2 text-sm font-semibold"
                style={{ borderColor: colors.sage600, color: colors.ivory50 }}
              >
                {t(lang, 'backHome')}
              </Link>
            </div>
          </div>
        </header>

        {error && (
          <p
            role="alert"
            className="rounded-xl p-4 text-base font-medium"
            style={{ backgroundColor: colors.statusDangerBg, color: colors.statusDanger }}
          >
            {error}
          </p>
        )}

        {notice && (
          <p
            role="status"
            className="rounded-xl p-4 text-base font-medium flex items-center gap-2"
            style={{ backgroundColor: colors.statusSuccessBg, color: colors.statusSuccess }}
          >
            <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
            <span>{notice}</span>
          </p>
        )}

        {loading ? (
          <div
            aria-label="Loading admin console"
            className="h-48 animate-pulse rounded-xl border"
            style={cardStyle}
          />
        ) : !isAdmin ? (
          <section className="space-y-4 rounded-xl border p-6" style={cardStyle}>
            <h2 className="text-xl font-semibold">{t(lang, 'adminAccessRequired')}</h2>
            <p className="text-base" style={{ color: colors.sage600 }}>
              {t(lang, 'adminAccessBody')}
            </p>
            <Link
              href="/login"
              className="min-h-[48px] inline-flex items-center rounded-lg px-5 py-2.5 font-semibold"
              style={buttonStyle}
            >
              {t(lang, 'signIn')}
            </Link>
          </section>
        ) : (
          <>
            {/* Platform Metrics */}
            <section className="space-y-3">
              <h2 className="text-xl font-bold">{t(lang, 'platformMetrics')}</h2>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {[
                  [t(lang, 'farmers'), metrics.farmers],
                  [t(lang, 'owners'), metrics.owners],
                  [t(lang, 'navCoordinator'), metrics.coordinators],
                  [t(lang, 'activeEquipment'), metrics.equipment],
                  [t(lang, 'pendingRequests'), metrics.pending],
                  [t(lang, 'completedBookings'), metrics.completed],
                ].map(([label, value]) => (
                  <article key={String(label)} className="rounded-xl border p-4" style={cardStyle}>
                    <p className="text-sm font-medium" style={{ color: colors.sage600 }}>
                      {label}
                    </p>
                    <p className="mt-1 text-2xl font-bold tabular-nums">{value}</p>
                  </article>
                ))}
              </div>
            </section>

            {/* In-App User & Role Management */}
            <section className="rounded-xl border p-5 sm:p-6 space-y-5" style={cardStyle}>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1">
                  <h2 className="text-xl font-bold flex items-center gap-2">
                    <Users className="w-5 h-5" style={{ color: colors.forest700 }} aria-hidden="true" />
                    <span>{teamSectionTitle}</span>
                  </h2>
                  <p className="text-sm sm:text-base" style={{ color: colors.sage600 }}>
                    {teamSectionSubtitle}
                  </p>
                </div>

                {/* Search Input */}
                <div className="relative w-full sm:w-72">
                  <Search
                    className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    style={{ color: colors.sage600 }}
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={userSearch}
                    onChange={(event) => setUserSearch(event.target.value)}
                    placeholder={searchPlaceholder}
                    aria-label={searchPlaceholder}
                    className="w-full min-h-[44px] pl-9 pr-3 rounded-lg border text-base"
                    style={{
                      backgroundColor: colors.ivory50,
                      borderColor: colors.sage600,
                      color: colors.ink900,
                    }}
                  />
                </div>
              </div>

              {/* Role Filter Bar */}
              <div className="flex flex-wrap gap-2">
                {(['all', 'farmer', 'owner', 'coordinator', 'admin'] as const).map((filterKey) => {
                  const active = roleFilter === filterKey;
                  const label =
                    filterKey === 'all'
                      ? lang === 'gu'
                        ? 'બધા'
                        : lang === 'hi'
                          ? 'सभी'
                          : 'All'
                      : getRoleLabel(lang, filterKey);
                  return (
                    <button
                      key={filterKey}
                      type="button"
                      onClick={() => setRoleFilter(filterKey)}
                      className="min-h-[40px] px-3.5 rounded-lg border text-sm font-semibold transition-colors tabular-nums"
                      style={{
                        backgroundColor: active ? colors.forest900 : colors.ivory50,
                        borderColor: active ? colors.forest900 : colors.sage200,
                        color: active ? colors.ivory50 : colors.ink900,
                      }}
                    >
                      {label} ({roleCounts[filterKey]})
                    </button>
                  );
                })}
              </div>

              {/* Users List */}
              {filteredUsers.length === 0 ? (
                <p className="py-6 text-center text-base" style={{ color: colors.sage600 }}>
                  {lang === 'gu'
                    ? 'કોઈ વપરાશકર્તા મળ્યા નથી.'
                    : lang === 'hi'
                      ? 'कोई उपयोगकर्ता नहीं मिला।'
                      : 'No users match your search.'}
                </p>
              ) : (
                <ul className="divide-y" style={{ borderColor: colors.sage200 }}>
                  {filteredUsers.map((row) => {
                    const isSelf = row.id === currentUserId;
                    const selectedRole = draftRoles[row.id] ?? row.role;
                    const hasChanged = selectedRole !== row.role;
                    const badgeStyle = getRoleBadgeStyle(row.role);
                    const locationParts = [row.village, row.taluka, row.district].filter(Boolean);

                    return (
                      <li
                        key={row.id}
                        className="py-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="text-base font-bold truncate">{row.full_name}</p>
                            <span
                              className="inline-flex items-center px-2.5 py-0.5 rounded-md border text-xs font-bold uppercase tracking-wide"
                              style={badgeStyle}
                            >
                              {getRoleLabel(lang, row.role)}
                            </span>
                            {row.owner_verified_at && (
                              <span
                                className="inline-flex items-center gap-1 text-xs font-semibold"
                                style={{ color: colors.forest700 }}
                              >
                                <BadgeCheck className="w-4 h-4" aria-hidden="true" />
                                <span>{t(lang, 'verifiedBadge')}</span>
                              </span>
                            )}
                            {isSelf && (
                              <span
                                className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold"
                                style={{
                                  backgroundColor: colors.sage200,
                                  color: colors.forest900,
                                }}
                              >
                                {lang === 'gu' ? 'તમે' : lang === 'hi' ? 'आप' : 'You'}
                              </span>
                            )}
                          </div>
                          <p className="text-sm" style={{ color: colors.sage600 }}>
                            {locationParts.length > 0 ? locationParts.join(' · ') : '—'}
                          </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <select
                            aria-label={`Role for ${row.full_name}`}
                            disabled={isSelf || busyId === `role-${row.id}`}
                            value={selectedRole}
                            onChange={(event) =>
                              setDraftRoles((prev) => ({
                                ...prev,
                                [row.id]: event.target.value as UserRole,
                              }))
                            }
                            className="min-h-[44px] rounded-lg border px-3 py-2 text-sm font-semibold disabled:opacity-60"
                            style={{
                              backgroundColor: colors.ivory50,
                              borderColor: colors.sage600,
                              color: colors.ink900,
                            }}
                          >
                            {ALL_ROLES.map((r) => (
                              <option key={r} value={r}>
                                {getRoleLabel(lang, r)}
                              </option>
                            ))}
                          </select>

                          <button
                            type="button"
                            disabled={isSelf || !hasChanged || busyId === `role-${row.id}`}
                            onClick={() => void handleUpdateUserRole(row)}
                            className="min-h-[44px] rounded-lg px-4 py-2 text-sm font-bold disabled:opacity-45 transition-opacity"
                            style={buttonStyle}
                          >
                            {busyId === `role-${row.id}` ? t(lang, 'saving') : saveRoleLabel}
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Trust Verification Review Note */}
            <section className="rounded-xl border p-5 space-y-2" style={cardStyle}>
              <label htmlFor="admin-review-note" className="block text-base font-bold">
                {t(lang, 'adminReviewNoteLabel')}
              </label>
              <p className="text-sm" style={{ color: colors.sage600 }}>
                {t(lang, 'adminReviewNoteHint')}
              </p>
              <textarea
                id="admin-review-note"
                value={reviewNote}
                onChange={(event) => setReviewNote(event.target.value)}
                minLength={10}
                maxLength={500}
                required
                rows={2}
                className="w-full rounded-lg border p-3 text-base"
                style={{
                  backgroundColor: colors.ivory50,
                  borderColor: colors.sage600,
                  color: colors.ink900,
                }}
              />
            </section>

            {/* Pending Owners & Pending Equipment Verification */}
            <section className="grid gap-4 lg:grid-cols-2">
              <article className="rounded-xl border p-5" style={cardStyle}>
                <h2 className="text-xl font-bold flex items-center gap-2">
                  <UserCheck className="w-5 h-5" style={{ color: colors.forest700 }} aria-hidden="true" />
                  <span>
                    {t(lang, 'pendingOwners')} <span className="text-sm tabular-nums">({owners.length})</span>
                  </span>
                </h2>
                {owners.length === 0 ? (
                  <p className="mt-3 text-base" style={{ color: colors.sage600 }}>
                    {t(lang, 'noPendingReview')}
                  </p>
                ) : (
                  <ul className="mt-3 divide-y" style={{ borderColor: colors.sage200 }}>
                    {owners.map((owner) => (
                      <li
                        key={owner.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                      >
                        <div>
                          <p className="font-semibold">{owner.full_name}</p>
                          <p className="text-sm" style={{ color: colors.sage600 }}>
                            {owner.village ?? '—'}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={busyId === owner.id || reviewNote.trim().length < 10}
                          onClick={() => void verifyOwner(owner.id)}
                          className="min-h-[44px] rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50"
                          style={buttonStyle}
                        >
                          {t(lang, 'verifyOwner')}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </article>

              <article className="rounded-xl border p-5" style={cardStyle}>
                <h2 className="text-xl font-bold flex items-center gap-2">
                  <Tractor className="w-5 h-5" style={{ color: colors.forest700 }} aria-hidden="true" />
                  <span>
                    {t(lang, 'pendingEquipment')}{' '}
                    <span className="text-sm tabular-nums">({equipment.length})</span>
                  </span>
                </h2>
                {equipment.length === 0 ? (
                  <p className="mt-3 text-base" style={{ color: colors.sage600 }}>
                    {t(lang, 'noPendingReview')}
                  </p>
                ) : (
                  <ul className="mt-3 divide-y" style={{ borderColor: colors.sage200 }}>
                    {equipment.map((item) => (
                      <li
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3"
                      >
                        <div>
                          <p className="font-semibold">{item.title}</p>
                          <p className="text-sm" style={{ color: colors.sage600 }}>
                            {item.brand_model} · {item.village}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={busyId === item.id || reviewNote.trim().length < 10}
                          onClick={() => void verifyEquipment(item.id)}
                          className="min-h-[44px] rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50"
                          style={buttonStyle}
                        >
                          {t(lang, 'verifyEquipment')}
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            </section>

            {/* Open Reports */}
            <section className="rounded-xl border p-5" style={cardStyle}>
              <h2 className="text-xl font-bold flex items-center gap-2">
                <AlertTriangle className="w-5 h-5" style={{ color: colors.gold500 }} aria-hidden="true" />
                <span>
                  {t(lang, 'openReports')}{' '}
                  <span className="text-sm tabular-nums">({reports.length})</span>
                </span>
              </h2>
              {reports.length === 0 ? (
                <p className="mt-3 text-base" style={{ color: colors.sage600 }}>
                  {t(lang, 'noPendingReview')}
                </p>
              ) : (
                <ul className="mt-3 divide-y" style={{ borderColor: colors.sage200 }}>
                  {reports.map((report) => (
                    <li key={report.id} className="space-y-2 py-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="font-semibold">
                            {report.reason_code} · {report.status}
                          </p>
                          <p className="text-sm" style={{ color: colors.sage600 }}>
                            Booking {report.booking_id ?? '—'} · Equipment{' '}
                            {report.equipment_id ?? '—'}
                          </p>
                          {report.details && <p className="mt-1 text-base">{report.details}</p>}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            disabled={busyId === report.id}
                            onClick={() => void updateReport(report.id, 'resolved')}
                            className="min-h-[44px] rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50"
                            style={buttonStyle}
                          >
                            {t(lang, 'resolveReport')}
                          </button>
                          <button
                            type="button"
                            disabled={busyId === report.id}
                            onClick={() => void updateReport(report.id, 'dismissed')}
                            className="min-h-[44px] rounded-lg border px-4 py-2 text-sm font-semibold disabled:opacity-50"
                            style={{
                              backgroundColor: colors.ivory50,
                              borderColor: colors.sage600,
                              color: colors.ink900,
                            }}
                          >
                            {t(lang, 'dismissReport')}
                          </button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
