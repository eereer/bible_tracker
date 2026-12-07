const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isValidDateString(value: string): boolean {
  if (!DATE_PATTERN.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const parsed = new Date(y, m - 1, d);
  return (
    parsed.getFullYear() === y &&
    parsed.getMonth() === m - 1 &&
    parsed.getDate() === d
  );
}

export function formatLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayDateString(now: Date = new Date()): string {
  return formatLocalDate(now);
}

export function parseLocalDate(dateStr: string): Date {
  const [year, month, day] = dateStr.split('-').map(Number);
  return new Date(year, month - 1, day);
}

export function addDays(dateStr: string, delta: number): string {
  const date = parseLocalDate(dateStr);
  date.setDate(date.getDate() + delta);
  return formatLocalDate(date);
}

export function formatDisplayDate(dateStr: string, todayStr: string = getTodayDateString()): string {
  if (dateStr === 'prior') return 'Previously';
  if (!isValidDateString(dateStr)) return dateStr;
  if (dateStr === todayStr) return 'Today';
  if (dateStr === addDays(todayStr, 1)) return 'Tomorrow';
  if (dateStr === addDays(todayStr, -1)) return 'Yesterday';

  const date = parseLocalDate(dateStr);
  const currentYear = parseLocalDate(todayStr).getFullYear();
  const includeYear = date.getFullYear() !== currentYear;
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(includeYear ? { year: 'numeric' } : {}),
  });
}

export function formatShortWeekday(dateStr: string): string {
  if (!isValidDateString(dateStr)) return '';
  return parseLocalDate(dateStr).toLocaleDateString('en-US', { weekday: 'short' });
}

export function generateScheduleDates(
  startDate: string,
  count: number,
  daysOfWeek: number[]
): string[] {
  if (count <= 0) return [];
  const validStart = isValidDateString(startDate) ? startDate : getTodayDateString();
  const allowedSet = new Set(
    daysOfWeek.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
  );
  if (allowedSet.size === 0) {
    for (let i = 0; i < 7; i += 1) allowedSet.add(i);
  }

  const results: string[] = [];
  let cursor = parseLocalDate(validStart);

  while (results.length < count) {
    if (allowedSet.has(cursor.getDay())) {
      results.push(formatLocalDate(cursor));
    }
    cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 1);
  }

  return results;
}
