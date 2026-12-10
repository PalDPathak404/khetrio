import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t } from '@khetrio/shared';
import { colors, spacing } from '@khetrio/ui-tokens';
import { useAuth } from '../../src/context/AuthContext';

function TabIcon({
  name,
  color,
  focused,
}: {
  name: keyof typeof Ionicons.glyphMap;
  color: string;
  focused: boolean;
}) {
  return (
    <View style={[styles.iconPill, focused && styles.iconPillActive]}>
      <Ionicons name={name} size={22} color={color} />
    </View>
  );
}

export default function TabsLayout() {
  const { lang, user, profile } = useAuth();
  const insets = useSafeAreaInsets();

  const isSignedIn = Boolean(user);
  const isOwnerOrAdmin = profile?.role === 'owner' || profile?.role === 'admin';

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.forest900,
        tabBarInactiveTintColor: colors.sage600,
        tabBarStyle: {
          backgroundColor: colors.ivory50,
          borderTopColor: colors.sage200,
          borderTopWidth: 1,
          minHeight: 68 + Math.max(insets.bottom, spacing.xs),
          paddingTop: 6,
          paddingBottom: Math.max(insets.bottom, spacing.xs),
          elevation: 8,
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '700',
          marginTop: 2,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t(lang, 'tabHome'),
          tabBarIcon: ({ color, focused }) => (
            <TabIcon name={focused ? 'home' : 'home-outline'} color={color} focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="explore"
        options={{
          title: t(lang, 'tabExplore'),
          tabBarIcon: ({ color, focused }) => (
            <TabIcon
              name={focused ? 'compass' : 'compass-outline'}
              color={color}
              focused={focused}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="bookings"
        options={{
          href: isSignedIn ? '/(tabs)/bookings' : null,
          title: t(lang, 'tabBookings'),
          tabBarIcon: ({ color, focused }) => (
            <TabIcon
              name={focused ? 'calendar' : 'calendar-outline'}
              color={color}
              focused={focused}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="saved"
        options={{
          href: isSignedIn ? '/(tabs)/saved' : null,
          title: t(lang, 'tabSaved'),
          tabBarIcon: ({ color, focused }) => (
            <TabIcon
              name={focused ? 'bookmark' : 'bookmark-outline'}
              color={color}
              focused={focused}
            />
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
            <TabIcon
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
              color={color}
              focused={focused}
            />
          ),
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  iconPill: {
    width: 44,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconPillActive: {
    backgroundColor: colors.sage200,
  },
});
