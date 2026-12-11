import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import type { PreferredLanguage, PrivateContact, Profile } from '@khetrio/shared';
import { getSupabaseClient, isMobileSupabaseConfigured } from '../lib/supabase';

interface AuthContextValue {
  configured: boolean;
  loading: boolean;
  lang: PreferredLanguage;
  setLang: (lang: PreferredLanguage) => void;
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  privateContact: PrivateContact | null;
  refreshProfile: () => Promise<void>;
  toggleRole: () => Promise<string | null>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [lang, setLang] = useState<PreferredLanguage>('gu');
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [privateContact, setPrivateContact] = useState<PrivateContact | null>(null);

  const loadUserRecords = useCallback(async (userId: string) => {
    const supabase = getSupabaseClient();
    if (!supabase) return;

    const [{ data: profileData }, { data: contactData }] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
      supabase.from('private_contacts').select('*').eq('user_id', userId).maybeSingle(),
    ]);

    if (profileData) {
      const typedProfile = profileData as Profile;
      setProfile(typedProfile);
      setLang(typedProfile.preferred_language);
    } else {
      setProfile(null);
    }

    setPrivateContact((contactData as PrivateContact | null) ?? null);
  }, []);

  const refreshProfile = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setProfile(null);
      setPrivateContact(null);
      return;
    }
    const { data } = await supabase.auth.getSession();
    const liveSession = data.session;
    setSession(liveSession);
    if (!liveSession?.user) {
      setProfile(null);
      setPrivateContact(null);
      return;
    }
    await loadUserRecords(liveSession.user.id);
  }, [loadUserRecords]);

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      if (data.session?.user) {
        await loadUserRecords(data.session.user.id);
      }
      if (mounted) setLoading(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      if (nextSession?.user) {
        await loadUserRecords(nextSession.user.id);
      } else {
        setProfile(null);
        setPrivateContact(null);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadUserRecords]);

  const toggleRole = useCallback(async (): Promise<string | null> => {
    const supabase = getSupabaseClient();
    if (!supabase || !session?.user || !profile) return null;
    if (profile.role !== 'farmer' && profile.role !== 'owner') return null;

    const nextRole: 'farmer' | 'owner' = profile.role === 'farmer' ? 'owner' : 'farmer';
    const { error } = await supabase
      .from('profiles')
      .update({ role: nextRole })
      .eq('id', session.user.id);

    if (error) {
      return error.message;
    }

    await loadUserRecords(session.user.id);
    return null;
  }, [session?.user, profile, loadUserRecords]);

  const signOut = useCallback(async () => {
    const supabase = getSupabaseClient();
    if (!supabase) return;
    await supabase.auth.signOut();
    setProfile(null);
    setPrivateContact(null);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        configured: isMobileSupabaseConfigured,
        loading,
        lang,
        setLang,
        session,
        user: session?.user ?? null,
        profile,
        privateContact,
        refreshProfile,
        toggleRole,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}

