import { tr } from '../i18n';
import { isDemo } from '../services/authService';
import { currentRecords, saveNote } from '../services/doctorRecords';
import Disclosure from './Disclosure';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, Check, ChevronDown, ChevronUp, Trash2 } from 'lucide-react-native';
import { colors, themed } from '../theme';
import { getSavedAppointments, publishDemoProtocol } from '../services/appointmentStore';
import { chartFor, doctorAgenda } from '../services/doctorFlow';
import { getAlmatyDateIso } from '../utils/almatyTime';
import { formatOrders, parseOrders, type Order } from '../services/protocolOrders';
import { examplePlan } from '../services/carePlan';
import { cancelReminder } from '../services/reminders';
import type { ProfileVisit } from '../types/profile';
import { ui, Protocol } from './VisitTools';
import styles from './styles/VisitsPage.styles';

type Props = { id: string; onClose: () => void };

export default function ConsultationPage({ id, onClose }: Props) {
  const [records, setRecords] = useState<ProfileVisit[] | undefined>(() => {
    if (isDemo()) return undefined;
    try { return currentRecords(); } catch { return []; }
  });
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!isDemo()) return;
    getSavedAppointments().then(visits => setRecords(doctorAgenda(visits, getAlmatyDateIso()).records))
      .catch(() => setError(true));
  }, []);
  const visit = records?.find(v => v.id === id);
  return <SafeAreaView style={s.page}>
    {visit && records ? <Editor visit={visit} history={chartFor(records, visit)} onClose={onClose}/>
      : error || records ? <View style={ui.card}>
        <Text style={ui.body}>{tr("Приём недоступен или отменён.")}</Text>
        <Pressable style={ui.chip} onPress={onClose}><Text style={ui.link}>{tr("Назад")}</Text></Pressable>
      </View> : <ActivityIndicator size="large" color={colors.accent}/>}
  </SafeAreaView>;
}

const titles = { Курс: 'Препарат и назначение врача', Анализ: 'Название анализа', Контроль: 'Цель визита', Заметка: 'Рекомендация' };
const types: Order['type'][] = ['Курс', 'Анализ', 'Контроль', 'Заметка'];

function Editor({ visit, history, onClose }: { visit: ProfileVisit; history: ProfileVisit[]; onClose: () => void }) {
  const patient = isDemo() ? 'Иван Иванов' : tr('Пациент № ') + visit.patientId;
  const note = tr('Только до выхода из аккаунта. В МИС протокол не отправляется.');
  const [expanded, setExpanded] = useState(false);
  const [findings, setFindings] = useState(visit.protocol?.findings ?? '');
  const [orders, setOrders] = useState(() => parseOrders(visit.protocol?.plan ?? ''));
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [saved, setSaved] = useState(false);
  const dirty = findings !== (visit.protocol?.findings ?? '') ||
    JSON.stringify(orders) !== JSON.stringify(parseOrders(visit.protocol?.plan ?? ''));
  const template = visit.protocol?.template ?? (visit.service.includes('справка') ? tr('Справка') :
    visit.service.includes('Повторная') ? tr('Повторный приём') : tr('Консультация'));

  function close() {
    if (lock.current) return;
    if (!dirty || saved) return onClose();
    Alert.alert(tr('Выйти без сохранения?'), tr('Изменения протокола будут потеряны.'), [
      { text: tr('Продолжить работу'), style: 'cancel' },
      { text: tr('Выйти'), style: 'destructive', onPress: onClose },
    ]);
  }

  useEffect(() => {
    const handler = BackHandler.addEventListener('hardwareBackPress', () => { close(); return true; });
    return () => handler.remove();
  });

  function patch(index: number, change: Partial<Order>) {
    setOrders(list => list.map((item, i) => i === index ? { ...item, ...change } : item));
  }

  async function save() {
    if (lock.current) return;
    if (!findings.trim()) return Alert.alert(tr('Заполните заключение'));
    let plan: string;
    try {
      plan = formatOrders(orders);
    } catch (e) {
      return Alert.alert(tr('Проверьте назначения'), e instanceof Error ? e.message : tr('Заполните все поля'));
    }
    async function publish() {
      if (lock.current) return;
      lock.current = true;
      setBusy(true);
      try {
        const protocol = { template, findings: findings.trim(), plan };
        if (isDemo()) await publishDemoProtocol(visit, protocol);
        else saveNote(visit, protocol);
        if (visit.protocol?.plan !== plan) {
          const results = await Promise.allSettled(Object.values(visit.reminders ?? {}).map(cancelReminder));
          if (results.some(result => result.status === 'rejected')) Alert.alert(tr('Не все старые напоминания удалось отключить'));
        }
        setSaved(true);
      } catch {
        Alert.alert(tr('Не удалось сохранить'), tr('Проверьте, что приём не отменён. Введённые данные остались в форме.'));
      } finally {
        setBusy(false);
        lock.current = false;
      }
    }
    if (isDemo() && visit.protocol && plan !== visit.protocol.plan) {
      Alert.alert(tr('Обновить назначения?'), tr('Отметки и напоминания старого плана сбросятся.'), [
        { text: tr('Назад'), style: 'cancel' }, { text: tr('Обновить'), onPress: publish },
      ]);
    } else await publish();
  }

  if (saved) return <View style={s.success}>
    <Check color={colors.success} size={44}/>
    <Text style={ui.title}>{tr("Протокол сохранён")}</Text>
    <Text style={ui.body}>{patient} · {visit.date} · {visit.time}</Text>
    <Text style={ui.meta}>{isDemo() ? tr('Пациент может открыть протокол и план лечения в «Медкарте» на этом устройстве. В клинику данные не отправлены.') : note}</Text>
    <Pressable accessibilityRole="button" onPress={onClose} style={styles.primaryButton}>
      <Text style={styles.primaryButtonText}>{tr("Готово")}</Text>
    </Pressable>
  </View>;

  return <>
    <View style={s.header}>
      <Pressable accessibilityRole="button" accessibilityLabel={tr("Назад")} onPress={close} style={ui.chip}>
        <ArrowLeft size={20} color={colors.accent}/>
      </Pressable>
      <View style={s.grow}><Text style={ui.title}>{tr("Карточка пациента")}</Text><Text style={ui.meta}>{visit.clinic}</Text></View>
    </View>
    <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
      <Disclosure title={patient} subtitle={[visit.service, visit.date, visit.time].join(' · ')} initial={!!visit.question}>
        <Text style={ui.meta}>{isDemo() ? tr('15.05.1990 · ИИН 900515••••23') : '№ ' + visit.id}</Text>
        {!!visit.question && <View style={s.question}><Text style={ui.link}>{tr("Вопрос пациента")}</Text>
          <Text style={ui.body}>{visit.question}</Text></View>}
        <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)}
          style={[s.line, { minHeight: 44 }]}>
          <Text style={[ui.link, s.grow]}>{tr("Предыдущие приёмы ·")} {history.length}</Text>
          {expanded ? <ChevronUp color={colors.accent} size={20}/> : <ChevronDown color={colors.accent} size={20}/>}
        </Pressable>
        {expanded && !history.length && <Text style={ui.meta}>{tr("В этом центре предыдущих протоколов нет.")}</Text>}
        {expanded && history.map(v => <Protocol key={v.id} visit={v}/>)}
      </Disclosure>
      <View style={ui.card} pointerEvents={busy ? 'none' : 'auto'}>
        <Text style={ui.title}>{tr(template)}</Text>
        {!isDemo() && <Text style={ui.meta}>{note}</Text>}
        <Text style={ui.label}>{tr("Заключение")}</Text>
        <TextInput accessibilityLabel={tr("Заключение")} multiline maxLength={2000} value={findings}
          onChangeText={setFindings} style={ui.input} placeholder={tr("Итог приёма")} placeholderTextColor={colors.muted}/>
        <Text style={ui.label}>{tr("Назначения")}</Text>
        <Text style={ui.meta}>{tr("Сроки считаются от даты визита. Время по Алматы. Используйте только вымышленные данные.")}</Text>
        {isDemo() && !orders.length && <Pressable style={ui.chip} accessibilityRole="button" onPress={() => setOrders(parseOrders(examplePlan))}>
          <Text style={ui.link}>{tr("Заполнить демопример")}</Text>
        </Pressable>}
        {orders.map((order, index) => <View key={index} style={s.order}>
          <View style={s.line}>
            <Text style={[ui.label, s.grow]}>{index + 1}. {tr(order.type)}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={tr('Удалить пункт ') + (index + 1)} style={s.remove}
              onPress={() => setOrders(list => list.filter((_, i) => i !== index))}>
              <Trash2 size={18} color={colors.danger}/>
            </Pressable>
          </View>
          <Text style={ui.meta}>{tr(titles[order.type])}</Text>
          <TextInput accessibilityLabel={tr(titles[order.type])} style={s.field} value={order.title}
            maxLength={2000} onChangeText={title => patch(index, { title })}/>
          {order.type !== 'Заметка' && <View style={s.line}>
            <View style={s.grow}>
              <Text style={ui.meta}>{order.type === 'Курс' ? tr('Дней курса') : tr('Через сколько дней')}</Text>
              <TextInput accessibilityLabel={tr("Количество дней")} keyboardType="number-pad" value={order.days}
                maxLength={3} style={s.field} onChangeText={days => patch(index, { days })}/>
            </View>
            {order.type === 'Курс' && <View style={s.grow}>
              <Text style={ui.meta}>{tr("Ежедневно в")}</Text>
              <TextInput accessibilityLabel={tr("Время")} keyboardType="number-pad" placeholder={tr("ЧЧ:ММ")} maxLength={5}
                style={s.field} value={order.time} onChangeText={value => {
                  const digits = value.replace(/\D/g, '').slice(0, 4);
                  patch(index, { time: digits.length <= 2 ? digits : digits.slice(0, 2) + ':' + digits.slice(2) });
                }}/>
            </View>}
          </View>}
        </View>)}
        <Text style={ui.label}>{tr("Добавить в план")}</Text>
        <View style={s.add}>
          {types.map(type => <Pressable key={type} accessibilityRole="button" style={ui.chip} onPress={() =>
            setOrders(list => [...list, { type, title: type === 'Контроль' ? tr('Повторный приём') : '', days: '', time: '' }])}>
            <Text style={ui.link}>＋ {tr(type)}</Text>
          </Pressable>)}
        </View>
        <Pressable accessibilityRole="button" disabled={busy} onPress={save} style={styles.primaryButton}>
          <Text style={styles.primaryButtonText}>{busy ? tr('Сохраняем…') : visit.protocol ? tr('Сохранить изменения') : isDemo() ? tr('Завершить приём') : tr('Сохранить локально')}</Text>
        </Pressable>
      </View>
    </ScrollView>
  </>;
}

const s = themed(() => StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.background },
  header: { backgroundColor: colors.surface, paddingHorizontal: 18, paddingVertical: 10, gap: 12, flexDirection: 'row', alignItems: 'center' },
  grow: { flex: 1 },
  content: { paddingHorizontal: 16, paddingBottom: 32 },
  question: { backgroundColor: colors.secondaryTint, padding: 12, gap: 4, borderRadius: 12 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  order: { gap: 5, marginTop: 8, borderTopWidth: 1, borderTopColor: colors.border },
  remove: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  field: { ...ui.input, minHeight: 46, textAlignVertical: 'center' },
  add: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  success: { ...ui.card, margin: 20, padding: 22, gap: 12 },
}));
