import { StatusBar } from 'expo-status-bar';
import {
  SafeAreaView,
  Text,
  View,
  Pressable,
} from 'react-native';
import { ArrowLeft, Stethoscope, UserRound } from 'lucide-react-native';
import type { Role } from './types';
import styles from './styles/RoleSelectionPage.styles';

type RoleSelectionPageProps = {
  onSelectRole: (role: Role) => void;
  onBack: () => void;
};

export default function RoleSelectionPage({
  onSelectRole,
  onBack,
}: RoleSelectionPageProps) {
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      <View style={styles.content}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Назад"
          onPress={onBack}
          style={styles.backButton}
        >
          <ArrowLeft size={22} color="#25334A" />
        </Pressable>
        <Text style={styles.title}>Выберите способ входа</Text>
        <Text style={styles.subtitle}>
          Доступные роли и клиники MyDoc проверит после авторизации
        </Text>

        <Pressable
          accessibilityRole="button"
          onPress={() => onSelectRole('patient')}
          style={({ pressed }) => [styles.roleCard, pressed && styles.pressed]}
        >
          <View style={styles.roleIcon}>
            <UserRound size={24} color="#3978DB" />
          </View>
          <View style={styles.roleText}>
            <Text style={styles.roleTitle}>Войти как пациент</Text>
            <Text style={styles.roleDescription}>
              Запись к врачу и доступ к медицинским документам
            </Text>
          </View>
          <ArrowLeft size={18} color="#8A9AAF" style={styles.forwardArrow} />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => onSelectRole('doctor')}
          style={({ pressed }) => [styles.roleCard, pressed && styles.pressed]}
        >
          <View style={[styles.roleIcon, styles.doctorIcon]}>
            <Stethoscope size={24} color="#1F9B7A" />
          </View>
          <View style={styles.roleText}>
            <Text style={styles.roleTitle}>Войти как врач</Text>
            <Text style={styles.roleDescription}>
              Работа с расписанием и карточками пациентов
            </Text>
          </View>
          <ArrowLeft size={18} color="#8A9AAF" style={styles.forwardArrow} />
        </Pressable>
      </View>
    </SafeAreaView>
  );
}
