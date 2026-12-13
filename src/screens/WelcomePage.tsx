import { testStand } from '../services/apiBase';
import { StatusBar } from 'expo-status-bar';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CalendarPlus, HeartPulse, ClipboardCheck, ArrowRight } from 'lucide-react-native';
import { colors } from '../theme';
import styles from './styles/WelcomePage.styles';

type WelcomePageProps = {
  onGuestAccess: () => void;
  onFirstAppointment: () => void;
  onLogin: () => void;
};

export default function WelcomePage({
  onGuestAccess,
  onFirstAppointment,
  onLogin,
}: WelcomePageProps) {
  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.container}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.brandRow}>
          <View style={styles.brandIcon}>
            <HeartPulse size={26} color={colors.surface} />
          </View>
          <Text style={styles.brandName}>MyDoc</Text>
        </View>

        <View style={styles.hero}>
          <View style={styles.heroDecoration} />
          <Text style={styles.eyebrow}>{testStand ? 'MyDoc · тестовый стенд' : 'Цифровая медицина'}</Text>
          <Text style={styles.title}>От записи к врачу до плана лечения</Text>
          <Text style={styles.subtitle}>
            Выберите клинику, сохраните рекомендации врача и отмечайте выполненное.
          </Text>
        </View>

        <View style={styles.featureRow}>
          <View style={styles.featureIcon}>
            <CalendarPlus size={20} color={colors.accent} />
          </View>
          <Text style={styles.featureText}>Запись с сохранением черновика</Text>
        </View>
        <View style={styles.featureRow}>
          <View style={styles.featureIcon}>
            <ClipboardCheck size={20} color={colors.secondary} />
          </View>
          <Text style={styles.featureText}>План лечения и напоминания</Text>
        </View>

        <View style={styles.actions}>
          <Pressable
            accessibilityRole="button"
            onPress={onFirstAppointment}
            style={({ pressed }) => [
              styles.button,
              styles.primaryButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.primaryButtonText}>{testStand ? 'Записаться на приём' : 'Записаться впервые'}</Text>
            <ArrowRight color={colors.surface} size={20}/>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={onLogin}
            style={({ pressed }) => [
              styles.button,
              styles.secondaryButton,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.secondaryButtonText}>Войти в аккаунт</Text>
          </Pressable>
        </View>

        <Pressable
          accessibilityRole="button"
          onPress={onGuestAccess}
          style={({ pressed }) => [
            styles.button,
            styles.guestButton,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.guestButtonText}>Демо-режим</Text>
        </Pressable>
        <Text style={styles.guestNotice}>
          Пациент или врач · без входа и отправки данных
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
