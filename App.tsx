import { tr } from './src/i18n';
import { usePreferences } from './src/preferences';
import React, { useContext } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, Redirect, useLocalSearchParams } from 'expo-router';
import { ArrowLeftRight, Bell, Users, History, CalendarDays, ClipboardPlus, House, Plus, UserRound } from 'lucide-react-native';
import { Session } from './src/navigation/session';
import { clearDirectory } from './src/services/bookingService';
import { clearVisitCache } from './src/services/appointmentStore';
import { logout, isDemo } from './src/services/authService';
import ConnectionStatus from './src/screens/ConnectionStatus';
import HomePage from './src/screens/HomePage';
import VisitsPage from './src/screens/VisitsPage';
import HistoryPage from './src/screens/HistoryPage';
import DoctorCabinetPage from './src/screens/DoctorCabinetPage';

import ProfileScreen from './src/screens/ProfileScreen';
import { colors, themed } from './src/theme';

type Tab = 'Home' | 'Visits' | 'Patients' | 'History' | 'Profile';

export default function App() {
  'use no memo';
  const { role, setRole } = useContext(Session);
  const { tab } = useLocalSearchParams();
  usePreferences();
  if (!role) return <Redirect href="/" />;
  const demoMode = isDemo();
  const doctor = role === 'doctor';
  const currentRole = doctor ? tr('Вы — врач') : tr('Вы — пациент');
  const switchLabel = doctor ? tr('В режим пациента') : tr('В режим врача');
  const tabs: { name: Tab; icon: typeof House; label: string }[] = doctor
    ? [
        { name: 'Home' as const, icon: House, label: tr('Сегодня') },
        { name: 'Visits', icon: CalendarDays, label: tr('Расписание') },
        { name: 'Patients' as const, icon: Users, label: tr('Пациенты') },
        { name: 'History' as const, icon: History, label: tr('История') },
        { name: 'Profile', icon: UserRound, label: tr('Профиль') },
      ]
    : [
        { name: 'Home', icon: House, label: tr('Главная') },
        { name: 'Visits', icon: CalendarDays, label: tr('Записи') },
        { name: 'History', icon: ClipboardPlus, label: tr('Медкарта') },
        { name: 'Profile', icon: UserRound, label: tr('Профиль') },
      ];
  const activeTab = tabs.find(item => item.name === tab)?.name ?? tabs[0].name;
  const setActiveTab = (value: Tab) => router.setParams({ tab: value, section: 'plan' });
  const titles: Record<Tab, string> = {
    Home: doctor ? tr('Сегодня') : demoMode ? tr('Привет, Иван') : tr('Мой кабинет'),
    Visits: doctor ? tr('Расписание') : tr('Мои записи'),
    Patients: tr('Пациенты'),
    History: doctor ? tr('История приёмов') : tr('Медкарта'),
    Profile: tr('Профиль'),
  };

  const handleLogout = () => {
    logout();
    clearVisitCache();
    clearDirectory();
    setRole(null);
  };

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.container}>

      <View style={styles.header}>
        <View style={{ flex: 1 }}>
          <Text accessibilityLiveRegion="polite" style={styles.headerEyebrow}>
            {currentRole} · {demoMode ? tr('Демо') : 'MyDoc'}
          </Text>
          <Text numberOfLines={1} adjustsFontSizeToFit style={styles.headerTitle}>
            {titles[activeTab]}
          </Text>
        </View>

        {demoMode && <Pressable accessibilityRole="button" accessibilityLabel={switchLabel}
          accessibilityHint={doctor ? tr('Открывает медкарту пациента') : tr('Открывает расписание врача')} onPress={() => {
          setRole(role === 'patient' ? 'doctor' : 'patient');
          setActiveTab(doctor ? 'History' : 'Visits');
        }} style={({ pressed }) => [styles.roleButton, pressed && styles.pressed]}>
          <ArrowLeftRight size={15} color={colors.accent} />
          <Text style={styles.switchText}>{switchLabel}</Text>
        </Pressable>}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr("Уведомления")}
          onPress={() => router.push('/notifications')}
          style={({ pressed }) => [
            styles.notificationButton,
            pressed && styles.notificationPressed,
          ]}
        >
          <Bell size={22} color={colors.accent} strokeWidth={1.8} />

        </Pressable>
      </View>

      {activeTab !== 'Profile' && <ConnectionStatus />}
      <View style={styles.screenContent}>
        {doctor && activeTab !== 'Profile' && (
          <DoctorCabinetPage key={activeTab} tab={activeTab} onSchedule={() => setActiveTab('Visits')} />
        )}
        {!doctor && activeTab === 'Home' && (
          <HomePage
            demoMode={demoMode}
            onBookAppointment={() => router.replace('/appointment')}
            onOpenVisits={() => setActiveTab('Visits')}
            onOpenHistory={() => setActiveTab('History')}
            onOpenServices={() => router.replace('/services')}
          />
        )}

        {!doctor && activeTab === 'Visits' && (
          <VisitsPage onBookAppointment={() => router.replace('/appointment')} />
        )}

        {!doctor && activeTab === 'History' && <HistoryPage />}

        {activeTab === 'Profile' && (
          <ProfileScreen
            role={role}
            demoMode={demoMode}
            onLogout={handleLogout}
            onOpenBooking={(branchId) => router.replace({ pathname: '/appointment', params: { branchId } })}
          />
        )}
      </View>

      <View style={styles.bottomNavigation}>
        {tabs.map(({ name, icon: Icon, label }, index) => {
          const active = activeTab === name;

          return (
            <React.Fragment key={name}>
              {role === 'patient' && index === 2 ? (
                <View style={styles.fabSlot}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={tr("Записаться на прием")}
                    onPress={() => router.replace('/appointment')}
                    style={({ pressed }) => [
                      styles.appointmentFab,
                      pressed && styles.fabPressed,
                    ]}
                  >
                    <Plus
                      size={25}
                      color={colors.onAccent}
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
                  numberOfLines={1} adjustsFontSizeToFit
                  style={[
                    styles.tabLabel,
                    active ? styles.activeTabLabel : undefined,
                  ]}
                >
                  {label}
                </Text>
              </Pressable>
            </React.Fragment>
          );
        })}
      </View>
    </SafeAreaView>
  );
}

const styles = themed(() => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    minHeight: 72,
    paddingVertical: 6,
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
  roleButton: {
    minHeight: 44, maxWidth: '46%', paddingHorizontal: 10, paddingVertical: 6,
    borderRadius: 16, backgroundColor: colors.accentTint,
    marginHorizontal: 6, flexDirection: 'row', alignItems: 'center', gap: 6,
  },
  switchText: {
    flexShrink: 1, fontSize: 12, fontWeight: '700', color: colors.text,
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
  screenContent: {
    flex: 1,
  },
  bottomNavigation: {
    minHeight: 70,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    backgroundColor: colors.surface,
  },
  tabItem: {
    flex: 1,
    minHeight: 64,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fabSlot: {
    width: 62,
    height: 64,
    alignItems: 'center',
  },
  appointmentFab: {
    position: 'absolute',
    top: -8,
    width: 56,
    height: 56,
    borderRadius: 29,
    backgroundColor: colors.solid,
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
    marginTop: 5,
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
}));
