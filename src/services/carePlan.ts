import { parseOrders } from './protocolOrders';
import type { ProfileVisit } from '../types/profile';

export const examplePlan = [
  'Курс: Демо-препарат | 3 дня | 20:00',
  'Анализ: Контрольный анализ | через 7 дней',
  'Контроль: Повторный приём | через 14 дней',
].join('\n');

export type Task = {
  id: string;
  kind: 'course' | 'lab' | 'visit' | 'note';
  title: string;
  day?: string;
  time?: string;
  detail?: string;
};

function plusDays(day: string, days: number) {
  const date = new Date(day + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function tasksFor(visit: ProfileVisit): Task[] {
  const protocol = visit.protocol;
  if (!protocol) return [];
  const start = protocol.start ?? visit.date.split('.').reverse().join('-');
  const tasks: Task[] = [];
  for (const [index, line] of protocol.plan.split(/\r?\n/).entries()) {
    const title = line.trim();
    if (!title) continue;
    const id = String(index);
    // Only explicit template lines can create dated actions. Keep other text intact.
    const [order] = parseOrders(title);
    const days = Number(order.days);
    if (order.type === 'Курс' && tasks.length + days <= 100) {
      for (let i = 0; i < days; i++) {
        tasks.push({ id: id + '-' + i, kind: 'course', title: order.title, day: plusDays(start, i),
          time: order.time, detail: 'День ' + (i + 1) + ' из ' + days });
      }
    } else if (order.type === 'Анализ' || order.type === 'Контроль') {
      tasks.push({ id, kind: order.type === 'Контроль' ? 'visit' : 'lab',
        title: order.title, day: plusDays(start, days) });
    } else {
      tasks.push({ id, kind: 'note', title });
    }
  }
  return tasks.sort((a, b) => ((a.day ?? 'z') + (a.time ?? '')).localeCompare((b.day ?? 'z') + (b.time ?? '')));
}

export function reminderTime(task: Task) {
  return task.day ? Date.parse(task.day + 'T' + (task.time ?? '09:00') + ':00+05:00') : 0;
}
