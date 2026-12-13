import { tr } from '../i18n';
import { usePreferences } from '../preferences';
import { getSessionUser } from '../services/authService';
import { getExams } from '../services/mobileRecords';
import { getAlmatyDateIso } from '../utils/almatyTime';
import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { ArrowLeft, Bell } from 'lucide-react-native';
import { colors } from '../theme';
import { useVisits } from './VisitTools';
import styles from './styles/NotificationsPage.styles';

type NotificationsPageProps = {
  onBack: () => void;
};

export default function NotificationsPage({ onBack }: NotificationsPageProps) {
  const prefs = usePreferences();
  const role = getSessionUser()?.role;
  const { visits: all, loading, error, refresh } = useVisits(role === 'doctor' ? getAlmatyDateIso() : undefined);
  const visits = all.filter(v => v.protocol ? prefs.documents : prefs.visits);
  const [docs, setDocs] = React.useState<Awaited<ReturnType<typeof getExams>>>([]);
  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => {
    if (role !== 'patient' || !prefs.documents) return;
    let active = true;
    getExams().then(items => { if (active) setDocs(items); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [role, prefs.documents]);
  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" onPress={onBack} style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}>
          <ArrowLeft size={21} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>{tr("Уведомления")}</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        bounces={false}
        overScrollMode="never"
        showsVerticalScrollIndicator={false}
      >
        {!!error && <Pressable onPress={refresh}><Text style={styles.noticeSubtitle}>{error}</Text></Pressable>}
        {failed && <Text style={styles.noticeSubtitle}>{tr("Не удалось загрузить осмотры")}</Text>}
        {docs.map(item => <View style={styles.noticeCard} key={item.id}>
          <View style={styles.noticeText}>
            <Text style={styles.noticeTitle}>{tr("Осмотр готов")}</Text>
            <Text style={styles.noticeSubtitle}>{item.date} · {item.clinic} · № {item.id}</Text>
          </View>
        </View>)}
        {visits.map(v => <View style={styles.noticeCard} key={v.id}>
          <View style={[styles.noticeIcon, styles.noticeIconBlue]}><Bell size={21} color={colors.accent}/></View>
          <View style={styles.noticeText}>
            <Text style={styles.noticeTitle}>{v.protocol ? tr('Протокол готов') : (v.journalState && tr(v.journalState)) || ( v.status === 'cancelled' ? tr('Запись отменена') : v.moved ? tr('Приём перенесён') : tr('Запись подтверждена'))}</Text>
            <Text style={styles.noticeSubtitle}>{v.date} · {v.time} · {v.clinic} · {v.service}</Text>
          </View>
        </View>)}
        {!loading && !error && !docs.length && !visits.length && <View style={styles.noticeCard}>
          <View style={[styles.noticeIcon, styles.noticeIconBlue]}>
            <Bell size={21} color={colors.accent} />
          </View>
          <View style={styles.noticeText}>
            <Text style={styles.noticeTitle}>{tr("Уведомлений пока нет")}</Text>
            <Text style={styles.noticeSubtitle}>{tr("Категории можно выбрать в настройках профиля")}</Text>
          </View>
        </View>}
      </ScrollView>
    </View>
  );
}
