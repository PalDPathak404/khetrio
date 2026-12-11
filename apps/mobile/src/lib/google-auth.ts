import type { SupabaseClient } from '@supabase/supabase-js';
import { makeRedirectUri } from 'expo-auth-session';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

WebBrowser.maybeCompleteAuthSession();

export interface GoogleAuthResult {
  error?: string | null;
  cancelled?: boolean;
}

const inflightExchanges = new Map<string, Promise<GoogleAuthResult>>();
const completedKeys = new Set<string>();

export function getMobileAuthRedirectUrl(): string {
  return makeRedirectUri({
    scheme: 'khetrio',
    path: 'auth/callback',
  });
}

export function parseAuthCallbackParams(callbackUrl: string): Record<string, string> {
  const params: Record<string, string> = {};

  const parseSegment = (segment: string) => {
    if (!segment) return;
    const cleaned = segment.replace(/^[?#]/, '');
    for (const pair of cleaned.split('&')) {
      if (!pair) continue;
      const eqIndex = pair.indexOf('=');
      if (eqIndex === -1) {
        try {
          params[decodeURIComponent(pair)] = '';
        } catch {
          params[pair] = '';
        }
      } else {
        try {
          const key = decodeURIComponent(pair.slice(0, eqIndex));
          const value = decodeURIComponent(pair.slice(eqIndex + 1).replace(/\+/g, ' '));
          params[key] = value;
        } catch {
          params[pair.slice(0, eqIndex)] = pair.slice(eqIndex + 1);
        }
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

export async function completeMobileAuthFromUrl(
  supabase: SupabaseClient,
  callbackUrl: string
): Promise<GoogleAuthResult> {
  const params = parseAuthCallbackParams(callbackUrl);

  if (params.error_description || params.error) {
    return { error: params.error_description || params.error };
  }

  const dedupeKey = params.code
    ? `code:${params.code}`
    : params.access_token
      ? `token:${params.access_token.slice(0, 32)}`
      : null;

  if (!dedupeKey) {
    // Check if another handler already established the session
    const { data: existing } = await supabase.auth.getSession();
    if (existing.session) {
      return { error: null };
    }
    return { error: 'No session tokens returned from Google sign-in.' };
  }

  if (completedKeys.has(dedupeKey)) {
    return { error: null };
  }

  const existingPromise = inflightExchanges.get(dedupeKey);
  if (existingPromise) {
    return existingPromise;
  }

  const task = (async (): Promise<GoogleAuthResult> => {
    try {
      if (params.code) {
        const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(params.code);
        if (exchangeError) {
          // If another listener already exchanged this PKCE code, verify active session
          const { data: sessionCheck } = await supabase.auth.getSession();
          if (sessionCheck.session) {
            completedKeys.add(dedupeKey);
            return { error: null };
          }
          return { error: exchangeError.message };
        }
        completedKeys.add(dedupeKey);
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
        completedKeys.add(dedupeKey);
        return { error: null };
      }

      return { error: 'Incomplete Google sign-in response. Please try again.' };
    } catch (err) {
      return {
        error: err instanceof Error ? err.message : 'Google sign-in failed. Please try again.',
      };
    } finally {
      inflightExchanges.delete(dedupeKey);
    }
  })();

  inflightExchanges.set(dedupeKey, task);
  return task;
}

export async function signInWithGoogleMobile(
  supabase: SupabaseClient
): Promise<GoogleAuthResult> {
  let capturedUrl: string | null = null;
  let linkingSubscription: { remove: () => void } | null = null;

  try {
    const redirectTo = getMobileAuthRedirectUrl();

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

    // Listen to Android deep links concurrently in case Chrome Custom Tabs delivers
    // khetrio://auth/callback via Intent and returns { type: 'dismiss' }
    linkingSubscription = Linking.addEventListener('url', ({ url }) => {
      if (url && (url.includes('auth/callback') || url.includes('code=') || url.includes('access_token='))) {
        capturedUrl = url;
        void WebBrowser.dismissBrowser();
      }
    });

    const authResult = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);

    if (authResult.type === 'success' && authResult.url) {
      return await completeMobileAuthFromUrl(supabase, authResult.url);
    }

    if (capturedUrl) {
      return await completeMobileAuthFromUrl(supabase, capturedUrl);
    }

    // Brief grace window for Android Intent delivery / /auth/callback route completion
    await new Promise((resolve) => setTimeout(resolve, 450));

    if (capturedUrl) {
      return await completeMobileAuthFromUrl(supabase, capturedUrl);
    }

    const { data: sessionData } = await supabase.auth.getSession();
    if (sessionData.session) {
      return { error: null };
    }

    if (authResult.type === 'cancel' || authResult.type === 'dismiss') {
      return { cancelled: true };
    }

    return { error: 'Google sign-in did not complete. Please try again.' };
  } catch (err) {
    return {
      error: err instanceof Error ? err.message : 'Google sign-in failed. Please try again.',
    };
  } finally {
    linkingSubscription?.remove();
  }
}
