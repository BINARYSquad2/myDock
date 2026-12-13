import { tr } from '../i18n';
import Disclosure from './Disclosure';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, TextInput, Text, View } from 'react-native';
import { Clock3, CalendarPlus, CalendarX2 } from 'lucide-react-native';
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
  const cancel = (visit: ProfileVisit) => Alert.alert(tr('Отменить приём?'), visit.service + ' · ' + visit.date + ' · ' + visit.time, [
    { text: tr('Оставить'), style: 'cancel' },
    { text: tr('Отменить запись'), style: 'destructive', onPress: async () => {
      setBusy(true);
      try {
        await getBookingService().cancelAppointment(visit.id, visit.branchId, '3');
        if (!isDemo()) await updateSavedAppointment(visit.id, { status: 'cancelled' });
        await refresh();
      } catch (e) {
        Alert.alert(tr('Ошибка отмены'), e instanceof Error ? e.message : tr('Попробуйте ещё раз'));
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
      {filter}

      <View style={styles.segment}>
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: tab === 'upcoming' }}
          onPress={() => setTab('upcoming')}
          style={[styles.segmentItem, tab === 'upcoming' && styles.segmentItemActive]}
        >
          <Text style={[styles.segmentText, tab === 'upcoming' && styles.segmentTextActive]}>
            {tr("Предстоящие")}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="tab"
          accessibilityState={{ selected: tab === 'past' }}
          onPress={() => setTab('past')}
          style={[styles.segmentItem, tab === 'past' && styles.segmentItemActive]}
        >
          <Text style={[styles.segmentText, tab === 'past' && styles.segmentTextActive]}>
            {tr("Прошедшие")}
          </Text>
        </Pressable>
      </View>

      {(tab === 'upcoming' ? upcoming : past).map((visit) => (
        <Disclosure key={visit.id} title={visit.time + '  ·  ' + visit.service}
          subtitle={[visit.date, visit.clinic, visit.doctor].filter(Boolean).join(' · ')}>
            <Text style={ui.meta}>№ {visit.id}{visit.journalState ? ' · ' + tr(visit.journalState) : ''}</Text>
            {tab === 'upcoming' && visit.readOnly ? <Text style={ui.meta}>{tr("Из МИС · только просмотр")}</Text> : tab === 'upcoming' ? <>
              <View style={[ui.row, { flexWrap: 'wrap' }]}>
                <Pressable disabled={busy} style={ui.chip} onPress={() => setMoving(visit)}><Text style={ui.link}>{tr("Перенести")}</Text></Pressable>
                <Pressable disabled={busy} style={[ui.chip, { backgroundColor: colors.dangerSoft }]} onPress={() => cancel(visit)}><Text style={ui.danger}>{tr("Отменить")}</Text></Pressable>
              </View>
              {isDemo() && (editing === visit.id ? <>
                <Text style={ui.meta}>{tr("Только тестовые данные")}</Text>
                <TextInput accessibilityLabel={tr("Вопрос врачу")} placeholder={tr("Что обсудить на приёме?")} style={ui.input} multiline maxLength={400} value={question} onChangeText={setQuestion}/>
                <Pressable style={ui.chip} onPress={async () => {
                  try {
                    await updateSavedAppointment(visit.id, { question: question.trim() || undefined });
                    setEditing('');
                    await refresh();
                  } catch { Alert.alert(tr('Не удалось сохранить вопрос')); }
                }}><Text style={ui.link}>{tr("Сохранить")}</Text></Pressable>
              </> : <Pressable style={ui.chip} onPress={() => {
                setEditing(visit.id);
                setQuestion(visit.question ?? '');
              }}><Text style={ui.link}>{visit.question || tr('+ Вопрос врачу')}</Text></Pressable>)}
            </> : visit.protocol ? <Pressable accessibilityRole="button" style={ui.chip}
              onPress={() => router.setParams({ tab: 'History', section: 'documents', visitId: visit.id })}>
              <Text style={ui.link}>{tr("Протокол в медкарте →")}</Text>
            </Pressable> : <Text style={visit.status === 'cancelled' ? ui.danger : ui.meta}>
              {visit.status === 'cancelled' ? tr('Отменён') : tr('Время приёма прошло')}
            </Text>}
        </Disclosure>
      ))}

      {!loading && !error && (tab === 'upcoming' ? upcoming : past).length === 0 && (
        <View style={styles.emptyCard}>
          <View style={styles.emptyIcon}>
            {tab === 'upcoming'
              ? <CalendarPlus size={32} color={colors.accent} />
              : <CalendarX2 size={32} color={colors.muted} />}
          </View>
          <Text style={styles.emptyTitle}>
            {tab === 'upcoming' ? tr('Нет предстоящих визитов') : tr('История записей пуста')}
          </Text>
          <Text style={styles.emptySubtitle}>
            {tab === 'upcoming'
              ? tr('Запишитесь к врачу в удобное время')
              : tr('Завершенные приемы появятся здесь')}
          </Text>
          {tab === 'upcoming' && (
            <Pressable
              accessibilityRole="button"
              onPress={onBookAppointment}
              style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
            >
              <Clock3 size={18} color={colors.onAccent} />
              <Text style={styles.primaryButtonText}>{tr("Записаться на прием")}</Text>
            </Pressable>
          )}
        </View>
      )}
    </ScrollView>
  );
}
