import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import * as Linking from 'expo-linking';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { colors } from '@khetrio/ui-tokens';
import { useAuth } from '../../src/context/AuthContext';
import { completeMobileAuthFromUrl } from '../../src/lib/google-auth';
import { getSupabaseClient } from '../../src/lib/supabase';

export default function MobileAuthCallbackScreen() {
  const router = useRouter();
  const incomingUrl = Linking.useURL();
  const params = useLocalSearchParams<{
    code?: string;
    access_token?: string;
    refresh_token?: string;
    error?: string;
    error_description?: string;
  }>();
  const { refreshProfile } = useAuth();
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function finalize() {
      const supabase = getSupabaseClient();
      if (!supabase) {
        if (active) setError('Supabase is not configured in this build.');
        return;
      }

      const rawUrl = incomingUrl ?? (await Linking.getInitialURL());
      let authUrl = rawUrl ?? '';

      if (!authUrl || (!authUrl.includes('code=') && !authUrl.includes('access_token='))) {
        const qp = new URLSearchParams();
        if (typeof params.code === 'string') qp.set('code', params.code);
        if (typeof params.access_token === 'string') qp.set('access_token', params.access_token);
        if (typeof params.refresh_token === 'string') qp.set('refresh_token', params.refresh_token);
        if (typeof params.error === 'string') qp.set('error', params.error);
        if (typeof params.error_description === 'string') {
          qp.set('error_description', params.error_description);
        }
        const qs = qp.toString();
        if (qs) {
          authUrl = `khetrio://auth/callback?${qs}`;
        }
      }

      if (authUrl) {
        const result = await completeMobileAuthFromUrl(supabase, authUrl);
        if (!active) return;
        if (result.error) {
          setError(result.error);
          return;
        }
      }

      const { data: sessionData } = await supabase.auth.getSession();
      const userId = sessionData.session?.user?.id;

      if (!userId) {
        if (active) {
          setError('Could not verify your Google session. Please try signing in again.');
        }
        return;
      }

      await refreshProfile();
      if (!active) return;

      const { data: existingProfile } = await supabase
        .from('profiles')
        .select('id')
        .eq('id', userId)
        .maybeSingle();

      if (!active) return;

      if (!existingProfile) {
        router.replace('/onboarding' as never);
      } else {
        router.replace('/(tabs)' as never);
      }
    }

    void finalize();
    return () => {
      active = false;
    };
  }, [
    incomingUrl,
    params.code,
    params.access_token,
    params.refresh_token,
    params.error,
    params.error_description,
    refreshProfile,
    router,
  ]);

  return (
    <View style={styles.container}>
      {error ? (
        <View style={styles.card}>
          <Text style={styles.title}>Sign-in could not finish</Text>
          <Text style={styles.body}>{error}</Text>
          <Pressable
            onPress={() => router.replace('/login' as never)}
            style={styles.button}
          >
            <Text style={styles.buttonText}>Back to Sign In</Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={colors.gold500} />
          <Text style={styles.loadingText}>Completing Google Sign-In…</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.forest900,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  center: {
    alignItems: 'center',
    gap: 14,
  },
  loadingText: {
    color: colors.ivory50,
    fontSize: 16,
    fontWeight: '700',
  },
  card: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: colors.ivory100,
    borderRadius: 16,
    padding: 20,
    gap: 12,
  },
  title: {
    color: colors.forest900,
    fontSize: 19,
    fontWeight: '700',
  },
  body: {
    color: colors.statusDanger,
    fontSize: 14,
    lineHeight: 20,
  },
  button: {
    minHeight: 48,
    borderRadius: 10,
    backgroundColor: colors.forest700,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  buttonText: {
    color: colors.ivory50,
    fontSize: 15,
    fontWeight: '700',
  },
});
