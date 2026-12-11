import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Image,
  Platform,
  Pressable,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors } from '@khetrio/ui-tokens';
import { AuthProvider, useAuth } from '../src/context/AuthContext';

void SplashScreen.preventAutoHideAsync().catch(() => {
  // Ignore if splash screen is already hidden
});

const SPLASH_CREST = require('../assets/images/splash-icon.png');

interface SafeStackHeaderProps {
  navigation: { goBack: () => void };
  options: { headerTitle?: unknown; title?: string };
  back?: { title?: string } | undefined;
}

function SafeStackHeader({ navigation, options, back }: SafeStackHeaderProps) {
  const insets = useSafeAreaInsets();
  const topPadding = Math.max(
    insets.top,
    Platform.OS === 'android' ? (RNStatusBar.currentHeight ?? 28) : 0
  );
  const title =
    typeof options.headerTitle === 'string'
      ? options.headerTitle
      : typeof options.title === 'string'
        ? options.title
        : '';

  return (
    <View style={[styles.headerShell, { paddingTop: topPadding }]}>
      <StatusBar style="light" translucent backgroundColor="transparent" />
      <View style={styles.headerRow}>
        {back ? (
          <Pressable
            onPress={() => navigation.goBack()}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            hitSlop={10}
            style={({ pressed }) => [styles.backBtn, pressed && styles.backBtnPressed]}
          >
            <Ionicons name="arrow-back" size={22} color={colors.ivory50} />
          </Pressable>
        ) : (
          <View style={styles.backSpacer} />
        )}
        <Text style={styles.headerTitle} numberOfLines={1} ellipsizeMode="tail">
          {title}
        </Text>
      </View>
    </View>
  );
}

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
      <StatusBar
        style={showSplashOverlay ? 'light' : 'dark'}
        translucent
        backgroundColor="transparent"
      />
      <Stack
        screenOptions={{
          header: (props) => <SafeStackHeader {...props} />,
          contentStyle: { backgroundColor: colors.ivory50 },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="auth/callback" options={{ headerShown: false }} />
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
          <StatusBar style="light" translucent backgroundColor="transparent" />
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
    <SafeAreaProvider>
      <AuthProvider>
        <RootNavigator />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.ivory50 },
  headerShell: {
    backgroundColor: colors.forest900,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(217, 155, 46, 0.25)',
  },
  headerRow: {
    height: 54,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    gap: 8,
  },
  backBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backBtnPressed: {
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  backSpacer: {
    width: 10,
  },
  headerTitle: {
    flex: 1,
    color: colors.ivory50,
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: 0.2,
    paddingRight: 12,
  },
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
