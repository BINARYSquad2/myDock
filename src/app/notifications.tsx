import { useContext } from 'react';
import { Session } from '../navigation/session';
import { router, Redirect } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import NotificationsPage from '../screens/NotificationsPage';

export default function Notifications() {
  if (!useContext(Session).role) return <Redirect href="/" />;
  return <SafeAreaView style={{ flex: 1 }}><NotificationsPage onBack={() => router.back()} /></SafeAreaView>;
}
