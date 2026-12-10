import type { SupabaseClient } from '@supabase/supabase-js';
import { makeRedirectUri } from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

WebBrowser.maybeCompleteAuthSession();

export interface GoogleAuthResult {
  error?: string | null;
  cancelled?: boolean;
}

function parseCallbackParams(callbackUrl: string): Record<string, string> {
  const params: Record<string, string> = {};

  const parseSegment = (segment: string) => {
    if (!segment) return;
    const cleaned = segment.replace(/^[?#]/, '');
    for (const pair of cleaned.split('&')) {
      if (!pair) continue;
      const eqIndex = pair.indexOf('=');
      if (eqIndex === -1) {
        params[decodeURIComponent(pair)] = '';
      } else {
        const key = decodeURIComponent(pair.slice(0, eqIndex));
        const value = decodeURIComponent(pair.slice(eqIndex + 1).replace(/\+/g, ' '));
        params[key] = value;
      }
    }
  };

  const hashIndex = callbackUrl.indexOf('#');
  const queryIndex = callbackUrl.indexOf('?');

  if (queryIndex !== -1) {
    const queryEnd = hashIndex !== -1 && hashIndex > queryIndex ? hashIndex : callbackUrl.length;
    parseSegment(callbackUrl.slice(queryIndex + 1, queryEnd));
  }

  if (hashIndex !== -1) {
    parseSegment(callbackUrl.slice(hashIndex + 1));
  }

  return params;
}

export async function signInWithGoogleMobile(
  supabase: SupabaseClient
): Promise<GoogleAuthResult> {
  try {
    const redirectTo = makeRedirectUri({
      scheme: 'khetrio',
      path: 'auth/callback',
    });

    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        skipBrowserRedirect: Platform.OS !== 'web',
        queryParams: {
          prompt: 'select_account',
        },
      },
    });

    if (error) {
      return { error: error.message };
    }

    if (Platform.OS === 'web') {
      return { error: null };
    }

    if (!data?.url) {
      return { error: 'Could not start Google sign-in.' };
    }

    const authResult = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);

    if (authResult.type === 'cancel' || authResult.type === 'dismiss') {
      return { cancelled: true };
    }

    if (authResult.type !== 'success' || !authResult.url) {
      return { error: 'Google sign-in did not complete. Please try again.' };
    }

    const params = parseCallbackParams(authResult.url);

    if (params.error_description || params.error) {
      return { error: params.error_description || params.error };
    }

    if (params.code) {
      const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(params.code);
      if (exchangeError) {
        return { error: exchangeError.message };
      }
      return { error: null };
    }

    if (params.access_token && params.refresh_token) {
      const { error: sessionError } = await supabase.auth.setSession({
        access_token: params.access_token,
        refresh_token: params.refresh_token,
      });
      if (sessionError) {
        return { error: sessionError.message };
      }
      return { error: null };
    }

    return { error: 'No session tokens returned from Google sign-in.' };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : 'Google sign-in failed. Please try again.',
    };
  }
}
