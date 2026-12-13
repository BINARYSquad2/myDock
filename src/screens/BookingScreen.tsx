import { tr } from '../i18n';
import { testStand } from '../services/apiBase';
import { readDraft, storeDraft, type BookingTarget } from '../services/bookingDraft';
import ConnectionStatus from './ConnectionStatus';
import { getSessionUser, getRememberedPatient, rememberPatient, isDemo } from '../services/authService';
import { colors } from '../theme';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  Switch,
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
import { getBookingService } from '../services/bookingService';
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
  updateSavedAppointment,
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
  first?: boolean;
  resumeDraft?: boolean;
  initialBranch?: string;
  initialStaff?: string;
  initialService?: string;
  followUp?: BookingTarget;
  onBack: () => void;
};

export default function BookingScreen({ onBack, initialBranch, initialStaff, initialService, followUp, first = false, resumeDraft = false }: BookingScreenProps) {
  const shouldResume = useRef(resumeDraft);
  const [previous] = useState(() => first ? undefined : getRememberedPatient());
  const [remember, setRemember] = useState(!!previous);
  const [editing, setEditing] = useState(false);
  const knownPatient = testStand && !isDemo();
  const quick = knownPatient || (!first && !editing && (isDemo() || !!previous));
  const steps = BOOKING_STEPS.filter(item => !(quick && item === 'patient'));
  const preferredService = useRef(followUp ? undefined : initialService);
  const [preferredDoctor, setPreferredDoctor] = useState(followUp ? undefined : initialStaff);
  const preferredBranch = useRef(initialBranch);
  const preferredTarget = useRef(followUp);
  const [draft, setDraft] = useState<BookingTarget>();
  const [availableDates, setAvailableDates] = useState<string[]>([]);
  const [extraDate, setExtraDate] = useState('');
  const [draftSaved, setDraftSaved] = useState(false);
  const [uncertain, setUncertain] = useState(false);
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
  const [selectedDate, setSelectedDate] = useState<string>(getAlmatyDateIso(isDemo() ? 1 : 0));
  const [selectedSlot, setSelectedSlot] = useState<SlotDto | null>(null);

  const [iin, setIin] = useState(previous?.iin ?? '');
  const [fullName, setFullName] = useState(knownPatient ? 'Тестовый пациент MyDoc' : isDemo() ? 'Иван Иванов' : previous?.fullName ?? '');
  const [phone, setPhone] = useState(previous?.phone ?? getSessionUser()?.phone ?? '');
  const [birthDate, setBirthDate] = useState(previous?.birthDate ?? '');
  const [sex, setSex] = useState<'0' | '1'>(previous?.sex ?? '1');
  const [countries, setCountries] = useState<CountryDto[]>([]);
  const [patientSources, setPatientSources] = useState<PatientSourceDto[]>([]);
  const [countryId, setCountryId] = useState('');
  const [sourceId, setSourceId] = useState('');
  const [patientOptionsLoaded, setPatientOptionsLoaded] = useState(false);
  const requestSequence = useRef(0);
  const [appointment, setAppointment] = useState<AppointmentRecordDto | null>(null);

  const dateOptions = useMemo(
    () => [
      { label: tr('Сегодня'), value: getAlmatyDateIso(0) },
      { label: tr('Завтра'), value: getAlmatyDateIso(1) },
      { label: tr('Через 2 дня'), value: getAlmatyDateIso(2) },
      ...(knownPatient ? Array.from({ length: 11 }, (_, i) => ({
        label: [tr('Вс'), tr('Пн'), tr('Вт'), tr('Ср'), tr('Чт'), tr('Пт'), tr('Сб')][new Date(getAlmatyDateIso(i+3)).getUTCDay()],
        value: getAlmatyDateIso(i+3),
      })) : []),
      ...(extraDate > getAlmatyDateIso(knownPatient ? 13 : 2) ? [{ label: followUp ? tr('По плану') : tr('Доступно'), value: extraDate }] : []),
    ],
    [extraDate, knownPatient, followUp]
  );

  async function handleOpenPatientForm() {
    if (isDemo()) { setStep(quick ? 'confirm' : 'patient'); return; }
    if (patientOptionsLoaded) {
      setStep(quick ? 'confirm' : 'patient');
      return;
    }
    const requestId = ++requestSequence.current;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [countryList, sourceList] = await Promise.all([
        getBookingService().getCountries(),
        getBookingService().getPatientSources(),
      ]);
      if (requestId !== requestSequence.current) return;
      const kazakhstan = countryList.find((country) => country.code === 'KZ');
      if (!kazakhstan) {
        throw new BookingApiError(
          'API_CONTRACT',
          tr('В справочнике MyDoc не найдена страна Казахстан (KZ).')
        );
      }
      if (sourceList.length === 0) {
        throw new BookingApiError(
          'EMPTY_DATA',
          tr('MyDoc не вернул доступные источники пациентов.')
        );
      }
      setCountries(countryList);
      setPatientSources(sourceList);
      setCountryId(kazakhstan.id);
      setSourceId((sourceList.find(item => /мобильное приложение|интернет/i.test(item.name)) ?? sourceList[0]).id);
      setPatientOptionsLoaded(true);
      setStep(quick ? 'confirm' : 'patient');
    } catch (error) {
      if (requestId === requestSequence.current) {
        setErrorMsg(error instanceof Error ? error.message : tr('Не удалось загрузить справочники.'));
      }
    } finally {
      if (requestId === requestSequence.current) setLoading(false);
    }
  }

  const handleSelectBranch = React.useCallback(async (branch: BranchDto, staffId?: string) => {
    setPreferredDoctor(staffId);
    const requestId = ++requestSequence.current;
    setSelectedBranch(branch);
    setSelectedService(null);
    setSelectedStaff(null);
    setSelectedSlot(null);
    setErrorMsg(null);
    setLoading(true);
    try {
      const list = await getBookingService().getServices(branch.id, staffId);
      if (requestId !== requestSequence.current) return;
      setServices(list);
      setStep('service');
      const selected = list.find(s => s.id === preferredService.current);
      preferredService.current = undefined;
      if (selected) {
        const doctors = await getBookingService().getStaff(branch.id, selected.id);
        if (requestId !== requestSequence.current) return;
        setSelectedService(selected);
        setStaffList(doctors);
        setStep('staff');
      }
    } catch (err) {
      if (requestId === requestSequence.current) {
        setErrorMsg(err instanceof Error ? err.message : tr('Ошибка загрузки услуг.'));
      }
    } finally {
      if (requestId === requestSequence.current) setLoading(false);
    }
  }, [setStep]);

  const resume = React.useCallback(async (target: BookingTarget, list: BranchDto[]) => {
    const requestId = ++requestSequence.current;
    setLoading(true);
    setErrorMsg(null);
    try {
      const api = getBookingService();
      const branch = list.find(item => item.id === target.branchId);
      if (!branch) throw new Error(tr('Филиал недоступен. Выберите другой.'));
      const services = await api.getServices(branch.id);
      const service = services.find(item => item.id === target.serviceId);
      if (!service) throw new Error(tr('Услуга недоступна. Выберите её заново.'));
      if (requestId !== requestSequence.current) return;
      const staff = await api.getStaff(branch.id, service.id);
      const doctor = staff.find(item => item.id === target.staffId);
      if (!doctor) throw new Error(tr('У врача нет свободных окон. Выберите другого специалиста.'));
      if (requestId !== requestSequence.current) return;
      const available = await api.getSlots(branch.id, service.id, doctor.id, target.date, service.durationSeconds);
      if (requestId !== requestSequence.current) return;
      const fresh = available.filter(item => item.date === target.date && !isPastAlmatySlot(item.date, item.time));
      const slot = fresh.find(item => item.time === target.time);
      setSelectedBranch(branch);
      setServices(services);
      setSelectedService(service);
      setStaffList(staff);
      setSelectedStaff(doctor);
      setSelectedDate(target.date);
      setExtraDate(target.date);
      setSlots(fresh);
      setSelectedSlot(slot ?? null);
      setDraftSaved(!!slot);
      if (target.time && !slot) setErrorMsg(tr('Выбранное время уже занято. Выберите другое окно.'));
      setStep(isDemo() && !first && slot ? 'confirm' : 'slot');
    } catch (error) {
      if (requestId === requestSequence.current) setErrorMsg(error instanceof Error ? error.message : tr('Не удалось проверить расписание'));
    } finally {
      if (requestId === requestSequence.current) setLoading(false);
    }
  }, [first, setStep]);

  const loadBranches = React.useCallback(async () => {
    const requestId = ++requestSequence.current;
    setLoading(true);
    setErrorMsg(null);
    try {
      const saved = await readDraft().catch(() => undefined);
      if (requestId !== requestSequence.current) return;
      setDraft(saved);
      const data = await getBookingService().getBranches();
      if (requestId !== requestSequence.current) return;
      setBranches(data);
      const preferred = data.find(b => b.id === preferredBranch.current);
      preferredBranch.current = undefined;
      const target = preferredTarget.current ?? (shouldResume.current && !saved?.uncertain ? saved : undefined);
      shouldResume.current = false;
      preferredTarget.current = undefined;
      if (target) await resume(target, data);
      else if (preferred) await handleSelectBranch(preferred, initialStaff);
      if (data.length === 0) {
        setErrorMsg(tr('Список филиалов пуст.'));
      }
    } catch (err) {
      if (requestId === requestSequence.current) {
        setErrorMsg(err instanceof Error ? err.message : tr('Не удалось загрузить филиалы.'));
      }
    } finally {
      if (requestId === requestSequence.current) setLoading(false);
    }
  }, [handleSelectBranch, resume, initialStaff]);

  useEffect(() => {
    void Promise.resolve().then(loadBranches);
    return () => {
      requestSequence.current += 1;
    };
  }, [loadBranches]);

  async function handleSelectService(service: ServiceDto) {
    if (!selectedBranch) return;
    const requestId = ++requestSequence.current;
    setSelectedService(service);
    setSelectedStaff(null);
    setSelectedSlot(null);
    setErrorMsg(null);
    setLoading(true);
    try {
      const list = await getBookingService().getStaff(selectedBranch.id, service.id);
      const preferred = list.find(person => person.id === preferredDoctor);
      if (preferred) list.sort((a,b) => Number(b.id === preferredDoctor) - Number(a.id === preferredDoctor));
      if (requestId !== requestSequence.current) return;
      setStaffList(list);
      setStep('staff');
      if (preferredDoctor && !preferred) setErrorMsg(tr('Выбранный специалист не оказывает эту услугу. Ниже другие доступные врачи.'));
    } catch (err) {
      if (requestId === requestSequence.current) {
        setErrorMsg(err instanceof Error ? err.message : tr('Ошибка загрузки специалистов.'));
      }
    } finally {
      if (requestId === requestSequence.current) setLoading(false);
    }
  }

  async function loadSlotsFor(staff: StaffDto, dateValue: string) {
    setSlots([]);
    setAvailableDates([]);
    const branch = selectedBranch;
    const service = selectedService;
    if (!branch || !service) return;
    const requestId = ++requestSequence.current;
    setErrorMsg(null);
    setLoading(true);
    try {
      const rawSlots = await getBookingService().getSlots(
        branch.id,
        service.id,
        staff.id,
        dateValue,
        service.durationSeconds,
        dates => { if (requestId === requestSequence.current) setAvailableDates(dates); }
      );
      if (requestId !== requestSequence.current) return;
      const validSlots = rawSlots.filter((s) => !isPastAlmatySlot(s.date, s.time));
      setSlots(validSlots);
    } catch (err) {
      if (requestId === requestSequence.current) {
        setErrorMsg(err instanceof Error ? err.message : tr('Ошибка загрузки слотов.'));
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
    if (dateValue > getAlmatyDateIso(13)) setExtraDate(dateValue);
    setSelectedDate(dateValue);
    setSelectedSlot(null);
    if (selectedStaff) {
      await loadSlotsFor(selectedStaff, dateValue);
    }
  }

  function chooseSlot(slot: SlotDto) {
    if (!selectedBranch || !selectedService || !selectedStaff) return;
    const target = { branchId: selectedBranch.id, serviceId: selectedService.id,
      staffId: selectedStaff.id, date: slot.date, time: slot.time };
    setSelectedSlot(slot);
    setDraftSaved(false);
    setDraft(target);
    setUncertain(false);
    setErrorMsg(null);
    void storeDraft(target).then(() => setDraftSaved(true)).catch(() =>
      setErrorMsg(tr('Черновик не сохранён. Можно продолжить на этом экране.')));
  }

  function handleBack() {
    requestSequence.current += 1;
    setLoading(false);
    setErrorMsg(null);
    if (step === 'branch' || step === 'result' || uncertain) {
      onBack();
      return;
    }
    if (step === 'service') setPreferredDoctor(undefined);
    if (quick && step === 'confirm') setStep('slot');
    else setStep(getPreviousBookingStep(step));
  }

  function validatePatientForm(): boolean {
    const cleanIin = iin.replace(/\D/g, '');
    if (!validDateOfBirth(birthDate)) {
      setErrorMsg(tr('Введите существующую дату рождения в формате ДД.ММ.ГГГГ.'));
      return false;
    }
    if (!validKazakhIin(cleanIin, birthDate)) {
      setErrorMsg(tr('ИИН не прошёл проверку даты рождения и контрольной цифры.'));
      return false;
    }
    if (fullName.trim().length < 2) {
      setErrorMsg(tr('Укажите имя пациента.'));
      return false;
    }
    if (!/^7\d{10}$/.test(phone.replace(/\D/g, ''))) {
      setErrorMsg(tr('Введите номер Казахстана: код 7 и 10 цифр.'));
      return false;
    }
    if (!countryId || !sourceId) {
      setErrorMsg(tr('Не удалось определить страну или источник пациента из справочника MyDoc.'));
      return false;
    }
    setErrorMsg(null);
    return true;
  }

  const submitLock = useRef(false);
  async function handleConfirmBooking() {
    if (submitLock.current || isSubmitting) return;
    if (!selectedBranch || !selectedService || !selectedStaff || !selectedSlot) return;

    submitLock.current = true;
    setIsSubmitting(true);
    setErrorMsg(null);
    let sent = false;
    try {
      if (!isDemo()) {
        const fresh = await getBookingService().getSlots(selectedBranch.id, selectedService.id,
          selectedStaff.id, selectedSlot.date, selectedService.durationSeconds);
        if (isPastAlmatySlot(selectedSlot.date, selectedSlot.time) ||
            !fresh.some(s => s.date === selectedSlot.date && s.time === selectedSlot.time)) {
          throw new BookingApiError('SLOT_TAKEN', tr('Это время уже недоступно. Выберите другое окно.'));
        }
      }
      sent = true;
      const created = await getBookingService().createAppointment({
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
      if (!isDemo()) await saveAppointment(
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
      if (!isDemo()) rememberPatient(remember ? { iin, fullName, phone, birthDate, sex } : undefined);
      setDraft(undefined);
      setDraftSaved(false);
      void storeDraft().catch(() => {});
      setAppointment(created);
      setStep('result');
    } catch (err) {
      if (sent && !isDemo() && err instanceof BookingApiError &&
          ['NETWORK_ERROR', 'API_CONTRACT', 'API_UNAVAILABLE'].includes(err.code)) {
        setUncertain(true);
        if (draft) {
          const pending = { ...draft, uncertain: true };
          setDraft(pending);
          void storeDraft(pending).catch(() => {});
        }
        setErrorMsg(tr('Клиника могла получить запись. Уточните статус у администратора до повторной отправки.'));
      } else if (err instanceof BookingApiError && err.code === 'SLOT_TAKEN') {
        setSelectedSlot(null);
        setStep('slot');
        if (selectedStaff) {
          await loadSlotsFor(selectedStaff, selectedDate);
          setErrorMsg(err.message);
        }
      } else {
        setErrorMsg(err instanceof Error ? err.message : tr('Не удалось создать запись.'));
      }
    } finally {
      submitLock.current = false;
      setIsSubmitting(false);
    }
  }

  async function handleCancelAppointment() {
    if (!appointment || isSubmitting) return;
    Alert.alert(tr('Отменить запись?'), `Запись ${appointment.id} будет отменена.`, [
      { text: tr('Оставить'), style: 'cancel' },
      {
        text: tr('Отменить запись'),
        style: 'destructive',
        onPress: async () => {
          setIsSubmitting(true);
          try {
            const updated = await getBookingService().cancelAppointment(appointment.id, selectedBranch?.id, '3');
            if (!isDemo()) await updateSavedAppointment(appointment.id, { status: 'cancelled' });
            setAppointment((current) => current
              ? { ...current, status: updated.status }
              : updated);
          } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : tr('Ошибка отмены.'));
          } finally {
            setIsSubmitting(false);
          }
        },
      },
    ]);
  }

  function handleReset() {
    setAppointment(null);
    setPreferredDoctor(undefined);
    setSelectedSlot(null);
    setErrorMsg(null);
    setStep('branch');
    loadBranches();
  }

  return (
    <SafeAreaView edges={['top', 'bottom']} style={styles.safeArea}>
      <View style={styles.topBar}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityState={{ disabled: isSubmitting }}
          accessibilityLabel={
            step === 'branch' || step === 'result' ? tr('На главную') : tr('Назад')
          }
          disabled={isSubmitting}
          onPress={handleBack}
          activeOpacity={0.72}
          style={styles.headerBackButton}
        >
          <ArrowLeft size={20} color={colors.text} />
        </TouchableOpacity>
        <View style={styles.brandMark}>
          <Text style={styles.brandTitle}>{knownPatient ? tr('Запись · тестовая МИС') : first ? tr('Первая запись') : tr('Запись на приём')}</Text>
          <Text style={styles.brandSubtitle}>{isDemo() ? tr('Демо · только на устройстве') : tr('Онлайн-запись')}</Text>
        </View>
      </View>

      {step !== 'result' && <ConnectionStatus compact loading={loading || isSubmitting}/> }
      {step !== 'result' && (
        <View style={styles.progressSection}>
          <View style={styles.progressMeta}>
            <Text style={styles.progressLabel}>{tr(STEP_TITLES[step])}</Text>
            <Text style={styles.progressCount}>
              {tr("Шаг")} {steps.indexOf(step) + 1} {tr("из")} {steps.length}
            </Text>
          </View>
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                { width: `${((steps.indexOf(step) + 1) / steps.length) * 100}%` },
              ]}
            />
          </View>
        </View>
      )}

      <ScrollView key={step} automaticallyAdjustKeyboardInsets
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        bounces={false}
        overScrollMode="never"
        showsVerticalScrollIndicator={false}
      >
        {step === 'branch' && draft && !loading && (
          <View style={styles.draftCard}>
            <Text style={styles.cardTitle}>{draft.uncertain ? tr('Статус записи неизвестен') : tr('Продолжить запись')}</Text>
            <Text style={styles.cardSubtitle}>{draft.date.split('-').reverse().join('.')} · {draft.time} {tr("· черновик")}</Text>
            <Text style={styles.cardSubtitle}>{draft.uncertain ? tr('Уточните статус в клинике, прежде чем создавать новую запись.') : tr('Время ещё не забронировано')}</Text>
            <View style={{ flexDirection: 'row', gap: 16 }}>
              {!draft.uncertain && <TouchableOpacity style={styles.textAction} onPress={() => branches.length ? resume(draft, branches) : loadBranches()}>
                <Text style={styles.chipTextActive}>{tr("Проверить время")}</Text>
              </TouchableOpacity>}
              <TouchableOpacity style={styles.textAction} onPress={() => {
                setDraft(undefined);
                void storeDraft().catch(() => {});
              }}><Text style={styles.mutedText}>{tr("Удалить")}</Text></TouchableOpacity>
            </View>
          </View>
        )}
        {errorMsg && (
          <View style={styles.errorBox}>
            <Text accessibilityRole="alert" style={styles.errorText}>{errorMsg}</Text>
            {!loading && step === 'branch' && <TouchableOpacity style={styles.textAction} onPress={loadBranches}>
              <Text style={styles.chipTextActive}>{tr("Обновить список")}</Text>
            </TouchableOpacity>}
            {!loading && step === 'slot' && selectedStaff && <TouchableOpacity style={styles.textAction} onPress={() => loadSlotsFor(selectedStaff, selectedDate)}>
              <Text style={styles.chipTextActive}>{tr("Обновить расписание")}</Text>
            </TouchableOpacity>}
          </View>
        )}

        {draftSaved && selectedSlot && step !== 'result' && !uncertain && (
          <Text style={styles.draftNote}>{tr("Черновик сохранён на 24 часа · время проверим перед записью")}</Text>
        )}
        {loading ? (
          <View style={styles.centerBox}>
            <ActivityIndicator size="large" color={colors.accent} />
            <Text style={styles.mutedText}>{tr("Загрузка данных...")}</Text>
          </View>
        ) : (
          <>
            {step === 'branch' && (
              <View>
                <View style={styles.headingBlock}>
                  <Text style={styles.stepTitle}>{tr("Выберите филиал")}</Text>
                  <Text style={styles.stepDescription}>{tr("Укажите удобное отделение для визита")}</Text>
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
                        <Building2 size={22} color={active ? colors.onAccent : colors.accent} />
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
                  <Text style={styles.stepTitle}>{tr("Выберите услугу")}</Text>
                  <Text style={styles.stepDescription}>{selectedBranch?.name}</Text>
                </View>
                {knownPatient && selectedBranch && process.env.EXPO_PUBLIC_TEST_DOCTOR_ID && (
                  <TouchableOpacity style={styles.textAction} accessibilityRole="button"
                    onPress={() => handleSelectBranch(selectedBranch, preferredDoctor ? undefined : process.env.EXPO_PUBLIC_TEST_DOCTOR_ID)}>
                    <Text style={styles.chipTextActive}>{preferredDoctor ? tr('Показать всех врачей') : tr('Услуги врача для проверки')}</Text>
                  </TouchableOpacity>
                )}
                {services.length === 0 ? (
                  <Text style={styles.mutedText}>{preferredDoctor ? tr('У врача нет доступных услуг в этом филиале.') : tr('Для этого филиала нет доступных услуг.')}</Text>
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
                          <Stethoscope size={22} color={active ? colors.onAccent : colors.accent} />
                        </View>
                        <View style={styles.cardBody}>
                          <Text style={styles.cardTitle}>{s.title}</Text>
                          <View style={styles.cardMetaRow}>
                            <Clock3 size={14} color={colors.muted} />
                            <Text style={styles.cardSubtitle}>{s.durationMin} {tr("мин")}</Text>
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
                  <Text style={styles.stepTitle}>{tr("Выберите специалиста")}</Text>
                  <Text style={styles.stepDescription}>{selectedService?.title} · {selectedService?.priceKzt.toLocaleString('ru-KZ')} ₸</Text>
                </View>
                {staffList.length === 0 ? (
                  <Text style={styles.mutedText}>{tr("Нет специалистов по выбранной услуге.")}</Text>
                ) : (
                  staffList.map((st) => {
                    const active = (selectedStaff?.id ?? preferredDoctor) === st.id;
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
                          <Text style={styles.cardSubtitle}>{st.roleTitle}{knownPatient && st.id === process.env.EXPO_PUBLIC_TEST_DOCTOR_ID ? tr(' · Для проверки записи') : preferredDoctor === st.id ? tr(' · Выбранный врач') : ''}</Text>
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
                  <Text style={styles.stepTitle}>{tr("Выберите дату и время")}</Text>
                  <Text style={styles.stepDescription}>{selectedStaff?.fullName} · {selectedBranch?.name}</Text>
                  <Text style={styles.stepDescription}>{selectedService?.title} · {selectedService?.priceKzt.toLocaleString('ru-KZ')} ₸</Text>
                </View>

                <Text style={styles.sectionLabel}>{tr("Дата приема")}</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap: 8}}>
                  {dateOptions.map((d) => {
                    const isSel = selectedDate === d.value;
                    return (
                      <TouchableOpacity
                        key={d.value}
                        accessibilityRole="button" accessibilityState={{ selected: isSel }}
                        style={[styles.chip, { flexGrow: 1, paddingHorizontal: 6 }, isSel && styles.chipActive]}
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
                </ScrollView>

                <Text style={styles.sectionLabel}>{tr("Свободное время")}</Text>
                {slots.length === 0 ? (
                  <View style={styles.emptyState}>
                    <CalendarDays size={28} color={colors.muted} />
                    <Text style={styles.emptyTitle}>{tr("Нет свободных окон")}</Text>
                    <Text style={styles.emptyText}>{tr("Выберите другую дату или другого врача")}</Text>
                    {knownPatient && availableDates.filter(day => day > selectedDate).slice(0,1).map(day =>
                      <TouchableOpacity key={day} style={styles.textAction} onPress={() => handleChangeDate(day)}>
                        <Text style={styles.chipTextActive}>{tr("Проверить")} {day.split('-').reverse().join('.')}</Text>
                      </TouchableOpacity>)}

                  </View>
                ) : (
                  <View style={styles.rowWrap}>
                    {slots.map((sl) => {
                      const isSel = selectedSlot?.id === sl.id;
                      return (
                        <TouchableOpacity
                          key={sl.id}
                          style={[styles.slotBtn, isSel && styles.chipActive]}
                          accessibilityRole="button" accessibilityState={{ selected: isSel }}
                          onPress={() => chooseSlot(sl)}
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

            {step === 'patient' && isDemo() && (
              <View style={styles.summaryCard}>
                <Text style={styles.stepTitle}>Иван Иванов</Text>
                <Text style={styles.stepDescription}>{tr("Тестовая карточка · 15.05.1990")}</Text>
                <Text style={styles.stepDescription}>{tr("Демо работает на этом устройстве. Для первой записи мы подставили пример карточки. Вводить ИИН и телефон не нужно.")}</Text>
              </View>
            )}
            {step === 'patient' && !isDemo() && (
              <View>
                <View style={styles.headingBlock}>
                  <Text style={styles.stepTitle}>{tr("Данные пациента")}</Text>
                  <Text style={styles.stepDescription}>
                    {selectedSlot?.date.split('-').reverse().join('.')} {tr("в")} {selectedSlot?.time} · {selectedBranch?.name}
                  </Text>
                </View>

                <View style={styles.formCard}>
                  <Text style={styles.label}>{tr("ИИН")}</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="number-pad"
                    maxLength={12}
                    placeholder={tr("12 цифр")}
                    placeholderTextColor={colors.muted}
                    value={iin}
                    onChangeText={setIin}
                  />

                  <Text style={styles.label}>{tr("Дата рождения")}</Text>
                  <TextInput
                    accessibilityLabel={tr("Дата рождения")}
                    style={styles.input}
                    keyboardType="numbers-and-punctuation"
                    maxLength={10}
                    placeholder={tr("ДД.ММ.ГГГГ")}
                    placeholderTextColor={colors.muted}
                    value={birthDate}
                    onChangeText={setBirthDate}
                  />

                  <Text style={styles.label}>{tr("Имя и фамилия")}</Text>
                  <TextInput
                    style={styles.input}
                    autoCapitalize="words"
                    placeholder={tr("ФИО пациента")}
                    placeholderTextColor={colors.muted}
                    value={fullName}
                    onChangeText={setFullName}
                  />

                  <Text style={styles.label}>{tr("Пол")}</Text>
                  <View style={styles.rowWrap}>
                    {[
                      { value: '1' as const, label: tr('Мужской') },
                      { value: '0' as const, label: tr('Женский') },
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

                  <Text style={styles.label}>{tr("Номер телефона")}</Text>
                  <TextInput
                    accessibilityLabel={tr("Телефон WhatsApp")}
                    style={styles.input}
                    keyboardType="phone-pad"
                    placeholder="+7 700 000 00 00"
                    placeholderTextColor={colors.muted}
                    value={phone}
                    onChangeText={setPhone}
                  />

                  <Text style={styles.label}>{tr("Страна номера")}</Text>
                  <Text style={styles.cardSubtitle}>
                    {countries.find((country) => country.id === countryId)?.name || tr('Загрузка справочника...')}
                  </Text>

                  <Text style={styles.label}>{tr("Источник пациента")}</Text>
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
                    {tr("Подставлять данные при следующей записи до выхода из аккаунта")}
                  </Text>
                  <Switch accessibilityLabel={tr("Подставлять данные до выхода")} value={remember} onValueChange={value => {
                    setRemember(value);
                    if (!value) rememberPatient();
                  }}/>
                </View>
              </View>
            )}

            {step === 'confirm' && (
              <View>
                <View style={styles.headingBlock}>
                  <Text style={styles.stepTitle}>{tr("Проверьте запись")}</Text>
                  <Text style={styles.stepDescription}>{isDemo() ? tr('Тестовая запись. В клинику ничего не отправится.') : knownPatient ? tr('После подтверждения запись появится в тестовой МИС MyDoc. Время Алматы.') : tr('Убедитесь, что данные указаны верно')}</Text>
                </View>
                <View style={styles.summaryCard}>
                  <View style={styles.summaryItem}>
                    <Building2 size={18} color={colors.accent} />
                    <View style={styles.summaryBody}>
                      <Text style={styles.summaryLabel}>{tr("Филиал")}</Text>
                      <Text style={styles.summaryValue}>{selectedBranch?.name}</Text>
                    </View>
                  </View>
                  <View style={styles.summaryItem}>
                    <Stethoscope size={18} color={colors.accent} />
                    <View style={styles.summaryBody}>
                      <Text style={styles.summaryLabel}>{tr("Услуга")}</Text>
                      <Text style={styles.summaryValue}>{selectedService?.title} · {selectedService?.priceKzt.toLocaleString('ru-KZ')} ₸</Text>
                    </View>
                  </View>
                  <View style={styles.summaryItem}>
                    <UserRound size={18} color={colors.accent} />
                    <View style={styles.summaryBody}>
                      <Text style={styles.summaryLabel}>{tr("Специалист")}</Text>
                      <Text style={styles.summaryValue}>{selectedStaff?.fullName}</Text>
                    </View>
                  </View>
                  <View style={styles.summaryDivider} />
                  <View style={styles.summaryItem}>
                    <CalendarDays size={18} color={colors.accent} />
                    <View style={styles.summaryBody}>
                      <Text style={styles.summaryLabel}>{tr("Дата и время")}</Text>
                      <Text style={styles.summaryStrong}>
                        {selectedSlot?.date.split('-').reverse().join('.')} · {selectedSlot?.time}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.summaryItem}>
                    <ShieldCheck size={18} color={colors.accent} />
                    <View style={styles.summaryBody}>
                      <Text style={styles.summaryLabel}>{tr("Пациент")}</Text>
                      <Text style={styles.summaryValue}>{fullName}{quick && isDemo() ? tr(' · из демо-карточки') : ''}</Text>
                    </View>
                  </View>
                  {knownPatient && <View>
                    <Text style={styles.summaryLabel}>{tr("Как узнали о клинике?")}</Text>
                    <View style={styles.rowWrap}>{patientSources.map(source => <TouchableOpacity key={source.id}
                      accessibilityRole="button" accessibilityState={{ selected: source.id === sourceId }}
                      style={[styles.chip, source.id === sourceId && styles.chipActive]}
                      onPress={() => setSourceId(source.id)}>
                      <Text style={[styles.chipText, source.id === sourceId && styles.chipTextActive]}>{source.name}</Text>
                    </TouchableOpacity>)}</View>
                  </View>}
                  {!knownPatient && !isDemo() && <TouchableOpacity style={styles.textAction} onPress={() => {
                    setEditing(true);
                    setErrorMsg(null);
                    setStep('patient');
                  }}>
                    <Text style={styles.chipTextActive}>{tr("Изменить данные пациента")}</Text>
                  </TouchableOpacity>}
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
                      <Check size={34} color={colors.onAccent} strokeWidth={3} />
                    )}
                  </View>
                  <Text style={styles.resultTitle}>
                    {appointment.status === 'CANCELLED'
                      ? tr('Запись отменена')
                      : tr('Запись подтверждена')}
                  </Text>
                  <Text style={styles.resultSubtitle}>
                    {tr("Номер записи:")} {appointment.id}
                  </Text>
                </View>
                <View style={styles.summaryCard}>
                  <View style={styles.summaryItem}>
                    <Building2 size={18} color={colors.accent} />
                    <View style={styles.summaryBody}>
                      <Text style={styles.summaryLabel}>{tr("Филиал")}</Text>
                      <Text style={styles.summaryValue}>{appointment.branchName}</Text>
                    </View>
                  </View>
                  <View style={styles.summaryItem}>
                    <Stethoscope size={18} color={colors.accent} />
                    <View style={styles.summaryBody}>
                      <Text style={styles.summaryLabel}>{tr("Услуга")}</Text>
                      <Text style={styles.summaryValue}>{appointment.serviceTitle}</Text>
                    </View>
                  </View>
                  {appointment.date ? (
                    <View style={styles.summaryItem}>
                      <CalendarDays size={18} color={colors.accent} />
                      <View style={styles.summaryBody}>
                        <Text style={styles.summaryLabel}>{tr("Дата и время")}</Text>
                        <Text style={styles.summaryStrong}>
                          {appointment.date} · {appointment.time}
                        </Text>
                      </View>
                    </View>
                  ) : null}
                </View>

                <TouchableOpacity onPress={handleReset} disabled={isSubmitting} style={styles.chip}>
                  <Text style={styles.chipText}>{tr("Новая запись")}</Text>
                </TouchableOpacity>
                {appointment.status !== 'CANCELLED' && (
                  <TouchableOpacity
                    style={styles.secondaryDangerBtn}
                    disabled={isSubmitting}
                    onPress={handleCancelAppointment}
                  >
                    <Text style={styles.dangerText}>{tr("Отменить запись")}</Text>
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
              style={[styles.primaryBtn, (!selectedSlot || loading) && styles.btnDisabled]}
              disabled={!selectedSlot || loading}
              onPress={handleOpenPatientForm}
            >
              <Text style={styles.primaryBtnText}>{quick ? tr('Проверить запись') : tr('Продолжить')}</Text>
            </TouchableOpacity>
          )}

          {step === 'patient' && (
            <TouchableOpacity
              style={styles.primaryBtn}
              onPress={() => {
                if (isDemo() || validatePatientForm()) setStep('confirm');
              }}
            >
              <Text style={styles.primaryBtnText}>{tr("К подтверждению")}</Text>
            </TouchableOpacity>
          )}

          {step === 'confirm' && (
            <TouchableOpacity
              style={[styles.primaryBtn, isSubmitting && styles.btnDisabled]}
              disabled={isSubmitting}
              onPress={uncertain ? onBack : handleConfirmBooking}
            >
              <Text style={styles.primaryBtnText}>
                {uncertain ? tr('К моим записям') : isSubmitting ? tr('Проверяем и записываем…') : knownPatient ? tr('Записать в тестовую МИС') : tr('Подтвердить запись')}
              </Text>
            </TouchableOpacity>
          )}

          {step === 'result' && (
            <TouchableOpacity style={styles.primaryBtn} disabled={isSubmitting} onPress={onBack}>
              <Text style={styles.primaryBtnText}>{tr("К моим записям")}</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </SafeAreaView>
  );
}
