import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { getBookingService } from '../services/bookingService';
import { doctorJournal, states, type JournalRow } from '../services/mobileRecords';
import type { BranchDto } from '../types/booking';
import { getAlmatyDateIso } from '../utils/almatyTime';
import { ui } from './VisitTools';
import styles from './styles/VisitsPage.styles';

const masterId = process.env.EXPO_PUBLIC_TEST_DOCTOR_ID;
const allowed = (process.env.EXPO_PUBLIC_TEST_BRANCH_IDS ?? '').split(',').map((id: string) => id.trim());

export default function JournalPage() {
  const [branches, setBranches] = useState<BranchDto[]>([]);
  const [selected, setSelected] = useState('');
  const [offset, setOffset] = useState(0);
  const [reload, setReload] = useState(0);
  const [rows, setRows] = useState<JournalRow[]>([]);
  const [titles, setTitles] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const date = getAlmatyDateIso(offset);

  useEffect(() => {
    if (!masterId) return;
    let active = true;
    async function load() {
      setBusy(true);
      setRows([]);
      setMessage('');
      try {
        const service = getBookingService();
        const list = branches.length ? branches : (await service.getBranches()).filter(b => allowed.includes(b.id));
        if (!active) return;
        if (!list.length) throw new Error('Нет доступных тестовых филиалов');
        const branchId = selected || list[0].id;
        if (!selected) {
          setBranches(list);
          setSelected(branchId);
          return;
        }
        const journal = await doctorJournal(branchId, date);
        if (active && journal.length) void service.getServices(branchId).then(list => {
          if (active) setTitles(Object.fromEntries(list.map(s => [s.id, s.title])));
        }).catch(() => {});
        if (active) setRows(journal.filter(r => r.branchId === branchId && r.staffId === masterId && r.date === date));
      } catch (e) {
        if (active) setMessage(e instanceof Error ? e.message : 'Ошибка загрузки журнала');
      } finally { if (active) setBusy(false); }
    }
    void load();
    return () => { active = false; };
  }, [branches, selected, date, reload]);

  return <ScrollView contentContainerStyle={styles.content}>
    <Text style={ui.title}>Журнал MyDoc · тестовый стенд</Text>
    {!masterId ? <Text style={styles.subtitle}>Укажите ID тестового врача и доступных филиалов по инструкции в README.</Text> : <>
      <ScrollView horizontal contentContainerStyle={ui.row}>
        {branches.map(b => <Pressable style={[ui.chip, b.id === selected && ui.active]} key={b.id} onPress={() => setSelected(b.id)}>
          <Text style={b.id === selected ? ui.white : ui.link}>{b.name}</Text></Pressable>)}
      </ScrollView>
      <View style={ui.row}>
        <Pressable style={ui.chip} onPress={() => setOffset(offset - 1)}><Text style={ui.link}>←</Text></Pressable>
        <Pressable style={ui.chip} onPress={() => setOffset(0)}><Text style={ui.link}>{date}</Text></Pressable>
        <Pressable style={ui.chip} onPress={() => setOffset(offset + 1)}><Text style={ui.link}>→</Text></Pressable>
      </View>
      <Pressable onPress={() => setReload(reload + 1)} style={ui.chip}><Text style={ui.link}>Обновить журнал</Text></Pressable>
      {busy ? <ActivityIndicator/> : message ? <Text style={ui.danger}>{message}</Text> : !rows.length && <Text style={styles.subtitle}>Нет записей</Text>}
      {!busy && rows.filter(r => r.branchId === selected).map(r => <View key={r.id} style={ui.card}>
        <Text style={ui.title}>{r.time} – {r.until}</Text>
        <Text style={ui.link}>№ {r.id} · пациент № {r.patientId}</Text>
        <Text style={ui.meta}>{titles[r.serviceId] ?? ('Услуга № ' + r.serviceId)} · {states[r.state] ?? "В журнале"}</Text>
      </View>)}
    </>}
  </ScrollView>;
}
