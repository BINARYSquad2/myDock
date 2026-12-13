export type Order = {
  type: 'Курс' | 'Анализ' | 'Контроль' | 'Заметка';
  title: string;
  days: string;
  time: string;
};

export function parseOrders(plan: string): Order[] {
  return plan.split(/\r?\n/).filter(line => line.trim()).map(line => {
    const course = /^Курс:\s*([^|]+?)\s*\|\s*([1-9]\d?) (?:день|дня|дней)\s*\|\s*((?:[01]\d|2[0-3]):[0-5]\d)$/i.exec(line);
    if (course && course[1].trim() && Number(course[2]) <= 31) return { type: 'Курс', title: course[1], days: course[2], time: course[3] };
    const follow = /^(Анализ|Контроль):\s*([^|]+?)\s*\|\s*через ([1-9]\d{0,2}) (?:день|дня|дней)$/i.exec(line);
    if (follow && follow[2].trim() && Number(follow[3]) <= 365) return {
      type: /^анализ/i.test(follow[1]) ? 'Анализ' : 'Контроль', title: follow[2], days: follow[3], time: '',
    };
    return { type: 'Заметка', title: line, days: '', time: '' };
  });
}

function dayLabel(days: number) {
  const n = days % 100;
  if (n >= 11 && n <= 14) return 'дней';
  if (n % 10 === 1) return 'день';
  return [2, 3, 4].includes(n % 10) ? 'дня' : 'дней';
}

export function formatOrders(orders: Order[]) {
  if (!orders.length) throw new Error('Добавьте рекомендацию или назначение.');
  let total = 0;
  const result = orders.map(({ type, title, days, time }, i) => {
    const label = 'Пункт ' + (i + 1) + '. ';
    if (!title.trim() || /[\r\n]/.test(title)) throw new Error(label + 'Заполните название одной строкой.');
    const count = Number(days);
    total += type === 'Курс' ? count : 1;
    if (total > 100) throw new Error('В плане может быть до 100 действий.');
    if (type === 'Заметка') {
      if (parseOrders(title.trim())[0]?.type !== 'Заметка') throw new Error(label + 'Используйте поле курса, анализа или контроля.');
      return title.trim();
    }
    const max = type === 'Курс' ? 31 : 365;
    if (title.includes('|')) throw new Error(label + 'Уберите знак | из названия.');
    if (!/^[1-9]\d*$/.test(days) || count > max) throw new Error(label + 'Укажите срок от 1 до ' + max + ' дней.');
    const duration = days + ' ' + dayLabel(count);
    if (type !== 'Курс') return type + ': ' + title.trim() + ' | через ' + duration;
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error(label + 'Укажите время в формате ЧЧ:ММ.');
    return 'Курс: ' + title.trim() + ' | ' + duration + ' | ' + time;
  }).join('\n');
  if (result.length > 2000) throw new Error('Сократите назначения до 2000 символов.');
  return result;
}
