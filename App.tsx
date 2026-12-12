import React, { useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Pressable, SafeAreaView, StyleSheet, Text, View } from 'react-native';
import {
  Bell,
  CalendarDays,
  ClipboardPlus,
  House,
  UserRound,
} from 'lucide-react-native';
import LoginPage from './screens/LoginPage';
import PatientRegistrationPage from './screens/PatientRegistrationPage';
import RoleSelectionPage from './screens/RoleSelectionPage';
import type { Role } from './screens/types';
import WelcomePage from './screens/WelcomePage';
import BookingScreen from './src/screens/BookingScreen';

type Tab = 'Home' | 'Visits' | 'History' | 'Profile';
type Page =
  | 'welcome'
  | 'roleSelection'
  | 'login'
  | 'patientRegistration'
  | 'appointment'
  | 'home';

export default function App() {
  const [page, setPage] = useState<Page>('welcome');
  const [registrationReturnPage, setRegistrationReturnPage] =
    useState<Page>('welcome');
  const [role, setRole] = useState<Role>('patient');
  const [activeTab, setActiveTab] = useState<Tab>('Home');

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
        onSelectRole={(selectedRole) => {
          setRole(selectedRole);
          setPage('login');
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
        onRegister={() => {
          setRegistrationReturnPage('login');
          setPage('patientRegistration');
        }}
      />
    );
  }

  if (page === 'patientRegistration') {
    return (
      <PatientRegistrationPage onBack={() => setPage(registrationReturnPage)} />
    );
  }

  if (page === 'appointment') {
    return <BookingScreen />;
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />

      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Notifications"
          style={({ pressed }) => [
            styles.notificationButton,
            pressed && styles.notificationPressed,
          ]}
        >
          <Bell size={22} color="#4A8BFF" strokeWidth={1.8} />
        </Pressable>
      </View>

      <View style={styles.emptyContent} />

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
                color={active ? '#4A8BFF' : '#8A9AAF'}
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
    backgroundColor: '#FFFFFF',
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
    borderColor: '#D7E6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  notificationPressed: {
    backgroundColor: '#F2F6FF',
  },
  emptyContent: {
    flex: 1,
  },
  bottomNavigation: {
    height: 92,
    borderTopWidth: 1,
    borderTopColor: '#EEF1F5',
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
    color: '#667895',
    fontSize: 12,
  },
  activeTabLabel: {
    color: '#4A8BFF',
    fontWeight: '700',
  },
  pressed: {
    opacity: 0.72,
  },
});
