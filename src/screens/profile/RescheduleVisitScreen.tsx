import { tr } from '../../i18n';
import { isDemo } from '../../services/authService';
import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { CalendarDays, Clock3 } from 'lucide-react-native';
import { getBookingService } from '../../services/bookingService';
import type {
  AppointmentRecordDto,
  SlotDto,
} from '../../types/booking';
import type { ProfileVisit } from '../../types/profile';
import { colors, themed } from '../../theme';
import { getAlmatyDateIso, isPastAlmatySlot } from '../../utils/almatyTime';

type Props = {
  visit: ProfileVisit;
  onBack: () => void;
  onSaved: (appointment: AppointmentRecordDto) => void;
};

function displayDate(date: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  return match ? `${match[3]}.${match[2]}.${match[1]}` : date;
}

export default function RescheduleVisitScreen({ visit, onBack, onSaved }: Props) {
  const [selectedDate, setSelectedDate] = useState(getAlmatyDateIso(1));
  const [slots, setSlots] = useState<SlotDto[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<SlotDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const requestSequence = useRef(0);

  useEffect(() => {
    const requestId = ++requestSequence.current;
    getBookingService().getSlots(
      visit.branchId,
      visit.serviceId,
      visit.staffId,
      selectedDate,
      visit.durationSeconds
    ).then((availableSlots) => {
      if (requestId !== requestSequence.current) return;
      setSlots(availableSlots.filter((slot) => !isPastAlmatySlot(slot.date, slot.time)));
    }).catch((failure: unknown) => {
      if (requestId !== requestSequence.current) return;
      setError(failure instanceof Error ? failure.message : tr('Не удалось загрузить свободное время.'));
    }).finally(() => {
      if (requestId === requestSequence.current) setLoading(false);
    });

    return () => {
      requestSequence.current += 1;
    };
  }, [selectedDate, visit]);

  const changeDate = (date: string) => {
    if (date === selectedDate) return;
    setSlots([]);
    setSelectedDate(date);
    setSelectedSlot(null);
    setLoading(true);
    setError('');
  };

  const dateOptions = [
    { label: tr('Завтра'), value: getAlmatyDateIso(1) },
    { label: tr('Через 2 дня'), value: getAlmatyDateIso(2) },
    { label: tr('Через 3 дня'), value: getAlmatyDateIso(3) },
    ...(!isDemo() ? Array.from({ length: 10 }, (_, i) => ({ label: tr('Через ') + (i+4) + (i === 0 ? tr(' дня') : tr(' дней')), value: getAlmatyDateIso(i+4) })) : []),
  ];

  const confirmReschedule = async () => {
    if (!selectedSlot || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      if (!isDemo()) {
        const available = await getBookingService().getSlots(visit.branchId, visit.serviceId, visit.staffId,
          selectedSlot.date, visit.durationSeconds);
        if (isPastAlmatySlot(selectedSlot.date, selectedSlot.time) || !available.some(s => s.time === selectedSlot.time && s.date === selectedSlot.date)) {
          setSelectedSlot(null);
          setSlots(available.filter(s => !isPastAlmatySlot(s.date, s.time)));
          throw new Error(tr('Это окно уже недоступно. Выберите другое время.'));
        }
      }
      const updated = await getBookingService().rescheduleAppointment(
        visit.id,
        visit.staffId,
        visit.serviceId,
        selectedSlot.date,
        selectedSlot.time
      );
      onSaved(updated);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : tr('Не удалось перенести запись.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.summary}>
        <Text style={styles.summaryTitle}>{visit.service}</Text>
        <Text style={styles.summaryText}>
          {visit.clinic} · {visit.doctor}
        </Text>
        <Text style={styles.summaryText}>
          {tr("Текущая запись:")} {visit.date} · {visit.time}
        </Text>
      </View>

      <Text style={styles.sectionTitle}>{tr("Выберите новую дату")}</Text>
      <ScrollView horizontal contentContainerStyle={styles.dateRow}>
        {dateOptions.map((option) => (
          <Pressable
            key={option.value}
            accessibilityRole="button"
            accessibilityState={{ selected: selectedDate === option.value }}
            disabled={submitting} onPress={() => changeDate(option.value)}
            style={[
              styles.dateOption,
              selectedDate === option.value && styles.dateOptionSelected,
            ]}
          >
            <CalendarDays
              size={16}
              color={selectedDate === option.value ? colors.accent : colors.muted}
            />
            <Text
              style={[
                styles.dateLabel,
                selectedDate === option.value && styles.dateLabelSelected,
              ]}
            >
              {option.label}
            </Text>
            <Text style={styles.dateValue}>{displayDate(option.value)}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <Text style={styles.sectionTitle}>{tr("Свободное время")}</Text>
      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={colors.accent} />
          <Text style={styles.secondaryText}>{tr("Загружаем свободные окна…")}</Text>
        </View>
      ) : slots.length === 0 && !error ? (
        <View style={styles.empty}>
          <Text style={styles.secondaryText}>{tr("На эту дату нет свободного времени.")}</Text>
        </View>
      ) : (
        <ScrollView
          horizontal
          contentContainerStyle={styles.slotRow}
          bounces={false}
          overScrollMode="never"
          showsHorizontalScrollIndicator={false}
        >
          {slots.map((slot) => (
            <Pressable
              key={slot.id}
              accessibilityRole="button"
              accessibilityState={{ selected: selectedSlot?.id === slot.id }}
              onPress={() => setSelectedSlot(slot)}
              style={[
                styles.slot,
                selectedSlot?.id === slot.id && styles.slotSelected,
              ]}
            >
              <Clock3
                size={15}
                color={selectedSlot?.id === slot.id ? colors.onAccent : colors.accent}
              />
              <Text
                style={[
                  styles.slotText,
                  selectedSlot?.id === slot.id && styles.slotTextSelected,
                ]}
              >
                {slot.time}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      )}

      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}

      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          disabled={submitting} onPress={onBack}
          style={styles.secondaryButton}
        >
          <Text style={styles.secondaryButtonText}>{tr("Назад")}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: !selectedSlot || submitting }}
          disabled={!selectedSlot || submitting}
          onPress={confirmReschedule}
          style={[
            styles.primaryButton,
            (!selectedSlot || submitting) && styles.buttonDisabled,
          ]}
        >
          <Text style={styles.primaryButtonText}>
            {submitting ? tr('Сохраняем…') : tr('Подтвердить перенос')}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  container: { padding: 14 },
  summary: {
    borderRadius: 14,
    backgroundColor: colors.accentTint,
    padding: 12,
    marginBottom: 18,
  },
  summaryTitle: { color: colors.text, fontSize: 15, fontWeight: '800' },
  summaryText: { color: colors.muted, fontSize: 12, marginTop: 5 },
  sectionTitle: {
    color: colors.text,
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 9,
  },
  dateRow: { flexDirection: 'row', gap: 7, marginBottom: 18 },
  dateOption: {
    minWidth: 105,
    minHeight: 78,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    padding: 5,
  },
  dateOptionSelected: { borderColor: colors.accent, backgroundColor: colors.accentTint },
  dateLabel: { color: colors.muted, fontSize: 10, fontWeight: '700', marginTop: 4 },
  dateLabelSelected: { color: colors.accent },
  dateValue: { color: colors.text, fontSize: 10, marginTop: 3 },
  slotRow: { gap: 8, paddingBottom: 6 },
  slot: {
    minWidth: 76,
    height: 42,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    borderRadius: 10,
    paddingHorizontal: 10,
  },
  slotSelected: { backgroundColor: colors.solid, borderColor: colors.accent },
  slotText: { color: colors.accent, fontSize: 13, fontWeight: '700' },
  slotTextSelected: { color: colors.onAccent },
  loading: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 10 },
  empty: { minHeight: 60, justifyContent: 'center' },
  secondaryText: { color: colors.muted, fontSize: 12 },
  error: {
    color: colors.danger,
    backgroundColor: colors.dangerSoft,
    borderRadius: 10,
    padding: 10,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 10,
  },
  actions: { flexDirection: 'row', gap: 8, marginTop: 18 },
  secondaryButton: {
    minWidth: 80,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  secondaryButtonText: { color: colors.text, fontSize: 13, fontWeight: '700' },
  primaryButton: {
    flex: 1,
    height: 46,
    borderRadius: 12,
    backgroundColor: colors.solid,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  primaryButtonText: { color: colors.onAccent, fontSize: 13, fontWeight: '800' },
  buttonDisabled: { opacity: 0.45 },
}));
