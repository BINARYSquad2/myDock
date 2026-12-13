import { colors } from '../theme';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  ArrowLeft,
  Building2,
  CalendarDays,
  Check,
  ChevronRight,
  Clock3,
  CreditCard,
  MapPin,
  ShieldCheck,
  Stethoscope,
  UserRound,
} from 'lucide-react-native';
import { bookingService } from '../services/bookingService';
import { getAlmatyDateIso, isPastAlmatySlot } from '../utils/almatyTime';
import {
  AppointmentRecordDto,
  BookingApiError,
  BranchDto,
  CountryDto,
  PatientSourceDto,
  ServiceDto,
  SlotDto,
  StaffDto,
} from '../types/booking';
import { BookingStep, getPreviousBookingStep } from '../navigation/bookingFlow';
import { bookingStyles as styles } from './BookingScreen.styles';
import {
  appointmentToProfileVisit,
  saveAppointment,
} from '../services/appointmentStore';

function validDateOfBirth(value: string): boolean {
  const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(value);
  if (!match) return false;
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day &&
    year >= 1800 &&
    date.getTime() <= Date.now();
}

function validKazakhIin(value: string, birthDate: string): boolean {
  const iin = value.replace(/\D/g, '');
  if (!/^\d{12}$/.test(iin)) return false;
  const birth = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(birthDate);
  if (!birth) return false;
  const year = Number(birth[3]);
  const centuryCode = Number(iin[6]);
  const century = Math.floor(year / 100) * 100;
  const expectedCentury = new Map([
    [1, 1800], [2, 1800], [3, 1900], [4, 1900],
    [5, 2000], [6, 2000], [7, 2100], [8, 2100],
  ]).get(centuryCode);
  if (
    Number(iin.slice(0, 2)) !== year % 100 ||
    Number(iin.slice(2, 4)) !== Number(birth[2]) ||
    Number(iin.slice(4, 6)) !== Number(birth[1]) ||
    expectedCentury !== century
  ) {
    return false;
  }

  const digits = [...iin].slice(0, 11).map(Number);
  const firstWeights = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  const firstCheck = digits.reduce((sum, digit, index) => sum + digit * firstWeights[index], 0) % 11;
  if (firstCheck < 10) return firstCheck === Number(iin[11]);

  const secondWeights = [3, 4, 5, 6, 7, 8, 9, 10, 11, 1, 2];
  const secondCheck = digits.reduce((sum, digit, index) => sum + digit * secondWeights[index], 0) % 11;
  return secondCheck < 10 && secondCheck === Number(iin[11]);
}

const BOOKING_STEPS: BookingStep[] = ['branch', 'service', 'staff', 'slot', 'patient', 'confirm'];

const STEP_TITLES: Record<BookingStep, string> = {
  branch: 'Филиал',
  service: 'Услуга',
  staff: 'Специалист',
  slot: 'Дата и время',
  patient: 'Данные',
  confirm: 'Проверка',
  result: 'Готово',
};

type BookingScreenProps = {
  onBack: () => void;
};

export default function BookingScreen({ onBack }: BookingScreenProps) {
  const [step, setStep] = useState<BookingStep>('branch');
  const [loading, setLoading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [branches, setBranches] = useState<BranchDto[]>([]);
  const [services, setServices] = useState<ServiceDto[]>([]);
  const [staffList, setStaffList] = useState<StaffDto[]>([]);
  const [slots, setSlots] = useState<SlotDto[]>([]);

  const [selectedBranch, setSelectedBranch] = useState<BranchDto | null>(null);
  const [selectedService, setSelectedService] = useState<ServiceDto | null>(null);
  const [selectedStaff, setSelectedStaff] = useState<StaffDto | null>(null);
  const [selectedDate, setSelectedDate] = useState<string>(getAlmatyDateIso(0));
  const [selectedSlot, setSelectedSlot] = useState<SlotDto | null>(null);

  const [iin, setIin] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [sex, setSex] = useState<'0' | '1'>('1');
  const [countries, setCountries] = useState<CountryDto[]>([]);
  const [patientSources, setPatientSources] = useState<PatientSourceDto[]>([]);
  const [countryId, setCountryId] = useState('');
  const [sourceId, setSourceId] = useState('');
  const [patientOptionsLoaded, setPatientOptionsLoaded] = useState(false);
  const requestSequence = useRef(0);
  const [appointment, setAppointment] = useState<AppointmentRecordDto | null>(null);

  const dateOptions = useMemo(
    () => [
      { label: 'Сегодня', value: getAlmatyDateIso(0) },
      { label: 'Завтра', value: getAlmatyDateIso(1) },
      { label: 'Послезавтра', value: getAlmatyDateIso(2) },
    ],
    []
  );

  useEffect(() => {
    void loadBranches();
    return () => {
      requestSequence.current += 1;
    };
  }, []);

  async function handleOpenPatientForm() {
    if (patientOptionsLoaded) {
      setStep('patient');
      return;
    }
    const requestId = ++requestSequence.current;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [countryList, sourceList] = await Promise.all([
        bookingService.getCountries(),
        bookingService.getPatientSources(),
      ]);
      if (requestId !== requestSequence.current) return;
      const kazakhstan = countryList.find((country) => country.code === 'KZ');
      if (!kazakhstan) {
        throw new BookingApiError(
          'API_CONTRACT',
          'В справочнике MyDoc не найдена страна Казахстан (KZ).'
        );
      }
      if (sourceList.length === 0) {
        throw new BookingApiError(
          'EMPTY_DATA',
          'MyDoc не вернул доступные источники пациентов.'
        );
      }
      setCountries(countryList);
      setPatientSources(sourceList);
      setCountryId(kazakhstan.id);
      setSourceId(sourceList[0].id);
      setPatientOptionsLoaded(true);
      setStep('patient');
    } catch (error) {
      if (requestId === requestSequence.current) {
        setErrorMsg(error instanceof Error ? error.message : 'Не удалось загрузить справочники.');
      }
    } finally {
      if (requestId === requestSequence.current) setLoading(false);
    }
  }

  async function loadBranches() {
    const requestId = ++requestSequence.current;
    setLoading(true);
    setErrorMsg(null);
    try {
      const data = await bookingService.getBranches();
      if (requestId !== requestSequence.current) return;
      setBranches(data);
      if (data.length === 0) {
        setErrorMsg('Список филиалов пуст.');
      }
    } catch (err) {
      if (requestId === requestSequence.current) {
        setErrorMsg(err instanceof Error ? err.message : 'Не удалось загрузить филиалы.');
      }
    } finally {
      if (requestId === requestSequence.current) setLoading(false);
    }
  }

  async function handleSelectBranch(branch: BranchDto) {
    const requestId = ++requestSequence.current;
    setSelectedBranch(branch);
    setSelectedService(null);
    setSelectedStaff(null);
    setSelectedSlot(null);
    setErrorMsg(null);
    setLoading(true);
    try {
      const list = await bookingService.getServices(branch.id);
      if (requestId !== requestSequence.current) return;
      setServices(list);
      setStep('service');
    } catch (err) {
      if (requestId === requestSequence.current) {
        setErrorMsg(err instanceof Error ? err.message : 'Ошибка загрузки услуг.');
      }
    } finally {
      if (requestId === requestSequence.current) setLoading(false);
    }
  }

  async function handleSelectService(service: ServiceDto) {
    if (!selectedBranch) return;
    const requestId = ++requestSequence.current;
    setSelectedService(service);
    setSelectedStaff(null);
    setSelectedSlot(null);
    setErrorMsg(null);
    setLoading(true);
    try {
      const list = await bookingService.getStaff(selectedBranch.id, service.id);
      if (requestId !== requestSequence.current) return;
      setStaffList(list);
      setStep('staff');
    } catch (err) {
      if (requestId === requestSequence.current) {
        setErrorMsg(err instanceof Error ? err.message : 'Ошибка загрузки специалистов.');
      }
    } finally {
      if (requestId === requestSequence.current) setLoading(false);
    }
  }

  async function loadSlotsFor(staff: StaffDto, dateValue: string) {
    const branch = selectedBranch;
    const service = selectedService;
    if (!branch || !service) return;
    const requestId = ++requestSequence.current;
    setErrorMsg(null);
    setLoading(true);
    try {
      const rawSlots = await bookingService.getSlots(
        branch.id,
        service.id,
        staff.id,
        dateValue,
        service.durationSeconds
      );
      if (requestId !== requestSequence.current) return;
      const validSlots = rawSlots.filter((s) => !isPastAlmatySlot(s.date, s.time));
      setSlots(validSlots);
    } catch (err) {
      if (requestId === requestSequence.current) {
        setErrorMsg(err instanceof Error ? err.message : 'Ошибка загрузки слотов.');
      }
    } finally {
      if (requestId === requestSequence.current) setLoading(false);
    }
  }

  async function handleSelectStaff(staff: StaffDto) {
    setSelectedStaff(staff);
    setSelectedSlot(null);
    setStep('slot');
    await loadSlotsFor(staff, selectedDate);
  }

  async function handleChangeDate(dateValue: string) {
    setSelectedDate(dateValue);
    setSelectedSlot(null);
    if (selectedStaff) {
      await loadSlotsFor(selectedStaff, dateValue);
    }
  }

  function handleBack() {
    setErrorMsg(null);
    if (step === 'branch' || step === 'result') {
      onBack();
      return;
    }
    setStep(getPreviousBookingStep(step));
  }

  function validatePatientForm(): boolean {
    const cleanIin = iin.replace(/\D/g, '');
    if (!validDateOfBirth(birthDate)) {
      setErrorMsg('Введите существующую дату рождения в формате ДД.ММ.ГГГГ.');
      return false;
    }
    if (!validKazakhIin(cleanIin, birthDate)) {
      setErrorMsg('ИИН не прошёл проверку даты рождения и контрольной цифры.');
      return false;
    }
    if (fullName.trim().length < 2) {
      setErrorMsg('Укажите имя пациента.');
      return false;
    }
    if (!/^7\d{10}$/.test(phone.replace(/\D/g, ''))) {
      setErrorMsg('Введите номер Казахстана: код 7 и 10 цифр.');
      return false;
    }
    if (!countryId || !sourceId) {
      setErrorMsg('Не удалось определить страну или источник пациента из справочника MyDoc.');
      return false;
    }
    setErrorMsg(null);
    return true;
  }

  async function handleConfirmBooking() {
    if (isSubmitting) return;
    if (!selectedBranch || !selectedService || !selectedStaff || !selectedSlot) return;

    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const created = await bookingService.createAppointment({
        branchId: selectedBranch.id,
        serviceId: selectedService.id,
        staffId: selectedStaff.id,
        date: selectedSlot.date,
        time: selectedSlot.time,
        countryId,
        sourceId,
        branchName: selectedBranch.name,
        serviceTitle: selectedService.title,
        staffName: selectedStaff.fullName,
        patient: {
          iin: iin.replace(/\D/g, ''),
          fullName: fullName.trim(),
          phone: phone.trim(),
          birthDate,
          sex,
        },
      });
      await saveAppointment(
        appointmentToProfileVisit(
          {
            branchId: selectedBranch.id,
            serviceId: selectedService.id,
            staffId: selectedStaff.id,
            date: created.date,
            time: created.time,
            branchName: selectedBranch.name,
            serviceTitle: selectedService.title,
            staffName: selectedStaff.fullName,
          },
          created.id,
          selectedService.durationSeconds,
          created.status === 'CONFIRMED' ? 'upcoming' : 'cancelled'
        )
      );
      setAppointment(created);
      setStep('result');
    } catch (err) {
      if (err instanceof BookingApiError && err.code === 'SLOT_TAKEN') {
        setErrorMsg(err.message);
        setSelectedSlot(null);
        setStep('slot');
        if (selectedStaff) {
          await loadSlotsFor(selectedStaff, selectedDate);
        }
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Не удалось создать запись.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleCancelAppointment() {
    if (!appointment || isSubmitting) return;
    Alert.alert('Отменить запись?', `Запись ${appointment.id} будет отменена.`, [
      { text: 'Оставить', style: 'cancel' },
      {
        text: 'Отменить запись',
        style: 'destructive',
        onPress: async () => {
          setIsSubmitting(true);
          try {
            const updated = await bookingService.cancelAppointment(appointment.id);
            setAppointment((current) => current
              ? { ...current, ...updated }
              : updated);
          } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : 'Ошибка отмены.');
          } finally {
            setIsSubmitting(false);
          }
        },
      },
    ]);
  }

  function handleReset() {
    setAppointment(null);
    setSelectedSlot(null);
    setErrorMsg(null);
    setStep('branch');
    loadBranches();
  }

  return (
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      <View style={styles.topBar}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityState={{ disabled: isSubmitting || loading }}
          accessibilityLabel={
            step === 'branch' || step === 'result' ? 'На главную' : 'Назад'
          }
          disabled={isSubmitting || loading}
          onPress={handleBack}
          activeOpacity={0.72}
          style={styles.headerBackButton}
        >
          <ArrowLeft size={20} color={colors.text} />
        </TouchableOpacity>
        <View style={styles.brandMark}>
          <Text style={styles.brandTitle}>MyDoc</Text>
          <Text style={styles.brandSubtitle}>Онлайн-запись</Text>
        </View>
      </View>

      {step !== 'result' && (
        <View style={styles.progressSection}>
          <View style={styles.progressMeta}>
            <Text style={styles.progressLabel}>{STEP_TITLES[step]}</Text>
            <Text style={styles.progressCount}>
              Шаг {BOOKING_STEPS.indexOf(step) + 1} из {BOOKING_STEPS.length}
            </Text>
          </View>
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                { width: `${((BOOKING_STEPS.indexOf(step) + 1) / BOOKING_STEPS.length) * 100}%` },
              ]}
            />
          </View>
        </View>
      )}

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        scrollEnabled={false}
        bounces={false}
        overScrollMode="never"
        showsVerticalScrollIndicator={false}
      >
        {errorMsg && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{errorMsg}</Text>
          </View>
        )}

        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={colors.accent} />
            <Text style={styles.mutedText}>Загрузка данных...</Text>
          </View>
        ) : (
          <>
            {step === 'branch' && (
              <View>
                <View style={styles.headingBlock}>
                  <Text style={styles.stepEyebrow}>Шаг 1 из 6</Text>
                  <Text style={styles.stepTitle}>Выберите филиал</Text>
                  <Text style={styles.stepDescription}>Укажите удобное отделение для визита</Text>
                </View>
                {branches.map((b) => {
                  const active = selectedBranch?.id === b.id;
                  return (
                    <TouchableOpacity
                      key={b.id}
                      style={[styles.card, active && styles.cardActive]}
                      onPress={() => handleSelectBranch(b)}
                      activeOpacity={0.75}
                    >
                      <View style={[styles.cardIcon, active && styles.cardIconActive]}>
                        <Building2 size={22} color={active ? colors.surface : colors.accent} />
                      </View>
                      <View style={styles.cardBody}>
                        <Text style={styles.cardTitle}>{b.name}</Text>
                        {b.address ? (
                          <View style={styles.cardMetaRow}>
                            <MapPin size={14} color={colors.muted} />
                            {b.address ? (
                            <Text style={styles.cardSubtitle}>{b.address}</Text>
                            ) : null}
                        </View>
                        ) : null}
                      </View>
                      <ChevronRight size={20} color={active ? colors.accent : colors.muted} />
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            {step === 'service' && (
              <View>
                <View style={styles.headingBlock}>
                  <Text style={styles.stepEyebrow}>Шаг 2 из 6</Text>
                  <Text style={styles.stepTitle}>Выберите услугу</Text>
                  <Text style={styles.stepDescription}>{selectedBranch?.name}</Text>
                </View>
                {services.length === 0 ? (
                  <Text style={styles.mutedText}>Для этого филиала нет доступных услуг.</Text>
                ) : (
                  services.map((s) => {
                    const active = selectedService?.id === s.id;
                    return (
                      <TouchableOpacity
                        key={s.id}
                        style={[styles.card, active && styles.cardActive]}
                        onPress={() => handleSelectService(s)}
                        activeOpacity={0.75}
                      >
                        <View style={[styles.cardIcon, active && styles.cardIconActive]}>
                          <Stethoscope size={22} color={active ? colors.surface : colors.accent} />
                        </View>
                        <View style={styles.cardBody}>
                          <Text style={styles.cardTitle}>{s.title}</Text>
                          <View style={styles.cardMetaRow}>
                            <Clock3 size={14} color={colors.muted} />
                            <Text style={styles.cardSubtitle}>{s.durationMin} мин</Text>
                            <Text style={styles.metaDivider}>•</Text>
                            <CreditCard size={14} color={colors.muted} />
                            <Text style={styles.cardSubtitle}>{s.priceKzt} ₸</Text>
                          </View>
                        </View>
                        <ChevronRight size={20} color={active ? colors.accent : colors.muted} />
                      </TouchableOpacity>
                    );
                  })
                )}
              </View>
            )}

            {step === 'staff' && (
              <View>
                <View style={styles.headingBlock}>
                  <Text style={styles.stepEyebrow}>Шаг 3 из 6</Text>
                  <Text style={styles.stepTitle}>Выберите специалиста</Text>
                  <Text style={styles.stepDescription}>{selectedService?.title}</Text>
                </View>
                {staffList.length === 0 ? (
                  <Text style={styles.mutedText}>Нет специалистов по выбранной услуге.</Text>
                ) : (
                  staffList.map((st) => {
                    const active = selectedStaff?.id === st.id;
                    return (
                      <TouchableOpacity
                        key={st.id}
                        style={[styles.card, active && styles.cardActive]}
                        onPress={() => handleSelectStaff(st)}
                        activeOpacity={0.75}
                      >
                        <View style={styles.avatar}>
                          <UserRound size={24} color={colors.accent} />
                        </View>
                        <View style={styles.cardBody}>
                          <Text style={styles.cardTitle}>{st.fullName}</Text>
                          <Text style={styles.cardSubtitle}>{st.roleTitle}</Text>
                        </View>
                        <ChevronRight size={20} color={active ? colors.accent : colors.muted} />
                      </TouchableOpacity>
                    );
                  })
                )}
              </View>
            )}

            {step === 'slot' && (
              <View>
                <View style={styles.headingBlock}>
                  <Text style={styles.stepEyebrow}>Шаг 4 из 6</Text>
                  <Text style={styles.stepTitle}>Выберите дату и время</Text>
                  <Text style={styles.stepDescription}>{selectedStaff?.fullName}</Text>
                </View>

                <Text style={styles.sectionLabel}>Дата приема</Text>
                <View style={styles.rowWrap}>
                  {dateOptions.map((d) => {
                    const isSel = selectedDate === d.value;
                    return (
                      <TouchableOpacity
                        key={d.value}
                        style={[styles.chip, isSel && styles.chipActive]}
                        onPress={() => handleChangeDate(d.value)}
                        activeOpacity={0.75}
                      >
                        <Text style={[styles.chipText, isSel && styles.chipTextActive]}>
                          {d.label}
                        </Text>
                        <Text style={[styles.chipSubtext, isSel && styles.chipSubtextActive]}>
                          {d.value.slice(8)}.{d.value.slice(5, 7)}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Text style={styles.sectionLabel}>Свободное время</Text>
                {slots.length === 0 ? (
                  <View style={styles.emptyState}>
                    <CalendarDays size={28} color={colors.muted} />
                    <Text style={styles.emptyTitle}>Нет свободных окон</Text>
                    <Text style={styles.emptyText}>Выберите другую дату приема</Text>
                  </View>
                ) : (
                  <View style={styles.rowWrap}>
                    {slots.map((sl) => {
                      const isSel = selectedSlot?.id === sl.id;
                      return (
                        <TouchableOpacity
                          key={sl.id}
                          style={[styles.slotBtn, isSel && styles.chipActive]}
                          onPress={() => setSelectedSlot(sl)}
                          activeOpacity={0.75}
                        >
                          <Clock3
                            size={16}
                            color={isSel ? colors.accent : colors.muted}
                          />
                          <Text style={[styles.chipText, isSel && styles.chipTextActive]}>
                            {sl.time}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}
              </View>
            )}

            {step === 'patient' && (
              <View>
                <View style={styles.headingBlock}>
                  <Text style={styles.stepEyebrow}>Шаг 5 из 6</Text>
                  <Text style={styles.stepTitle}>Данные пациента</Text>
                  <Text style={styles.stepDescription}>
                    {selectedSlot?.date} в {selectedSlot?.time} · {selectedBranch?.name}
                  </Text>
                </View>

                <View style={styles.formCard}>
                  <Text style={styles.label}>ИИН</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="number-pad"
                    maxLength={12}
                    placeholder="12 цифр"
                    placeholderTextColor={colors.muted}
                    value={iin}
                    onChangeText={setIin}
                  />

                  <Text style={styles.label}>Дата рождения</Text>
                  <TextInput
                    accessibilityLabel="Дата рождения"
                    style={styles.input}
                    keyboardType="numbers-and-punctuation"
                    maxLength={10}
                    placeholder="ДД.ММ.ГГГГ"
                    placeholderTextColor={colors.muted}
                    value={birthDate}
                    onChangeText={setBirthDate}
                  />

                  <Text style={styles.label}>Имя и фамилия</Text>
                  <TextInput
                    style={styles.input}
                    autoCapitalize="words"
                    placeholder="ФИО пациента"
                    placeholderTextColor={colors.muted}
                    value={fullName}
                    onChangeText={setFullName}
                  />

                  <Text style={styles.label}>Пол</Text>
                  <View style={styles.rowWrap}>
                    {[
                      { value: '1' as const, label: 'Мужской' },
                      { value: '0' as const, label: 'Женский' },
                    ].map((option) => (
                      <TouchableOpacity
                        key={option.value}
                        accessibilityRole="button"
                        accessibilityState={{ selected: sex === option.value }}
                        style={[styles.chip, sex === option.value && styles.chipActive]}
                        onPress={() => setSex(option.value)}
                        activeOpacity={0.75}
                      >
                        <Text style={[styles.chipText, sex === option.value && styles.chipTextActive]}>
                          {option.label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <Text style={styles.label}>Номер телефона</Text>
                  <TextInput
                    accessibilityLabel="Телефон WhatsApp"
                    style={styles.input}
                    keyboardType="phone-pad"
                    placeholder="+7 700 000 00 00"
                    placeholderTextColor={colors.muted}
                    value={phone}
                    onChangeText={setPhone}
                  />

                  <Text style={styles.label}>Страна номера</Text>
                  <Text style={styles.cardSubtitle}>
                    {countries.find((country) => country.id === countryId)?.name || 'Загрузка справочника...'}
                  </Text>

                  <Text style={styles.label}>Источник пациента</Text>
                  <View style={styles.rowWrap}>
                    {patientSources.map((source) => (
                      <TouchableOpacity
                        key={source.id}
                        accessibilityRole="button"
                        accessibilityState={{ selected: sourceId === source.id }}
                        style={[styles.chip, sourceId === source.id && styles.chipActive]}
                        onPress={() => setSourceId(source.id)}
                        activeOpacity={0.75}
                      >
                        <Text style={[styles.chipText, sourceId === source.id && styles.chipTextActive]}>
                          {source.name}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
                <View style={styles.securityNote}>
                  <ShieldCheck size={18} color={colors.accent} />
                  <Text style={styles.securityText}>
                    Данные используются только для оформления записи
                  </Text>
                </View>
              </View>
            )}

            {step === 'confirm' && (
              <View>
                <View style={styles.headingBlock}>
                  <Text style={styles.stepEyebrow}>Шаг 6 из 6</Text>
                  <Text style={styles.stepTitle}>Проверьте запись</Text>
                  <Text style={styles.stepDescription}>Убедитесь, что данные указаны верно</Text>
                </View>
                <View style={styles.summaryCard}>
                  <View style={styles.summaryItem}>
                    <Building2 size={18} color={colors.accent} />
                    <View style={styles.summaryBody}>
                      <Text style={styles.summaryLabel}>Филиал</Text>
                      <Text style={styles.summaryValue}>{selectedBranch?.name}</Text>
                    </View>
                  </View>
                  <View style={styles.summaryItem}>
                    <Stethoscope size={18} color={colors.accent} />
                    <View style={styles.summaryBody}>
                      <Text style={styles.summaryLabel}>Услуга</Text>
                      <Text style={styles.summaryValue}>{selectedService?.title}</Text>
                    </View>
                  </View>
                  <View style={styles.summaryItem}>
                    <UserRound size={18} color={colors.accent} />
                    <View style={styles.summaryBody}>
                      <Text style={styles.summaryLabel}>Специалист</Text>
                      <Text style={styles.summaryValue}>{selectedStaff?.fullName}</Text>
                    </View>
                  </View>
                  <View style={styles.summaryDivider} />
                  <View style={styles.summaryItem}>
                    <CalendarDays size={18} color={colors.accent} />
                    <View style={styles.summaryBody}>
                      <Text style={styles.summaryLabel}>Дата и время</Text>
                      <Text style={styles.summaryStrong}>
                        {selectedSlot?.date} · {selectedSlot?.time}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.summaryItem}>
                    <ShieldCheck size={18} color={colors.accent} />
                    <View style={styles.summaryBody}>
                      <Text style={styles.summaryLabel}>Пациент</Text>
                      <Text style={styles.summaryValue}>{fullName}</Text>
                    </View>
                  </View>
                </View>
              </View>
            )}

            {step === 'result' && appointment && (
              <View>
                <View style={styles.resultHeader}>
                  <View
                    style={[
                      styles.resultIcon,
                      appointment.status === 'CANCELLED' && styles.resultIconCancelled,
                    ]}
                  >
                    {appointment.status === 'CANCELLED' ? (
                      <ArrowLeft size={30} color={colors.danger} />
                    ) : (
                      <Check size={34} color={colors.surface} strokeWidth={3} />
                    )}
                  </View>
                  <Text style={styles.resultTitle}>
                    {appointment.status === 'CANCELLED'
                      ? 'Запись отменена'
                      : 'Запись подтверждена'}
                  </Text>
                  <Text style={styles.resultSubtitle}>
                    Номер записи: {appointment.id}
                  </Text>
                </View>
                <View style={styles.summaryCard}>
                  <View style={styles.summaryItem}>
                    <Building2 size={18} color={colors.accent} />
                    <View style={styles.summaryBody}>
                      <Text style={styles.summaryLabel}>Филиал</Text>
                      <Text style={styles.summaryValue}>{appointment.branchName}</Text>
                    </View>
                  </View>
                  <View style={styles.summaryItem}>
                    <Stethoscope size={18} color={colors.accent} />
                    <View style={styles.summaryBody}>
                      <Text style={styles.summaryLabel}>Услуга</Text>
                      <Text style={styles.summaryValue}>{appointment.serviceTitle}</Text>
                    </View>
                  </View>
                  {appointment.date ? (
                    <View style={styles.summaryItem}>
                      <CalendarDays size={18} color={colors.accent} />
                      <View style={styles.summaryBody}>
                        <Text style={styles.summaryLabel}>Дата и время</Text>
                        <Text style={styles.summaryStrong}>
                          {appointment.date} · {appointment.time}
                        </Text>
                      </View>
                    </View>
                  ) : null}
                </View>

                {appointment.status !== 'CANCELLED' && (
                  <TouchableOpacity
                    style={styles.secondaryDangerBtn}
                    disabled={isSubmitting}
                    onPress={handleCancelAppointment}
                  >
                    <Text style={styles.dangerText}>Отменить запись</Text>
                  </TouchableOpacity>
                )}
              </View>
            )}
          </>
        )}
      </ScrollView>

      {(
        step === 'slot' ||
        step === 'patient' ||
        step === 'confirm' ||
        step === 'result'
      ) && (
        <View style={styles.bottomBar}>
          {step === 'slot' && (
            <TouchableOpacity
              style={[styles.primaryBtn, !selectedSlot && styles.btnDisabled]}
              disabled={!selectedSlot}
              onPress={handleOpenPatientForm}
            >
              <Text style={styles.primaryBtnText}>Далее к данным</Text>
            </TouchableOpacity>
          )}

          {step === 'patient' && (
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => {
                if (validatePatientForm()) setStep('confirm');
              }}
            >
              <Text style={styles.primaryBtnText}>К подтверждению</Text>
            </TouchableOpacity>
          )}

          {step === 'confirm' && (
            <TouchableOpacity
              style={[styles.primaryBtn, isSubmitting && styles.btnDisabled]}
              disabled={isSubmitting}
              onPress={handleConfirmBooking}
            >
              <Text style={styles.primaryBtnText}>
                {isSubmitting ? 'Сохраняем...' : 'Подтвердить запись'}
              </Text>
            </TouchableOpacity>
          )}

          {step === 'result' && (
            <TouchableOpacity style={styles.primaryBtn} onPress={handleReset}>
              <Text style={styles.primaryBtnText}>Новая запись</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </SafeAreaView>
  );
}
