import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t } from '@khetrio/shared';
import { colors, spacing } from '@khetrio/ui-tokens';
import { useAuth } from '../../src/context/AuthContext';

export default function TabsLayout() {
  const { lang, user, profile } = useAuth();
  const insets = useSafeAreaInsets();

  const isSignedIn = Boolean(user);
  const isOwnerOrAdmin = profile?.role === 'owner' || profile?.role === 'admin';

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.forest700,
        tabBarInactiveTintColor: colors.sage600,
        tabBarStyle: {
          backgroundColor: colors.ivory50,
          borderTopColor: colors.sage200,
          borderTopWidth: 1,
          minHeight: 64 + Math.max(insets.bottom, spacing.xs),
          paddingTop: 6,
          paddingBottom: Math.max(insets.bottom, spacing.xs),
        },
        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: '700',
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t(lang, 'tabHome'),
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'home' : 'home-outline'} size={22} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          title: t(lang, 'tabExplore'),
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'search' : 'search-outline'} size={22} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="bookings"
        options={{
          href: isSignedIn ? '/(tabs)/bookings' : null,
          title: t(lang, 'tabBookings'),
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'calendar' : 'calendar-outline'} size={22} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="saved"
        options={{
          href: isSignedIn ? '/(tabs)/saved' : null,
          title: t(lang, 'tabSaved'),
          tabBarIcon: ({ color, focused }) => (
            <Ionicons name={focused ? 'bookmark' : 'bookmark-outline'} size={22} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: !isSignedIn
            ? t(lang, 'signIn')
            : isOwnerOrAdmin
              ? t(lang, 'navOwnerHub')
              : t(lang, 'tabProfile'),
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={
                !isSignedIn
                  ? focused
                    ? 'log-in'
                    : 'log-in-outline'
                  : isOwnerOrAdmin
                    ? focused
                      ? 'briefcase'
                      : 'briefcase-outline'
                    : focused
                      ? 'person-circle'
                      : 'person-circle-outline'
              }
              size={24}
              color={color}
            />
          ),
        }}
      />
    </Tabs>
  );
}
