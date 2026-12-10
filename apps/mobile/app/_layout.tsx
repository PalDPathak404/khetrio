import { Stack } from 'expo-router';
import { colors } from '@khetrio/ui-tokens';
import { AuthProvider } from '../src/context/AuthContext';

export default function RootLayout() {
  return (
    <AuthProvider>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.forest900 },
          headerTintColor: colors.ivory50,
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
    </AuthProvider>
  );
}
