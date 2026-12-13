import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { loadVisits } from '../services/mobileRecords';
import { visitOrder } from '../services/appointmentStore';
import { clinics } from '../services/demoCatalog';
import { isDemo } from '../services/authService';
import { colors } from '../theme';
import type { ProfileVisit } from '../types/profile';

export function useVisits() {
  const [visits, setVisits] = useState<ProfileVisit[]>([]);
  const [error, setError] = useState('');
  const [branch, setBranch] = useState('');
  const [loading, setLoading] = useState(!isDemo());
  const sequence = useRef(0);
  const refresh = useCallback(async () => {
    const current = ++sequence.current;
    setLoading(true);
    const show = (rows: ProfileVisit[]) => {
      if (sequence.current !== current) return;
      setVisits([...rows].sort(visitOrder));
      setError('');
      setLoading(false);
    };
    try {
      show(await loadVisits(show));
    } catch {
      if (sequence.current === current) {
        setLoading(false);
        setError('Не удалось обновить записи. Нажмите, чтобы повторить.');
      }
    }
  }, []);
  useFocusEffect(useCallback(() => { void refresh(); return () => { sequence.current++; }; }, [refresh]));
  const choices = isDemo() ? clinics : Array.from(new Map(visits.map(v => [v.branchId, { id: v.branchId, name: v.clinic }])).values());
  const filter = <View>
    {loading ? <Text style={ui.meta}>Обновляем записи…</Text> : !isDemo() && !error &&
      <Pressable accessibilityRole="button" onPress={refresh} style={ui.chip}><Text style={ui.link}>Обновить записи</Text></Pressable>}
    {error ? <Pressable onPress={refresh}><Text style={ui.danger}>{error}</Text></Pressable> : null}
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={ui.row}>
      {[{ id: '', name: 'Все' }, ...choices].map(c => <Pressable accessibilityRole="button"
        accessibilityState={{ selected: branch === c.id }} key={c.id}
        onPress={() => setBranch(c.id)} style={({ pressed }) => [ui.chip, branch === c.id && ui.active, pressed && { opacity: 0.72 }]}>
        <Text style={branch === c.id ? ui.white : ui.link}>{isDemo() ? c.name.replace('Тестовый центр', 'Центр') : c.name}</Text>
      </Pressable>)}
    </ScrollView>
  </View>;
  return { visits: visits.filter(v => !branch || v.branchId === branch), filter, refresh, loading, error };
}

export function Protocol({ visit }: { visit: ProfileVisit }) {
  if (!visit.protocol) return null;
  return <View style={ui.card}>
    <Text style={ui.link}>{visit.date} · {visit.time}</Text>
    <Text style={ui.title}>{visit.protocol.template} · {visit.service}</Text>
    <Text style={ui.meta}>{visit.clinic} · {visit.doctor}</Text>
    <Text style={ui.label}>Заключение</Text>
    <Text selectable style={ui.body}>{visit.protocol.findings}</Text>
    <Text style={ui.label}>Рекомендации</Text>
    <Text selectable style={ui.body}>{visit.protocol.plan}</Text>
  </View>;
}

export const ui = StyleSheet.create({
  card: { padding: 16, gap: 7, marginTop: 12, backgroundColor: colors.surface, borderRadius: 18, borderWidth: 1, borderColor: colors.border },
  title: { fontSize: 18, fontWeight: '800', color: colors.text },
  meta: { fontSize: 13, lineHeight: 19, color: colors.muted },
  body: { fontSize: 15, lineHeight: 22, color: colors.text },
  label: { marginTop: 8, color: colors.text, fontSize: 14, fontWeight: '700' },
  row: { flexDirection: 'row', gap: 8, paddingVertical: 10 },
  chip: { paddingHorizontal: 13, justifyContent: 'center', minHeight: 44, borderRadius: 14, backgroundColor: colors.accentTint },
  active: { backgroundColor: colors.accent },
  white: { color: colors.surface, fontWeight: '700' },
  link: { color: colors.accent, fontWeight: '700' },
  danger: { color: colors.danger, fontWeight: '700' },
  input: { backgroundColor: colors.input, borderRadius: 12, color: colors.text, padding: 12, minHeight: 88, textAlignVertical: 'top', borderWidth: 1, borderColor: colors.border },
});
