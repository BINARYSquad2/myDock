import React from 'react';
import { CalendarDays } from 'lucide-react-native';
import { Text, View } from 'react-native';
import { colors } from '../theme';
import styles from './styles/DoctorCabinetPage.styles';

export default function DoctorCabinetPage() {
  return (
    <View style={styles.content}>
      <View style={styles.icon}>
        <CalendarDays size={28} color={colors.accent} />
      </View>
      <Text style={styles.title}>Кабинет врача</Text>
      <Text style={styles.message}>
        Расписание и приёмы появятся после подключения API врача.
      </Text>
    </View>
  );
}
