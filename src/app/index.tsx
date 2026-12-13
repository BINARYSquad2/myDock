import { router, Redirect } from 'expo-router';
import { useContext, useState } from 'react';
import WelcomePage from '../screens/WelcomePage';
import { Session } from '../navigation/session';
import { offline } from '../services/authService';

export default function Welcome() {
  const { role: activeRole, setRole } = useContext(Session);
  const [booking, setBooking] = useState(false);
  if (activeRole) return <Redirect href={booking ? "/appointment?first=1" : "/home"} />;
  const firstVisit = () => {
    if (!offline) return router.replace('/login?role=patient&book=1');
    setBooking(true);
    setRole('patient');
  };
  return <WelcomePage onLogin={() => router.replace('/roles')}
    onGuestAccess={() => router.replace('/roles?guest=1')}
    onFirstAppointment={firstVisit} />;
}
