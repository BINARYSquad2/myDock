import { StatusBar } from 'expo-status-bar';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CalendarPlus, HeartPulse, LockKeyhole } from 'lucide-react-native';
import { colors } from '../theme';
import styles from './styles/WelcomePage.styles';

type WelcomePageProps = {
  onGuestAccess: () => void;
  onFirstAppointment: () => void;
  onLogin: () => void;
  onRegister: () => void;
};

export default function WelcomePage({
  onGuestAccess,
  onFirstAppointment,
  onLogin,
  onRegister,
}: WelcomePageProps) {
  return (
    <SafeAreaView edges={['top']} style={styles.container}>
      <StatusBar style="dark" />
      <View style={styles.content}>
        <View style={styles.brandRow}>
          <View style={styles.brandIcon}>
            <HeartPulse size={26} color={colors.surface} />
          </View>
          <Text style={styles.brandName}>MyDoc</Text>
        </View>

        <View style={styles.hero}>
          <View style={styles.heroDecoration} />
          <Text style={styles.eyebrow}>Цифровая медицина</Text>
          <Text style={styles.title}>Забота о вашем здоровье в одном приложении</Text>
          <Text style={styles.subtitle}>
            Записывайтесь к специалистам, следите за визитами и храните медицинскую информацию безопасно
          </Text>
        </View>

        <View style={styles.featureRow}>
          <View style={styles.featureIcon}>
            <CalendarPlus size={20} color={colors.accent} />
          </View>
          <Text style={styles.featureText}>Быстрая запись на прием</Text>
        </View>
        <View style={styles.featureRow}>
          <View style={styles.featureIcon}>
            <LockKeyhole size={20} color={colors.secondary} />
          </View>
          <Text style={styles.featureText}>Защищенные персональные данные</Text>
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
            <Text style={styles.primaryButtonText}>Записаться на прием</Text>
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
            <Text style={styles.secondaryButtonText}>У меня есть аккаунт</Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            onPress={onRegister}
            style={({ pressed }) => [
              styles.registerLink,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.registerLinkText}>Создать карточку пациента</Text>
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
          <Text style={styles.guestButtonText}>Продолжить без входа</Text>
        </Pressable>
        <Text style={styles.guestNotice}>
          Гостевой режим: только демонстрационные данные
        </Text>
      </View>
    </SafeAreaView>
  );
}
