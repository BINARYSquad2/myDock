import { tr } from '../i18n';
import { serviceTitle } from '../services/catalog';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { getExams } from '../services/mobileRecords';
import { ui } from './VisitTools';

export default function Exams() {
  const [items, setItems] = useState<Awaited<ReturnType<typeof getExams>>>([]);
  const [selected, select] = useState('');
  const [branch, filter] = useState('');
  const [version, reload] = useState(0);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    getExams().then(result => { if (active) setItems(result); })
      .catch(() => { if (active) setError(tr('Не удалось обновить осмотры. Проверьте соединение или войдите снова.')); })
      .finally(() => { if (active) setBusy(false); });
    return () => { active = false; };
  }, [version]);
  const branches = new Map(items.map(item => [item.branchId, item.clinic]));
  return <View>
    <Text style={ui.title}>{tr("Готовые осмотры")}</Text>
    {branches.size > 1 && <View style={[ui.row, { flexWrap: 'wrap' }]}>
      {Array.from(new Map([['', tr('Все')], ...branches])).map(([id, name]) =>
        <Pressable key={id} style={[ui.chip, branch === id && ui.active]} onPress={() => filter(id)}>
          <Text style={branch === id ? ui.white : ui.link}>{name}</Text></Pressable>)}
    </View>}
    {busy ? <ActivityIndicator /> : <Pressable accessibilityRole="button" style={ui.chip}
      onPress={() => { setBusy(true); setError(''); reload(version + 1); }}><Text style={ui.link}>{tr("Обновить")}</Text></Pressable>}
    {!!error && <Text style={ui.danger}>{error}</Text>}
    {!busy && !error && !items.length && <Text style={ui.meta}>{tr("Готовых осмотров пока нет")}</Text>}
    {items.filter(e => !branch || e.branchId === branch).map(e => <View key={e.id} style={ui.card}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: selected === e.id }}
        onPress={() => select(selected === e.id ? '' : e.id)}>
        <Text style={ui.meta}>{e.date} · {e.clinic}</Text>
        <Text style={ui.title}>{tr("Осмотр №")} {e.id}</Text>
        <Text style={ui.link}>{selected === e.id ? tr('Свернуть') : tr('Открыть осмотр')}</Text>
      </Pressable>
      {selected === e.id && (e.sections.length ? e.sections.map((s,i) => <View key={i}>
        <Text style={ui.label}>{serviceTitle(s.label)}</Text><Text selectable style={ui.body}>{s.text}</Text>
      </View>) : <Text style={ui.meta}>{tr("В МИС доступна только информация об осмотре.")}</Text>)}
    </View>)}
  </View>;
}
