import { useContext } from 'react';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Session } from '../navigation/session';
import { isDemo } from '../services/authService';
import ConsultationPage from '../screens/ConsultationPage';

export default function Consultation() {
  const { role } = useContext(Session);
  const { id } = useLocalSearchParams<{ id: string }>();
  if (role !== 'doctor' || !isDemo() || !id) return <Redirect href="/home"/>;
  return <ConsultationPage key={id} id={id} onClose={() => {
    if (router.canGoBack()) router.back();
    else router.replace('/home?tab=Visits');
  }}/>;
}
