import { tr } from '../i18n';
import { testStand } from '../services/apiBase';
import { useEffect, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowLeft } from 'lucide-react-native';
import { colors } from '../theme';
import {
  loginWithPassword,
  offline,
  requestDoctorOTP,
  verifyDoctorOTP,
} from '../services/authService';
import type { AuthSession } from '../services/authService';
import type { Role } from './types';
import styles from './styles/LoginPage.styles';

type LoginPageProps = {
  role: Role;
  onBack: () => void;
  onSuccess: (session: AuthSession) => void;
  onRegister: () => void;
};

type LoginMode = 'login' | 'recovery';
type DoctorLoginMethod = 'password' | 'otp';

export default function LoginPage({
  role,
  onBack,
  onSuccess,
  onRegister,
}: LoginPageProps) {
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);
  const [mode, setMode] = useState<LoginMode>('login');
  const [phone, setPhone] = useState(offline ? '77771234567' : '');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [notice, setNotice] = useState('');
  const [doctorLoginMethod, setDoctorLoginMethod] =
    useState<DoctorLoginMethod>('password');
  const [otpChallengeId, setOtpChallengeId] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const changeMode = (nextMode: LoginMode) => {
    setMode(nextMode);
    setNotice('');
  };

  const validPhone = () => {
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 15) {
      setNotice(tr('Введите номер WhatsApp с кодом страны.'));
      return false;
    }
    return true;
  };

  const submitLogin = async () => {
    if (!validPhone()) {
      return;
    }
    if (role === 'doctor' && doctorLoginMethod === 'otp') {
      if (!otpChallengeId) {
        setNotice(tr('Сначала запросите код для входа.'));
        return;
      }
      if (!/^\d{6}$/.test(code)) {
        setNotice(tr('Введите 6-значный код.'));
        return;
      }
    } else if (!password) {
      setNotice(tr('Введите пароль.'));
      return;
    }

    setIsSubmitting(true);
    setNotice('');
    try {
      const session = role === 'doctor' && doctorLoginMethod === 'otp'
        ? await verifyDoctorOTP(otpChallengeId, code)
        : await loginWithPassword(phone, password, role);
      if (active.current) onSuccess(session);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : tr('Не удалось войти.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const sendDoctorOTP = async () => {
    if (!validPhone()) {
      return;
    }
    setIsSubmitting(true);
    setNotice('');
    try {
      const challenge = await requestDoctorOTP(phone);
      setOtpChallengeId(challenge.challengeId);
      setCode('');
      setNotice(tr('Код отправлен в WhatsApp. Он действует 5 минут.'));
    } catch (error) {
      setNotice(error instanceof Error ? error.message : tr('Не удалось отправить код.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const requestRecoveryCode = () => {
    if (!validPhone()) {
      return;
    }
    setNotice(tr('Сброс пароля пока недоступен в локальном режиме входа.'));
  };

  const submitRecovery = () => {
    if (!validPhone()) {
      return;
    }
    if (!/^\d{6}$/.test(code)) {
      setNotice(tr('Введите 6-значный код.'));
      return;
    }
    if (newPassword.length < 8) {
      setNotice(tr('Новый пароль должен содержать не менее 8 символов.'));
      return;
    }
    if (newPassword !== confirmPassword) {
      setNotice(tr('Пароли не совпадают.'));
      return;
    }
    setNotice(tr('Сброс пароля пока недоступен в локальном режиме входа.'));
  };

  const isRecovery = mode === 'recovery';

  return (
    <SafeAreaView edges={['top']} style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        bounces={false}
        overScrollMode="never"
        showsVerticalScrollIndicator={false}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={tr("Назад")}
          disabled={isSubmitting}
          onPress={isRecovery ? () => changeMode('login') : onBack}
          style={({ pressed }) => [
            styles.backButton,
            pressed && styles.pressed,
          ]}
        >
          <ArrowLeft size={20} color={colors.text} />
        </Pressable>

        <View style={styles.heading}>
          <Text style={styles.eyebrow}>MyDoc</Text>
          <Text style={styles.title}>
            {isRecovery
              ? tr('Восстановление пароля')
              : role === 'doctor'
                ? tr('Вход для врача')
                : tr('Вход для пациента')}
          </Text>
          <Text style={styles.subtitle}>
            {isRecovery
              ? tr('Укажите номер телефона, привязанный к аккаунту')
              : offline ? tr('Демо · 77771234567 · пароль demo2026') : testStand ? tr('Стенд MyDoc · локальный вход. Введите тестовый номер и пароль приложения.') : tr('Войдите по номеру WhatsApp и паролю')}
          </Text>
        </View>

        {isRecovery ? (
          <View style={styles.form}>
            <Text style={styles.inputLabel}>{tr("Номер телефона")}</Text>
            <TextInput
              accessibilityLabel={tr("Номер телефона для восстановления пароля")}
              autoComplete="tel"
              keyboardType="phone-pad"
              onChangeText={(value) => {
                setPhone(value);
                setNotice('');
              }}
              placeholder="+7 700 000 00 00"
              placeholderTextColor={colors.muted}
              style={styles.textInput}
              textContentType="telephoneNumber"
              value={phone}
            />

            <Pressable
              accessibilityRole="button"
              onPress={requestRecoveryCode}
              style={({ pressed }) => [
                styles.secondaryAction,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.secondaryActionText}>
                {tr("Отправить 6-значный код")}
              </Text>
            </Pressable>

            <Text style={styles.inputLabel}>{tr("Код подтверждения")}</Text>
            <TextInput
              accessibilityLabel={tr("6-значный код подтверждения")}
              autoComplete="one-time-code"
              keyboardType="number-pad"
              maxLength={6}
              onChangeText={(value) => {
                setCode(value.replace(/\D/g, '').slice(0, 6));
                setNotice('');
              }}
              placeholder={tr("Введите 6 цифр")}
              placeholderTextColor={colors.muted}
              style={styles.textInput}
              textContentType="oneTimeCode"
              value={code}
            />

            <Text style={styles.inputLabel}>{tr("Новый пароль")}</Text>
            <TextInput
              accessibilityLabel={tr("Новый пароль")}
              autoCapitalize="none"
              onChangeText={(value) => {
                setNewPassword(value);
                setNotice('');
              }}
              placeholder={tr("Не менее 8 символов")}
              placeholderTextColor={colors.muted}
              secureTextEntry
              style={styles.textInput}
              textContentType="newPassword"
              value={newPassword}
            />

            <Text style={styles.inputLabel}>{tr("Повторите пароль")}</Text>
            <TextInput
              accessibilityLabel={tr("Подтверждение нового пароля")}
              autoCapitalize="none"
              onChangeText={(value) => {
                setConfirmPassword(value);
                setNotice('');
              }}
              placeholder={tr("Повторите новый пароль")}
              placeholderTextColor={colors.muted}
              secureTextEntry
              style={styles.textInput}
              textContentType="newPassword"
              value={confirmPassword}
            />
          </View>
        ) : (
          <View style={styles.form}>
            <Text style={styles.inputLabel}>{tr("Номер телефона WhatsApp")}</Text>
            <TextInput
              accessibilityLabel={tr("Номер телефона WhatsApp")}
              autoComplete="tel"
              keyboardType="phone-pad"
              maxLength={24}
              onChangeText={(value) => {
                setPhone(value);
                setNotice('');
              }}
              placeholder="+7 700 000 00 00"
              placeholderTextColor={colors.muted}
              style={styles.textInput}
              textContentType="telephoneNumber"
              value={phone}
            />

            {!offline && !testStand && role === 'doctor' ? (
              <View style={styles.loginMethod}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: doctorLoginMethod === 'password' }}
                  onPress={() => {
                    setDoctorLoginMethod('password');
                    setOtpChallengeId('');
                    setNotice('');
                  }}
                  style={[
                    styles.loginMethodButton,
                    doctorLoginMethod === 'password' && styles.loginMethodActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.loginMethodText,
                      doctorLoginMethod === 'password' && styles.loginMethodTextActive,
                    ]}
                  >
                    {tr("Пароль")}
                  </Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ selected: doctorLoginMethod === 'otp' }}
                  onPress={() => {
                    setDoctorLoginMethod('otp');
                    setOtpChallengeId('');
                    setNotice('');
                  }}
                  style={[
                    styles.loginMethodButton,
                    doctorLoginMethod === 'otp' && styles.loginMethodActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.loginMethodText,
                      doctorLoginMethod === 'otp' && styles.loginMethodTextActive,
                    ]}
                  >
                    {tr("Код WhatsApp")}
                  </Text>
                </Pressable>
              </View>
            ) : null}

            {role === 'doctor' && doctorLoginMethod === 'otp' ? (
              <>
                {otpChallengeId ? (
                  <>
                    <Text style={styles.inputLabel}>{tr("Код из WhatsApp")}</Text>
                    <TextInput
                      accessibilityLabel={tr("6-значный код из WhatsApp")}
                      autoComplete="one-time-code"
                      keyboardType="number-pad"
                      maxLength={6}
                      onChangeText={(value) => {
                        setCode(value.replace(/\D/g, '').slice(0, 6));
                        setNotice('');
                      }}
                      placeholder={tr("Введите 6 цифр")}
                      placeholderTextColor={colors.muted}
                      style={styles.textInput}
                      textContentType="oneTimeCode"
                      value={code}
                    />
                    <Pressable
                      accessibilityRole="button"
                      disabled={isSubmitting}
                      onPress={sendDoctorOTP}
                      style={({ pressed }) => [
                        styles.secondaryAction,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text style={styles.secondaryActionText}>{tr("Отправить код повторно")}</Text>
                    </Pressable>
                  </>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    disabled={isSubmitting}
                    onPress={sendDoctorOTP}
                    style={({ pressed }) => [
                      styles.secondaryAction,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={styles.secondaryActionText}>
                      {tr("Отправить код в WhatsApp")}
                    </Text>
                  </Pressable>
                )}
              </>
            ) : (
              <>
                <Text style={styles.inputLabel}>{tr("Пароль")}</Text>
                <TextInput
                  accessibilityLabel={tr("Пароль")}
                  autoCapitalize="none"
                  onChangeText={(value) => {
                    setPassword(value);
                    setNotice('');
                  }}
                  placeholder={tr("Введите пароль")}
                  placeholderTextColor={colors.muted}
                  secureTextEntry
                  style={styles.textInput}
                  textContentType="password"
                  value={password}
                />
                {!offline && !testStand && role === 'patient' ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => changeMode('recovery')}
                    style={({ pressed }) => [
                      styles.forgotPassword,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={styles.forgotPasswordText}>{tr("Забыли пароль?")}</Text>
                  </Pressable>
                ) : null}
              </>
            )}
          </View>
        )}

        {notice ? (
          <Text accessibilityRole="alert" style={styles.noticeText}>
            {notice}
          </Text>
        ) : null}

        <Pressable
          accessibilityRole="button"
          disabled={isSubmitting}
          onPress={isRecovery ? submitRecovery : submitLogin}
          style={({ pressed }) => [
            styles.primaryButton,
            isSubmitting && styles.disabledButton,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.primaryButtonText}>
            {isRecovery
              ? tr('Сохранить новый пароль')
              : role === 'doctor' && doctorLoginMethod === 'otp'
                ? tr('Подтвердить код')
                : tr('Войти')}
          </Text>
        </Pressable>

        {!offline && !testStand && !isRecovery && role === 'patient' && (
          <Pressable
            accessibilityRole="button"
            disabled={isSubmitting}
            onPress={onRegister}
            style={({ pressed }) => [
              styles.registerLink,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.registerLinkText}>
              {tr("Нет карточки пациента? Зарегистрироваться")}
            </Text>
          </Pressable>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
