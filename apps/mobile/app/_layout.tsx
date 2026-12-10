import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Stack, usePathname, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t } from '@khetrio/shared';
import { colors, spacing, touchTargets } from '@khetrio/ui-tokens';
import { AuthProvider, useAuth } from '../src/context/AuthContext';

function MainNavigation() {
  const pathname = usePathname();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { lang } = useAuth();
  const tabs: { href: '/' | '/explore' | '/bookings'; label: string; icon: string }[] = [
    { href: '/', label: t(lang, 'tabHome'), icon: '⌂' },
    { href: '/explore', label: t(lang, 'tabExplore'), icon: '⌕' },
    { href: '/bookings', label: t(lang, 'tabBookings'), icon: '▤' },
  ];
  const visible = pathname === '/' || pathname === '/explore' || pathname === '/bookings';

  return <View style={styles.appFrame}>
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.forest900 },
        headerTintColor: colors.ivory50,
        contentStyle: { backgroundColor: colors.ivory50 },
      }}
    >
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="explore" options={{ headerShown: false }} />
      <Stack.Screen name="bookings" options={{ headerShown: false }} />
    </Stack>
    {visible && <View style={[styles.tabBar, { paddingBottom: Math.max(insets.bottom, spacing.xs) }]} accessibilityRole="tablist">
      {tabs.map((tab) => {
        const selected = pathname === tab.href;
        return <Pressable key={tab.href} onPress={() => router.replace(tab.href)} accessibilityRole="tab" accessibilityState={{ selected }} style={styles.tab}>
          <Text style={[styles.tabIcon, selected && styles.tabIconSelected]} aria-hidden>{tab.icon}</Text>
          <Text style={[styles.tabLabel, selected && styles.tabLabelSelected]}>{tab.label}</Text>
        </Pressable>;
      })}
    </View>}
  </View>;
}

const styles = StyleSheet.create({
  appFrame: { flex: 1, backgroundColor: colors.ivory50 },
  tabBar: { minHeight: 64, flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center', paddingTop: 5, borderTopWidth: 1, borderTopColor: colors.sage200, backgroundColor: colors.ivory50 },
  tab: { minWidth: 82, minHeight: touchTargets.mobileMinDp, alignItems: 'center', justifyContent: 'center', gap: 1, paddingHorizontal: spacing.sm },
  tabIcon: { color: colors.sage600, fontSize: 20, lineHeight: 23 },
  tabIconSelected: { color: colors.forest700 },
  tabLabel: { color: colors.sage600, fontSize: 12, fontWeight: '600' },
  tabLabelSelected: { color: colors.forest900, fontWeight: '800' },
});

export default function RootLayout() {
  return <AuthProvider><MainNavigation /></AuthProvider>;
}
