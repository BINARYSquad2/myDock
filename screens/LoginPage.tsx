import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import {
  Pressable,
  SafeAreaView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { ArrowLeft } from 'lucide-react-native';
import type { Role } from './types';
import styles from './styles/LoginPage.styles';

type LoginPageProps = {
  role: Role;
  onBack: () => void;
  onRegister: () => void;
};

export default function LoginPage({ role, onBack, onRegister }: LoginPageProps) {
  const isDoctor = role === 'doctor';
  const [method, setMethod] = useState<'password' | 'code'>('password');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [notice, setNotice] = useState('');

  const requestCode = () => {
    if (!phone.trim()) {
      setNotice('Сначала введите номер телефона WhatsApp.');
      return;
    }
    setNotice('Отправка кода пока недоступна: API авторизации MyDoc не описан.');
  };

  const submit = () => {
    if (!phone.trim()) {
      setNotice('Введите номер телефона WhatsApp.');
      return;
    }
    if (method === 'password' && !password) {
      setNotice('Введите пароль.');
      return;
    }
    if (method === 'code' && !code.trim()) {
      setNotice('Введите одноразовый код.');
      return;
    }
    setNotice(
      'Вход пока не подключён: в переданной API-спецификации нет метода авторизации пользователя.',
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="dark" />
      <View style={styles.content}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Назад"
          onPress={onBack}
          style={styles.backButton}
        >
          <ArrowLeft size={22} color="#25334A" />
        </Pressable>
        <Text style={styles.title}>
          {isDoctor ? 'Вход для врача' : 'Вход для пациента'}
        </Text>
        <Text style={styles.subtitle}>
          Используйте номер телефона, зарегистрированный в MyDoc и WhatsApp
        </Text>

        {isDoctor ? (
          <View style={styles.methodSwitch}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: method === 'password' }}
              onPress={() => {
                setMethod('password');
                setNotice('');
              }}
              style={[
                styles.methodOption,
                method === 'password' && styles.methodOptionActive,
              ]}
            >
              <Text
                style={[
                  styles.methodText,
                  method === 'password' && styles.methodTextActive,
                ]}
              >
                Пароль
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected: method === 'code' }}
              onPress={() => {
                setMethod('code');
                setNotice('');
              }}
              style={[
                styles.methodOption,
                method === 'code' && styles.methodOptionActive,
              ]}
            >
              <Text
                style={[
                  styles.methodText,
                  method === 'code' && styles.methodTextActive,
                ]}
              >
                Код WhatsApp
              </Text>
            </Pressable>
          </View>
        ) : null}

        <Text style={styles.inputLabel}>Номер телефона</Text>
        <TextInput
          accessibilityLabel="Номер телефона WhatsApp"
          autoComplete="tel"
          keyboardType="phone-pad"
          onChangeText={(value) => {
            setPhone(value);
            setNotice('');
          }}
          placeholder="+7 7XX XXX XX XX"
          placeholderTextColor="#9AA6B5"
          style={styles.textInput}
          textContentType="telephoneNumber"
          value={phone}
        />
        {method === 'password' ? (
          <>
            <Text style={styles.inputLabel}>Пароль</Text>
            <TextInput
              accessibilityLabel="Пароль"
              autoCapitalize="none"
              onChangeText={(value) => {
                setPassword(value);
                setNotice('');
              }}
              placeholder="Введите пароль"
              placeholderTextColor="#9AA6B5"
              secureTextEntry
              style={styles.textInput}
              textContentType="password"
              value={password}
            />
            {!isDoctor ? (
              <Text style={styles.helpText}>
                API MyDoc позволяет создать карточку пациента, но не аккаунт
                для входа. Для доступа обратитесь в клинику.
              </Text>
            ) : null}
          </>
        ) : (
          <>
            <Pressable
              accessibilityRole="button"
              onPress={requestCode}
              style={({ pressed }) => [
                styles.secondaryAction,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.secondaryActionText}>
                Получить код в WhatsApp
              </Text>
            </Pressable>
            <Text style={styles.inputLabel}>Одноразовый код</Text>
            <TextInput
              accessibilityLabel="Одноразовый код"
              autoComplete="one-time-code"
              keyboardType="number-pad"
              onChangeText={(value) => {
                setCode(value);
                setNotice('');
              }}
              placeholder="Введите код"
              placeholderTextColor="#9AA6B5"
              style={styles.textInput}
              textContentType="oneTimeCode"
              value={code}
            />
          </>
        )}
        {notice ? <Text style={styles.noticeText}>{notice}</Text> : null}
        {!isDoctor ? (
          <Pressable
            accessibilityRole="button"
            onPress={onRegister}
            style={({ pressed }) => [
              styles.secondaryAction,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.secondaryActionText}>Создать карточку пациента</Text>
          </Pressable>
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={submit}
          style={({ pressed }) => [
            styles.continueButton,
            pressed && styles.pressed,
          ]}
        >
          <Text style={styles.continueButtonText}>Войти</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}
