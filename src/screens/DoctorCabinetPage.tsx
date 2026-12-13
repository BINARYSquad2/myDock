import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { CalendarDays, ChevronRight, MessageCircle, UserRound } from 'lucide-react-native';
import { colors } from '../theme';
import { isDemo } from '../services/authService';
import { isoDate } from '../services/appointmentStore';
import { doctorAgenda, type DoctorTab } from '../services/doctorFlow';
import { getAlmatyDateIso } from '../utils/almatyTime';
import type { ProfileVisit } from '../types/profile';
import { Protocol, ui, useVisits } from './VisitTools';
import styles from './styles/VisitsPage.styles';
import JournalPage from './JournalPage';

type Props = { tab: DoctorTab; onSchedule: () => void };

export default function DoctorCabinetPage(props: Props) {
  return isDemo() ? <DemoCabinet {...props} /> : <JournalPage />;
}

function AppointmentRow({ visit }: { visit: ProfileVisit }) {
  return <Pressable accessibilityRole="button" style={({ pressed }) => [ui.card, pressed && styles.pressed]}
    onPress={() => router.push({ pathname: '/consultation', params: { id: visit.id } })}>
    <View style={s.line}>
      <CalendarDays size={17} color={colors.accent} />
      <Text style={[ui.link, s.grow]}>{visit.date} · {visit.time}</Text>
      <Text style={visit.protocol ? s.finished : ui.meta}>{visit.protocol ? 'Завершён' : 'Запланирован'}</Text>
    </View>
    <Text style={ui.title}>Иван Иванов</Text>
    <Text style={ui.body}>{visit.service}</Text>
    <Text style={ui.meta}>{visit.clinic} · № {visit.id}</Text>
    {!!visit.question && <View style={s.line}><MessageCircle size={16} color={colors.secondary}/>
      <Text numberOfLines={2} style={[ui.body, s.grow]}>{visit.question}</Text></View>}
    <View style={s.line}><Text style={[ui.link, s.grow]}>{visit.protocol ? 'Открыть протокол' : 'Открыть карточку'}</Text>
      <ChevronRight size={18} color={colors.accent}/></View>
  </Pressable>;
}

function DemoCabinet({ tab, onSchedule }: Props) {
  const { visits, filter } = useVisits();
  const [period, setPeriod] = useState(0);
  const [query, setQuery] = useState('');
  const [chart, setChart] = useState('');
  const today = getAlmatyDateIso();
  const { daily, completed, remaining, schedule, history, records } = doctorAgenda(visits, today);
  const all = schedule.filter(v => isoDate(v) >= today);
  const appointments = period === 0 ? all : period === 3 ? schedule.filter(v => isoDate(v) < today)
    : all.filter(v => isoDate(v) === getAlmatyDateIso(period - 1));
  const matches = (v: ProfileVisit) => ['Иван Иванов', v.clinic, v.service, v.date, v.id]
    .some(value => value.toLowerCase().includes(query.trim().toLowerCase()));
  const charts = [...new Map(records.filter(matches).map(v => [v.branchId, v.clinic]))];
  const chartVisits = records.filter(v => v.branchId === chart);
  const rows = tab === 'Home' ? daily : tab === 'History' ? history.filter(matches) : appointments;
  if (chart) return <ScrollView contentContainerStyle={styles.content}>
    <Pressable accessibilityRole="button" style={ui.chip} onPress={() => setChart('')}><Text style={ui.link}>← Все карточки</Text></Pressable>
    <View style={ui.card}>
      <Text style={ui.title}>Иван Иванов</Text>
      <Text style={ui.body}>15.05.1990 · ИИН 900515••••23</Text>
      <Text style={ui.link}>{chartVisits[0]?.clinic}</Text>
    </View>
    <Text style={s.section}>Открытые приёмы</Text>
    {!chartVisits.some(v => !v.protocol) && <Text style={ui.meta}>Нет открытых приёмов</Text>}
    {chartVisits.filter(v => !v.protocol).map(v => <AppointmentRow key={v.id} visit={v}/>)}
    <Text style={s.section}>Заключения и назначения</Text>
    {!chartVisits.some(v => v.protocol) && <Text style={ui.meta}>В этом центре пока нет протоколов</Text>}
    {chartVisits.filter(v => v.protocol).reverse().map(v => <Protocol key={v.id} visit={v}/>)}
  </ScrollView>;

  return <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
    <Text style={ui.title}>Алия Иванова · терапевт</Text>
    <Text style={ui.meta}>{today.split('-').reverse().join('.')} · время Алматы</Text>
    {filter}
    {tab === 'Home' && <>
      <View style={s.summary}>
        {[['Пациентов', daily.length ? 1 : 0], ['Завершено', completed], ['Осталось', remaining]].map(([label, value]) =>
          <View key={label} style={s.stat}><Text style={s.count}>{value}</Text><Text style={s.caption}>{label}</Text></View>)}
      </View>
      <Pressable style={[s.line, s.jump]} accessibilityRole="button" onPress={onSchedule}>
        <Text style={[ui.link, s.grow]}>Открыть расписание</Text><ChevronRight size={18} color={colors.accent}/>
      </Pressable>
      <Text style={s.section}>Приёмы сегодня · {daily.length}</Text>
    </>}
    {tab === 'Visits' && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.periods}>
      {['Все даты', 'Сегодня', 'Завтра', 'Без протокола за прошлые дни'].map((label, i) =>
        <Pressable key={label} accessibilityRole="tab" accessibilityState={{ selected: period === i }}
          onPress={() => setPeriod(i)} style={[ui.chip, period === i && s.selected]}>
          <Text style={period === i ? ui.white : ui.link}>{label}</Text>
        </Pressable>)}
    </ScrollView>}
    {(tab === 'Patients' || tab === 'History') && <TextInput accessibilityLabel="Поиск по записям"
      style={s.search} value={query} onChangeText={setQuery} placeholder="Фамилия, дата или услуга" placeholderTextColor={colors.muted}/>}
    {tab === 'Patients' ? <>
      <Text style={ui.meta}>У каждого центра своя карточка пациента.</Text>
      {charts.map(([branch, clinic]) => <Pressable key={branch} accessibilityRole="button"
        style={({ pressed }) => [ui.card, s.line, pressed && styles.pressed]} onPress={() => setChart(branch)}>
        <UserRound color={colors.accent} size={24}/>
        <View style={s.grow}>
          <Text style={ui.title}>Иван Иванов</Text>
          <Text style={ui.meta}>{clinic}</Text>
          <Text style={ui.link}>Приёмов в карте · {records.filter(v => v.branchId === branch).length}</Text>
        </View>
        <ChevronRight color={colors.muted} size={18}/>
      </Pressable>)}
      {!charts.length && <Text style={s.section}>Карточек не найдено</Text>}
    </> : <>
      {!rows.length && <View style={ui.card}>
        <Text style={ui.body}>{tab === 'Home' ? 'Сегодня приёмов нет' : 'Нет записей по этому фильтру'}</Text>
        {tab === 'Home' && all.length > 0 && <Text style={ui.meta}>Ближайшая запись · {all[0].date} в {all[0].time}</Text>}
      </View>}
      {rows.map(v => <AppointmentRow key={v.id} visit={v}/>)}
    </>}
  </ScrollView>;
}

const s = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grow: { flex: 1 },
  finished: { fontSize: 12, fontWeight: '700', color: colors.success },
  section: { marginTop: 16, marginBottom: 4, fontWeight: '800', fontSize: 17, color: colors.text },
  summary: { flexDirection: 'row', backgroundColor: colors.accent, borderRadius: 20, paddingVertical: 18, paddingHorizontal: 6 },
  stat: { flex: 1, alignItems: 'center', gap: 3 },
  count: { fontSize: 27, fontWeight: '800', color: colors.surface },
  caption: { fontSize: 12, color: colors.surface },
  jump: { paddingHorizontal: 14, minHeight: 48, marginTop: 10, borderRadius: 14, backgroundColor: colors.accentTint },
  periods: { gap: 6, paddingVertical: 4 },
  selected: { backgroundColor: colors.text },
  search: { ...ui.input, backgroundColor: colors.surface, minHeight: 48, marginBottom: 12, textAlignVertical: 'center' },
});
