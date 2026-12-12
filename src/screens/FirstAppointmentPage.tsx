import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft } from 'lucide-react-native';
import { colors } from '../theme';
import styles from './styles/FirstAppointmentPage.styles';

type FirstAppointmentPageProps = {
  onBack: () => void;
};

type ChoiceCardProps = {
  title: string;
  detail?: string;
  selected: boolean;
  onPress: () => void;
};

const sexOptions = [
  { value: 'female', label: 'Женский' },
  { value: 'male', label: 'Мужской' },
] as const;

function ChoiceCard({ title, detail, selected, onPress }: ChoiceCardProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.choiceCard,
        selected && styles.choiceCardSelected,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.choiceText}>
        <Text style={styles.choiceTitle}>{title}</Text>
        {detail ? <Text style={styles.choiceDetail}>{detail}</Text> : null}
      </View>
      <View style={[styles.radio, selected && styles.radioSelected]}>
        {selected ? <View style={styles.radioDot} /> : null}
      </View>
    </Pressable>
  );
}

export default function FirstAppointmentPage({
  onBack,
}: FirstAppointmentPageProps) {
  const steps = ['Клиника', 'Услуга', 'Врач', 'Время', 'Данные', 'Проверка'];
  const clinics = [
    { title: 'Тестовый центр №1', detail: 'Алматы · филиал на Абая' },
    { title: 'Тестовый центр №2', detail: 'Алматы · филиал на Достык' },
  ];
  const services = [
    { title: 'Консультация терапевта', detail: 'Первичный приём · 30 минут' },
    { title: 'УЗИ брюшной полости', detail: 'Диагностика · 20 минут' },
    { title: 'Консультация кардиолога', detail: 'Первичный приём · 30 минут' },
  ];
  const doctors = [
    { title: 'Иванова Алия Сериковна', detail: 'Терапевт' },
    { title: 'Садыков Нурлан Ермекович', detail: 'Врач высшей категории' },
  ];
  const slots = [
    { title: '14 декабря · 10:30', detail: 'Понедельник' },
    { title: '15 декабря · 12:00', detail: 'Вторник' },
    { title: '16 декабря · 15:30', detail: 'Среда' },
  ];

  const [step, setStep] = useState(0);
  const [clinic, setClinic] = useState('');
  const [service, setService] = useState('');
  const [doctor, setDoctor] = useState('');
  const [slot, setSlot] = useState('');
  const [fullName, setFullName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [phone, setPhone] = useState('');
  const [sex, setSex] = useState<'male' | 'female' | ''>('');
  const [isResident, setIsResident] = useState(true);
  const [iin, setIin] = useState('');
  const [passport, setPassport] = useState('');
  const [error, setError] = useState('');

  const goBack = () => {
    if (step > 0) {
      setStep((current) => current - 1);
      setError('');
      return;
    }
    onBack();
  };

  const validateStep = () => {
    if (step === 0 && !clinic) return 'Выберите медицинский центр.';
    if (step === 1 && !service) return 'Выберите услугу.';
    if (step === 2 && !doctor) return 'Выберите врача.';
    if (step === 3 && !slot) return 'Выберите дату и время.';
    if (step === 4) {
      if (!fullName.trim()) return 'Укажите ФИО пациента.';
      if (!/^\d{2}\.\d{2}\.\d{4}$/.test(birthDate)) {
        return 'Введите дату рождения в формате ДД.ММ.ГГГГ.';
      }
      if (phone.replace(/\D/g, '').length !== 11) {
        return 'Введите номер телефона с кодом страны (+7 и 10 цифр).';
      }
      if (!sex) return 'Выберите пол пациента.';
      if (isResident && !/^\d{12}$/.test(iin)) {
        return 'ИИН должен содержать 12 цифр.';
      }
      if (!isResident && !passport.trim()) {
        return 'Укажите номер паспорта.';
      }
    }
    return '';
  };

  const continueFlow = () => {
    const validationError = validateStep();
    if (validationError) {
      setError(validationError);
      return;
    }

    setError('');
    if (step < steps.length - 1) {
      setStep((current) => current + 1);
      return;
    }

    Alert.alert(
      'Демонстрационный режим',
      'Запись не отправлена и не сохранена: интеграция с API MyDoc ещё не подключена.',
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Назад"
          onPress={goBack}
          style={styles.backButton}
        >
          <ArrowLeft size={22} color={colors.text} />
        </Pressable>
        <View style={styles.header}>
          <Text style={styles.title}>Первая запись</Text>
          <Text style={styles.stepCount}>
            Шаг {step + 1} из {steps.length}
          </Text>
        </View>
        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              { width: `${((step + 1) / steps.length) * 100}%` },
            ]}
          />
        </View>
        <View style={styles.demoBanner}>
          <Text style={styles.demoBannerText}>
            Демонстрация · данные клиник и расписания примерные
          </Text>
        </View>

        {step === 0 ? (
          <>
            <Text style={styles.stepTitle}>Выберите медицинский центр</Text>
            <Text style={styles.stepDescription}>
              В MyDoc можно будет переключаться между подключёнными клиниками.
            </Text>
            {clinics.map((item) => (
              <ChoiceCard
                key={item.title}
                title={item.title}
                detail={item.detail}
                selected={clinic === item.title}
                onPress={() => setClinic(item.title)}
              />
            ))}
          </>
        ) : null}

        {step === 1 ? (
          <>
            <Text style={styles.stepTitle}>Выберите услугу</Text>
            <Text style={styles.stepDescription}>
              Показываются примеры услуг для выбранной клиники.
            </Text>
            {services.map((item) => (
              <ChoiceCard
                key={item.title}
                title={item.title}
                detail={item.detail}
                selected={service === item.title}
                onPress={() => setService(item.title)}
              />
            ))}
          </>
        ) : null}

        {step === 2 ? (
          <>
            <Text style={styles.stepTitle}>Выберите врача</Text>
            <Text style={styles.stepDescription}>
              Доступность специалистов в рабочей версии проверяется через MyDoc.
            </Text>
            {doctors.map((item) => (
              <ChoiceCard
                key={item.title}
                title={item.title}
                detail={item.detail}
                selected={doctor === item.title}
                onPress={() => setDoctor(item.title)}
              />
            ))}
          </>
        ) : null}

        {step === 3 ? (
          <>
            <Text style={styles.stepTitle}>Дата и время</Text>
            <Text style={styles.stepDescription}>
              Свободные интервалы в рабочей версии загружаются из MyDoc.
            </Text>
            {slots.map((item) => (
              <ChoiceCard
                key={item.title}
                title={item.title}
                detail={item.detail}
                selected={slot === item.title}
                onPress={() => setSlot(item.title)}
              />
            ))}
          </>
        ) : null}

        {step === 4 ? (
          <>
            <Text style={styles.stepTitle}>Данные пациента</Text>
            <Text style={styles.stepDescription}>
              MyDoc использует эти данные для поиска существующей карточки и
              предотвращения дублей.
            </Text>
            <Text style={styles.inputLabel}>ФИО полностью</Text>
            <TextInput
              accessibilityLabel="ФИО пациента"
              autoCapitalize="words"
              onChangeText={setFullName}
              placeholder="Имя, фамилия и отчество"
              placeholderTextColor={colors.muted}
              style={styles.textInput}
              value={fullName}
            />
            <Text style={styles.inputLabel}>Дата рождения</Text>
            <TextInput
              accessibilityLabel="Дата рождения"
              keyboardType="numbers-and-punctuation"
              onChangeText={setBirthDate}
              placeholder="ДД.ММ.ГГГГ"
              placeholderTextColor={colors.muted}
              style={styles.textInput}
              value={birthDate}
            />
            <Text style={styles.inputLabel}>Телефон WhatsApp</Text>
            <TextInput
              accessibilityLabel="Телефон пациента"
              autoComplete="tel"
              keyboardType="phone-pad"
              onChangeText={setPhone}
              placeholder="+7 7XX XXX XX XX"
              placeholderTextColor={colors.muted}
              style={styles.textInput}
              textContentType="telephoneNumber"
              value={phone}
            />
            <Text style={styles.inputLabel}>Пол</Text>
            <View style={styles.inlineOptions}>
              {sexOptions.map(({ value, label }) => (
                <Pressable
                  key={value}
                  accessibilityRole="button"
                  accessibilityState={{ selected: sex === value }}
                  onPress={() => setSex(value)}
                  style={[
                    styles.inlineOption,
                    sex === value && styles.inlineOptionSelected,
                  ]}
                >
                  <Text
                    style={[
                      styles.inlineOptionText,
                      sex === value && styles.inlineOptionTextSelected,
                    ]}
                  >
                    {label}
                  </Text>
                </Pressable>
              ))}
            </View>
            <Text style={styles.inputLabel}>Статус резидентства</Text>
            <View style={styles.inlineOptions}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: isResident }}
                onPress={() => setIsResident(true)}
                style={[
                  styles.inlineOption,
                  isResident && styles.inlineOptionSelected,
                ]}
              >
                <Text
                  style={[
                    styles.inlineOptionText,
                    isResident && styles.inlineOptionTextSelected,
                  ]}
                >
                  Резидент РК
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: !isResident }}
                onPress={() => setIsResident(false)}
                style={[
                  styles.inlineOption,
                  !isResident && styles.inlineOptionSelected,
                ]}
              >
                <Text
                  style={[
                    styles.inlineOptionText,
                    !isResident && styles.inlineOptionTextSelected,
                  ]}
                >
                  Нерезидент
                </Text>
              </Pressable>
            </View>
            <Text style={styles.inputLabel}>
              {isResident ? 'ИИН (12 цифр)' : 'Номер паспорта'}
            </Text>
            <TextInput
              accessibilityLabel={isResident ? 'ИИН' : 'Номер паспорта'}
              keyboardType={isResident ? 'number-pad' : 'default'}
              maxLength={isResident ? 12 : undefined}
              onChangeText={isResident ? setIin : setPassport}
              placeholder={
                isResident ? 'Введите ИИН' : 'Введите номер паспорта'
              }
              placeholderTextColor={colors.muted}
              style={styles.textInput}
              value={isResident ? iin : passport}
            />
            <Text style={styles.privacyNote}>
              В этом макете данные не отправляются и не сохраняются после выхода
              с экрана.
            </Text>
          </>
        ) : null}

        {step === 5 ? (
          <>
            <Text style={styles.stepTitle}>Проверьте запись</Text>
            <Text style={styles.stepDescription}>
              Демо-предпросмотр. Никаких данных в клинику ещё не отправлено.
            </Text>
            <View style={styles.summaryCard}>
              {[
                ['Клиника', clinic],
                ['Услуга', service],
                ['Врач', doctor],
                ['Время', slot],
                ['Пациент', fullName],
                ['Телефон', phone],
              ].map(([label, value]) => (
                <View key={label} style={styles.summaryRow}>
                  <Text style={styles.summaryLabel}>{label}</Text>
                  <Text style={styles.summaryValue}>{value}</Text>
                </View>
              ))}
            </View>
          </>
        ) : null}

        {error ? <Text style={styles.errorText}>{error}</Text> : null}
        <Pressable
          accessibilityRole="button"
          onPress={continueFlow}
          style={({ pressed }) => [
            styles.continueButton,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.continueButtonText}>
            {step === steps.length - 1 ? 'Подтвердить (демо)' : 'Продолжить'}
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

