import { tr } from '../i18n';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  LayoutChangeEvent,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import {
  ArrowLeft,
  Building2,
  LogOut,
  Settings,
  ShieldCheck,
  UserRound,
} from 'lucide-react-native';
import {
  demoProfileService,
  profileDataMode,
  profileService,
} from '../services/profileService';
import type { ProfileUser } from '../types/profile';
import { usePreferences, updatePreferences } from '../preferences';
import type { Role } from './types';
import { colors, themed } from '../theme';

type ProfileScreenProps = {
  role: Role;
  demoMode?: boolean;
  onLogout: () => void;
  onOpenBooking: (branchId?: string) => void;
};

type Section = 'personal' | 'clinics' | 'privacy' | 'settings';
type MenuItem = {
  id: Section;
  title: string;
  subtitle?: string;
  icon: typeof UserRound;
};
export default function ProfileScreen({
  role,
  demoMode = false,
  onLogout,
  onOpenBooking,
}: ProfileScreenProps) {
  'use no memo';
  const activeProfileService = demoMode ? demoProfileService : profileService;
  const isDemo = demoMode || profileDataMode === 'demo';
  const [profile, setProfile] = useState<ProfileUser | null>(null);
  const [profileError, setProfileError] = useState('');
  const [selectedSection, setSelectedSection] = useState<Section | null>(null);
  const [wheelSize, setWheelSize] = useState(300);
  const [activeMenuIndex, setActiveMenuIndex] = useState(0);
  const [wheelRotation] = useState(() => new Animated.Value(0));
  const wheelNode = useRef<React.ComponentRef<typeof View>>(null);
  const wheelState = useRef({
    rotation: 0,
    lastPointerAngle: 0,
    center: { x: 0, y: 0 },
  });
  const [wheelResponder, setWheelResponder] =
    useState<ReturnType<typeof PanResponder.create> | null>(null);

  const prefs = usePreferences();
  const change = (patch: Partial<typeof prefs>) => {
    void updatePreferences(patch).catch(() => Alert.alert(tr('Не удалось сохранить настройки')));
  };

  useEffect(() => {
    let active = true;
    activeProfileService.getProfile(role).then(value => {
      if (active) setProfile(value);
    }).catch(() => { if (active) setProfileError(tr('Профиль недоступен')); });
    return () => { active = false; };
  }, [role, activeProfileService]);

  const menu: MenuItem[] = [
    { id: 'personal', title: tr('Личные данные'), icon: UserRound },
    { id: 'clinics', title: tr('Мои филиалы'), icon: Building2 },
    { id: 'privacy', title: tr('Конфиденциальность'), icon: ShieldCheck },
    { id: 'settings', title: tr('Настройки'), icon: Settings },
  ];
  const angleStep = 360 / menu.length;
  const inverseWheelRotation = useMemo(
    () =>
      wheelRotation.interpolate({
        inputRange: [-36000, 36000],
        outputRange: ['36000deg', '-36000deg'],
        extrapolate: 'clamp',
      }),
    [wheelRotation]
  );

  const snapToMenuIndex = useCallback((index: number) => {
    const targetAngle = -index * angleStep;
    const difference = ((targetAngle - wheelState.current.rotation + 540) % 360) - 180;
    const target = wheelState.current.rotation + difference;
    wheelState.current.rotation = target;
    setActiveMenuIndex(index);
    Animated.spring(wheelRotation, {
      toValue: target,
      useNativeDriver: true,
      tension: 75,
      friction: 12,
    }).start();
  }, [angleStep, wheelRotation, wheelState]);

  useEffect(() => {
    setWheelResponder(
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponderCapture: (_, gesture) =>
          Math.abs(gesture.dx) > 4 || Math.abs(gesture.dy) > 4,
        onMoveShouldSetPanResponder: (_, gesture) =>
          Math.abs(gesture.dx) > 4 || Math.abs(gesture.dy) > 4,
        onPanResponderGrant: (_, gesture) => {
          wheelRotation.stopAnimation((value) => {
            wheelState.current.rotation = value;
          });
          wheelState.current.lastPointerAngle = Math.atan2(
            gesture.y0 - wheelState.current.center.y,
            gesture.x0 - wheelState.current.center.x
          );
        },
        onPanResponderMove: (_, gesture) => {
          const angle = Math.atan2(
            gesture.moveY - wheelState.current.center.y,
            gesture.moveX - wheelState.current.center.x
          );
          let difference = angle - wheelState.current.lastPointerAngle;
          if (difference > Math.PI) difference -= Math.PI * 2;
          if (difference < -Math.PI) difference += Math.PI * 2;
          wheelState.current.lastPointerAngle = angle;
          wheelState.current.rotation += (difference * 180) / Math.PI;
          wheelRotation.setValue(wheelState.current.rotation);
        },
        onPanResponderRelease: () => {
          const snappedStep = Math.round(wheelState.current.rotation / angleStep);
          const index = ((-snappedStep % menu.length) + menu.length) % menu.length;
          snapToMenuIndex(index);
        },
        onPanResponderTerminate: () => {
          const snappedStep = Math.round(wheelState.current.rotation / angleStep);
          const index = ((-snappedStep % menu.length) + menu.length) % menu.length;
          snapToMenuIndex(index);
        },
      })
    );
  }, [angleStep, menu.length, snapToMenuIndex, wheelRotation]);

  const handleWheelLayout = (event: LayoutChangeEvent) => {
    const size = Math.min(event.nativeEvent.layout.width, 340);
    if (size > 0 && size !== wheelSize) setWheelSize(size);
    requestAnimationFrame(() => {
      wheelNode.current?.measureInWindow((x, y, width, height) => {
        wheelState.current.center = { x: x + width / 2, y: y + height / 2 };
      });
    });
  };

  const selectMenuItem = (index: number) => {
    snapToMenuIndex(index);
    setSelectedSection(menu[index].id);
  };

  const handleLogout = () => {
    Alert.alert(
      isDemo ? tr('Выйти из демо-режима?') : tr('Выйти из аккаунта?'),
      isDemo
        ? tr('Вы вернётесь на стартовый экран.')
        : tr('Записи текущей сессии исчезнут с устройства. В МИС они сохранятся.'),
      [
        { text: tr('Отмена'), style: 'cancel' },
        { text: tr('Выйти'), style: 'destructive', onPress: onLogout },
      ]
    );
  };


  const renderDetail = () => {
    if (selectedSection === 'settings') return <>
      <View style={{ padding: 16, gap: 12 }}>
        <Text style={styles.switchTitle}>{tr("Язык приложения")}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {(['ru','kk','en'] as const).map((language, index) => {
            const selected = language === prefs.language;
            return <Pressable key={language} accessibilityRole="radio" accessibilityState={{ checked: selected }}
              onPress={() => change({ language })} style={[styles.languageOption, selected && styles.languageOptionActive]}>
              <Text style={[styles.languageText, selected && styles.languageTextActive]}>{['Русский','Қазақша','English'][index]}</Text>
            </Pressable>;
          })}
        </View>
      </View>
      {([['dark',tr('Тёмный режим')], ['visits',tr('Записи и изменения')], ['documents',tr('Готовые документы')]] as const).map(([key,label]) =>
        <View key={key} style={styles.switchRow}>
          <View style={styles.switchText}>
            <Text style={styles.switchTitle}>{label}</Text>
            {key !== 'dark' && <Text style={styles.switchSubtitle}>{tr("В центре уведомлений")}</Text>}
          </View>
          <Switch accessibilityLabel={label} value={prefs[key]} onValueChange={value => change({ [key]: value })}
            trackColor={{ true: colors.solid, false: colors.border }}/>
        </View>)}
    </>;
    if (selectedSection === 'privacy') return <View style={styles.privacyContent}>
      <ShieldCheck size={24} color={colors.accent}/>
      <Text style={styles.placeholderTitle}>{tr("Защита медицинских данных")}</Text>
      <Text style={styles.placeholderText}>{tr("Используйте только тестовые данные. На общем устройстве выходите из аккаунта после работы.")}</Text>
    </View>;
    if (!profile) return <Text style={styles.placeholderText}>{profileError || tr('Загрузка...')}</Text>;
    if (selectedSection === 'personal') {
      const rows = [
        [tr('ФИО'), profile.fullName],
        [tr('Номер телефона'), profile.phone],
        ...(profile.birthDate ? [[tr('Дата рождения'), profile.birthDate]] : []),
        ...(profile.sex ? [[tr('Пол'), profile.sex]] : []),
        ...(profile.iinMasked ? [[tr('ИИН'), profile.iinMasked]] : []),
        ...(profile.position ? [[tr('Должность'), profile.position]] : []),
        ...(profile.specialization ? [[tr('Специализация'), profile.specialization]] : []),
      ];
      return rows.map(([label, value]) => (
        <View key={label} style={styles.detailRow}>
          <Text style={styles.detailLabel}>{label}</Text>
          <Text style={styles.detailValue}>{tr(value)}</Text>
        </View>
      ));
    }

    if (selectedSection === 'clinics') {
      return (
        <View>
          {profile.clinics.map((clinic) => (
            <View key={clinic.id} style={styles.clinicCard}>
              <View style={styles.infoCard}>
                <View style={styles.infoIcon}>
                  <Building2 size={20} color={colors.accent} />
                </View>
                <View style={styles.infoBody}>
                  <Text style={styles.infoTitle}>{clinic.name}</Text>
                  <Text style={styles.infoSubtitle}>{clinic.address}</Text>
                </View>
              </View>
              {isDemo && <View style={styles.clinicDetails}>
                <Text style={styles.detailSectionLabel}>{tr("Услуги")}</Text>
                {clinic.services.map((service) => (
                  <Text key={service} style={styles.bulletText}>• {service}</Text>
                ))}
                <Text style={[styles.detailSectionLabel, styles.detailSectionSpacing]}>
                  {tr("Врачи")}
                </Text>
                {clinic.doctors.map((doctor) => (
                  <Text key={doctor} style={styles.bulletText}>• {doctor}</Text>
                ))}
              </View>}
              {role === 'patient' ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => onOpenBooking(clinic.id)}
                  style={styles.smallPrimaryButton}
                >
                  <Text style={styles.smallPrimaryButtonText}>{tr("Записаться в филиал")}</Text>
                </Pressable>
              ) : null}
            </View>
          ))}
        </View>
      );
    }
    return null;
  };
  return (
    <View style={styles.container}>
      {selectedSection ? (
        <View style={styles.detailHeader}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={tr("Назад")}
            onPress={() => setSelectedSection(null)}
            style={styles.backButton}
          >
            <ArrowLeft size={20} color={colors.text} />
          </Pressable>
          <Text style={styles.detailHeaderTitle}>
            {menu.find(item => item.id === selectedSection)?.title}
          </Text>
          <View style={styles.headerSpacer} />
        </View>
      ) : null}

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        bounces={false}
        overScrollMode="never"
        showsVerticalScrollIndicator={false}
      >
        {selectedSection ? (
          <View style={styles.detailContent}>{renderDetail()}</View>
        ) : (
          <>
            {profileError ? (
              <View accessibilityRole="alert" style={styles.profileError}>
                <Text style={styles.profileErrorText}>{profileError}</Text>
              </View>
            ) : null}
            <View style={styles.gearIntro}>
              <Text style={styles.activeSectionLabel}>
                {menu[activeMenuIndex]?.title}
              </Text>
              <Text style={styles.gearHint}>{tr("Выберите раздел")}</Text>
            </View>

            <View style={styles.wheelHost} onLayout={handleWheelLayout}>
              <View
                ref={wheelNode}
                collapsable={false}
                {...(wheelResponder?.panHandlers ?? {})}
                style={[styles.wheelCanvas, { width: wheelSize, height: wheelSize }]}
              >
                <Animated.View
                  style={[
                    styles.rotatingWheel,
                    {
                      width: wheelSize,
                      height: wheelSize,
                      transform: [{
                        rotate: wheelRotation.interpolate({
                          inputRange: [-36000, 36000],
                          outputRange: ['-36000deg', '36000deg'],
                          extrapolate: 'clamp',
                        }),
                      }],
                    },
                  ]}
                >
                  {Array.from({ length: 12 }, (_, index) => {
                    const toothAngle = index * 30;
                    const toothRadius = wheelSize * 0.44;
                    return (
                      <View
                        key={`tooth-${index}`}
                        pointerEvents="none"
                        style={[
                          styles.gearTooth,
                          {
                            left: wheelSize / 2 - 6,
                            top: wheelSize / 2 - toothRadius - 13,
                            transform: [{ rotate: `${toothAngle}deg` }],
                          },
                        ]}
                      />
                    );
                  })}
                  <View
                    pointerEvents="none"
                    style={[
                      styles.gearTrack,
                      {
                        width: wheelSize * 0.78,
                        height: wheelSize * 0.78,
                        left: wheelSize * 0.11,
                        top: wheelSize * 0.11,
                      },
                    ]}
                  />
                  {menu.map((item, index) => {
                    const Icon = item.icon;
                    const angle = -90 + index * angleStep;
                    const radians = (angle * Math.PI) / 180;
                    const radius = wheelSize * 0.36;
                    const buttonSize = 54;
                    const left =
                      wheelSize / 2 + Math.cos(radians) * radius - buttonSize / 2;
                    const top =
                      wheelSize / 2 + Math.sin(radians) * radius - buttonSize / 2;
                    const selected = index === activeMenuIndex;
                    return (
                      <Animated.View
                        key={item.id}
                        style={[
                          styles.wheelItemPosition,
                          {
                            left,
                            top,
                            transform: [{ rotate: inverseWheelRotation }],
                          },
                        ]}
                      >
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={item.title}
                          accessibilityState={{ selected }}
                          onPress={() => selectMenuItem(index)}
                          style={({ pressed }) => [
                            styles.wheelItem,
                            selected && styles.wheelItemSelected,
                            pressed && styles.wheelItemPressed,
                          ]}
                        >
                          <Icon
                            size={21}
                            color={selected ? colors.onAccent : colors.accent}
                            strokeWidth={2}
                          />
                        </Pressable>
                      </Animated.View>
                    );
                  })}
                </Animated.View>

                <View style={styles.wheelCenter} pointerEvents="none">
                  <View style={styles.centerAvatar}>
                    <Text style={styles.centerAvatarText}>
                      {profile
                        ? profile.fullName.split(' ').map((part) => part[0]).join('').slice(0, 2)
                        : 'MD'}
                    </Text>
                  </View>
                  <Text numberOfLines={1} style={styles.centerName}>
                    {(profile && tr(profile.fullName)) ||
                      (profileError ? tr('Профиль недоступен') : tr('Загрузка...'))}
                  </Text>
                  <Text style={styles.centerRole}>
                    {role === 'doctor'
                      ? profile?.position || tr('Врач')
                      : tr("Пациент")}
                  </Text>
                </View>
              </View>
            </View>

            {role === 'doctor' && profile?.rating ? (
              <View style={styles.compactRating}>
                <Text style={styles.compactRatingText}>
                  ★ {profile.rating.toFixed(1)} · {profile.reviewsCount} {tr("отзывов")}
                </Text>
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
      {!selectedSection ? (
        <View pointerEvents="box-none" style={styles.logoutFooter}>
          <Pressable
            accessibilityRole="button"
            onPress={handleLogout}
            style={({ pressed }) => [
              styles.logoutButton,
              pressed && styles.logoutPressed,
            ]}
          >
            <LogOut size={18} color={colors.onAccent} />
            <Text style={styles.logoutText}>{tr("Выйти")}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = themed(() => StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scrollContent: { paddingHorizontal: 16, paddingBottom: 16 },
  profileError: {
    borderRadius: 12,
    backgroundColor: colors.dangerSoft,
    padding: 10,
    marginBottom: 8,
  },
  profileErrorText: { color: colors.danger, fontSize: 12, lineHeight: 18 },
  gearIntro: { alignItems: 'center', marginTop: 2 },
  activeSectionLabel: {
    color: colors.accent,
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
  },
  gearHint: { color: colors.muted, fontSize: 11, marginTop: 3 },
  wheelHost: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 5,
  },
  wheelCanvas: { alignItems: 'center', justifyContent: 'center' },
  rotatingWheel: { position: 'absolute', left: 0, top: 0 },
  gearTooth: {
    position: 'absolute',
    width: 12,
    height: 26,
    borderRadius: 6,
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accentBorder,
  },
  gearTrack: {
    position: 'absolute',
    borderRadius: 999,
    borderWidth: 2,
    borderColor: colors.accentBorder,
    backgroundColor: colors.surface,
  },
  wheelItemPosition: {
    position: 'absolute',
    width: 54,
    height: 54,
  },
  wheelItem: {
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 1.5,
    borderColor: colors.accentBorder,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#602033',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 5,
    elevation: 3,
  },
  wheelItemSelected: {
    backgroundColor: colors.solid,
    borderColor: colors.accent,
    transform: [{ scale: 1.12 }],
  },
  wheelItemPressed: { opacity: 0.8 },
  wheelCenter: {
    position: 'absolute',
    left: '50%',
    top: '50%',
    width: 124,
    height: 124,
    marginLeft: -62,
    marginTop: -62,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 62,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 8,
  },
  centerAvatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentTint,
    borderWidth: 1,
    borderColor: colors.accentSoft,
  },
  centerAvatarText: { color: colors.accent, fontSize: 18, fontWeight: '900' },
  centerName: {
    maxWidth: 106,
    color: colors.text,
    fontSize: 10,
    fontWeight: '800',
    marginTop: 5,
    textAlign: 'center',
  },
  centerRole: { color: colors.muted, fontSize: 9, marginTop: 2, textAlign: 'center' },
  compactRating: { alignItems: 'center', marginTop: 5 },
  compactRatingText: { color: colors.warning, fontSize: 13, fontWeight: '800' },
  logoutFooter: { alignItems: "center", paddingVertical: 12 },
  logoutButton: {
    height: 54,
    width: 112,
    borderRadius: 16,
    backgroundColor: '#BD3350',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },
  logoutPressed: { opacity: 0.72 },
  logoutText: { color: colors.onAccent, fontSize: 15, fontWeight: '800' },
  detailHeader: {
    height: 58,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
  },
  backButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailHeaderTitle: {
    flex: 1,
    textAlign: 'center',
    color: colors.text,
    fontSize: 17,
    fontWeight: '800',
  },
  headerSpacer: { width: 40 },
  detailContent: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  detailRow: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  detailLabel: { color: colors.muted, fontSize: 13 },
  detailValue: { color: colors.text, fontSize: 14, fontWeight: '700', textAlign: 'right' },
  infoCard: {
    minHeight: 74,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  infoIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentTint,
  },
  infoBody: { flex: 1, marginLeft: 12 },
  infoTitle: { color: colors.text, fontSize: 15, fontWeight: '800' },
  infoSubtitle: { color: colors.muted, fontSize: 12, marginTop: 4 },
  clinicCard: {
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
    paddingBottom: 14,
  },
  clinicDetails: { paddingHorizontal: 14, paddingBottom: 10 },
  detailSectionLabel: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 6,
  },
  detailSectionSpacing: { marginTop: 10 },
  bulletText: { color: colors.text, fontSize: 13, lineHeight: 21 },
  smallPrimaryButton: {
    height: 42,
    marginHorizontal: 14,
    borderRadius: 12,
    backgroundColor: colors.solid,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallPrimaryButtonText: { color: colors.onAccent, fontSize: 14, fontWeight: '800' },
  languageOption: {
    minHeight: 44,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  languageOptionActive: { backgroundColor: colors.accentTint, borderColor: colors.accentBorder },
  languageText: { color: colors.muted, fontSize: 13, fontWeight: '700' },
  languageTextActive: { color: colors.accent },
  switchRow: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    borderTopWidth: 1,
    borderTopColor: colors.borderSubtle,
  },
  switchText: { flex: 1, marginRight: 12 },
  switchTitle: { color: colors.text, fontSize: 14, fontWeight: '800' },
  switchSubtitle: { color: colors.muted, fontSize: 12, marginTop: 3 },
  privacyContent: { alignItems: 'center', padding: 20 },
  placeholderTitle: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '800',
    marginTop: 14,
    textAlign: 'center',
  },
  placeholderText: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 20,
    marginTop: 8,
    textAlign: 'center',
  },
}));
