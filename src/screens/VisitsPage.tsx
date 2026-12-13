import { router } from 'expo-router';
import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, TextInput, Text, View } from 'react-native';
import { CalendarDays, CalendarPlus, CalendarX2, Clock3, MapPin } from 'lucide-react-native';
import { colors } from '../theme';
import styles from './styles/VisitsPage.styles';
import { getBookingService } from '../services/bookingService';
import { isDemo } from '../services/authService';
import RescheduleVisitScreen from './profile/RescheduleVisitScreen';
import { ui, useVisits } from './VisitTools';
import { isPastAlmatySlot } from '../utils/almatyTime';
import { isoDate, updateSavedAppointment } from '../services/appointmentStore';
import type { ProfileVisit } from '../types/profile';

type VisitsPageProps = {
  onBookAppointment: () => void;
};

export default function VisitsPage({ onBookAppointment }: VisitsPageProps) {
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  const { visits, filter, refresh, loading, error } = useVisits();
  const [moving, setMoving] = useState<ProfileVisit | null>(null);
  const [editing, setEditing] = useState('');
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState(false);
  const cancel = (visit: ProfileVisit) => Alert.alert('Отменить приём?', visit.service + ' · ' + visit.date + ' · ' + visit.time, [
    { text: 'Оставить', style: 'cancel' },
    { text: 'Отменить запись', style: 'destructive', onPress: async () => {
      setBusy(true);
      try {
        await getBookingService().cancelAppointment(visit.id, visit.branchId, '3');
        if (!isDemo()) await updateSavedAppointment(visit.id, { status: 'cancelled' });
        await refresh();
      } catch (e) {
        Alert.alert('Ошибка отмены', e instanceof Error ? e.message : 'Попробуйте ещё раз');
      } finally { setBusy(false); }
    } },
  ]);

  if (moving) return <ScrollView contentContainerStyle={styles.content}>
    <RescheduleVisitScreen visit={moving} onBack={() => setMoving(null)}
      onSaved={async result => {
        if (!isDemo()) await updateSavedAppointment(result.id, {
          date: result.date.split('-').reverse().join('.'), time: result.time, moved: true,
        });
        await refresh();
        setMoving(null);
      }} />
  </ScrollView>;

  const isUpcoming = (visit: ProfileVisit) => visit.status === 'upcoming' && !isPastAlmatySlot(isoDate(visit), visit.time);
  const upcoming = visits.filter(isUpcoming);
  const past = visits.filter(visit => !isUpcoming(visit)).reverse();

  return (
    <ScrollView
      automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}
      bounces={false}
      overScrollMode="never"
      showsVerticalScrollIndicator={false}
    >
      <Text style={ui.meta}>{isDemo() ? 'Демо · время Алматы' : 'Журнал MyDoc · время Алматы'}</Text>
      {filter}

      <View style={styles.segment}>
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: tab === 'upcoming' }}
          onPress={() => setTab('upcoming')}
          style={[styles.segmentItem, tab === 'upcoming' && styles.segmentItemActive]}
        >
          <Text style={[styles.segmentText, tab === 'upcoming' && styles.segmentTextActive]}>
            Предстоящие
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: tab === 'past' }}
          onPress={() => setTab('past')}
          style={[styles.segmentItem, tab === 'past' && styles.segmentItemActive]}
        >
          <Text style={[styles.segmentText, tab === 'past' && styles.segmentTextActive]}>
            Прошедшие
          </Text>
        </Pressable>
      </View>

      {(tab === 'upcoming' ? upcoming : past).map((visit) => (
        <View key={visit.id} style={styles.visitCard}>
          <View style={styles.visitIcon}>
            <CalendarDays size={22} color={colors.accent} />
          </View>
          <View style={styles.visitText}>
            <Text style={styles.visitTitle}>{visit.service}</Text>
            <Text style={styles.visitMeta}>{visit.doctor}</Text>
            <Text style={ui.meta}>№ {visit.id}{visit.journalState ? ' · ' + visit.journalState : ''}</Text>
            <View style={styles.visitDetails}>
              <Clock3 size={14} color={colors.muted} />
              <Text style={styles.visitDetailText}>{visit.date} · {visit.time}</Text>
            </View>
            {visit.clinic ? (
              <View style={styles.visitDetails}>
                <MapPin size={14} color={colors.muted} />
                <Text style={styles.visitDetailText}>{visit.clinic}</Text>
              </View>
            ) : null}
            {tab === 'upcoming' && visit.readOnly ? <Text style={ui.meta}>Из МИС · только просмотр</Text> : tab === 'upcoming' ? <>
              <View style={[ui.row, { flexWrap: 'wrap' }]}>
                <Pressable disabled={busy} style={ui.chip} onPress={() => setMoving(visit)}><Text style={ui.link}>Перенести</Text></Pressable>
                <Pressable disabled={busy} style={[ui.chip, { backgroundColor: colors.dangerSoft }]} onPress={() => cancel(visit)}><Text style={ui.danger}>Отменить</Text></Pressable>
              </View>
              {isDemo() && (editing === visit.id ? <>
                <Text style={ui.meta}>Только тестовые данные</Text>
                <TextInput accessibilityLabel="Вопрос врачу" placeholder="Что обсудить на приёме?" style={ui.input} multiline maxLength={400} value={question} onChangeText={setQuestion}/>
                <Pressable style={ui.chip} onPress={async () => {
                  try {
                    await updateSavedAppointment(visit.id, { question: question.trim() || undefined });
                    setEditing('');
                    await refresh();
                  } catch { Alert.alert('Не удалось сохранить вопрос'); }
                }}><Text style={ui.link}>Сохранить</Text></Pressable>
              </> : <Pressable style={ui.chip} onPress={() => {
                setEditing(visit.id);
                setQuestion(visit.question ?? '');
              }}><Text style={ui.link}>{visit.question || '+ Вопрос врачу'}</Text></Pressable>)}
            </> : visit.protocol ? <Pressable accessibilityRole="button" style={ui.chip}
              onPress={() => router.setParams({ tab: 'History', section: 'documents', visitId: visit.id })}>
              <Text style={ui.link}>Протокол в медкарте →</Text>
            </Pressable> : <Text style={visit.status === 'cancelled' ? ui.danger : ui.meta}>
              {visit.status === 'cancelled' ? 'Отменён' : 'Время приёма прошло'}
            </Text>}
          </View>
        </View>
      ))}

      {!loading && !error && (tab === 'upcoming' ? upcoming : past).length === 0 && (
        <View style={styles.emptyCard}>
          <View style={styles.emptyIcon}>
            {tab === 'upcoming'
              ? <CalendarPlus size={32} color={colors.accent} />
              : <CalendarX2 size={32} color={colors.muted} />}
          </View>
          <Text style={styles.emptyTitle}>
            {tab === 'upcoming' ? 'Нет предстоящих визитов' : 'История записей пуста'}
          </Text>
          <Text style={styles.emptySubtitle}>
            {tab === 'upcoming'
              ? 'Запишитесь к врачу в удобное время'
              : 'Завершенные приемы появятся здесь'}
          </Text>
          {tab === 'upcoming' && (
            <Pressable
              accessibilityRole="button"
              onPress={onBookAppointment}
              style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
            >
              <Clock3 size={18} color={colors.surface} />
              <Text style={styles.primaryButtonText}>Записаться на прием</Text>
            </Pressable>
          )}
        </View>
      )}
    </ScrollView>
  );
}
