import { Stack } from 'expo-router';
import { useState } from 'react';
import type { Role } from '../screens/types';
import { Session } from '../navigation/session';

export default function Layout() {
  const [role, setRole] = useState<Role | null>(null);
  return (
    <Session.Provider value={{ role, setRole }}>
      <Stack screenOptions={{ headerShown: false, animation: 'fade' }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="consultation" options={{ gestureEnabled: false }} />
      </Stack>
    </Session.Provider>
  );
}
