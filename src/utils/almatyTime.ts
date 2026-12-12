const ALMATY_OFFSET_MINUTES = 5 * 60;

export function getAlmatyDateIso(offsetDays = 0): string {
  const now = new Date(Date.now() + ALMATY_OFFSET_MINUTES * 60_000);
  const date = new Date(Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + offsetDays
  ));
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isPastAlmatySlot(dateStr: string, timeStr: string): boolean {
  const dateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  const timeMatch = /^(\d{1,2}):(\d{2})$/.exec(timeStr);
  if (!dateMatch || !timeMatch) return true;

  const [, year, month, day] = dateMatch;
  const [, hours, minutes] = timeMatch;
  const slot = new Date(Date.UTC(
    Number(year),
    Number(month) - 1,
    Number(day),
    Number(hours) - 5,
    Number(minutes)
  ));
  return slot.getTime() <= Date.now();
}
