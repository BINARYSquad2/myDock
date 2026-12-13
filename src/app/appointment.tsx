import { useContext } from 'react';
import { router, Redirect, useLocalSearchParams } from 'expo-router';
import BookingScreen from '../screens/BookingScreen';
import { Session } from '../navigation/session';

export default function Appointment() {
  const { branchId, staffId, serviceId, date, first, resume } = useLocalSearchParams<{
    first?: string; resume?: string; branchId?: string; staffId?: string; serviceId?: string; date?: string;
  }>();
  const { role } = useContext(Session);
  return role === 'patient' ? <BookingScreen first={first === '1'} resumeDraft={resume === '1'} initialBranch={branchId} initialService={serviceId} initialStaff={staffId}
    followUp={branchId && staffId && serviceId && date && /^\d{4}-\d{2}-\d{2}$/.test(date)
      ? { branchId, staffId, serviceId, date } : undefined} onBack={() => router.replace('/home?tab=Visits')} /> : <Redirect href="/" />;
}
