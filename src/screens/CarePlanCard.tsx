import { tr } from '../i18n';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Bell, BellRing, CalendarPlus, Check, ChevronDown, ChevronUp } from 'lucide-react-native';
import type { ProfileVisit } from '../types/profile';
import { reminderTime, tasksFor, type Task } from '../services/carePlan';
import { followUpService } from '../services/demoCatalog';
import { updateSavedAppointment } from '../services/appointmentStore';
import { cancelReminder, scheduleReminder } from '../services/reminders';
import { colors, themed } from '../theme';
import { getAlmatyDateIso } from '../utils/almatyTime';
import { ui } from './VisitTools';

const labels = { visit: 'Контроль', course: 'Курс', lab: 'Анализ', note: 'Рекомендация' };

export function CarePlanCard({ visit, refresh }: { visit: ProfileVisit; refresh: () => Promise<void> }) {
  const [now] = useState(Date.now);
  const [busy, setBusy] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const tasks = tasksFor(visit);
  const done = visit.completedTasks ?? [];
  const reminders = visit.reminders ?? {};
  if (!tasks.length) return null;

  async function change(task: Task, action: 'check' | 'remind') {
    if (busy) return;
    setBusy(true);
    const next = { ...reminders };
    let scheduled: string | undefined;
    try {
      if (next[task.id]) {
        await cancelReminder(next[task.id]);
        delete next[task.id];
      } else if (action === 'remind') {
        scheduled = await scheduleReminder(task);
        next[task.id] = scheduled;
      }
      const completedTasks = action === 'remind' ? done : done.includes(task.id)
        ? done.filter(id => id !== task.id) : [...done, task.id];
      await updateSavedAppointment(visit.id, { completedTasks, reminders: next });
      await refresh();
    } catch (error) {
      if (scheduled) await cancelReminder(scheduled).catch(() => {});
      Alert.alert(tr('План не обновлён'), error instanceof Error ? error.message : tr('Попробуйте ещё раз.'));
    } finally { setBusy(false); }
  }

  const visible = expanded || tasks.length <= 5 ? tasks :
    tasks.filter(t => !done.includes(t.id)).slice(0, 3);
  if (!expanded && tasks.length > 5) {
    const control = tasks.find(t => t.kind === 'visit' && !done.includes(t.id));
    if (control && !visible.includes(control)) visible.push(control);
  }
  return <View style={ui.card}>
    <Text style={ui.meta}>{visit.clinic} · {visit.date}</Text>
    <Text style={ui.title}>{visit.service}</Text>
    <Text style={ui.meta}>{visit.doctor}</Text>
    <View style={s.line}>
      <View style={s.track}><View style={[s.fill, { width: `${100 * done.length / tasks.length}%` }]} /></View>
      <Text style={ui.link}>{done.length} {tr("из")} {tasks.length}</Text>
    </View>
    {visible.map(task => {
      const checked = done.includes(task.id);
      const enabled = !!reminders[task.id];
      const Icon = enabled ? BellRing : Bell;
      const day = task.day ? task.day.split('-').reverse().join('.') : tr('Без даты');
      return <View key={task.id} style={s.item}>
        <View style={s.line}>
          <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} disabled={busy}
            onPress={() => change(task, 'check')} style={({ pressed }) => [s.checkRow, pressed && s.pressed]}>
            <View style={[s.box, checked && s.done]}>{checked && <Check color={colors.onAccent} size={16} />}</View>
            <View style={s.grow}>
              <Text style={s.date}>{day}{task.time && ' · ' + task.time}</Text>
              <Text style={[ui.body, checked && s.strike]}>{task.title}</Text>
              <Text style={ui.meta}>{task.detail ?? tr(labels[task.kind])}{enabled && reminderTime(task) > now ? tr(' · Напомнить в ') + (task.time ?? '09:00') : ''}</Text>
            </View>
          </Pressable>
          {!checked && reminderTime(task) > now && <Pressable disabled={busy}
            accessibilityRole="switch" accessibilityState={{ checked: enabled }}
            accessibilityLabel={tr('Напоминание в ') + (task.time ?? '09:00') + ' · ' + task.title}
            onPress={() => change(task, 'remind')} style={[s.bell, enabled && s.on]}>
            <Icon size={18} color={enabled ? colors.accent : colors.muted}/>
          </Pressable>}
        </View>
        {task.kind === 'visit' && !checked && <Pressable accessibilityRole="button"
          style={({ pressed }) => [s.book, pressed && s.pressed]} onPress={() => router.replace({
            pathname: '/appointment', params: { branchId: visit.branchId, staffId: visit.staffId,
              serviceId: followUpService(visit), date: task.day && task.day >= getAlmatyDateIso() ? task.day : getAlmatyDateIso(1) },
          })}>
          <CalendarPlus size={18} color={colors.onAccent} /><Text style={ui.white}>{tr("К тому же врачу")}</Text>
        </Pressable>}
      </View>;
    })}
    {tasks.length > 5 && <Pressable style={s.more} onPress={() => setExpanded(!expanded)}>
      <Text style={ui.link}>{expanded ? tr('Свернуть') : tr('Весь план · ') + tasks.length}</Text>
      {expanded ? <ChevronUp color={colors.accent} size={18}/> : <ChevronDown color={colors.accent} size={18}/>}
    </Pressable>}
  </View>;
}

const s = themed(() => StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  grow: { flex: 1, gap: 2 },
  track: { flex: 1, borderRadius: 5, backgroundColor: colors.borderSubtle, height: 7 },
  fill: { borderRadius: 5, backgroundColor: colors.secondary, height: 7 },
  item: { borderTopWidth: 1, borderColor: colors.borderSubtle, paddingVertical: 6 },
  checkRow: { flex: 1, alignItems: 'center', flexDirection: 'row', gap: 12, minHeight: 58 },
  box: { width: 24, height: 24, borderRadius: 8, borderWidth: 1.5, borderColor: colors.accentBorder, alignItems: 'center', justifyContent: 'center' },
  done: { backgroundColor: colors.success, borderColor: colors.success },
  strike: { textDecorationLine: 'line-through', color: colors.muted },
  date: { fontSize: 12, fontWeight: '700', color: colors.accent },
  bell: { borderRadius: 16, width: 44, height: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.input },
  on: { backgroundColor: colors.accentSoft },
  book: { marginTop: 12, minHeight: 48, borderRadius: 14, backgroundColor: colors.solid, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  pressed: { opacity: 0.7 },
  more: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 44, gap: 8 },
}));
