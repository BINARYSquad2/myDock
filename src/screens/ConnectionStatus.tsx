import { tr } from '../i18n';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useNetworkState } from 'expo-network';
import { Wifi, WifiOff } from 'lucide-react-native';
import { colors, themed } from '../theme';
import { isDemo } from '../services/authService';

export default function ConnectionStatus({ loading = false, compact = false }) {
  const { isConnected, isInternetReachable } = useNetworkState();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!loading) return;
    const timer = setTimeout(() => setSlow(true), 4500);
    return () => { clearTimeout(timer); setSlow(false); };
  }, [loading]);
  const offline = isConnected === false || isInternetReachable === false;
  const waiting = loading && slow;
  if (!offline && !waiting && !compact) return null;
  if (!offline && !waiting && isConnected !== true) return null;
  const Icon = offline ? WifiOff : Wifi;
  const text = offline ? isDemo() ? tr('Нет сети · демо работает') : tr('Нет сети · для записи нужна связь')
    : waiting ? (isDemo() ? tr('Загружаем данные…') : tr('Ждём ответа клиники…')) : isDemo() ? tr('Сеть есть · запись только на устройстве') : tr('Сеть подключена');
  return <View style={[styles.row, (offline || waiting) && styles.warning]}>
    <Icon size={16} color={offline || waiting ? colors.text : colors.success}/>
    <Text accessibilityLiveRegion="polite" style={styles.text}>{text}</Text>
  </View>;
}

const styles = themed(() => StyleSheet.create({
  row: { paddingVertical: 7, paddingHorizontal: 16, gap: 8, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.successTint },
  warning: { backgroundColor: colors.warningSoft },
  text: { flexShrink: 1, fontSize: 12, color: colors.text, lineHeight: 17, fontWeight: '600' },
}));
