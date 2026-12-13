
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
  Plus,
  UserRound,
} from 'lucide-react-native';

import LoginPage from './src/screens/LoginPage';
import RoleSelectionPage from './src/screens/RoleSelectionPage';
import WelcomePage from './src/screens/WelcomePage';
import PatientRegistrationPage from './src/screens/PatientRegistrationPage';

import type { Role } from './src/screens/types';

import BookingScreen from './src/screens/BookingScreen';
import HomePage from './src/screens/HomePage';
import VisitsPage from './src/screens/VisitsPage';
import HistoryPage from './src/screens/HistoryPage';
import ServicesPage from './src/screens/ServicesPage';
import NotificationsPage from './src/screens/NotificationsPage';
import DoctorCabinetPage from './src/screens/DoctorCabinetPage';

import ProfileScreen from './src/screens/ProfileScreen';
import { colors } from './src/theme';
import type { AuthSession } from './src/services/authService';
import { clearAuthSession } from './src/services/authService';

type Tab = 'Home' | 'Visits' | 'History' | 'Profile';

type Page =
  | 'welcome'
  | 'roleSelection'
  | 'login'
  | 'patientRegistration'
  | 'appointment'
  | 'home'
  | 'services'
  | 'notifications';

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
  const [registrationReturnPage, setRegistrationReturnPage] =
    useState<Page>('welcome');
  const [role, setRole] = useState<Role>('patient');
  const [activeTab, setActiveTab] = useState<Tab>('Home');
  const [guestMode, setGuestMode] = useState(false);

  const patientTabs: {
    name: Tab;
    icon: typeof House;
  }[] = role === 'doctor'
    ? [{ name: 'Profile', icon: UserRound }]
    : [
      { name: 'Home', icon: House },
      { name: 'Visits', icon: CalendarDays },
      { name: 'History', icon: ClipboardPlus },
      { name: 'Profile', icon: UserRound },
    ];

  const doctorTabs: {
    name: Tab;
    icon: typeof House;
  }[] = [
    { name: 'Home', icon: House },
    { name: 'Visits', icon: CalendarDays },
    { name: 'Profile', icon: UserRound },
  ];

  const tabs = role === 'doctor' ? doctorTabs : patientTabs;
  const tabLabels: Record<Tab, string> = {
    Home: 'Главная',
    Visits: role === 'doctor' ? 'Кабинет' : 'Записи',
    History: 'История',
    Profile: 'Профиль',
  };

  const handleLogout = () => {
    clearAuthSession();
    setGuestMode(false);
    setActiveTab('Home');
    setRole('patient');
    setPage('welcome');
  };

  if (page === 'welcome') {
    return (
      <WelcomePage
        onLogin={() => setPage('roleSelection')}
        onGuestAccess={() => {
          setGuestMode(true);
          setPage('roleSelection');
        }}
        onFirstAppointment={() => setPage('appointment')}
        onRegister={() => {
          setRegistrationReturnPage('welcome');
          setPage('patientRegistration');
        }}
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
        onSuccess={(session: AuthSession) => {
          setGuestMode(session.localStub);
          setRole(session.user.role);
          setActiveTab(session.user.role === 'doctor' ? 'Profile' : 'Home');
          setPage('home');
        }}
        onRegister={() => {
          setRegistrationReturnPage('login');
          setPage('patientRegistration');
        }}
      />
    );
  }

  if (page === 'patientRegistration') {
    return (
      <PatientRegistrationPage
        onBack={() => setPage(registrationReturnPage)}
      />
    );
  }

  if (page === 'appointment') {
    return <BookingScreen onBack={() => setPage('home')} />;
  }

  if (page === 'services') {
    return <ServicesPage onBack={() => setPage('home')} />;
  }

  if (page === 'notifications') {
    return <NotificationsPage onBack={() => setPage('home')} />;
  }

  return (
    <SafeAreaView edges={['top']} style={styles.container}>
      <StatusBar style="dark" />

      <View style={styles.header}>
        <View>
          <Text style={styles.headerEyebrow}>MyDoc</Text>
          <Text style={styles.headerTitle}>
            {activeTab === 'Home'
              ? 'Добрый день'
              : activeTab === 'Visits'
                ? (role === 'doctor' ? 'Кабинет врача' : 'Мои записи')
                : activeTab === 'History'
                  ? 'Медицинская карта'
                  : 'Профиль'}
          </Text>
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Notifications"
          onPress={() => setPage('notifications')}
          style={({ pressed }) => [
            styles.notificationButton,
            pressed && styles.notificationPressed,
          ]}
        >
          <Bell size={22} color={colors.accent} strokeWidth={1.8} />
          <View style={styles.notificationDot} />
        </Pressable>
      </View>

      <View style={styles.screenContent}>
        {activeTab === 'Home' && (
          <HomePage
            demoMode={demoMode || guestMode}
            onBookAppointment={() => setPage('appointment')}
            onOpenVisits={() => setActiveTab('Visits')}
            onOpenHistory={() => setActiveTab('History')}
            onOpenServices={() => setPage('services')}
          />
        )}

        {activeTab === 'Visits' && (
          role === 'doctor' ? (
            <DoctorCabinetPage />
          ) : (
            <VisitsPage onBookAppointment={() => setPage('appointment')} />
          )
        )}

        {activeTab === 'History' && <HistoryPage />}

        {activeTab === 'Profile' && (
          <ProfileScreen
            role={role}
            demoMode={demoMode || guestMode}
            onLogout={handleLogout}
            onOpenBooking={() => setPage('appointment')}
          />
        )}
      </View>

      <View style={styles.bottomNavigation}>
        {tabs.map(({ name, icon: Icon }, index) => {
          const active = activeTab === name;

          return (
            <React.Fragment key={name}>
              {role === 'patient' && index === 2 ? (
                <View style={styles.fabSlot}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Записаться на прием"
                    onPress={() => setPage('appointment')}
                    style={({ pressed }) => [
                      styles.appointmentFab,
                      pressed && styles.fabPressed,
                    ]}
                  >
                    <Plus
                      size={25}
                      color={colors.surface}
                      strokeWidth={2.5}
                    />
                  </Pressable>
                </View>
              ) : null}

              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setActiveTab(name)}
                style={({ pressed }) => [
                  styles.tabItem,
                  pressed && styles.pressed,
                ]}
              >
                <Icon
                  size={21}
                  color={active ? colors.accent : colors.muted}
                  strokeWidth={active ? 2.2 : 1.8}
                />

                <Text
                  style={[
                    styles.tabLabel,
                    active ? styles.activeTabLabel : undefined,
                  ]}
                >
                  {tabLabels[name]}
                </Text>
              </Pressable>
            </React.Fragment>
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
    height: 72,
    alignItems: 'center',
    justifyContent: 'space-between',
    flexDirection: 'row',
    paddingHorizontal: 20,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  headerEyebrow: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: '800',
  },
  headerTitle: {
    color: colors.text,
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '800',
  },
  notificationButton: {
    position: 'relative',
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
  notificationDot: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: colors.danger,
    borderWidth: 1,
    borderColor: colors.surface,
  },
  screenContent: {
    flex: 1,
  },
  bottomNavigation: {
    height: 88,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    backgroundColor: colors.surface,
  },
  tabItem: {
    flex: 1,
    height: 68,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabSlot: {
    width: 68,
    alignItems: 'center',
  },
  appointmentFab: {
    position: 'absolute',
    top: -24,
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: colors.accent,
    borderWidth: 5,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.accent,
    shadowOffset: { width: 0, height: 7 },
    shadowOpacity: 0.24,
    shadowRadius: 12,
    elevation: 8,
  },
  fabPressed: {
    transform: [{ scale: 0.94 }],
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
