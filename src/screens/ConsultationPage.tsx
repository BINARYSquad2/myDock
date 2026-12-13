import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, Check, ChevronDown, ChevronUp, Trash2 } from 'lucide-react-native';
import { colors } from '../theme';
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
  const [records, setRecords] = useState<ProfileVisit[]>();
  const [error, setError] = useState(false);
  useEffect(() => {
    getSavedAppointments().then(visits => setRecords(doctorAgenda(visits, getAlmatyDateIso()).records))
      .catch(() => setError(true));
  }, []);
  const visit = records?.find(v => v.id === id);
  return <SafeAreaView style={s.page}>
    {visit && records ? <Editor visit={visit} history={chartFor(records, visit)} onClose={onClose}/>
      : error || records ? <View style={ui.card}>
        <Text style={ui.body}>Приём недоступен или отменён.</Text>
        <Pressable style={ui.chip} onPress={onClose}><Text style={ui.link}>Назад</Text></Pressable>
      </View> : <ActivityIndicator size="large" color={colors.accent}/>}
  </SafeAreaView>;
}

const titles = { Курс: 'Препарат и назначение врача', Анализ: 'Название анализа', Контроль: 'Цель визита', Заметка: 'Рекомендация' };
const types: Order['type'][] = ['Курс', 'Анализ', 'Контроль', 'Заметка'];

function Editor({ visit, history, onClose }: { visit: ProfileVisit; history: ProfileVisit[]; onClose: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const [findings, setFindings] = useState(visit.protocol?.findings ?? '');
  const [orders, setOrders] = useState(() => parseOrders(visit.protocol?.plan ?? ''));
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [saved, setSaved] = useState(false);
  const dirty = findings !== (visit.protocol?.findings ?? '') ||
    JSON.stringify(orders) !== JSON.stringify(parseOrders(visit.protocol?.plan ?? ''));
  const template = visit.protocol?.template ?? (visit.service.includes('справка') ? 'Справка' :
    visit.service.includes('Повторная') ? 'Повторный приём' : 'Консультация');

  function close() {
    if (lock.current) return;
    if (!dirty || saved) return onClose();
    Alert.alert('Выйти без сохранения?', 'Изменения протокола будут потеряны.', [
      { text: 'Продолжить работу', style: 'cancel' },
      { text: 'Выйти', style: 'destructive', onPress: onClose },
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
    if (!findings.trim()) return Alert.alert('Заполните заключение');
    let plan: string;
    try {
      plan = formatOrders(orders);
    } catch (e) {
      return Alert.alert('Проверьте назначения', e instanceof Error ? e.message : 'Заполните все поля');
    }
    async function publish() {
      if (lock.current) return;
      lock.current = true;
      setBusy(true);
      try {
        await publishDemoProtocol(visit, { template, findings: findings.trim(), plan });
        if (visit.protocol?.plan !== plan) {
          const results = await Promise.allSettled(Object.values(visit.reminders ?? {}).map(cancelReminder));
          if (results.some(result => result.status === 'rejected')) Alert.alert('Не все старые напоминания удалось отключить');
        }
        setSaved(true);
      } catch {
        Alert.alert('Не удалось сохранить', 'Проверьте, что приём не отменён. Введённые данные остались в форме.');
      } finally {
        setBusy(false);
        lock.current = false;
      }
    }
    if (visit.protocol && plan !== visit.protocol.plan) {
      Alert.alert('Обновить назначения?', 'Отметки и напоминания старого плана сбросятся.', [
        { text: 'Назад', style: 'cancel' }, { text: 'Обновить', onPress: publish },
      ]);
    } else await publish();
  }

  if (saved) return <View style={s.success}>
    <Check color={colors.success} size={44}/>
    <Text style={ui.title}>Протокол сохранён</Text>
    <Text style={ui.body}>Иван Иванов · {visit.date} · {visit.time}</Text>
    <Text style={ui.meta}>Пациент может открыть протокол и план лечения в «Медкарте» на этом устройстве. В клинику данные не отправлены.</Text>
    <Pressable accessibilityRole="button" onPress={onClose} style={styles.primaryButton}>
      <Text style={styles.primaryButtonText}>Готово</Text>
    </Pressable>
  </View>;

  return <>
    <View style={s.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Назад" onPress={close} style={ui.chip}>
        <ArrowLeft size={20} color={colors.accent}/>
      </Pressable>
      <View style={s.grow}><Text style={ui.title}>Карточка пациента</Text><Text style={ui.meta}>Демо · {visit.clinic}</Text></View>
    </View>
    <ScrollView automaticallyAdjustKeyboardInsets keyboardShouldPersistTaps="handled" contentContainerStyle={s.content}>
      <View style={ui.card}>
        <Text style={ui.title}>Иван Иванов</Text>
        <Text style={ui.meta}>15.05.1990 · ИИН 900515••••23</Text>
        <Text style={ui.link}>{visit.service}</Text>
        <Text style={ui.body}>{visit.date} · {visit.time}</Text>
        {!!visit.question && <View style={s.question}><Text style={ui.link}>Вопрос пациента</Text>
          <Text style={ui.body}>{visit.question}</Text></View>}
        <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)}
          style={[s.line, { minHeight: 44 }]}>
          <Text style={[ui.link, s.grow]}>Предыдущие приёмы · {history.length}</Text>
          {expanded ? <ChevronUp color={colors.accent} size={20}/> : <ChevronDown color={colors.accent} size={20}/>}
        </Pressable>
        {expanded && !history.length && <Text style={ui.meta}>В этом центре предыдущих протоколов нет.</Text>}
      </View>
      {expanded && history.map(v => <Protocol key={v.id} visit={v}/>)}
      <View style={ui.card} pointerEvents={busy ? 'none' : 'auto'}>
        <Text style={ui.title}>{template}</Text>
        <Text style={ui.label}>Заключение</Text>
        <TextInput accessibilityLabel="Заключение" multiline maxLength={2000} value={findings}
          onChangeText={setFindings} style={ui.input} placeholder="Итог приёма" placeholderTextColor={colors.muted}/>
        <Text style={ui.label}>Назначения</Text>
        <Text style={ui.meta}>Сроки считаются от даты визита. Время по Алматы. Используйте только вымышленные данные.</Text>
        {!orders.length && <Pressable style={ui.chip} accessibilityRole="button" onPress={() => setOrders(parseOrders(examplePlan))}>
          <Text style={ui.link}>Заполнить демопример</Text>
        </Pressable>}
        {orders.map((order, index) => <View key={index} style={s.order}>
          <View style={s.line}>
            <Text style={[ui.label, s.grow]}>{index + 1}. {order.type}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={'Удалить пункт ' + (index + 1)} style={s.remove}
              onPress={() => setOrders(list => list.filter((_, i) => i !== index))}>
              <Trash2 size={18} color={colors.danger}/>
            </Pressable>
          </View>
          <Text style={ui.meta}>{titles[order.type]}</Text>
          <TextInput accessibilityLabel={titles[order.type]} style={s.field} value={order.title}
            maxLength={2000} onChangeText={title => patch(index, { title })}/>
          {order.type !== 'Заметка' && <View style={s.line}>
            <View style={s.grow}>
              <Text style={ui.meta}>{order.type === 'Курс' ? 'Дней курса' : 'Через сколько дней'}</Text>
              <TextInput accessibilityLabel="Количество дней" keyboardType="number-pad" value={order.days}
                maxLength={3} style={s.field} onChangeText={days => patch(index, { days })}/>
            </View>
            {order.type === 'Курс' && <View style={s.grow}>
              <Text style={ui.meta}>Ежедневно в</Text>
              <TextInput accessibilityLabel="Время" keyboardType="number-pad" placeholder="ЧЧ:ММ" maxLength={5}
                style={s.field} value={order.time} onChangeText={value => {
                  const digits = value.replace(/\D/g, '').slice(0, 4);
                  patch(index, { time: digits.length <= 2 ? digits : digits.slice(0, 2) + ':' + digits.slice(2) });
                }}/>
            </View>}
          </View>}
        </View>)}
        <Text style={ui.label}>Добавить в план</Text>
        <View style={s.add}>
          {types.map(type => <Pressable key={type} accessibilityRole="button" style={ui.chip} onPress={() =>
            setOrders(list => [...list, { type, title: type === 'Контроль' ? 'Повторный приём' : '', days: '', time: '' }])}>
            <Text style={ui.link}>＋ {type}</Text>
          </Pressable>)}
        </View>
        <Pressable accessibilityRole="button" disabled={busy} onPress={save} style={styles.primaryButton}>
          <Text style={styles.primaryButtonText}>{busy ? 'Сохраняем…' : visit.protocol ? 'Сохранить изменения' : 'Завершить приём'}</Text>
        </Pressable>
      </View>
    </ScrollView>
  </>;
}

const s = StyleSheet.create({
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
});
