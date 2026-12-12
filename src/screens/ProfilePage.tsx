import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { ChevronRight, HelpCircle, LockKeyhole, Settings, UserRound } from 'lucide-react-native';
import { colors } from '../theme';
import styles from './styles/ProfilePage.styles';

type ProfilePageProps = {
  onLogout: () => void;
};

export default function ProfilePage({ onLogout }: ProfilePageProps) {
  const menu = [
    { icon: UserRound, title: 'Личные данные', subtitle: 'Профиль и контакты' },
    { icon: LockKeyhole, title: 'Безопасность', subtitle: 'Пароль и вход' },
    { icon: Settings, title: 'Настройки', subtitle: 'Уведомления и приложение' },
    { icon: HelpCircle, title: 'Помощь', subtitle: 'Поддержка и вопросы' },
  ];

  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <Text style={styles.title}>Профиль</Text>

      <View style={styles.profileCard}>
        <View style={styles.avatar}>
          <UserRound size={32} color={colors.accent} />
        </View>
        <View style={styles.profileText}>
          <Text style={styles.profileTitle}>Аккаунт пациента</Text>
          <Text style={styles.profileSubtitle}>Данные загрузятся после входа</Text>
        </View>
      </View>

      <View style={styles.menuCard}>
        {menu.map(({ icon: Icon, title, subtitle }) => (
          <Pressable
            key={title}
            accessibilityRole="button"
            style={({ pressed }) => [styles.menuRow, pressed && styles.pressed]}
          >
            <View style={styles.menuIcon}>
              <Icon size={20} color={colors.accent} />
            </View>
            <View style={styles.menuText}>
              <Text style={styles.menuTitle}>{title}</Text>
              <Text style={styles.menuSubtitle}>{subtitle}</Text>
            </View>
            <ChevronRight size={18} color={colors.muted} />
          </Pressable>
        ))}
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={onLogout}
        style={({ pressed }) => [styles.logoutButton, pressed && styles.pressed]}
      >
        <Text style={styles.logoutText}>Выйти из аккаунта</Text>
      </Pressable>
    </ScrollView>
  );
}
