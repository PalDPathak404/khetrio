import { useEffect, useRef, useState } from 'react';
import { Animated, Image, StyleSheet, Text, View } from 'react-native';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { colors } from '@khetrio/ui-tokens';
import { AuthProvider, useAuth } from '../src/context/AuthContext';

void SplashScreen.preventAutoHideAsync().catch(() => {
  // Ignore if splash screen is already hidden
});

const SPLASH_CREST = require('../assets/images/splash-icon.png');

function RootNavigator() {
  const { loading } = useAuth();
  const [showSplashOverlay, setShowSplashOverlay] = useState(true);
  const fadeAnim = useRef(new Animated.Value(1)).current;
  const scaleAnim = useRef(new Animated.Value(0.94)).current;

  useEffect(() => {
    Animated.spring(scaleAnim, {
      toValue: 1,
      friction: 7,
      tension: 50,
      useNativeDriver: true,
    }).start();
  }, [scaleAnim]);

  useEffect(() => {
    if (loading) return;
    let active = true;
    void SplashScreen.hideAsync().catch(() => undefined);

    const timer = setTimeout(() => {
      Animated.timing(fadeAnim, {
        toValue: 0,
        duration: 360,
        useNativeDriver: true,
      }).start(() => {
        if (active) setShowSplashOverlay(false);
      });
    }, 650);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [loading, fadeAnim]);

  return (
    <View style={styles.root}>
      <StatusBar style="dark" backgroundColor={colors.ivory50} />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.forest900 },
          headerTintColor: colors.ivory50,
          headerTitleStyle: { fontWeight: '700' },
          contentStyle: { backgroundColor: colors.ivory50 },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="login" options={{ title: 'Sign In' }} />
        <Stack.Screen name="onboarding" options={{ title: 'Complete Profile' }} />
        <Stack.Screen name="equipment/[id]" options={{ title: 'Equipment Details' }} />
        <Stack.Screen name="book/[id]" options={{ title: 'Request Booking' }} />
        <Stack.Screen name="owner-equipment" options={{ title: 'Owner Equipment' }} />
        <Stack.Screen name="owner-bookings" options={{ title: 'Owner Inbox' }} />
      </Stack>

      {showSplashOverlay && (
        <Animated.View
          pointerEvents="none"
          style={[styles.splashOverlay, { opacity: fadeAnim }]}
        >
          <StatusBar style="light" backgroundColor="#103927" />
          <Animated.View style={[styles.splashCenter, { transform: [{ scale: scaleAnim }] }]}>
            <Image source={SPLASH_CREST} style={styles.splashCrest} resizeMode="contain" />
            <Text style={styles.splashWordmark}>Khetrio</Text>
            <Text style={styles.splashTagline}>Gujarat&apos;s Farm Machinery Network</Text>
          </Animated.View>
        </Animated.View>
      )}
    </View>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <RootNavigator />
    </AuthProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.ivory50 },
  splashOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#103927',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 999,
  },
  splashCenter: {
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 32,
  },
  splashCrest: {
    width: 176,
    height: 176,
  },
  splashWordmark: {
    color: colors.ivory50,
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  splashTagline: {
    color: '#D99B2E',
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: 0.3,
    textAlign: 'center',
  },
});
