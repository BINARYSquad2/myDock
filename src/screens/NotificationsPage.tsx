import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { ArrowLeft, Bell, CalendarCheck, FileText } from 'lucide-react-native';
import { colors } from '../theme';
import styles from './styles/NotificationsPage.styles';

type NotificationsPageProps = {
  onBack: () => void;
};

export default function NotificationsPage({ onBack }: NotificationsPageProps) {
  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable accessibilityRole="button" onPress={onBack} style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}>
          <ArrowLeft size={21} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Уведомления</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.noticeCard}>
          <View style={[styles.noticeIcon, styles.noticeIconBlue]}>
            <Bell size={21} color={colors.accent} />
          </View>
          <View style={styles.noticeText}>
            <Text style={styles.noticeTitle}>Уведомлений пока нет</Text>
            <Text style={styles.noticeSubtitle}>Напоминания о записи и важные сообщения появятся здесь</Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Будут доступны</Text>
        <View style={styles.featureRow}>
          <View style={[styles.featureIcon, styles.featureIconGreen]}>
            <CalendarCheck size={20} color={colors.secondary} />
          </View>
          <View style={styles.featureText}>
            <Text style={styles.featureTitle}>Напоминания о визитах</Text>
            <Text style={styles.featureSubtitle}>За день и за несколько часов до приема</Text>
          </View>
        </View>
        <View style={styles.featureRow}>
          <View style={[styles.featureIcon, styles.featureIconBlue]}>
            <FileText size={20} color={colors.accent} />
          </View>
          <View style={styles.featureText}>
            <Text style={styles.featureTitle}>Новые результаты</Text>
            <Text style={styles.featureSubtitle}>Уведомление о готовности документов</Text>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}
