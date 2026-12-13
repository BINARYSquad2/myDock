import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { readDraft, type BookingTarget } from '../services/bookingDraft';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { BellRing, FileClock, ArrowRight, Building2, CalendarDays, CalendarPlus, ChevronRight, ClipboardCheck, MapPin, Search } from 'lucide-react-native';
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
  const day = next && (isoDate(next) === getAlmatyDateIso() ? 'Сегодня' :
    isoDate(next) === getAlmatyDateIso(1) ? 'Завтра' : next.date);
  return <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
    {!!error && <Pressable onPress={refresh}><Text style={styles.meta}>{error}</Text></Pressable>}
    <Pressable accessibilityRole="button" onPress={next ? onOpenVisits : onBookAppointment}
      style={({ pressed }) => [styles.heroCard, pressed && styles.pressed]}>
      <View style={styles.halo} />
      <View style={styles.line}>
        <CalendarDays color={colors.surface} size={19} />
        <Text style={styles.kicker}>Ближайший визит</Text>
        {demoMode && <Text style={styles.badge}>ДЕМО</Text>}
      </View>
      <Text style={styles.heroTitle}>{next ? day + ' · ' + next.time : loading ? 'Обновляем записи…' : 'Выберите время приёма'}</Text>
      <Text style={styles.heroBody}>{next ? next.service : 'Найдите врача и свободное время в удобном филиале'}</Text>
      {next && <Text style={styles.doctor}>{next.doctor}</Text>}
      <View style={styles.footer}>
        {next && <MapPin size={16} color={colors.surface}/>}
        <Text style={styles.kicker}>{next?.clinic ?? 'Записаться на приём'}</Text>
        <ArrowRight size={20} color={colors.surface}/>
      </View>
    </Pressable>

    {draft && <Pressable accessibilityRole="button" style={({ pressed }) => [styles.draft, pressed && styles.pressed]}
      onPress={() => router.replace(draft.uncertain ? '/appointment' : '/appointment?resume=1')}>
      <FileClock size={22} color={colors.accent}/>
      <View style={styles.grow}>
        <Text style={styles.title}>{draft.uncertain ? 'Уточните статус в клинике' : 'Продолжить запись'}</Text>
        <Text style={styles.meta}>{draft.date.split('-').reverse().join('.')} · {draft.time} · {draft.uncertain ? 'Нет ответа' : 'Черновик на 24 часа'}</Text>
      </View>
      <ChevronRight size={20} color={colors.muted}/>
    </Pressable>}

    <View style={styles.actions}>
      <Pressable accessibilityRole="button" onPress={onBookAppointment} style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
        <View style={styles.icon}><CalendarPlus color={colors.accent} size={23}/></View>
        <Text style={styles.actionTitle}>Записаться</Text>
        <Text style={styles.meta}>Выбрать время</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={onOpenServices} style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
        <View style={[styles.icon, styles.mint]}><Search color={colors.secondary} size={23}/></View>
        <Text style={styles.actionTitle}>Найти врача</Text>
        <Text style={styles.meta}>Врачи и услуги</Text>
      </Pressable>
    </View>

    <Text style={styles.section}>Моё здоровье</Text>
    <Pressable accessibilityRole="button" onPress={onOpenHistory} style={({ pressed }) => [styles.plan, pressed && styles.pressed]}>
      <View style={styles.line}>
        <View style={[styles.icon, styles.mint]}><ClipboardCheck color={colors.secondary} size={23}/></View>
        <View style={styles.grow}>
          <Text style={styles.title}>{demoMode ? 'План лечения' : 'Готовые осмотры'}</Text>
          <Text style={styles.meta}>{tasks.length ? 'Выполнено ' + completed + ' из ' + tasks.length : demoMode ? 'Протоколы и рекомендации' : 'Заключения из MyDoc'}</Text>
        </View>
        <ChevronRight color={colors.muted} size={20}/>
      </View>
      {tasks.length > 0 && <View style={styles.track}>
        <View style={[styles.fill, { width: `${100 * completed / tasks.length}%` }]} />
      </View>}
      {today.length > 0 && <Text style={styles.actionTitle}>Сегодня · {today.filter(t => !t.done).length} осталось</Text>}
      {today.map(t => <View style={styles.line} key={t.visit + ':' + t.id}>
        <Text style={styles.time}>{t.done ? 'Готово' : t.time ?? 'В планах'}</Text>
        <Text style={[styles.detail, styles.grow, t.done && styles.done]}>{t.title}</Text>
        {!t.done && t.reminder && <BellRing accessibilityLabel="Напоминание включено" color={colors.secondary} size={17}/>}
      </View>)}
      {!today.length && tasks.length > 0 && <Text style={styles.meta}>На сегодня назначений нет</Text>}
      {!today.length && upcoming && <Text numberOfLines={2} style={styles.detail}>{upcoming.day?.split('-').reverse().join('.')} · {upcoming.title}</Text>}
    </Pressable>
    <View style={styles.list}>
      {[{ title: 'Мои записи', icon: CalendarDays, action: onOpenVisits },
        { title: 'Клиники и услуги', icon: Building2, action: onOpenServices }].map(({ title, icon: Icon, action }) =>
        <Pressable key={title} accessibilityRole="button" onPress={action} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
          <Icon color={colors.accent} size={20}/><Text style={[styles.title, styles.grow]}>{title}</Text><ChevronRight color={colors.muted} size={18}/>
        </Pressable>)}
    </View>
    {demoMode && <Text style={styles.hint}>Демо на этом устройстве. Нажмите «В режим врача», чтобы увидеть запись в расписании.</Text>}
  </ScrollView>;
}
