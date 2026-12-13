import { Platform } from 'react-native';
import {
  AndroidImportance, cancelScheduledNotificationAsync, getPermissionsAsync, requestPermissionsAsync,
  scheduleNotificationAsync, SchedulableTriggerInputTypes, setNotificationChannelAsync, setNotificationHandler,
} from 'expo-notifications';
import { reminderTime, type Task } from './carePlan';

const channelId = 'plan';
setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: false, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true,
  }),
});

export async function scheduleReminder(task: Task) {
  if (Platform.OS === 'android') {
    await setNotificationChannelAsync(channelId, {
      name: 'Напоминания MyDoc', importance: AndroidImportance.DEFAULT,
    });
  }
  let permission = await getPermissionsAsync();
  if (!permission.granted && permission.canAskAgain) permission = await requestPermissionsAsync();
  if (!permission.granted) throw new Error('Разрешите уведомления MyDoc в настройках телефона.');
  const date = reminderTime(task);
  if (date <= Date.now()) throw new Error('Время напоминания уже прошло.');
  return scheduleNotificationAsync({
    content: { title: 'MyDoc', body: 'Откройте приложение, чтобы свериться с планом.' },
    trigger: { type: SchedulableTriggerInputTypes.DATE, date: new Date(date), channelId },
  });
}

export const cancelReminder = (id: string) => cancelScheduledNotificationAsync(id);
