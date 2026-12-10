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
      />
    </AuthProvider>
  );
}
