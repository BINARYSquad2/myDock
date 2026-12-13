import { tr } from '../i18n';
import Exams from './Exams';
import { testStand } from '../services/apiBase';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { isDemo } from '../services/authService';
import { Protocol, ui, useVisits } from './VisitTools';
import { CarePlanCard } from './CarePlanCard';
import styles from './styles/VisitsPage.styles';

export default function HistoryPage() {
  if (testStand && !isDemo()) return <ScrollView contentContainerStyle={styles.content}><Exams /></ScrollView>;
  return <LocalHistory />;
}

function LocalHistory() {
  const { visits, filter, refresh } = useVisits();
  const { section, visitId } = useLocalSearchParams();
  const [plan, setPlan] = useState(section !== 'documents');
  const documents = visits.filter(v => v.protocol).reverse();
  if (section === 'documents' && visitId) documents.sort((a,b) => Number(b.id === visitId) - Number(a.id === visitId));
  return <ScrollView contentContainerStyle={styles.content}>
    <View style={styles.segment}>
      {[tr('План лечения'), tr('Протоколы')].map((text, i) => <Pressable key={text} accessibilityRole="tab"
        accessibilityState={{ selected: plan === !i }} onPress={() => setPlan(!i)}
        style={[styles.segmentItem, plan === !i && styles.segmentItemActive]}>
        <Text style={plan === !i ? ui.link : ui.meta}>{text}</Text>
      </Pressable>)}
    </View>
    {filter}
    {isDemo() && plan && <Text style={ui.meta}>{tr("Демо · время Алматы. Отмечайте выполненное галочкой. Колокольчик включает напоминание на указанное время или на 09:00 для пунктов без часа.")}</Text>}
    {documents.length ? documents.map(v => plan ? <CarePlanCard key={v.id} visit={v} refresh={refresh}/>
      : <Protocol key={v.id} visit={v} />)
      : <Text style={styles.subtitle}>{isDemo() ? tr('Нет доступных протоколов') : tr('API протоколов не подключён. План доступен в демо.')}</Text>}
  </ScrollView>;
}
