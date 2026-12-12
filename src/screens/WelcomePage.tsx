import { StatusBar } from 'expo-status-bar';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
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
    <SafeAreaView edges={['top']} style={styles.container}>
      <StatusBar style="dark" />
      <View style={styles.content}>
        <Text style={styles.title}>Welcome</Text>

        <Pressable
          accessibilityRole="button"
          onPress={onLogin}
          style={({ pressed }) => [
            styles.button,
            styles.primaryButton,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.primaryButtonText}>Войти</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={onFirstAppointment}
          style={({ pressed }) => [
            styles.button,
            styles.secondaryButton,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.secondaryButtonText}>Записаться на приём</Text>
        </Pressable>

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
