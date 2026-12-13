import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { loadPreferences, usePreferences } from '../preferences';
import { useEffect, useState } from 'react';
import type { Role } from '../screens/types';
import { Session } from '../navigation/session';

export default function Layout() {
  const [role, setRole] = useState<Role | null>(null);
  const { dark } = usePreferences();
  const [ready, setReady] = useState(false);
  useEffect(() => { void loadPreferences().then(() => setReady(true)); }, []);
  if (!ready) return null;
  return (
    <Session.Provider value={{ role, setRole }}>
      <StatusBar style={dark ? "light" : "dark"}/>
      <Stack screenOptions={{ headerShown: false, animation: 'fade' }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="consultation" options={{ gestureEnabled: false }} />
      </Stack>
    </Session.Provider>
  );
}
