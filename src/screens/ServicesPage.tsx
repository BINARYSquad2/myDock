import { tr } from '../i18n';
import Disclosure from './Disclosure';
import { ui } from './VisitTools';
import { categoryMatches } from '../services/catalog';
import { router } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  ArrowLeft,
  Building2,
  ChevronRight,
  HeartPulse,
  Microscope,
  Search,
  Stethoscope,
  TestTube2,

  X,
} from 'lucide-react-native';
import { colors } from '../theme';
import styles from './styles/ServicesPage.styles';
import { getBookingService } from '../services/bookingService';
import type { BranchDto, ServiceDto, StaffDto } from '../types/booking';

type ServicesPageProps = {
  onBack: () => void;
};

const categories = [
  { id: 'doctors', title: 'Специалисты', subtitle: 'Врачи и направления', icon: Stethoscope },
  { id: 'services', title: 'Услуги клиники', subtitle: 'Осмотры и процедуры', icon: HeartPulse },
  { id: 'diagnostics', title: 'Диагностика', subtitle: 'УЗИ и исследования', icon: Microscope },
  { id: 'labs', title: 'Лаборатория', subtitle: 'Анализы', icon: TestTube2 },
  { id: 'branches', title: 'Филиалы', subtitle: 'Адреса и расписание', icon: Building2 },
] as const;

export default function ServicesPage({ onBack }: ServicesPageProps) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [branches, setBranches] = useState<BranchDto[]>([]);
  const [services, setServices] = useState<ServiceDto[]>([]);
  const [staff, setStaff] = useState<StaffDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [retry, setRetry] = useState(0);
  const visibleCategories = query.trim() || selected ? [] : categories;

  useEffect(() => {
    let active = true;


    void (async () => {
      try {
        const branchList = await getBookingService().getBranches();
        if (!active) return;
        setBranches(branchList);

        // The proxy serializes requests. Avoid filling its queue after leaving the catalog.
        for (const branch of branchList) {
          if (!active) break;
          const result = await Promise.allSettled([
            getBookingService().getServices(branch.id),
            getBookingService().getStaff(branch.id),
          ]);
          if (!active) break;
          const [services, doctors] = result;
          if (services.status === 'fulfilled') setServices(old => old.concat(services.value));
          if (doctors.status === 'fulfilled') setStaff(old => old.concat(doctors.value));
          if (result.some(r => r.status === 'rejected')) setError(tr('Часть каталога недоступна. Показаны загруженные данные.'));
        }
      } catch (loadError) {
        if (active) {
          setError(loadError instanceof Error ? loadError.message : tr('Не удалось загрузить каталог.'));
        }
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [retry]);

  const book = (branchId: string, serviceId?: string, staffId?: string) => {
    router.replace({ pathname: '/appointment', params: { branchId, serviceId, staffId } });
  };
  const normalizedQuery = query.trim().toLowerCase();

  const visibleServices = useMemo(() => {
    let list = services.filter(item => categoryMatches(item.title, selected));
    if (normalizedQuery) {
      list = list.filter((item) => item.title.toLowerCase().includes(normalizedQuery));
    }
    return list;
  }, [normalizedQuery, selected, services]);

  const visibleStaff = useMemo(() => {
    if (!normalizedQuery) return staff;
    return staff.filter((item) =>
      `${item.fullName} ${item.roleTitle}`.toLowerCase().includes(normalizedQuery)
    );
  }, [normalizedQuery, staff]);

  const visibleBranches = useMemo(() => {
    if (!normalizedQuery) return branches;
    return branches.filter((item) =>
      `${item.name} ${item.address ?? ''}`.toLowerCase().includes(normalizedQuery)
    );
  }, [branches, normalizedQuery]);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr("Назад")}
          onPress={() => { if (selected || query) { setSelected(null); setQuery(''); } else onBack(); }}
          style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}
        >
          <ArrowLeft size={21} color={colors.text} />
        </Pressable>
        <View style={styles.headerText}>
          <Text style={styles.headerEyebrow}>{tr("Каталог MyDoc")}</Text>
          <Text style={styles.headerTitle}>{tr(categories.find(c => c.id === selected)?.title ?? "") || tr('Поиск и услуги')}</Text>
        </View>
      </View>

      <View style={styles.searchWrap}>
        <Search size={20} color={colors.muted} />
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder={tr("Специалист, услуга или филиал")}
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
        key={selected ?? "catalog"} keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
        bounces={false}
        overScrollMode="never"
        showsVerticalScrollIndicator={false}
      >
        {loading && <ActivityIndicator color={colors.accent}/>}
        {!!error && <Pressable onPress={() => {
          setStaff([]); setServices([]); setError(''); setLoading(true);
          setRetry(value => value + 1);
        }} style={ui.chip}>
          <Text style={ui.danger}>{error}</Text><Text style={ui.link}>{tr("Повторить")}</Text>
        </Pressable>}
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
                  id === "branches" && { width: "100%" },
                  active && styles.categoryCardActive,
                  pressed && styles.pressed,
                ]}
              >
                <View style={[styles.categoryIcon, active && styles.categoryIconActive]}>
                  <Icon size={22} color={active ? colors.onAccent : colors.accent} />
                </View>
                <Text style={styles.categoryTitle}>{tr(title)}</Text>
                <Text style={styles.categorySubtitle}>{tr(subtitle)}</Text>
                <ChevronRight size={17} color={active ? colors.accent : colors.muted} style={styles.categoryArrow} />
              </Pressable>
            );
          })}
        </View>

        {(selected || normalizedQuery) && (
          <View style={styles.resultsSection}>


            {(selected === 'doctors' || (!selected && normalizedQuery)) &&
              visibleStaff.map(item => (
                <Disclosure key={item.branchId + '-' + item.id} title={item.fullName}
                  subtitle={[item.roleTitle, branches.find(b => b.id === item.branchId)?.name].filter(Boolean).join(' · ')}>
                  <Text style={ui.meta}>{branches.find(b => b.id === item.branchId)?.address}</Text>
                  <Pressable accessibilityRole="button" style={ui.chip} onPress={() => book(item.branchId, undefined, item.id)}>
                    <Text style={ui.link}>{tr("Выбрать услугу и время")}</Text>
                  </Pressable>
                </Disclosure>
              ))}

            {(selected === 'branches' || (!selected && normalizedQuery)) &&
              visibleBranches.map((item) => (
                <Pressable accessibilityRole="button" onPress={() => book(item.id)} key={item.id} style={styles.resultCard}>
                  <View style={styles.resultIcon}>
                    <Building2 size={20} color={colors.accent} />
                  </View>
                  <View style={styles.resultText}>
                    <Text style={styles.resultTitle}>{item.name}</Text>
                    {item.address ? <Text style={styles.resultMeta}>{item.address}</Text> : null}
                  </View>
                  <ChevronRight size={18} color={colors.muted} />
                </Pressable>
              ))}

            {(selected === 'services' ||
              selected === 'diagnostics' ||
              selected === 'labs' ||
              (!selected && normalizedQuery)) &&
              visibleServices.map((item) => (
                <Pressable accessibilityRole="button" onPress={() => book(item.branchId, item.id)} key={`${item.branchId}-${item.id}`} style={styles.resultCard}>
                  <View style={styles.resultIcon}>
                    <HeartPulse size={20} color={colors.accent} />
                  </View>
                  <View style={styles.resultText}>
                    <Text style={styles.resultTitle}>{item.title}</Text>
                    <Text style={styles.resultMeta}>
                      {item.durationMin} {tr("мин. ·")} {branches.find(b => b.id === item.branchId)?.name}
                    </Text>
                  </View>
                  <Text style={styles.resultPrice}>
                    {item.priceKzt.toLocaleString('ru-KZ')} ₸
                  </Text>
                </Pressable>
              ))}


          </View>
        )}

        {!loading && !error && (selected === 'branches' ? !visibleBranches.length : selected === 'doctors' ? !visibleStaff.length : selected ? !visibleServices.length : !!normalizedQuery && !visibleServices.length && !visibleBranches.length && !visibleStaff.length) && (
          <View style={styles.emptyState}>
            <Search size={28} color={colors.muted} />
            <Text style={styles.emptyTitle}>{tr("Ничего не найдено")}</Text>
            <Text style={styles.emptySubtitle}>{tr("Попробуйте изменить запрос")}</Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}
