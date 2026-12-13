import { tr } from '../i18n';
import { colors } from '../theme';
import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft, ChevronDown } from 'lucide-react-native';
import {
  createPatient,
  findPatientByIin,
  getPatientRegistrationOptions,
} from '../services/patientRegistrationService';
import type {
  CreatePatientInput,
  PatientCountryOption,
  PatientRegistrationOption,
  PatientRegistrationOptions,
} from '../services/patientRegistrationService';
import styles from './styles/PatientRegistrationPage.styles';

type PickerKey = 'branch' | 'country' | 'source';
type Sex = '0' | '1';

type PatientRegistrationPageProps = {
  onBack: () => void;
};

function isValidDateOfBirth(value: string): boolean {
  const match = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(value);
  if (!match) return false;
  const [, dayText, monthText, yearText] = match;
  const date = new Date(Date.UTC(Number(yearText), Number(monthText) - 1, Number(dayText)));
  return date.getUTCFullYear() === Number(yearText) &&
    date.getUTCMonth() === Number(monthText) - 1 &&
    date.getUTCDate() === Number(dayText);
}

function getOptionName(
  options: PatientRegistrationOption[],
  selectedId: number | null
): string {
  return options.find((option) => option.id === selectedId)?.name ?? '';
}

function RegistrationPicker({
  title,
  placeholder,
  options,
  selectedId,
  onPress,
}: {
  title: string;
  placeholder: string;
  options: PatientRegistrationOption[];
  selectedId: number | null;
  onPress: () => void;
}) {
  const selectedName = getOptionName(options, selectedId);
  return (
    <>
      <Text style={styles.label}>{title}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}: ${selectedName || placeholder}`}
        onPress={onPress}
        style={styles.pickerButton}
      >
        <Text style={selectedName ? styles.pickerValue : styles.pickerPlaceholder}>
          {selectedName || placeholder}
        </Text>
        <ChevronDown size={18} color={colors.muted} />
      </Pressable>
    </>
  );
}

function OptionsModal({
  title,
  options,
  onSelect,
  onClose,
}: {
  title: string;
  options: PatientRegistrationOption[];
  onSelect: (option: PatientRegistrationOption) => void;
  onClose: () => void;
}) {
  return (
    <Modal
      animationType="slide"
      onRequestClose={onClose}
      transparent
      visible
    >
      <View style={styles.modalBackdrop}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr("Закрыть список")}
          onPress={onClose}
          style={styles.modalDismiss}
        />
        <View style={styles.modalCard}>
          <Text style={styles.modalTitle}>{title}</Text>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            bounces={false}
            overScrollMode="never"
            showsVerticalScrollIndicator={false}
          >
            {options.map((option) => (
              <Pressable
                accessibilityRole="button"
                key={option.id}
                onPress={() => onSelect(option)}
                style={({ pressed }) => [
                  styles.modalOption,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.modalOptionText}>{option.name}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export default function PatientRegistrationPage({
  onBack,
}: PatientRegistrationPageProps) {
  const [options, setOptions] = useState<PatientRegistrationOptions | null>(null);
  const [isLoadingOptions, setIsLoadingOptions] = useState(true);
  const [optionsError, setOptionsError] = useState('');
  const [optionsReloadKey, setOptionsReloadKey] = useState(0);
  const [activePicker, setActivePicker] = useState<PickerKey | null>(null);
  const [branchId, setBranchId] = useState<number | null>(null);
  const [countryId, setCountryId] = useState<number | null>(null);
  const [sourceId, setSourceId] = useState<number | null>(null);
  const [fullName, setFullName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [sex, setSex] = useState<Sex | null>(null);
  const [phone, setPhone] = useState('');
  const [isResident, setIsResident] = useState(true);
  const [iin, setIin] = useState('');
  const [passport, setPassport] = useState('');
  const [address, setAddress] = useState('');
  const [flat, setFlat] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [patientId, setPatientId] = useState<number | null>(null);
  const [patientWasFound, setPatientWasFound] = useState(false);

  useEffect(() => {
    let active = true;
    getPatientRegistrationOptions()
      .then((loadedOptions) => {
        if (!active) return;
        setOptions(loadedOptions);
        if (
          loadedOptions.branches.length === 0 ||
          loadedOptions.countries.length === 0 ||
          loadedOptions.sources.length === 0
        ) {
          setOptionsError(tr('Справочники для регистрации пока недоступны.'));
          return;
        }
        if (loadedOptions.branches.length === 1) {
          setBranchId(loadedOptions.branches[0].id);
        }
        if (loadedOptions.countries.length === 1) {
          setCountryId(loadedOptions.countries[0].id);
        }
        if (loadedOptions.sources.length === 1) {
          setSourceId(loadedOptions.sources[0].id);
        }
      })
      .catch((error: unknown) => {
        if (!active) return;
        setOptionsError(
          error instanceof Error ? error.message : tr('Не удалось загрузить справочники.')
        );
      })
      .finally(() => {
        if (active) setIsLoadingOptions(false);
      });
    return () => {
      active = false;
    };
  }, [optionsReloadKey]);

  const selectedCountry: PatientCountryOption | undefined =
    options?.countries.find((country) => country.id === countryId);

  function getPickerOptions(): PatientRegistrationOption[] {
    if (!options) return [];
    if (activePicker === 'branch') return options.branches;
    if (activePicker === 'country') return options.countries;
    if (activePicker === 'source') return options.sources;
    return [];
  }

  function selectOption(option: PatientRegistrationOption) {
    if (activePicker === 'branch') setBranchId(option.id);
    if (activePicker === 'country') setCountryId(option.id);
    if (activePicker === 'source') setSourceId(option.id);
    setActivePicker(null);
  }

  function validateForm(): boolean {
    const digitsOnlyPhone = phone.replace(/\D/g, '');
    const countryPrefix = selectedCountry?.prefix.replace(/\D/g, '') ?? '';
    if (!branchId || !countryId || !sourceId) {
      setErrorMessage(tr('Выберите филиал, страну и источник пациента.'));
      return false;
    }
    if (fullName.trim().length < 2) {
      setErrorMessage(tr('Укажите ФИО пациента.'));
      return false;
    }
    if (!isValidDateOfBirth(dateOfBirth.trim())) {
      setErrorMessage(tr('Укажите дату рождения в формате ДД.ММ.ГГГГ.'));
      return false;
    }
    if (!sex) {
      setErrorMessage(tr('Выберите пол пациента.'));
      return false;
    }
    if (!countryPrefix || !digitsOnlyPhone.startsWith(countryPrefix)) {
      setErrorMessage(
        `Введите полный номер телефона, начиная с кода страны ${selectedCountry?.prefix || ''}.`
      );
      return false;
    }
    if (isResident && iin.replace(/\D/g, '').length !== 12) {
      setErrorMessage(tr('ИИН резидента должен содержать 12 цифр.'));
      return false;
    }
    if (!isResident && !passport.trim()) {
      setErrorMessage(tr('Укажите номер паспорта.'));
      return false;
    }
    setErrorMessage('');
    return true;
  }

  async function handleSubmit() {
    if (
      isSubmitting ||
      !validateForm() ||
      !branchId ||
      !countryId ||
      !sourceId ||
      !sex
    ) {
      return;
    }
    setIsSubmitting(true);
    setErrorMessage('');
    try {
      const input: CreatePatientInput = {
        branch_id: branchId,
        source: sourceId,
        country_id: countryId,
        cl_name: fullName.trim(),
        cl_dob: dateOfBirth.trim(),
        cl_sex: sex,
        cl_phone: phone.replace(/\D/g, ''),
        cl_resident: isResident ? 1 : 0,
        ...(isResident
          ? { cl_iin: iin.replace(/\D/g, '') }
          : { cl_passport: passport.trim() }),
        ...(address.trim() ? { rec_address: address.trim() } : {}),
        ...(flat.trim() ? { rec_client_flat: flat.trim() } : {}),
      };
      if (isResident) {
        const existing = await findPatientByIin(iin.replace(/\D/g, ''));
        if (existing) {
          setPatientId(existing.id);
          setPatientWasFound(true);
          return;
        }
      }
      const created = await createPatient(input);
      setPatientId(created.id);
      setPatientWasFound(false);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : tr('Не удалось оформить карточку пациента.')
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  const pickerOptions = getPickerOptions();
  const pickerTitle = activePicker === 'branch'
    ? tr('Выберите филиал')
    : activePicker === 'country'
      ? tr('Выберите страну')
      : tr('Выберите источник пациента');

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        bounces={false}
        overScrollMode="never"
        showsVerticalScrollIndicator={false}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr("Назад")}
          onPress={onBack}
          style={styles.backButton}
        >
          <ArrowLeft size={22} color={colors.text} />
        </Pressable>

        {patientId !== null ? (
          <View style={styles.successCard}>
            <Text style={styles.title}>
              {patientWasFound ? tr('Карточка найдена') : tr('Карточка оформлена')}
            </Text>
            <Text style={styles.subtitle}>
              {patientWasFound
                ? tr('В MY-DOC уже есть карточка с таким ИИН.')
                : isResident
                  ? tr('MY-DOC создал карточку пациента или вернул существующую по ИИН.')
                  : tr('MY-DOC создал карточку пациента.')}
            </Text>
            <Text style={styles.successId}>{tr("ID пациента:")} {patientId}</Text>
            <Text style={styles.notice}>
              Это не создаёт пароль или аккаунт для входа. Авторизация через
              предоставленный MY-DOC API не поддерживается.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={onBack}
              style={({ pressed }) => [
                styles.submitButton,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.submitButtonText}>{tr("Готово")}</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <Text style={styles.title}>{tr("Регистрация пациента")}</Text>
            <Text style={styles.subtitle}>
              {tr("Заполните данные для создания карточки пациента в MY-DOC.")}
            </Text>

            {isLoadingOptions ? (
              <View style={styles.loading}>
                <ActivityIndicator color={colors.accent} />
                <Text style={styles.loadingText}>{tr("Загружаем справочники...")}</Text>
              </View>
            ) : optionsError ? (
              <View style={styles.errorCard}>
                <Text style={styles.errorText}>{optionsError}</Text>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setOptions(null);
                    setOptionsError('');
                    setIsLoadingOptions(true);
                    setOptionsReloadKey((key) => key + 1);
                  }}
                  style={styles.retryButton}
                >
                  <Text style={styles.retryButtonText}>{tr("Загрузить снова")}</Text>
                </Pressable>
              </View>
            ) : (
              <>
                <RegistrationPicker
                  title={tr("Филиал")}
                  placeholder={tr("Выберите филиал")}
                  options={options?.branches ?? []}
                  selectedId={branchId}
                  onPress={() => setActivePicker('branch')}
                />
                <RegistrationPicker
                  title={tr("Страна")}
                  placeholder={tr("Выберите страну")}
                  options={options?.countries ?? []}
                  selectedId={countryId}
                  onPress={() => setActivePicker('country')}
                />
                <RegistrationPicker
                  title={tr("Источник пациента")}
                  placeholder={tr("Выберите источник")}
                  options={options?.sources ?? []}
                  selectedId={sourceId}
                  onPress={() => setActivePicker('source')}
                />

                <Text style={styles.label}>{tr("ФИО")}</Text>
                <TextInput
                  autoCapitalize="words"
                  maxLength={200}
                  onChangeText={setFullName}
                  placeholder={tr("Имя и фамилия")}
                  placeholderTextColor={colors.muted}
                  style={styles.textInput}
                  value={fullName}
                />

                <Text style={styles.label}>{tr("Дата рождения")}</Text>
                <TextInput
                  keyboardType="default"
                  maxLength={10}
                  onChangeText={setDateOfBirth}
                  placeholder={tr("ДД.ММ.ГГГГ")}
                  placeholderTextColor={colors.muted}
                  style={styles.textInput}
                  value={dateOfBirth}
                />

                <Text style={styles.label}>{tr("Пол")}</Text>
                <View style={styles.segmentedControl}>
                  {([
                    { label: tr('Женский'), value: '0' },
                    { label: tr('Мужской'), value: '1' },
                  ] as const).map((option) => (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ selected: sex === option.value }}
                      key={option.value}
                      onPress={() => setSex(option.value)}
                      style={[
                        styles.segment,
                        sex === option.value && styles.segmentActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.segmentText,
                          sex === option.value && styles.segmentTextActive,
                        ]}
                      >
                        {option.label}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <Text style={styles.label}>{tr("Телефон")}</Text>
                <TextInput
                  autoComplete="tel"
                  keyboardType="phone-pad"
                  onChangeText={setPhone}
                  placeholder={
                    selectedCountry?.prefix
                      ? `${selectedCountry.prefix}...`
                      : tr('Введите номер с кодом страны')
                  }
                  placeholderTextColor={colors.muted}
                  style={styles.textInput}
                  textContentType="telephoneNumber"
                  value={phone}
                />
                <Text style={styles.fieldHint}>
                  {tr("Укажите цифры, включая код страны.")}
                  {selectedCountry?.mask ? ` Формат: ${selectedCountry.mask}` : ''}
                </Text>

                <Text style={styles.label}>{tr("Резидентство")}</Text>
                <View style={styles.segmentedControl}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: isResident }}
                    onPress={() => setIsResident(true)}
                    style={[styles.segment, isResident && styles.segmentActive]}
                  >
                    <Text style={[styles.segmentText, isResident && styles.segmentTextActive]}>
                      {tr("Резидент РК")}
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: !isResident }}
                    onPress={() => setIsResident(false)}
                    style={[styles.segment, !isResident && styles.segmentActive]}
                  >
                    <Text style={[styles.segmentText, !isResident && styles.segmentTextActive]}>
                      {tr("Нерезидент")}
                    </Text>
                  </Pressable>
                </View>

                {isResident ? (
                  <>
                    <Text style={styles.label}>{tr("ИИН")}</Text>
                    <TextInput
                      keyboardType="number-pad"
                      maxLength={12}
                      onChangeText={(value) => setIin(value.replace(/\D/g, '').slice(0, 12))}
                      placeholder={tr("12 цифр")}
                      placeholderTextColor={colors.muted}
                      style={styles.textInput}
                      value={iin}
                    />
                  </>
                ) : (
                  <>
                    <Text style={styles.label}>{tr("Номер паспорта")}</Text>
                    <TextInput
                      autoCapitalize="characters"
                      onChangeText={setPassport}
                      placeholder={tr("Введите номер паспорта")}
                      placeholderTextColor={colors.muted}
                      style={styles.textInput}
                      value={passport}
                    />
                  </>
                )}

                <Text style={styles.label}>{tr("Адрес (необязательно)")}</Text>
                <TextInput
                  onChangeText={setAddress}
                  placeholder={tr("Город, улица, дом")}
                  placeholderTextColor={colors.muted}
                  style={styles.textInput}
                  value={address}
                />

                <Text style={styles.label}>{tr("Квартира (необязательно)")}</Text>
                <TextInput
                  onChangeText={setFlat}
                  placeholder={tr("Номер квартиры")}
                  placeholderTextColor={colors.muted}
                  style={styles.textInput}
                  value={flat}
                />

                <Text style={styles.notice}>
                  Для резидента сначала проверяется наличие карточки по ИИН;
                  если её нет, отправляется POST. Для нерезидента используется
                  POST, поскольку API не описывает поиск по паспорту. Это не
                  создаёт пароль и не включает вход в приложение.
                </Text>
                {errorMessage ? (
                  <Text accessibilityRole="alert" style={styles.errorText}>
                    {errorMessage}
                  </Text>
                ) : null}

                <Pressable
                  accessibilityRole="button"
                  disabled={isSubmitting}
                  onPress={handleSubmit}
                  style={({ pressed }) => [
                    styles.submitButton,
                    (pressed || isSubmitting) && styles.pressed,
                  ]}
                >
                  {isSubmitting ? (
                    <ActivityIndicator color={colors.onAccent} />
                  ) : (
                    <Text style={styles.submitButtonText}>{tr("Создать карточку")}</Text>
                  )}
                </Pressable>
              </>
            )}
          </>
        )}
      </ScrollView>

      {activePicker ? (
        <OptionsModal
          onClose={() => setActivePicker(null)}
          onSelect={selectOption}
          options={pickerOptions}
          title={pickerTitle}
        />
      ) : null}
    </SafeAreaView>
  );
}
