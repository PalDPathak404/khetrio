import { Stack } from 'expo-router';
import { colors } from '@khetrio/ui-tokens';

export default function RootLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.forest900 },
        headerTintColor: colors.ivory50,
        contentStyle: { backgroundColor: colors.ivory50 },
      }}
    />
  );
}

