import { Stack } from 'expo-router';

export default function RootLayout() {
  return (
    <Stack>
      <Stack.Screen name="index" options={{ title: 'Auto Checker (prototype)' }} />
      <Stack.Screen name="scan" options={{ title: 'Scan sheet', headerShown: false }} />
      <Stack.Screen name="result" options={{ title: 'Result' }} />
    </Stack>
  );
}
