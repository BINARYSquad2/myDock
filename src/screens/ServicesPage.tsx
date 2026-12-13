import React, { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import {
  ArrowLeft,
  Building2,
  ChevronRight,
  HeartPulse,
  Microscope,
  Search,
  Stethoscope,
  TestTube2,
  UserRound,
  X,
} from 'lucide-react-native';
import { colors } from '../theme';
import styles from './styles/ServicesPage.styles';

type ServicesPageProps = {
  onBack: () => void;
};

const categories = [
  { id: 'doctors', title: 'Специалисты', subtitle: 'Врачи и направления', icon: Stethoscope },
  { id: 'services', title: 'Услуги клиники', subtitle: 'Осмотры и процедуры', icon: HeartPulse },
  { id: 'diagnostics', title: 'Диагностика', subtitle: 'МРТ, УЗИ, анализы', icon: Microscope },
  { id: 'labs', title: 'Лаборатория', subtitle: 'Сдать и получить анализы', icon: TestTube2 },
  { id: 'branches', title: 'Филиалы', subtitle: 'Адреса и расписание', icon: Building2 },
  { id: 'patients', title: 'Пациенты', subtitle: 'Карточки и документы', icon: UserRound },
] as const;

export default function ServicesPage({ onBack }: ServicesPageProps) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string | null>(null);

  const visibleCategories = categories.filter((item) =>
    `${item.title} ${item.subtitle}`.toLowerCase().includes(query.trim().toLowerCase())
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Назад"
          onPress={onBack}
          style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
        >
          <ArrowLeft size={21} color={colors.text} />
        </Pressable>
        <View style={styles.headerText}>
          <Text style={styles.headerEyebrow}>Каталог MyDoc</Text>
          <Text style={styles.headerTitle}>Поиск и услуги</Text>
        </View>
      </View>

      <View style={styles.searchWrap}>
        <Search size={20} color={colors.muted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Специалист, услуга или филиал"
          placeholderTextColor={colors.muted}
          style={styles.searchInput}
        />
        {query ? (
          <Pressable accessibilityRole="button" onPress={() => setQuery('')} style={styles.clearButton}>
            <X size={16} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.featureBanner}>
          <View style={styles.bannerIcon}>
            <Stethoscope size={27} color={colors.surface} />
          </View>
          <View style={styles.bannerText}>
            <Text style={styles.bannerTitle}>Подберите специалиста</Text>
            <Text style={styles.bannerSubtitle}>Список появится после подключения API клиники</Text>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Категории</Text>
        <View style={styles.grid}>
          {visibleCategories.map(({ id, title, subtitle, icon: Icon }) => {
            const active = selected === id;
            return (
              <Pressable
                key={id}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => setSelected(active ? null : id)}
                style={({ pressed }) => [
                  styles.categoryCard,
                  active && styles.categoryCardActive,
                  pressed && styles.pressed,
                ]}
              >
                <View style={[styles.categoryIcon, active && styles.categoryIconActive]}>
                  <Icon size={22} color={active ? colors.surface : colors.accent} />
                </View>
                <Text style={styles.categoryTitle}>{title}</Text>
                <Text style={styles.categorySubtitle}>{subtitle}</Text>
                <ChevronRight size={17} color={active ? colors.accent : colors.muted} style={styles.categoryArrow} />
              </Pressable>
            );
          })}
        </View>

        {visibleCategories.length === 0 && (
          <View style={styles.emptyState}>
            <Search size={28} color={colors.muted} />
            <Text style={styles.emptyTitle}>Ничего не найдено</Text>
            <Text style={styles.emptySubtitle}>Попробуйте изменить запрос</Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}
