import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { ArrowLeft, Bell } from 'lucide-react-native';
import { colors } from '../theme';
import { useVisits } from './VisitTools';
import styles from './styles/NotificationsPage.styles';

type NotificationsPageProps = {
  onBack: () => void;
};

export default function NotificationsPage({ onBack }: NotificationsPageProps) {
  const { visits, filter, loading, error } = useVisits();
  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" onPress={onBack} style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}>
          <ArrowLeft size={21} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Уведомления</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        bounces={false}
        overScrollMode="never"
        showsVerticalScrollIndicator={false}
      >
        {filter}
        {visits.map(v => <View style={styles.noticeCard} key={v.id}>
          <View style={[styles.noticeIcon, styles.noticeIconBlue]}><Bell size={21} color={colors.accent}/></View>
          <View style={styles.noticeText}>
            <Text style={styles.noticeTitle}>{v.journalState ? v.journalState : v.protocol ? 'Протокол готов' : v.status === 'cancelled' ? 'Запись отменена' : v.moved ? 'Приём перенесён' : 'Запись подтверждена'}</Text>
            <Text style={styles.noticeSubtitle}>{v.date} · {v.time} · {v.clinic} · {v.service}</Text>
          </View>
        </View>)}
        {!loading && !error && !visits.length && <View style={styles.noticeCard}>
          <View style={[styles.noticeIcon, styles.noticeIconBlue]}>
            <Bell size={21} color={colors.accent} />
          </View>
          <View style={styles.noticeText}>
            <Text style={styles.noticeTitle}>Уведомлений пока нет</Text>
            <Text style={styles.noticeSubtitle}>Напоминания о записи и важные сообщения появятся здесь</Text>
          </View>
        </View>}
      </ScrollView>
    </View>
  );
}
