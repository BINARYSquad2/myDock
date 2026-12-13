import { router, Redirect, useLocalSearchParams } from 'expo-router';
import { useContext } from 'react';
import { setAuthSession } from '../services/authService';
import { Session } from '../navigation/session';
import LoginPage from '../screens/LoginPage';

export default function Login() {
  const { role, book } = useLocalSearchParams();
  const { role: activeRole, setRole } = useContext(Session);
  if (activeRole) return <Redirect href={book === '1' && activeRole === 'patient' ? '/appointment?first=1' : '/home'} />;
  return <LoginPage role={role === 'doctor' ? 'doctor' : 'patient'}
    onBack={() => router.replace('/roles')} onRegister={() => router.push('/register')}
    onSuccess={session => {
      if (session.token) setAuthSession(session);
      setRole(session.user.role);
    }} />;
}
