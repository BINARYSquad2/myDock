import { tr } from '../i18n';
import {
  Text,
  View,
  Pressable,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, Stethoscope, UserRound } from 'lucide-react-native';
import { colors } from '../theme';
import type { Role } from './types';
import styles from './styles/RoleSelectionPage.styles';

type RoleSelectionPageProps = {
  demoMode: boolean;
  onSelectRole: (role: Role) => void;
  onBack: () => void;
};

export default function RoleSelectionPage({
  demoMode,
  onSelectRole,
  onBack,
}: RoleSelectionPageProps) {
  return (
    <SafeAreaView edges={['top']} style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr("Назад")}
          onPress={onBack}
          style={styles.backButton}
        >
          <ArrowLeft size={22} color={colors.text} />
        </Pressable>
        <Text style={styles.title}>
          {demoMode ? tr('Выберите демо-профиль') : tr('Кто входит в MyDoc?')}
        </Text>
        <Text style={styles.subtitle}>
          {demoMode
            ? tr('Выберите роль. Обе роли используют одни и те же тестовые записи на этом телефоне.')
            : tr('Выберите тестовую роль для входа по номеру телефона')}
        </Text>

        <Pressable
          accessibilityRole="button"
          onPress={() => onSelectRole('patient')}
          style={({ pressed }) => [styles.roleCard, pressed && styles.pressed]}
        >
          <View style={styles.roleIcon}>
            <UserRound size={24} color={colors.accent} />
          </View>
          <View style={styles.roleText}>
            <Text style={styles.roleTitle}>
              {demoMode ? tr('Демо пациента') : tr('Войти как пациент')}
            </Text>
            <Text style={styles.roleDescription}>
              {demoMode
                ? tr('Запишитесь на приём и откройте план лечения')
                : tr('Запись к врачу и доступ к медицинским документам')}
            </Text>
          </View>
          <ArrowLeft size={18} color={colors.muted} style={styles.forwardArrow} />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => onSelectRole('doctor')}
          style={({ pressed }) => [styles.roleCard, pressed && styles.pressed]}
        >
          <View style={[styles.roleIcon, styles.doctorIcon]}>
            <Stethoscope size={24} color={colors.accent} />
          </View>
          <View style={styles.roleText}>
            <Text style={styles.roleTitle}>
              {demoMode ? tr('Демо врача') : tr('Войти как врач')}
            </Text>
            <Text style={styles.roleDescription}>
              {demoMode
                ? tr('Откройте расписание и заполните протокол')
                : tr('Журнал приёмов по датам и филиалам')}
            </Text>
          </View>
          <ArrowLeft size={18} color={colors.muted} style={styles.forwardArrow} />
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}
