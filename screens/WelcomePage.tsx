import { StatusBar } from 'expo-status-bar';
import { Pressable, SafeAreaView, Text, View } from 'react-native';
import styles from './styles/WelcomePage.styles';

type WelcomePageProps = {
  onFirstAppointment: () => void;
  onLogin: () => void;
  onRegister: () => void;
};

export default function WelcomePage({
  onFirstAppointment,
  onLogin,
  onRegister,
}: WelcomePageProps) {
  return (
    <SafeAreaView style={styles.container}>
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
          onPress={onRegister}
          style={({ pressed }) => [
            styles.button,
            styles.secondaryButton,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.secondaryButtonText}>Создать карточку пациента</Text>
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
      </View>
    </SafeAreaView>
  );
}
