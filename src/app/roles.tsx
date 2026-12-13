import { useContext } from 'react';
import { router, Redirect, useLocalSearchParams } from 'expo-router';
import { Session } from '../navigation/session';
import RoleSelectionPage from '../screens/RoleSelectionPage';

export default function Roles() {
  const { guest } = useLocalSearchParams();
  const { role: activeRole, setRole } = useContext(Session);
  if (activeRole) return <Redirect href="/home" />;
  return <RoleSelectionPage demoMode={guest === '1'} onBack={() => router.replace('/')}
    onSelectRole={role => {
      if (guest !== '1') return router.replace({ pathname: '/login', params: { role } });
      setRole(role);
    }} />;
}
