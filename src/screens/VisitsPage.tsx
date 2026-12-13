import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { CalendarDays, CalendarPlus, CalendarX2, Clock3, MapPin } from 'lucide-react-native';
import { colors } from '../theme';
import styles from './styles/VisitsPage.styles';
import { getSavedAppointments } from '../services/appointmentStore';
import type { ProfileVisit } from '../types/profile';

type VisitsPageProps = {
  onBookAppointment: () => void;
};

export default function VisitsPage({ onBookAppointment }: VisitsPageProps) {
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming');
  const [visits, setVisits] = useState<ProfileVisit[]>([]);

  useEffect(() => {
    let active = true;
    void getSavedAppointments()
      .then((saved) => {
        if (active) setVisits(saved);
      })
      .catch(() => {
        if (active) setVisits([]);
      });
    return () => {
      active = false;
    };
  }, []);

  const upcoming = visits.filter((visit) => visit.status === 'upcoming');
  const past = visits.filter((visit) => visit.status !== 'upcoming');

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      scrollEnabled={false}
      bounces={false}
      overScrollMode="never"
      showsVerticalScrollIndicator={false}
    >
      <Text style={styles.title}>Мои записи</Text>
      <Text style={styles.subtitle}>Управляйте визитами и переносите приемы</Text>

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
          </View>
        </View>
      ))}

      {(tab === 'upcoming' ? upcoming : past).length === 0 && (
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
