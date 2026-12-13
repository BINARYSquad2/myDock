import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import {
  ArrowRight,
  Building2,
  CalendarPlus,
  CreditCard,
  FileText,
  HeartPulse,
  Search,
  Stethoscope,
} from 'lucide-react-native';
import { colors } from '../theme';
import styles from './styles/HomePage.styles';

type HomePageProps = {
  demoMode?: boolean;
  onBookAppointment: () => void;
  onOpenVisits: () => void;
  onOpenHistory: () => void;
  onOpenServices: () => void;
};

export default function HomePage({
  demoMode = false,
  onBookAppointment,
  onOpenVisits,
  onOpenHistory,
  onOpenServices,
}: HomePageProps) {
  return (
    <ScrollView
      contentContainerStyle={styles.content}
      scrollEnabled={false}
      bounces={false}
      overScrollMode="never"
      showsVerticalScrollIndicator={false}
    >
      {demoMode ? (
        <View accessibilityRole="alert" style={styles.localStubNotice}>
          <Text style={styles.localStubTitle}>Локальный демо-режим</Text>
          <Text style={styles.localStubText}>
            Вход не проверяет аккаунт, а данные на экране демонстрационные.
          </Text>
        </View>
      ) : null}

      <View style={styles.heroCard}>
        <View style={styles.heroText}>
          <Text style={styles.heroEyebrow}>MyDoc</Text>
          <Text style={styles.heroTitle}>Забота о здоровье начинается здесь</Text>
          <Text style={styles.heroSubtitle}>
            Запись к врачу, визиты и медицинские документы в одном приложении
          </Text>
        </View>
        <View style={styles.heroIcon}>
          <HeartPulse size={38} color={colors.surface} strokeWidth={1.8} />
        </View>
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Быстрые действия</Text>
      </View>

      <View style={styles.quickGrid}>
        <Pressable
          accessibilityRole="button"
          onPress={onBookAppointment}
          style={({ pressed }) => [styles.quickCard, styles.quickCardPrimary, pressed && styles.pressed]}
        >
          <View style={[styles.quickIcon, styles.quickIconWhite]}>
            <CalendarPlus size={22} color={colors.accent} />
          </View>
          <Text style={[styles.quickTitle, styles.quickTitlePrimary]}>Записаться</Text>
          <Text style={[styles.quickSubtitle, styles.quickSubtitlePrimary]}>Врач и время</Text>
          <ArrowRight size={18} color={colors.surface} style={styles.quickArrow} />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={onOpenVisits}
          style={({ pressed }) => [styles.quickCard, pressed && styles.pressed]}
        >
          <View style={[styles.quickIcon, styles.quickIconGreen]}>
            <Stethoscope size={24} color={colors.secondary} />
          </View>
          <Text style={styles.quickTitle}>Мои записи</Text>
          <Text style={styles.quickSubtitle}>Предстоящие приемы</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={onOpenServices}
          style={({ pressed }) => [styles.quickCard, pressed && styles.pressed]}
        >
          <View style={[styles.quickIcon, styles.quickIconBlue]}>
            <Search size={23} color={colors.accent} />
          </View>
          <Text style={styles.quickTitle}>Специалисты</Text>
          <Text style={styles.quickSubtitle}>Поиск по услугам</Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={onOpenHistory}
          style={({ pressed }) => [styles.quickCard, pressed && styles.pressed]}
        >
          <View style={[styles.quickIcon, styles.quickIconYellow]}>
            <FileText size={22} color={colors.warning} />
          </View>
          <Text style={styles.quickTitle}>Результаты</Text>
          <Text style={styles.quickSubtitle}>Анализы и документы</Text>
        </Pressable>
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Ближайший визит</Text>
        <Pressable accessibilityRole="button" onPress={onOpenVisits}>
          <Text style={styles.sectionLink}>Все записи</Text>
        </Pressable>
      </View>

      <Pressable
        accessibilityRole="button"
        onPress={onOpenVisits}
        style={({ pressed }) => [styles.visitCard, pressed && styles.pressed]}
      >
        <View style={styles.visitIcon}>
          <CalendarPlus size={22} color={colors.accent} />
        </View>
        <View style={styles.visitText}>
          <Text style={styles.visitTitle}>Записей пока нет</Text>
          <Text style={styles.visitSubtitle}>
            Выберите специалиста и удобное время
          </Text>
        </View>
        <ArrowRight size={20} color={colors.muted} />
      </Pressable>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Медицинский кабинет</Text>
      </View>

      <View style={styles.featureList}>
        <Pressable
          accessibilityRole="button"
          onPress={onOpenHistory}
          style={({ pressed }) => [styles.featureRow, pressed && styles.pressed]}
        >
          <View style={[styles.featureIcon, styles.featureIconBlue]}>
            <FileText size={20} color={colors.accent} />
          </View>
          <View style={styles.featureText}>
            <Text style={styles.featureTitle}>История и документы</Text>
            <Text style={styles.featureSubtitle}>Результаты и заключения</Text>
          </View>
          <ArrowRight size={18} color={colors.muted} />
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={onOpenServices}
          style={({ pressed }) => [styles.featureRow, pressed && styles.pressed]}
        >
          <View style={[styles.featureIcon, styles.featureIconGreen]}>
            <Building2 size={20} color={colors.secondary} />
          </View>
          <View style={styles.featureText}>
            <Text style={styles.featureTitle}>Филиалы и клиники</Text>
            <Text style={styles.featureSubtitle}>Адреса и режим работы</Text>
          </View>
          <ArrowRight size={18} color={colors.muted} />
        </Pressable>

        <View style={styles.featureRow}>
          <View style={[styles.featureIcon, styles.featureIconYellow]}>
            <CreditCard size={20} color={colors.warning} />
          </View>
          <View style={styles.featureText}>
            <Text style={styles.featureTitle}>Платежи и чеки</Text>
            <Text style={styles.featureSubtitle}>Скоро появится в личном кабинете</Text>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}
