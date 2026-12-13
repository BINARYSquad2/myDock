import { useContext } from 'react';
import { Session } from '../navigation/session';
import { router, Redirect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import ServicesPage from '../screens/ServicesPage';

export default function Services() {
  if (useContext(Session).role !== 'patient') return <Redirect href="/" />;
  return <SafeAreaView style={{ flex: 1 }}><ServicesPage onBack={() => router.replace('/home')} /></SafeAreaView>;
}
