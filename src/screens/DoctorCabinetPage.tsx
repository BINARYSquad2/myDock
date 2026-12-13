import { tr } from '../i18n';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { ChevronRight, UserRound } from 'lucide-react-native';
import { colors, themed } from '../theme';
import { isDemo } from '../services/authService';
import { isoDate } from '../services/appointmentStore';
import { doctorAgenda, type DoctorTab } from '../services/doctorFlow';
import { getAlmatyDateIso } from '../utils/almatyTime';
import type { ProfileVisit } from '../types/profile';
import { Protocol, ui, useVisits } from './VisitTools';
import styles from './styles/VisitsPage.styles';
import { master } from '../services/doctorRecords';
import Disclosure from './Disclosure';

type Props = { tab: DoctorTab; onSchedule: () => void };

const chartId = (v: ProfileVisit) => v.branchId + '/' + v.patientId;
const patient = (v: ProfileVisit) => isDemo() ? 'Иван Иванов' : tr('Пациент № ') + v.patientId;

function AppointmentRow({ visit }: { visit: ProfileVisit }) {
  return <Disclosure title={visit.time + '  ·  ' + patient(visit)}
    subtitle={[visit.date, visit.clinic, visit.service].join(' · ')}>
    <Text style={ui.meta}>№ {visit.id} · {visit.protocol ? tr('Завершён') : (visit.journalState && tr(visit.journalState)) || tr('Запланирован')}</Text>
    {!!visit.question && <Text style={ui.body}>{visit.question}</Text>}
    <Pressable accessibilityRole="button" style={ui.chip}
      onPress={() => router.push({ pathname: '/consultation', params: { id: visit.id } })}>
      <Text style={ui.link}>{visit.protocol ? tr('Открыть протокол') : tr('Открыть карточку')}</Text>
    </Pressable>
  </Disclosure>;
}

export default function DoctorCabinetPage({ tab, onSchedule }: Props) {
  const [offset, setOffset] = useState(0);
  const day = getAlmatyDateIso(offset);
  const { visits, filter, loading, error } = useVisits(isDemo() ? undefined : day);
  const [period, setPeriod] = useState(0);
  const [query, setQuery] = useState('');
  const [chart, setChart] = useState('');
  const today = getAlmatyDateIso();
  const { daily, completed, remaining, schedule, history, records } = doctorAgenda(visits, today, isDemo() ? '222' : master);
  const all = schedule.filter(v => isoDate(v) >= today);
  const appointments = !isDemo() ? records : period === 0 ? all : period === 3 ? schedule.filter(v => isoDate(v) < today)
    : all.filter(v => isoDate(v) === getAlmatyDateIso(period - 1));
  const matches = (v: ProfileVisit) => [patient(v), v.clinic, v.service, v.date, v.id]
    .some(value => value.toLowerCase().includes(query.trim().toLowerCase()));
  const charts = [...new Map(records.filter(matches).map(v => [chartId(v), v]))];
  const chartVisits = records.filter(v => chartId(v) === chart);
  const rows = tab === 'Home' ? daily : tab === 'History' ? (isDemo() ? history : records.filter(v => v.protocol || day < today)).filter(matches) : appointments;
  if (chart && chartVisits.length) return <ScrollView contentContainerStyle={styles.content}>
    <Pressable accessibilityRole="button" style={ui.chip} onPress={() => setChart('')}><Text style={ui.link}>{tr("← Все карточки")}</Text></Pressable>
    <View style={ui.card}>
      <Text style={ui.title}>{patient(chartVisits[0])}</Text>

      <Text style={ui.link}>{chartVisits[0]?.clinic}</Text>
    </View>
    <Text style={s.section}>{tr("Открытые приёмы")}</Text>
    {!chartVisits.some(v => !v.protocol) && <Text style={ui.meta}>{tr("Нет открытых приёмов")}</Text>}
    {chartVisits.filter(v => !v.protocol).map(v => <AppointmentRow key={v.id} visit={v}/>)}
    <Text style={s.section}>{tr("Заключения и назначения")}</Text>
    {!chartVisits.some(v => v.protocol) && <Text style={ui.meta}>{tr("В этом центре пока нет протоколов")}</Text>}
    {chartVisits.filter(v => v.protocol).reverse().map(v => <Protocol key={v.id} visit={v}/>)}
  </ScrollView>;

  return <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
    {!isDemo() && tab !== 'Home' ? <View style={s.line}>
      <Pressable style={ui.chip} onPress={() => setOffset(offset - 1)}><Text style={ui.link}>←</Text></Pressable>
      <Pressable style={[ui.chip, s.grow, {alignItems:'center'}]} onPress={() => setOffset(0)}>
        <Text style={ui.link}>{day.split('-').reverse().join('.')}</Text>
      </Pressable>
      <Pressable style={ui.chip} onPress={() => setOffset(offset + 1)}><Text style={ui.link}>→</Text></Pressable>
    </View> : <Text style={ui.meta}>{today.split('-').reverse().join('.')} {tr("· время Алматы")}</Text>}
    {filter}
    {tab === 'Home' && <>
      <View style={s.summary}>
        {[[tr('Пациентов'), new Set(daily.map(v => v.patientId)).size], [tr('Завершено'), completed], [tr('Осталось'), remaining]].map(([label, value]) =>
          <View key={label} style={s.stat}><Text style={s.count}>{value}</Text><Text style={s.caption}>{label}</Text></View>)}
      </View>
      <Pressable style={[s.line, s.jump]} accessibilityRole="button" onPress={onSchedule}>
        <Text style={[ui.link, s.grow]}>{tr("Открыть расписание")}</Text><ChevronRight size={18} color={colors.accent}/>
      </Pressable>
      <Text style={s.section}>{tr("Приёмы сегодня ·")} {daily.length}</Text>
    </>}
    {isDemo() && tab === 'Visits' && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.periods}>
      {[tr('Все даты'), tr('Сегодня'), tr('Завтра'), tr('Без протокола за прошлые дни')].map((label, i) =>
        <Pressable key={label} accessibilityRole="tab" accessibilityState={{ selected: period === i }}
          onPress={() => setPeriod(i)} style={[ui.chip, period === i && s.selected]}>
          <Text style={period === i ? ui.white : ui.link}>{label}</Text>
        </Pressable>)}
    </ScrollView>}
    {(tab === 'Patients' || tab === 'History') && <TextInput accessibilityLabel={tr("Поиск по записям")}
      style={s.search} value={query} onChangeText={setQuery} placeholder={tr("Пациент, дата или услуга")} placeholderTextColor={colors.muted}/>}
    {tab === 'Patients' ? <>
      <Text style={ui.meta}>{tr("У каждого центра своя карточка пациента.")}</Text>
      {charts.map(([branch, record]) => <Pressable key={branch} accessibilityRole="button"
        style={({ pressed }) => [ui.card, s.line, pressed && styles.pressed]} onPress={() => setChart(branch)}>
        <UserRound color={colors.accent} size={24}/>
        <View style={s.grow}>
          <Text style={ui.title}>{patient(record)}</Text>
          <Text style={ui.meta}>{record.clinic}</Text>
          <Text style={ui.link}>{tr("Приёмов в карте ·")} {records.filter(v => chartId(v) === branch).length}</Text>
        </View>
        <ChevronRight color={colors.muted} size={18}/>
      </Pressable>)}
      {!error && !loading && !charts.length && <Text style={s.section}>{tr("Карточек не найдено")}</Text>}
    </> : <>
      {!loading && !error && !rows.length && <View style={ui.card}>
        <Text style={ui.body}>{tab === 'Home' ? tr('Сегодня приёмов нет') : tr('Нет записей по этому фильтру')}</Text>
        {tab === 'Home' && all.length > 0 && <Text style={ui.meta}>{tr("Ближайшая запись ·")} {all[0].date} {tr("в")} {all[0].time}</Text>}
      </View>}
      {rows.map(v => <AppointmentRow key={v.id} visit={v}/>)}
    </>}
  </ScrollView>;
}

const s = themed(() => StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  grow: { flex: 1 },
  finished: { fontSize: 12, fontWeight: '700', color: colors.success },
  section: { marginTop: 16, marginBottom: 4, fontWeight: '800', fontSize: 17, color: colors.text },
  summary: { flexDirection: 'row', backgroundColor: colors.solid, borderRadius: 20, paddingVertical: 18, paddingHorizontal: 6 },
  stat: { flex: 1, alignItems: 'center', gap: 3 },
  count: { fontSize: 27, fontWeight: '800', color: colors.onAccent },
  caption: { fontSize: 12, color: colors.onAccent },
  jump: { paddingHorizontal: 14, minHeight: 48, marginTop: 10, borderRadius: 14, backgroundColor: colors.accentTint },
  periods: { gap: 6, paddingVertical: 4 },
  selected: { backgroundColor: colors.solid },
  search: { ...ui.input, backgroundColor: colors.surface, minHeight: 48, marginBottom: 12, textAlignVertical: 'center' },
}));
