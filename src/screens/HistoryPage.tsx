import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { FileHeart, FileText, FlaskConical, ShieldCheck } from 'lucide-react-native';
import { colors } from '../theme';
import styles from './styles/HistoryPage.styles';

export default function HistoryPage() {
  const documentTypes = [
    { icon: FileHeart, title: 'Заключения врачей', subtitle: 'Появятся после приема', color: colors.accent },
    { icon: FlaskConical, title: 'Анализы', subtitle: 'Результаты исследований', color: colors.secondary },
    { icon: FileText, title: 'Назначения', subtitle: 'Рекомендации специалистов', color: colors.warning },
  ];

  return (
    <ScrollView
      contentContainerStyle={styles.content}
      scrollEnabled={false}
      bounces={false}
      overScrollMode="never"
      showsVerticalScrollIndicator={false}
    >
      <Text style={styles.title}>Медицинская история</Text>
      <Text style={styles.subtitle}>Документы и результаты в одном месте</Text>

      <View style={styles.summaryCard}>
        <View style={styles.summaryIcon}>
          <ShieldCheck size={26} color={colors.accent} />
        </View>
        <View style={styles.summaryText}>
          <Text style={styles.summaryTitle}>Личная медицинская карта</Text>
          <Text style={styles.summarySubtitle}>
            Доступ предоставляется после входа в аккаунт
          </Text>
        </View>
      </View>

      {documentTypes.map(({ icon: Icon, title, subtitle, color }) => (
        <View key={title} style={styles.documentRow}>
          <View style={[styles.documentIcon, { backgroundColor: color === colors.accent ? colors.accentTint : color === colors.secondary ? colors.secondaryTint : colors.warningSoft }]}>
            <Icon size={21} color={color} />
          </View>
          <View style={styles.documentText}>
            <Text style={styles.documentTitle}>{title}</Text>
            <Text style={styles.documentSubtitle}>{subtitle}</Text>
          </View>
        </View>
      ))}
    </ScrollView>
  );
}
