'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { t, type PreferredLanguage } from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
import { LANGUAGE_CHANGE_EVENT } from '@/components/LanguageSwitcher';
import { LANGUAGE_COOKIE_NAME, normalizeLanguage } from '@/lib/language';
import { createClient } from '@/lib/supabase/client';

type ProfileRow = { id: string; role: string; full_name: string; email?: string; village: string | null; owner_verified_at: string | null };
type EquipmentRow = { id: string; owner_id: string; title: string; brand_model: string; village: string; equipment_verified_at: string | null; is_active: boolean };
type ReportRow = { id: string; booking_id: string | null; equipment_id: string | null; reporter_id: string; reason_code: string; details: string | null; status: string; created_at: string };
type Metrics = { farmers: number; owners: number; equipment: number; pending: number; accepted: number; completed: number };

function readLanguage(): PreferredLanguage {
  const value = document.cookie.split('; ').find((row) => row.startsWith(`${LANGUAGE_COOKIE_NAME}=`));
  return normalizeLanguage(value?.split('=')[1]);
}

export default function AdminPage() {
  const [lang, setLang] = useState<PreferredLanguage>('gu');
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [owners, setOwners] = useState<ProfileRow[]>([]);
  const [equipment, setEquipment] = useState<EquipmentRow[]>([]);
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [metrics, setMetrics] = useState<Metrics>({ farmers: 0, owners: 0, equipment: 0, pending: 0, accepted: 0, completed: 0 });
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reviewNote, setReviewNote] = useState('');

  const load = useCallback(async () => {
    const supabase = createClient();
    if (!supabase) { setLoading(false); return; }
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setLoading(false); return; }
    const { data: profile, error: profileError } = await supabase.from('profiles').select('id,role').eq('id', user.id).maybeSingle();
    if (profileError) { setError(profileError.message); setLoading(false); return; }
    if (profile?.role !== 'admin') { setIsAdmin(false); setLoading(false); return; }
    setIsAdmin(true);

    const [ownersResult, equipmentResult, reportsResult, farmersCount, ownersCount, equipmentCount, pendingCount, acceptedCount, completedCount] = await Promise.all([
      supabase.from('profiles').select('id,role,full_name,village,owner_verified_at').eq('role', 'owner').is('owner_verified_at', null).order('created_at', { ascending: true }),
      supabase.from('equipment').select('id,owner_id,title,brand_model,village,equipment_verified_at,is_active').is('equipment_verified_at', null).order('created_at', { ascending: true }),
      supabase.from('reports').select('id,booking_id,equipment_id,reporter_id,reason_code,details,status,created_at').in('status', ['open', 'reviewing']).order('created_at', { ascending: true }),
      supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'farmer'),
      supabase.from('profiles').select('id', { count: 'exact', head: true }).eq('role', 'owner'),
      supabase.from('equipment').select('id', { count: 'exact', head: true }).eq('is_active', true),
      supabase.from('bookings').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
      supabase.from('bookings').select('id', { count: 'exact', head: true }).eq('status', 'accepted'),
      supabase.from('bookings').select('id', { count: 'exact', head: true }).eq('status', 'completed'),
    ]);
    const firstError = [ownersResult, equipmentResult, reportsResult, farmersCount, ownersCount, equipmentCount, pendingCount, acceptedCount, completedCount].find((result) => result.error)?.error;
    if (firstError) setError(firstError.message);
    setOwners((ownersResult.data ?? []) as ProfileRow[]);
    setEquipment((equipmentResult.data ?? []) as EquipmentRow[]);
    setReports((reportsResult.data ?? []) as ReportRow[]);
    setMetrics({ farmers: farmersCount.count ?? 0, owners: ownersCount.count ?? 0, equipment: equipmentCount.count ?? 0, pending: pendingCount.count ?? 0, accepted: acceptedCount.count ?? 0, completed: completedCount.count ?? 0 });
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

  const verifyOwner = async (ownerId: string) => {
    const supabase = createClient(); if (!supabase) return;
    const evidence = reviewNote.trim();
    if (evidence.length < 10) { setError(t(lang, 'adminReviewNoteHint')); return; }
    setBusyId(ownerId); setError(null); setNotice(null);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setBusyId(null); setError(t(lang, 'signIn')); return; }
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
    if (updateError) { setError(updateError.message); return; }
    setReviewNote(''); setNotice(t(lang, 'ownerVerified')); await load();
  };

  const verifyEquipment = async (equipmentId: string) => {
    const supabase = createClient(); if (!supabase) return;
    const evidence = reviewNote.trim();
    if (evidence.length < 10) { setError(t(lang, 'adminReviewNoteHint')); return; }
    setBusyId(equipmentId); setError(null); setNotice(null);
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setBusyId(null); setError(t(lang, 'signIn')); return; }
    const listing = equipment.find((item) => item.id === equipmentId);
    if (!listing) { setBusyId(null); setError(t(lang, 'equipmentNotFound')); return; }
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
    if (updateError) { setError(updateError.message); return; }
    setReviewNote(''); setNotice(t(lang, 'equipmentVerified')); await load();
  };

  const updateReport = async (reportId: string, status: 'resolved' | 'dismissed') => {
    const supabase = createClient(); if (!supabase) return;
    setBusyId(reportId); setError(null); setNotice(null);
    const { error: updateError } = await supabase.from('reports').update({ status }).eq('id', reportId);
    setBusyId(null);
    if (updateError) { setError(updateError.message); return; }
    setNotice(t(lang, 'reportResolved')); await load();
  };

  const cardStyle = { backgroundColor: colors.ivory100, borderColor: colors.sage200 };
  const buttonStyle = { backgroundColor: colors.forest700, color: colors.ivory50 };

  return <main className="min-h-screen px-4 py-8 sm:px-6" style={{ backgroundColor: colors.ivory50, color: colors.ink900 }}>
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="rounded-xl border p-6" style={{ backgroundColor: colors.forest900, borderColor: colors.forest700, color: colors.ivory50 }}>
        <div className="flex flex-wrap items-center justify-between gap-4"><div><h1 className="text-2xl font-semibold">{t(lang, 'adminConsoleTitle')}</h1><p className="mt-1 text-base" style={{ color: colors.sage200 }}>Khetrio · Gujarat</p></div><Link href="/" className="min-h-[44px] inline-flex items-center rounded-lg border px-4 py-2" style={{ borderColor: colors.sage600 }}>{t(lang, 'backHome')}</Link></div>
      </header>
      {error && <p role="alert" className="rounded-xl p-4" style={{ backgroundColor: colors.statusDangerBg, color: colors.statusDanger }}>{error}</p>}
      {notice && <p role="status" className="rounded-xl p-4" style={{ backgroundColor: colors.statusSuccessBg, color: colors.statusSuccess }}>{notice}</p>}
      {loading ? <div aria-label="Loading admin console" className="h-48 animate-pulse rounded-xl border" style={cardStyle} /> : !isAdmin ? <section className="space-y-3 rounded-xl border p-6" style={cardStyle}><h2 className="text-xl font-semibold">{t(lang, 'adminAccessRequired')}</h2><p>{t(lang, 'adminAccessBody')}</p><Link href="/login" className="min-h-[48px] inline-flex items-center rounded-lg px-4 py-2 font-semibold" style={buttonStyle}>{t(lang, 'signIn')}</Link></section> : <>
        <section className="space-y-4"><h2 className="text-xl font-semibold">{t(lang, 'platformMetrics')}</h2><div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">{[[t(lang,'farmers'),metrics.farmers],[t(lang,'owners'),metrics.owners],[t(lang,'activeEquipment'),metrics.equipment],[t(lang,'pendingRequests'),metrics.pending],[t(lang,'acceptedBookings'),metrics.accepted],[t(lang,'completedBookings'),metrics.completed]].map(([label,value])=><article key={String(label)} className="rounded-xl border p-4" style={cardStyle}><p className="text-sm" style={{color:colors.sage600}}>{label}</p><p className="mt-1 text-2xl font-semibold">{value}</p></article>)}</div></section>
        <section className="rounded-xl border p-5 space-y-2" style={cardStyle}><label htmlFor="admin-review-note" className="block text-base font-semibold">{t(lang,'adminReviewNoteLabel')}</label><p className="text-sm" style={{color:colors.sage600}}>{t(lang,'adminReviewNoteHint')}</p><textarea id="admin-review-note" value={reviewNote} onChange={(event)=>setReviewNote(event.target.value)} minLength={10} maxLength={500} required rows={2} className="w-full rounded-lg border p-3 text-base" style={{backgroundColor:colors.ivory50,borderColor:colors.sage600,color:colors.ink900}} /></section>
        <section className="grid gap-4 lg:grid-cols-2"><article className="rounded-xl border p-5" style={cardStyle}><h2 className="text-xl font-semibold">{t(lang,'pendingOwners')} <span className="text-sm">({owners.length})</span></h2>{owners.length===0?<p className="mt-3 text-base">{t(lang,'noPendingReview')}</p>:<ul className="mt-3 divide-y" style={{borderColor:colors.sage200}}>{owners.map(owner=><li key={owner.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="font-semibold">{owner.full_name}</p><p className="text-sm" style={{color:colors.sage600}}>{owner.village ?? '—'}</p></div><button type="button" disabled={busyId===owner.id || reviewNote.trim().length<10} onClick={()=>void verifyOwner(owner.id)} className="min-h-[48px] rounded-lg px-4 py-2 font-semibold disabled:opacity-60" style={buttonStyle}>{t(lang,'verifyOwner')}</button></li>)}</ul>}</article>
          <article className="rounded-xl border p-5" style={cardStyle}><h2 className="text-xl font-semibold">{t(lang,'pendingEquipment')} <span className="text-sm">({equipment.length})</span></h2>{equipment.length===0?<p className="mt-3 text-base">{t(lang,'noPendingReview')}</p>:<ul className="mt-3 divide-y" style={{borderColor:colors.sage200}}>{equipment.map(item=><li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="font-semibold">{item.title}</p><p className="text-sm" style={{color:colors.sage600}}>{item.brand_model} · {item.village}</p></div><button type="button" disabled={busyId===item.id || reviewNote.trim().length<10} onClick={()=>void verifyEquipment(item.id)} className="min-h-[48px] rounded-lg px-4 py-2 font-semibold disabled:opacity-60" style={buttonStyle}>{t(lang,'verifyEquipment')}</button></li>)}</ul>}</article></section>
        <section className="rounded-xl border p-5" style={cardStyle}><h2 className="text-xl font-semibold">{t(lang,'openReports')} <span className="text-sm">({reports.length})</span></h2>{reports.length===0?<p className="mt-3 text-base">{t(lang,'noPendingReview')}</p>:<ul className="mt-3 divide-y" style={{borderColor:colors.sage200}}>{reports.map(report=><li key={report.id} className="space-y-2 py-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold">{report.reason_code} · {report.status}</p><p className="text-sm" style={{color:colors.sage600}}>Booking {report.booking_id ?? '—'} · Equipment {report.equipment_id ?? '—'}</p>{report.details&&<p className="mt-1">{report.details}</p>}</div><div className="flex flex-wrap gap-2"><button type="button" disabled={busyId===report.id} onClick={()=>void updateReport(report.id,'resolved')} className="min-h-[48px] rounded-lg px-4 py-2 font-semibold disabled:opacity-60" style={buttonStyle}>{t(lang,'resolveReport')}</button><button type="button" disabled={busyId===report.id} onClick={()=>void updateReport(report.id,'dismissed')} className="min-h-[48px] rounded-lg border px-4 py-2 font-semibold disabled:opacity-60" style={{backgroundColor:colors.ivory50,borderColor:colors.sage600,color:colors.ink900}}>{t(lang,'dismissReport')}</button></div></div></li>)}</ul>}</section>
      </>}
      {!loading&&isAdmin&&<button type="button" onClick={()=>void load()} className="min-h-[48px] rounded-lg border px-4 py-2 font-semibold" style={{backgroundColor:colors.ivory100,borderColor:colors.sage600}}>{t(lang,'retry')}</button>}
    </div>
  </main>;
}
