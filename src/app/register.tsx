import { testStand } from '../services/apiBase';
import { router, Redirect } from 'expo-router';
import { offline } from '../services/authService';
import { useContext } from 'react';
import { Session } from '../navigation/session';
import PatientRegistrationPage from '../screens/PatientRegistrationPage';

export default function Register() {
  if (useContext(Session).role) return <Redirect href="/home" />;
  return offline || testStand ? <Redirect href="/" /> : <PatientRegistrationPage onBack={() => router.back()} />;
}
