import React, { useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import {
  initialWindowMetrics,
  SafeAreaProvider,
  SafeAreaView,
} from 'react-native-safe-area-context';
import {
  Bell,
  CalendarDays,
  ClipboardPlus,
  House,
  UserRound,
} from 'lucide-react-native';
import LoginPage from './src/screens/LoginPage';
import RoleSelectionPage from './src/screens/RoleSelectionPage';
import type { Role } from './src/screens/types';
import WelcomePage from './src/screens/WelcomePage';
import BookingScreen from './src/screens/BookingScreen';
import ProfileScreen from './src/screens/ProfileScreen';
import { colors } from './src/theme';

type Tab = 'Home' | 'Visits' | 'History' | 'Profile';
type Page = 'welcome' | 'roleSelection' | 'login' | 'appointment' | 'home';

export default function App() {
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics}>
      <AppContent />
    </SafeAreaProvider>
  );
}

function AppContent() {
  const demoMode = process.env.EXPO_PUBLIC_ENABLE_DEMO_PROFILE === 'true';
  const [page, setPage] = useState<Page>('welcome');
  const [role, setRole] = useState<Role>('patient');
  const [activeTab, setActiveTab] = useState<Tab>('Home');
  const [guestMode, setGuestMode] = useState(false);

  const tabs: {
    name: Tab;
    icon: typeof House;
  }[] = [
    { name: 'Home', icon: House },
    { name: 'Visits', icon: CalendarDays },
    { name: 'History', icon: ClipboardPlus },
    { name: 'Profile', icon: UserRound },
  ];

  if (page === 'welcome') {
    return (
      <WelcomePage
        onLogin={() => setPage('roleSelection')}
        onGuestAccess={() => {
          setGuestMode(true);
          setPage('roleSelection');
        }}
        onFirstAppointment={() => setPage('appointment')}
      />
    );
  }

  if (page === 'roleSelection') {
    return (
      <RoleSelectionPage
        demoMode={demoMode || guestMode}
        onSelectRole={(selectedRole) => {
          setRole(selectedRole);
          if (demoMode || guestMode) {
            setGuestMode(true);
            setActiveTab('Profile');
            setPage('home');
          } else {
            setPage('login');
          }
        }}
        onBack={() => setPage('welcome')}
      />
    );
  }

  if (page === 'login') {
    return (
      <LoginPage
        role={role}
        onBack={() => setPage('roleSelection')}
      />
    );
  }

  if (page === 'appointment') {
    return <BookingScreen onBack={() => setPage('welcome')} />;
  }

  return (
    <SafeAreaView edges={['top']} style={styles.container}>
      <StatusBar style="dark" />

      {activeTab === 'Profile' ? null : (
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Notifications"
            style={({ pressed }) => [
              styles.notificationButton,
              pressed && styles.notificationPressed,
            ]}
          >
            <Bell size={22} color={colors.accent} strokeWidth={1.8} />
          </Pressable>
        </View>
      )}

      <View style={styles.content}>
        {activeTab === 'Profile' ? (
          <ProfileScreen
            role={role}
            demoMode={guestMode || demoMode}
            onOpenBooking={() => setPage('appointment')}
            onLogout={() => {
              setGuestMode(false);
              setActiveTab('Home');
              setRole('patient');
              setPage('welcome');
            }}
          />
        ) : null}
      </View>

      <View style={styles.bottomNavigation}>
        {tabs.map(({ name, icon: Icon }) => {
          const active = activeTab === name;
          return (
            <Pressable
              key={name}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => setActiveTab(name)}
              style={({ pressed }) => [
                styles.tabItem,
                pressed && styles.pressed,
              ]}
            >
              <Icon
                size={22}
                color={active ? colors.accent : colors.muted}
                strokeWidth={active ? 2.2 : 1.8}
              />
              <Text
                style={[
                  styles.tabLabel,
                  active ? styles.activeTabLabel : undefined,
                ]}
              >
                {name}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    height: 64,
    alignItems: 'flex-start',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  notificationButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notificationPressed: {
    backgroundColor: colors.accentTint,
  },
  content: {
    flex: 1,
  },
  bottomNavigation: {
    height: 92,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingBottom: 8,
  },
  tabItem: {
    flex: 1,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabLabel: {
    marginTop: 7,
    color: colors.muted,
    fontSize: 12,
  },
  activeTabLabel: {
    color: colors.accent,
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.72,
  },
});
