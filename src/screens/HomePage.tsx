import { tr } from '../i18n';
import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { readDraft, type BookingTarget } from '../services/bookingDraft';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { BellRing, FileClock, ArrowRight, CalendarDays, CalendarPlus, ChevronRight, ClipboardCheck, MapPin, Search } from 'lucide-react-native';
import { colors } from '../theme';
import { tasksFor } from '../services/carePlan';
import { isoDate } from '../services/appointmentStore';
import { getAlmatyDateIso, isPastAlmatySlot } from '../utils/almatyTime';
import { useVisits } from './VisitTools';
import styles from './styles/HomePage.styles';

type HomePageProps = {
  demoMode?: boolean;
  onBookAppointment: () => void;
  onOpenVisits: () => void;
  onOpenHistory: () => void;
  onOpenServices: () => void;
};

export default function HomePage({ demoMode, onBookAppointment, onOpenVisits, onOpenHistory, onOpenServices }: HomePageProps) {
  const { visits, loading, error, refresh } = useVisits();
  const [draft, setDraft] = useState<BookingTarget>();
  useEffect(() => { void readDraft().then(setDraft).catch(() => {}); }, []);
  const next = visits.find(v => v.status === 'upcoming' && !isPastAlmatySlot(isoDate(v), v.time));
  const tasks = visits.flatMap(v => tasksFor(v).map(t => ({ ...t, done: v.completedTasks?.includes(t.id), reminder: !!v.reminders?.[t.id], visit: v.id })));
  const completed = tasks.filter(t => t.done).length;
  const today = tasks.filter(task => task.day === getAlmatyDateIso())
    .sort((a,b) => (a.time ?? '09:00').localeCompare(b.time ?? '09:00'));
  const upcoming = tasks.filter(t => !t.done && t.day && t.day >= getAlmatyDateIso())
    .sort((a, b) => (a.day + (a.time ?? '')).localeCompare(b.day + (b.time ?? '')))[0];
  const day = next && (isoDate(next) === getAlmatyDateIso() ? tr('Сегодня') :
    isoDate(next) === getAlmatyDateIso(1) ? tr('Завтра') : next.date);
  return <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
    {!!error && <Pressable onPress={refresh}><Text style={styles.meta}>{error}</Text></Pressable>}
    <Pressable accessibilityRole="button" onPress={next ? onOpenVisits : onBookAppointment}
      style={({ pressed }) => [styles.heroCard, pressed && styles.pressed]}>
      <View style={styles.halo} />
      <View style={styles.line}>
        <CalendarDays color={colors.onAccent} size={19} />
        <Text style={styles.kicker}>{tr("Ближайший визит")}</Text>
        {demoMode && <Text style={styles.badge}>{tr("ДЕМО")}</Text>}
      </View>
      <Text style={styles.heroTitle}>{next ? day + ' · ' + next.time : loading ? tr('Обновляем записи…') : tr('Выберите время приёма')}</Text>
      <Text style={styles.heroBody}>{next ? next.service : tr('Найдите врача и свободное время в удобном филиале')}</Text>
      {next && <Text style={styles.doctor}>{next.doctor}</Text>}
      <View style={styles.footer}>
        {next && <MapPin size={16} color={colors.onAccent}/>}
        <Text style={styles.kicker}>{next?.clinic ?? tr('Записаться на приём')}</Text>
        <ArrowRight size={20} color={colors.onAccent}/>
      </View>
    </Pressable>

    {draft && <Pressable accessibilityRole="button" style={({ pressed }) => [styles.draft, pressed && styles.pressed]}
      onPress={() => router.replace(draft.uncertain ? '/appointment' : '/appointment?resume=1')}>
      <FileClock size={22} color={colors.accent}/>
      <View style={styles.grow}>
        <Text style={styles.title}>{draft.uncertain ? tr('Уточните статус в клинике') : tr('Продолжить запись')}</Text>
        <Text style={styles.meta}>{draft.date.split('-').reverse().join('.')} · {draft.time} · {draft.uncertain ? tr('Нет ответа') : tr('Черновик на 24 часа')}</Text>
      </View>
      <ChevronRight size={20} color={colors.muted}/>
    </Pressable>}

    <View style={styles.actions}>
      <Pressable accessibilityRole="button" onPress={onBookAppointment} style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
        <View style={styles.icon}><CalendarPlus color={colors.accent} size={23}/></View>
        <Text style={styles.actionTitle}>{tr("Записаться")}</Text>
        <Text style={styles.meta}>{tr("Выбрать время")}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={onOpenServices} style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
        <View style={[styles.icon, styles.mint]}><Search color={colors.secondary} size={23}/></View>
        <Text style={styles.actionTitle}>{tr("Каталог")}</Text>
        <Text style={styles.meta}>{tr("Врачи и диагностика")}</Text>
      </Pressable>
    </View>

    <Text style={styles.section}>{tr("Моё здоровье")}</Text>
    <Pressable accessibilityRole="button" onPress={onOpenHistory} style={({ pressed }) => [styles.plan, pressed && styles.pressed]}>
      <View style={styles.line}>
        <View style={[styles.icon, styles.mint]}><ClipboardCheck color={colors.secondary} size={23}/></View>
        <View style={styles.grow}>
          <Text style={styles.title}>{demoMode ? tr('План лечения') : tr('Готовые осмотры')}</Text>
          <Text style={styles.meta}>{tasks.length ? tr('Выполнено ') + completed + tr(' из ') + tasks.length : demoMode ? tr('Протоколы и рекомендации') : tr('Заключения из MyDoc')}</Text>
        </View>
        <ChevronRight color={colors.muted} size={20}/>
      </View>
      {tasks.length > 0 && <View style={styles.track}>
        <View style={[styles.fill, { width: `${100 * completed / tasks.length}%` }]} />
      </View>}
      {today.length > 0 && <Text style={styles.actionTitle}>{tr("Сегодня ·")} {today.filter(t => !t.done).length} {tr("осталось")}</Text>}
      {today.map(t => <View style={styles.line} key={t.visit + ':' + t.id}>
        <Text style={styles.time}>{t.done ? tr('Готово') : t.time ?? tr('В планах')}</Text>
        <Text style={[styles.detail, styles.grow, t.done && styles.done]}>{t.title}</Text>
        {!t.done && t.reminder && <BellRing accessibilityLabel={tr("Напоминание включено")} color={colors.secondary} size={17}/>}
      </View>)}
      {!today.length && tasks.length > 0 && <Text style={styles.meta}>{tr("На сегодня назначений нет")}</Text>}
      {!today.length && upcoming && <Text numberOfLines={2} style={styles.detail}>{upcoming.day?.split('-').reverse().join('.')} · {upcoming.title}</Text>}
    </Pressable>
    {demoMode && <Text style={styles.hint}>{tr("Демо на этом устройстве. Нажмите «В режим врача», чтобы увидеть запись в расписании.")}</Text>}
  </ScrollView>;
}
