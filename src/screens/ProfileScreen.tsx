import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  ActivityIndicator,
  LayoutChangeEvent,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  Bell,
  Building2,
  ChevronRight,
  CalendarDays,
  FileText,
  LogOut,
  MessageSquareText,
  Settings,
  ShieldCheck,
  Stethoscope,
  UserRound,
} from 'lucide-react-native';
import {
  demoProfileService,
  profileDataMode,
  profileService,
} from '../services/profileService';
import type {
  ProfileDocument,
  ProfileNotification,
  ProfileUser,
  ProfileVisit,
} from '../types/profile';
import { bookingService } from '../services/bookingService';
import {
  getSavedAppointments,
  updateSavedAppointment,
} from '../services/appointmentStore';
import type {
  AppointmentRecordDto,
  JournalLogDto,
  JournalRecordDto,
  WorktimeDto,
} from '../types/booking';
import RescheduleVisitScreen from './profile/RescheduleVisitScreen';
import { getAlmatyDateIso } from '../utils/almatyTime';
import type { Role } from './types';
import { colors } from '../theme';

type ProfileScreenProps = {
  role: Role;
  demoMode?: boolean;
  onLogout: () => void;
  onOpenBooking: () => void;
};

type Section =
  | 'personal'
  | 'clinics'
  | 'visits'
  | 'documents'
  | 'notifications'
  | 'settings'
  | 'privacy'
  | 'services'
  | 'schedule'
  | 'reviews'
  | 'reschedule';

type MenuItem = {
  id: Section;
  title: string;
  subtitle?: string;
  icon: typeof UserRound;
};

function formatSecondsOfDay(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

function formatUnixDate(timestamp: number): string {
  const date = new Date((timestamp + 5 * 3600) * 1000);
  const day = String(date.getUTCDate()).padStart(2, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const year = date.getUTCFullYear();
  return `${day}.${month}.${year}`;
}

function formatIsoDateToUnix(dateValue: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateValue);
  if (!match) return 0;
  return Math.floor(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), -5) / 1000
  );
}

function journalStatusText(status: number): string {
  const statuses: Record<number, string> = {
    1: 'Ожидает',
    2: 'Пришёл',
    3: 'Не пришёл',
    4: 'Подтвердил',
    5: 'Предоплата',
  };
  return statuses[status] ?? `Статус ${status}`;
}

function formatUnixDateTime(timestamp: number): string {
  const date = new Date((timestamp + 5 * 3600) * 1000);
  const day = String(date.getUTCDate()).padStart(2, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const year = date.getUTCFullYear();
  const hours = String(date.getUTCHours()).padStart(2, '0');
  const minutes = String(date.getUTCMinutes()).padStart(2, '0');
  return `${day}.${month}.${year} ${hours}:${minutes}`;
}

function journalOperationText(operationType: 14 | 15 | 16): string {
  if (operationType === 14) return 'Создание';
  if (operationType === 15) return 'Изменение';
  return 'Удаление';
}

export default function ProfileScreen({
  role,
  demoMode = false,
  onLogout,
  onOpenBooking,
}: ProfileScreenProps) {
  const activeProfileService = demoMode ? demoProfileService : profileService;
  const isDemo = demoMode || profileDataMode === 'demo';
  const [profile, setProfile] = useState<ProfileUser | null>(null);
  const [profileError, setProfileError] = useState('');
  const [selectedSection, setSelectedSection] = useState<Section | null>(null);
  const [rescheduleVisit, setRescheduleVisit] = useState<ProfileVisit | null>(null);
  const [visits, setVisits] = useState<ProfileVisit[]>([]);
  const [documents, setDocuments] = useState<ProfileDocument[]>([]);
  const [notifications, setNotifications] = useState<ProfileNotification[]>([]);
  const [language, setLanguage] = useState<'ru' | 'kk' | 'en'>('ru');
  const [darkPreview, setDarkPreview] = useState(false);
  const [pushEnabled, setPushEnabled] = useState(true);
  const [appointmentPush, setAppointmentPush] = useState(true);
  const [documentPush, setDocumentPush] = useState(true);
  const [worktime, setWorktime] = useState<WorktimeDto[]>([]);
  const [journal, setJournal] = useState<JournalRecordDto[]>([]);
  const [journalLog, setJournalLog] = useState<JournalLogDto[]>([]);
  const [doctorScheduleLoading, setDoctorScheduleLoading] = useState(false);
  const [doctorScheduleError, setDoctorScheduleError] = useState('');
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

  useEffect(() => {
    let active = true;
    Promise.all([
      activeProfileService.getProfile(role),
      activeProfileService.getVisits(role),
      activeProfileService.getDocuments(role),
      activeProfileService.getNotifications(role),
      getSavedAppointments(),
    ]).then(([profileData, visitData, documentData, notificationData, savedVisits]) => {
      if (!active) return;
      setProfile(profileData);
      setProfileError('');
      const savedIds = new Set(savedVisits.map((visit) => visit.id));
      setVisits([...savedVisits, ...visitData.filter((visit) => !savedIds.has(visit.id))]);
      setDocuments(documentData);
      setNotifications(notificationData);
    }).catch((error: unknown) => {
      if (!active) return;
      setProfileError(
        error instanceof Error ? error.message : 'Не удалось загрузить профиль.'
      );
    });
    return () => {
      active = false;
    };
  }, [activeProfileService, role]);

  useEffect(() => {
    if (role !== 'doctor' || selectedSection !== 'schedule' || !profile) return;

    let active = true;
    const branchId = profile.clinics[0]?.id;
    const profileApiId =
      profile.id.match(/\d+/)?.[0] ??
      visits.find((visit) => visit.staffId)?.staffId ??
      '';
    const masterId = visits.find((visit) => visit.staffId)?.staffId ?? profileApiId;
    const date = getAlmatyDateIso(0);
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    if (!branchId || !masterId || !match) {
      void Promise.resolve().then(() => {
        if (active) setDoctorScheduleError('Не удалось определить филиал или врача.');
      });
      return;
    }
    const [, year, month, day] = match;
    const dayTimestamp = Math.floor(
      Date.UTC(Number(year), Number(month) - 1, Number(day), -5) / 1000
    );

    void Promise.resolve().then(() => {
      if (active) {
        setDoctorScheduleLoading(true);
        setDoctorScheduleError('');
      }
    });
    void Promise.all([
      bookingService.getWorktime({
        branchId,
        userId: masterId,
        day: dayTimestamp,
      }),
      bookingService.getJournal({
        branchId,
        masterId,
        day: date,
      }),
      bookingService.getJournalLog({
        branchId,
        authorId: masterId,
        operationDateFrom: dayTimestamp,
      }),
    ]).then(([schedule, appointments, audit]) => {
      if (!active) return;
      setWorktime(schedule);
      setJournal(appointments);
      setJournalLog(audit);
    }).catch((error: unknown) => {
      if (!active) return;
      setDoctorScheduleError(
        error instanceof Error ? error.message : 'Не удалось загрузить расписание.'
      );
    }).finally(() => {
      if (active) setDoctorScheduleLoading(false);
    });

    return () => {
      active = false;
    };
  }, [profile, role, selectedSection, visits]);

  const patientMenu: MenuItem[] = [
    { id: 'personal', title: 'Личные данные', icon: UserRound },
    { id: 'clinics', title: 'Мои клиники и филиалы', icon: Building2 },
    { id: 'visits', title: 'История посещений', icon: CalendarDays },
    { id: 'documents', title: 'Медицинские документы', icon: FileText },
    { id: 'notifications', title: 'Уведомления', icon: Bell },
    { id: 'settings', title: 'Настройки аккаунта', icon: Settings },
    { id: 'privacy', title: 'Конфиденциальность', icon: ShieldCheck },
  ];

  const doctorMenu: MenuItem[] = [
    { id: 'personal', title: 'Личная информация', icon: UserRound },
    { id: 'clinics', title: 'Мои филиалы', icon: Building2 },
    { id: 'services', title: 'Мои услуги', icon: Stethoscope },
    { id: 'schedule', title: 'Моё расписание', icon: CalendarDays },
    { id: 'reviews', title: 'Отзывы', icon: MessageSquareText },
    { id: 'notifications', title: 'Уведомления', icon: Bell },
    { id: 'settings', title: 'Настройки', icon: Settings },
  ];

  const menu = role === 'doctor' ? doctorMenu : patientMenu;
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

  const openMenuSection = (section: Section) => {
    const index = menu.findIndex((item) => item.id === section);
    if (index >= 0) selectMenuItem(index);
  };

  const handleLogout = () => {
    Alert.alert(
      isDemo ? 'Выйти из демо-режима?' : 'Выйти из аккаунта?',
      isDemo
        ? 'Вы вернётесь на стартовый экран.'
        : 'Серверная сессия MyDoc пока не подключена. Вы вернётесь на экран входа.',
      [
        { text: 'Отмена', style: 'cancel' },
        { text: 'Выйти', style: 'destructive', onPress: onLogout },
      ]
    );
  };

  const sectionTitle: Record<Section, string> = {
    personal: role === 'doctor' ? 'Личная информация' : 'Личные данные',
    clinics: role === 'doctor' ? 'Мои филиалы' : 'Мои клиники и филиалы',
    visits: 'История посещений',
    documents: 'Медицинские документы',
    notifications: 'Уведомления',
    settings: 'Настройки',
    privacy: 'Конфиденциальность',
    services: 'Мои услуги',
    schedule: 'Моё расписание',
    reviews: 'Отзывы',
    reschedule: 'Перенос записи',
  };

  const handleCancelVisit = (visit: ProfileVisit) => {
    Alert.alert('Отменить приём?', `Запись ${visit.id} будет отменена.`, [
      { text: 'Оставить', style: 'cancel' },
      {
        text: 'Отменить',
        style: 'destructive',
        onPress: async () => {
          try {
            const result = await bookingService.cancelAppointment(visit.id);
            if (result.status !== 'CANCELLED') {
              throw new Error('Сервер не подтвердил отмену записи.');
            }
            await updateSavedAppointment(visit.id, { status: 'cancelled' });
            setVisits((current) =>
              current.map((item) =>
                item.id === visit.id ? { ...item, status: 'cancelled' } : item
              )
            );
          } catch (error) {
            Alert.alert(
              'Не удалось отменить запись',
              error instanceof Error ? error.message : 'Повторите попытку позже.'
            );
          }
        },
      },
    ]);
  };

  const handleCancelJournalRecord = (record: JournalRecordDto) => {
    Alert.alert(
      'Отменить приём?',
      `Запись № ${record.id} будет отменена в MyDoc.`,
      [
        { text: 'Оставить', style: 'cancel' },
        {
          text: 'Отменить',
          style: 'destructive',
          onPress: async () => {
            try {
              const result = await bookingService.cancelAppointment(
                record.id,
                record.branchId,
                '3',
                'Изменено координатором в приложении'
              );
              if (result.status !== 'CANCELLED') {
                throw new Error('Сервер не подтвердил отмену записи.');
              }
              setJournal((current) =>
                current.map((item) =>
                  item.id === record.id ? { ...item, recordStatus: 0 } : item
                )
              );
              Alert.alert('Запись отменена', `Запись № ${record.id} освобождает слот.`);
            } catch (error) {
              Alert.alert(
                'Не удалось отменить запись',
                error instanceof Error ? error.message : 'Повторите попытку позже.'
              );
            }
          },
        },
      ]
    );
  };

  const handleRescheduleJournalRecord = (record: JournalRecordDto) => {
    const serviceId = record.details.find((detail) => detail.detailStatus === 1)?.serviceId;
    if (!serviceId) {
      Alert.alert('Перенос недоступен', 'У записи отсутствует активная услуга.');
      return;
    }
    const activeDetail =
      record.details.find((detail) => detail.detailStatus === 1) ??
      record.details[0];
    setRescheduleVisit({
      id: record.id,
      status: 'upcoming',
      branchId: record.branchId,
      serviceId,
      staffId: record.masterId,
      durationSeconds: activeDetail?.durationSeconds ?? 1800,
      date: formatUnixDate(record.day),
      time: formatSecondsOfDay(record.timeFrom),
      doctor: profile?.fullName ?? 'Специалист',
      service: activeDetail ? `Услуга ID ${activeDetail.serviceId}` : 'Приём',
      clinic: profile?.clinics.find((clinic) => clinic.id === record.branchId)?.name ?? '',
      address: profile?.clinics.find((clinic) => clinic.id === record.branchId)?.address ?? '',
    });
    setSelectedSection('reschedule');
  };

  const renderDetail = () => {
    if (!selectedSection) return null;
    if (selectedSection === 'reschedule') {
      if (!rescheduleVisit) return null;
      return (
        <RescheduleVisitScreen
          key={rescheduleVisit.id}
          visit={rescheduleVisit}
          onBack={() => {
            setSelectedSection(role === 'doctor' ? 'schedule' : 'visits');
            setRescheduleVisit(null);
          }}
          onSaved={(appointment: AppointmentRecordDto) => {
            const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(appointment.date);
            const displayDate = dateMatch
              ? `${dateMatch[3]}.${dateMatch[2]}.${dateMatch[1]}`
              : appointment.date;
            void updateSavedAppointment(appointment.id, {
              date: displayDate,
              time: appointment.time,
              status: 'upcoming',
            });
            setJournal((current) =>
              current.map((item) =>
                item.id === appointment.id
                  ? {
                    ...item,
                    day: dateMatch ? formatIsoDateToUnix(appointment.date) : item.day,
                    timeFrom:
                      Number(appointment.time.slice(0, 2)) * 3600 +
                      Number(appointment.time.slice(3, 5)) * 60,
                  }
                  : item
              )
            );
            setVisits((current) =>
              current.map((item) =>
                item.id === appointment.id
                  ? {
                    ...item,
                    date: displayDate,
                    time: appointment.time,
                    status: 'upcoming',
                  }
                  : item
              )
            );
            setSelectedSection(role === 'doctor' ? 'schedule' : 'visits');
            setRescheduleVisit(null);
          }}
        />
      );
    }
    if (!profile) {
      return (
        <View style={styles.placeholderCard}>
          <Text style={styles.placeholderTitle}>Профиль недоступен</Text>
          <Text style={styles.placeholderText}>
            {profileError || 'Дождитесь загрузки данных пользователя.'}
          </Text>
        </View>
      );
    }

    if (selectedSection === 'personal') {
      const rows = [
        ['ФИО', profile.fullName],
        ['Номер телефона', profile.phone],
        ...(profile.birthDate ? [['Дата рождения', profile.birthDate]] : []),
        ...(profile.sex ? [['Пол', profile.sex]] : []),
        ...(profile.iinMasked ? [['ИИН', profile.iinMasked]] : []),
        ...(profile.position ? [['Должность', profile.position]] : []),
        ...(profile.specialization ? [['Специализация', profile.specialization]] : []),
      ];
      return rows.map(([label, value]) => (
        <View key={label} style={styles.detailRow}>
          <Text style={styles.detailLabel}>{label}</Text>
          <Text style={styles.detailValue}>{value}</Text>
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
              <View style={styles.clinicDetails}>
                <Text style={styles.detailSectionLabel}>Услуги</Text>
                {clinic.services.map((service) => (
                  <Text key={service} style={styles.bulletText}>• {service}</Text>
                ))}
                <Text style={[styles.detailSectionLabel, styles.detailSectionSpacing]}>
                  Врачи
                </Text>
                {clinic.doctors.map((doctor) => (
                  <Text key={doctor} style={styles.bulletText}>• {doctor}</Text>
                ))}
              </View>
              {role === 'patient' ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    if (isDemo) {
                      Alert.alert(
                        'Демо-режим',
                        'Создание записи недоступно с демонстрационными данными.'
                      );
                    } else {
                      onOpenBooking();
                    }
                  }}
                  style={styles.smallPrimaryButton}
                >
                  <Text style={styles.smallPrimaryButtonText}>Записаться в филиал</Text>
                </Pressable>
              ) : null}
            </View>
          ))}
        </View>
      );
    }

    if (selectedSection === 'services') {
      return profile.services.map((service) => (
        <View key={service} style={styles.detailRow}>
          <View style={styles.inlineIcon}>
            <Stethoscope size={18} color={colors.accent} />
          </View>
          <Text style={styles.detailValue}>{service}</Text>
        </View>
      ));
    }

    if (selectedSection === 'reviews') {
      return (
        <View style={styles.infoCard}>
          <View style={styles.infoIcon}>
            <MessageSquareText size={20} color={colors.accent} />
          </View>
          <View style={styles.infoBody}>
            <Text style={styles.infoTitle}>
              {profile.rating?.toFixed(1)} · {profile.reviewsCount} отзывов
            </Text>
            <Text style={styles.infoSubtitle}>
              Данные будут загружаться из MyDoc
            </Text>
          </View>
        </View>
      );
    }

    if (selectedSection === 'visits') {
      const statusText = {
        upcoming: 'Предстоящий',
        completed: 'Завершён',
        cancelled: 'Отменён',
      };
      return (
        <View>
          {visits.map((visit) => (
            <View key={visit.id} style={styles.visitCard}>
              <View style={styles.visitTopRow}>
                <View style={[
                  styles.visitStatus,
                  visit.status === 'completed' && styles.visitStatusCompleted,
                  visit.status === 'cancelled' && styles.visitStatusCancelled,
                ]}>
                  <Text style={styles.visitStatusText}>{statusText[visit.status]}</Text>
                </View>
                <Text style={styles.visitId}>№ {visit.id}</Text>
              </View>
              <Text style={styles.visitTitle}>{visit.service}</Text>
              <Text style={styles.visitMeta}>{visit.date} · {visit.time}</Text>
              <Text style={styles.visitMeta}>{visit.doctor}</Text>
              <Text style={styles.visitMeta}>{visit.clinic}</Text>
              {visit.status === 'upcoming' && !isDemo ? (
                <View style={styles.visitActions}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setRescheduleVisit(visit);
                      setSelectedSection('reschedule');
                    }}
                    style={styles.secondaryActionButton}
                  >
                    <Text style={styles.secondaryActionText}>Перенести</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => handleCancelVisit(visit)}
                    style={styles.dangerActionButton}
                  >
                    <Text style={styles.dangerActionText}>Отменить</Text>
                  </Pressable>
                </View>
              ) : visit.status === 'upcoming' ? (
                <Text style={styles.sectionNotice}>
                  Управление записью недоступно в демо-режиме.
                </Text>
              ) : null}
            </View>
          ))}
        </View>
      );
    }

    if (selectedSection === 'documents') {
      const documentLabels = {
        protocol: 'Протокол',
        analysis: 'Анализ',
        certificate: 'Справка',
        conclusion: 'Заключение',
        recommendation: 'Назначение',
      };
      return (
        <View>
          {documents.map((document) => (
            <Pressable
              key={document.id}
              accessibilityRole="button"
              onPress={() => Alert.alert(document.title, 'Просмотр файлов будет подключён после получения endpoint хранилища MyDoc.', [{ text: 'ОК' }])}
              style={styles.documentCard}
            >
              <View style={styles.documentIcon}>
                <FileText size={20} color={colors.accent} />
              </View>
              <View style={styles.documentText}>
                <Text style={styles.documentCategory}>
                  {documentLabels[document.category]}
                </Text>
                <Text style={styles.documentTitle}>{document.title}</Text>
                <Text style={styles.documentMeta}>{document.date} · {document.clinic}</Text>
              </View>
              <ChevronRight size={18} color={colors.muted} />
            </Pressable>
          ))}
        </View>
      );
    }

    if (selectedSection === 'notifications') {
      const unreadCount = notifications.filter((item) => !item.read).length;
      return (
        <View>
          <Text style={styles.sectionNotice}>
            Локальные демо-уведомления. Источник MyDoc пока не подключён.
          </Text>
          {unreadCount > 0 ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setNotifications((current) => current.map((item) => ({ ...item, read: true })))}
              style={styles.markAllButton}
            >
              <Text style={styles.markAllText}>Отметить все как прочитанные</Text>
            </Pressable>
          ) : null}
          {notifications.map((notification) => (
            <Pressable
              key={notification.id}
              accessibilityRole="button"
              onPress={() => setNotifications((current) => current.map((item) => item.id === notification.id ? { ...item, read: true } : item))}
              style={[styles.notificationCard, !notification.read && styles.notificationUnread]}
            >
              <View style={[styles.notificationDot, notification.read && styles.notificationDotRead]} />
              <View style={styles.notificationText}>
                <Text style={styles.notificationTitle}>{notification.title}</Text>
                <Text style={styles.notificationBody}>{notification.text}</Text>
                <Text style={styles.notificationDate}>{notification.date}</Text>
              </View>
            </Pressable>
          ))}
        </View>
      );
    }

    if (selectedSection === 'settings') {
      const languages = [
        { id: 'ru' as const, label: 'Русский' },
        { id: 'kk' as const, label: 'Қазақша' },
        { id: 'en' as const, label: 'English' },
      ];
      return (
        <View>
          <Text style={styles.detailSectionLabel}>Язык приложения</Text>
          <View style={styles.languageRow}>
            {languages.map((item) => (
              <Pressable
                key={item.id}
                accessibilityRole="button"
                onPress={() => setLanguage(item.id)}
                style={[styles.languageOption, language === item.id && styles.languageOptionActive]}
              >
                <Text style={[styles.languageText, language === item.id && styles.languageTextActive]}>
                  {item.label}
                </Text>
              </Pressable>
            ))}
          </View>

          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text style={styles.switchTitle}>Тёмный режим</Text>
              <Text style={styles.switchSubtitle}>Предпросмотр оформления</Text>
            </View>
            <Switch value={darkPreview} onValueChange={setDarkPreview} />
          </View>

          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text style={styles.switchTitle}>Push-уведомления</Text>
              <Text style={styles.switchSubtitle}>Основные события приложения</Text>
            </View>
            <Switch value={pushEnabled} onValueChange={setPushEnabled} />
          </View>

          {pushEnabled ? (
            <>
              <View style={styles.switchRow}>
                <View style={styles.switchText}>
                  <Text style={styles.switchTitle}>Записи и изменения</Text>
                </View>
                <Switch value={appointmentPush} onValueChange={setAppointmentPush} />
              </View>
              <View style={styles.switchRow}>
                <View style={styles.switchText}>
                  <Text style={styles.switchTitle}>Готовность документов</Text>
                </View>
                <Switch value={documentPush} onValueChange={setDocumentPush} />
              </View>
            </>
          ) : null}

          <View style={styles.appInfo}>
            <Text style={styles.appInfoTitle}>О приложении</Text>
            <Text style={styles.appInfoText}>MyDoc · Версия 1.0.0</Text>
          </View>
          <Text style={styles.sectionNotice}>
            Настройки сейчас работают только как предпросмотр. Приложение не меняет язык или тему и не сохраняет эти параметры; синхронизация ожидает API MyDoc.
          </Text>
        </View>
      );
    }

    if (selectedSection === 'privacy') {
      return (
        <View style={styles.privacyContent}>
          <View style={styles.privacyIcon}>
            <ShieldCheck size={24} color={colors.accent} />
          </View>
          <Text style={styles.placeholderTitle}>Защита медицинских данных</Text>
          <Text style={styles.placeholderText}>
            Утверждённая политика MyDoc и управление согласиями будут подключены
            после получения соответствующих текстов и API. Не вводите реальные
            медицинские данные в демо-режиме.
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => Alert.alert('Политика конфиденциальности', 'Текст политики должен быть предоставлен и утверждён MyDoc до публикации.', [{ text: 'ОК' }])}
            style={styles.policyButton}
          >
            <Text style={styles.policyButtonText}>Политика конфиденциальности</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={() => Alert.alert('Пользовательское соглашение', 'Текст соглашения должен быть предоставлен и утверждён MyDoc до публикации.', [{ text: 'ОК' }])}
            style={styles.policyButton}
          >
            <Text style={styles.policyButtonText}>Пользовательское соглашение</Text>
          </Pressable>
        </View>
      );
    }

    if (selectedSection === 'schedule') {
      return (
        <View>
          {doctorScheduleLoading ? (
            <View style={styles.detailRow}>
              <Text style={styles.detailLabel}>Загрузка расписания из MyDoc...</Text>
              <ActivityIndicator color={colors.accent} />
            </View>
          ) : doctorScheduleError ? (
            <View style={styles.detailRow}>
              <Text style={styles.detailValue}>{doctorScheduleError}</Text>
            </View>
          ) : (
            <>
              <Text style={styles.detailSectionLabel}>График работы</Text>
              {worktime.length === 0 ? (
                <Text style={styles.placeholderText}>На сегодня смен не найдено.</Text>
              ) : worktime.map((shift) => (
                <View key={shift.id} style={styles.detailRow}>
                  <Text style={styles.detailLabel}>
                    Филиал {shift.branchId}{shift.isStaff ? ' · штатный' : ''}
                  </Text>
                  <Text style={styles.detailValue}>
                    {formatSecondsOfDay(shift.timeFrom)} — {formatSecondsOfDay(shift.timeTo)}
                  </Text>
                </View>
              ))}

              <Text style={[styles.detailSectionLabel, styles.detailSectionSpacing]}>
                Записи на сегодня
              </Text>
              {journal.length === 0 ? (
                <Text style={styles.placeholderText}>Активных записей не найдено.</Text>
              ) : journal.map((record) => (
                <View key={record.id} style={styles.visitCard}>
                  <View style={styles.visitTopRow}>
                    <View style={styles.visitStatus}>
                      <Text style={styles.visitStatusText}>
                        {journalStatusText(record.status)}
                      </Text>
                    </View>
                    <Text style={styles.visitId}>№ {record.id}</Text>
                  </View>
                  <Text style={styles.visitTitle}>
                    {record.comment || 'Приём пациента'}
                  </Text>
                  <Text style={styles.visitMeta}>
                    Пациент ID {record.patientId}
                  </Text>
                  <Text style={styles.visitMeta}>
                    {formatSecondsOfDay(record.timeFrom)} — {formatSecondsOfDay(record.timeTo)}
                  </Text>
                  {record.details.map((detail) => (
                    <Text key={detail.detailId} style={styles.visitMeta}>
                      Услуга ID {detail.serviceId} · {detail.cost.toLocaleString('ru-KZ')} ₸
                    </Text>
                  ))}
                  {record.lastUpdateTime ? (
                    <Text style={styles.visitMeta}>Обновлено: {record.lastUpdateTime}</Text>
                  ) : null}
                  {record.recordStatus === 1 ? (
                    <View style={styles.visitActions}>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => handleRescheduleJournalRecord(record)}
                        style={styles.secondaryActionButton}
                      >
                        <Text style={styles.secondaryActionText}>Перенести</Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => handleCancelJournalRecord(record)}
                        style={styles.dangerActionButton}
                      >
                        <Text style={styles.dangerActionText}>Отменить</Text>
                      </Pressable>
                    </View>
                  ) : (
                    <Text style={styles.sectionNotice}>Запись отменена</Text>
                  )}
                </View>
              ))}

              <Text style={[styles.detailSectionLabel, styles.detailSectionSpacing]}>
                История изменений записей
              </Text>
              {journalLog.length === 0 ? (
                <Text style={styles.placeholderText}>Изменений записей пока нет.</Text>
              ) : journalLog.map((entry) => (
                <View key={entry.id} style={styles.visitCard}>
                  <View style={styles.visitTopRow}>
                    <View style={[
                      styles.visitStatus,
                      entry.operationType === 16 && styles.visitStatusCancelled,
                    ]}>
                      <Text style={styles.visitStatusText}>
                        {journalOperationText(entry.operationType)}
                      </Text>
                    </View>
                    <Text style={styles.visitId}>Запись № {entry.journalId}</Text>
                  </View>
                  <Text style={styles.visitMeta}>
                    {formatUnixDateTime(entry.operationDate)} · Автор ID {entry.authorId}
                  </Text>
                  {entry.data.map((change, index) => (
                    <View key={`${entry.id}-${index}`}>
                      <Text style={styles.visitTitle}>
                        Пациент ID {change.patientId}
                      </Text>
                      <Text style={styles.visitMeta}>
                        {formatSecondsOfDay(change.timeFrom)} — {formatSecondsOfDay(change.timeTo)}
                      </Text>
                      {change.comment ? (
                        <Text style={styles.visitMeta}>{change.comment}</Text>
                      ) : null}
                      <Text style={styles.visitMeta}>
                        Врач ID {change.masterId} · статус {change.status}
                        {change.sendNotice === 1 ? ' · SMS включено' : ' · SMS выключено'}
                      </Text>
                      {change.legalRepresentative ? (
                        <Text style={styles.visitMeta}>
                          Представитель: {change.legalRepresentative}
                        </Text>
                      ) : null}
                    </View>
                  ))}
                </View>
              ))}
            </>
          )}
        </View>
      );
    }

    return null;
  };

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.container}>
      {selectedSection ? (
        <View style={styles.detailHeader}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Назад"
            onPress={() => {
              if (selectedSection === 'reschedule') {
                setSelectedSection('visits');
                setRescheduleVisit(null);
              } else {
                setSelectedSection(null);
              }
            }}
            style={styles.backButton}
          >
            <ArrowLeft size={20} color={colors.text} />
          </Pressable>
          <Text style={styles.detailHeaderTitle}>
            {sectionTitle[selectedSection]}
          </Text>
          <View style={styles.headerSpacer} />
        </View>
      ) : (
        <View style={styles.profileTopBar}>
          <View>
            <Text style={styles.headerEyebrow}>Профиль</Text>
            <Text style={styles.profileTopSubtitle}>Личный кабинет MyDoc</Text>
          </View>
          <View style={styles.topActions}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Уведомления"
              onPress={() => openMenuSection('notifications')}
              style={styles.topActionButton}
            >
              <Bell size={20} color={colors.text} />
              {notifications.some((item) => !item.read) ? (
                <View style={styles.unreadBadge} />
              ) : null}
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Настройки"
              onPress={() => openMenuSection('settings')}
              style={styles.topActionButton}
            >
              <Settings size={20} color={colors.text} />
            </Pressable>
          </View>
        </View>
      )}

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {selectedSection ? (
          <View style={styles.detailContent}>{renderDetail()}</View>
        ) : (
          <>
            {isDemo ? (
              <View style={styles.demoNotice}>
                <Text style={styles.demoNoticeText}>
                  Демо-данные · не являются данными MyDoc
                </Text>
              </View>
            ) : null}
            {profileError ? (
              <View accessibilityRole="alert" style={styles.profileError}>
                <Text style={styles.profileErrorText}>{profileError}</Text>
              </View>
            ) : null}
            <View style={styles.gearIntro}>
              <Text style={styles.activeSectionLabel}>
                {menu[activeMenuIndex]?.title}
              </Text>
              <Text style={styles.gearHint}>Поверните колесо или выберите раздел</Text>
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
                            color={selected ? colors.surface : colors.accent}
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
                    {profile?.fullName ||
                      (profileError ? 'Профиль недоступен' : 'Загрузка...')}
                  </Text>
                  <Text style={styles.centerRole}>
                    {role === 'doctor' ? 'Врач' : 'Пациент'} · ID {profile?.id || '—'}
                  </Text>
                </View>
              </View>
            </View>

            <View style={styles.accountStatus}>
              <ShieldCheck size={15} color={colors.accent} />
              <Text style={styles.accountStatusText}>
                {profile
                  ? profile.accountConfirmed
                    ? 'Аккаунт подтверждён'
                    : 'Статус аккаунта не подтверждён'
                  : profileError
                    ? 'Статус аккаунта недоступен'
                    : 'Загрузка статуса…'}
              </Text>
            </View>

            {role === 'doctor' && profile?.rating ? (
              <View style={styles.compactRating}>
                <Text style={styles.compactRatingText}>
                  ★ {profile.rating.toFixed(1)} · {profile.reviewsCount} отзывов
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
            <LogOut size={18} color={colors.surface} />
            <Text style={styles.logoutText}>Выйти</Text>
          </Pressable>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8F8FA' },
  headerTitleBlock: { height: 58, justifyContent: 'center', paddingHorizontal: 20 },
  headerEyebrow: { color: colors.text, fontSize: 24, fontWeight: '800' },
  profileTopBar: {
    minHeight: 64,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
  },
  profileTopSubtitle: { color: colors.muted, fontSize: 12, marginTop: 2 },
  topActions: { flexDirection: 'row', gap: 8 },
  topActionButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.danger,
    borderWidth: 1,
    borderColor: colors.surface,
  },
  scrollContent: { paddingHorizontal: 16, paddingBottom: 86 },
  demoNotice: {
    alignSelf: 'center',
    borderRadius: 12,
    backgroundColor: colors.warningSoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginBottom: 6,
  },
  demoNoticeText: { color: colors.warning, fontSize: 11, fontWeight: '700' },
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
    backgroundColor: '#FCF8F9',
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
    backgroundColor: colors.accent,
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
  accountStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 2,
  },
  accountStatusText: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  compactRating: { alignItems: 'center', marginTop: 5 },
  compactRatingText: { color: colors.warning, fontSize: 13, fontWeight: '800' },
  logoutFooter: {
    position: 'absolute',
    right: 20,
    bottom: 12,
    zIndex: 2,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 18,
    borderWidth: 1,
    borderColor: colors.border,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentTint,
    borderWidth: 2,
    borderColor: colors.accentSoft,
  },
  avatarText: { color: colors.accent, fontSize: 23, fontWeight: '800' },
  profileText: { flex: 1, marginLeft: 14 },
  profileName: { color: colors.text, fontSize: 18, fontWeight: '800' },
  profileMeta: { color: colors.muted, fontSize: 13, marginTop: 4 },
  confirmedBadge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 9,
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 5,
    backgroundColor: colors.accentTint,
  },
  confirmedText: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  ratingCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    marginTop: 12,
    paddingVertical: 14,
  },
  ratingValue: { color: colors.text, fontSize: 20, fontWeight: '800', textAlign: 'center' },
  ratingLabel: { color: colors.muted, fontSize: 12, marginTop: 2, textAlign: 'center' },
  ratingDivider: { width: 1, height: 38, backgroundColor: colors.border, marginHorizontal: 34 },
  menuCard: {
    marginTop: 12,
    backgroundColor: colors.surface,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  menuItem: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  menuItemBorder: { borderBottomWidth: 1, borderBottomColor: colors.borderSubtle },
  menuItemPressed: { backgroundColor: colors.accentTint },
  menuIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentTint,
  },
  menuText: { flex: 1, marginHorizontal: 12 },
  menuTitle: { color: colors.text, fontSize: 15, fontWeight: '700' },
  menuSubtitle: { color: colors.muted, fontSize: 12, marginTop: 2 },
  logoutButton: {
    height: 54,
    width: 112,
    borderRadius: 16,
    backgroundColor: colors.danger,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },
  logoutPressed: { opacity: 0.72 },
  logoutText: { color: colors.surface, fontSize: 15, fontWeight: '800' },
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
  sectionNotice: {
    color: colors.muted,
    fontSize: 11,
    lineHeight: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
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
  inlineIcon: { marginRight: 10 },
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
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallPrimaryButtonText: { color: colors.surface, fontSize: 14, fontWeight: '800' },
  visitCard: {
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  visitTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  visitStatus: {
    borderRadius: 10,
    backgroundColor: colors.accentTint,
    paddingHorizontal: 8,
    paddingVertical: 5,
  },
  visitStatusCompleted: { backgroundColor: '#EDF7F2' },
  visitStatusCancelled: { backgroundColor: colors.dangerSoft },
  visitStatusText: { color: colors.accent, fontSize: 11, fontWeight: '800' },
  visitId: { color: colors.muted, fontSize: 12 },
  visitTitle: { color: colors.text, fontSize: 16, fontWeight: '800', marginTop: 12 },
  visitMeta: { color: colors.muted, fontSize: 13, marginTop: 5 },
  visitActions: { flexDirection: 'row', gap: 8, marginTop: 14 },
  secondaryActionButton: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryActionText: { color: colors.accent, fontSize: 13, fontWeight: '800' },
  dangerActionButton: {
    flex: 1,
    height: 40,
    borderRadius: 10,
    backgroundColor: colors.dangerSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerActionText: { color: colors.danger, fontSize: 13, fontWeight: '800' },
  documentCard: {
    minHeight: 82,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  documentIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentTint,
  },
  documentText: { flex: 1, marginHorizontal: 12 },
  documentCategory: { color: colors.accent, fontSize: 11, fontWeight: '800' },
  documentTitle: { color: colors.text, fontSize: 14, fontWeight: '800', marginTop: 3 },
  documentMeta: { color: colors.muted, fontSize: 11, marginTop: 4 },
  markAllButton: {
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  markAllText: { color: colors.accent, fontSize: 13, fontWeight: '800' },
  notificationCard: {
    minHeight: 96,
    flexDirection: 'row',
    padding: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSubtle,
  },
  notificationUnread: { backgroundColor: colors.accentTint },
  notificationDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.accent,
    marginTop: 7,
  },
  notificationDotRead: { backgroundColor: colors.border },
  notificationText: { flex: 1, marginLeft: 12 },
  notificationTitle: { color: colors.text, fontSize: 14, fontWeight: '800' },
  notificationBody: { color: colors.muted, fontSize: 13, lineHeight: 19, marginTop: 4 },
  notificationDate: { color: colors.muted, fontSize: 11, marginTop: 6 },
  languageRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 14,
    paddingBottom: 8,
  },
  languageOption: {
    height: 38,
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
  appInfo: { padding: 14, borderTopWidth: 1, borderTopColor: colors.borderSubtle },
  appInfoTitle: { color: colors.text, fontSize: 14, fontWeight: '800' },
  appInfoText: { color: colors.muted, fontSize: 12, marginTop: 5 },
  privacyContent: { alignItems: 'center', padding: 20 },
  privacyIcon: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentTint,
  },
  policyButton: {
    width: '100%',
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
  },
  policyButtonText: { color: colors.accent, fontSize: 13, fontWeight: '800' },
  placeholderCard: { alignItems: 'center', padding: 24 },
  placeholderIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentTint,
  },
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
});
