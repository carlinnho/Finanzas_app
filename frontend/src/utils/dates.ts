export const MONTH_NAMES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
] as const;

export const MONTH_SHORT_NAMES = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
] as const;

export const WEEKDAY_SHORT_NAMES = ['Lu', 'Ma', 'Mi', 'Ju', 'Vi', 'Sá', 'Do'] as const;

export function daysInMonth(year: number, month: number): number {
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return days[month - 1] ?? 0;
}

export function isValidDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1 || month < 1 || month > 12 || day < 1) return false;
  return day <= daysInMonth(year, month);
}

export function isValidPeriod(value: string): boolean {
  const match = /^(\d{4})-(\d{2})$/.exec(value);
  return Boolean(match && Number(match[1]) > 0 && Number(match[2]) >= 1 && Number(match[2]) <= 12);
}

export function parseDateParts(value: string): { year: number; month: number; day: number } | null {
  if (!isValidDate(value)) return null;
  return {
    year: Number(value.slice(0, 4)),
    month: Number(value.slice(5, 7)),
    day: Number(value.slice(8, 10)),
  };
}

export function parsePeriodParts(value: string): { year: number; month: number } | null {
  if (!isValidPeriod(value)) return null;
  return {
    year: Number(value.slice(0, 4)),
    month: Number(value.slice(5, 7)),
  };
}

export function formatDateISO(year: number, month: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function formatPeriodISO(year: number, month: number): string {
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;
}

export function firstWeekdayMonday(year: number, month: number): number {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, 1);
  return (date.getUTCDay() + 6) % 7;
}

export function buildMonthGrid(year: number, month: number): (number | null)[] {
  const leading = firstWeekdayMonday(year, month);
  const total = daysInMonth(year, month);
  const cells: (number | null)[] = Array.from({ length: leading }, () => null);
  for (let day = 1; day <= total; day += 1) {
    cells.push(day);
  }
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }
  return cells;
}

export function todayLocal(): string {
  const date = new Date();
  const year = date.getFullYear().toString().padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function currentPeriod(): string {
  return todayLocal().slice(0, 7);
}

export function nextPeriod(period: string): string {
  if (!isValidPeriod(period)) throw new Error('Periodo inválido.');
  const [year, month] = period.split('-').map(Number);
  if (year === 9999 && month === 12) throw new Error('Periodo fuera de rango.');
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  return formatPeriodISO(nextYear, nextMonth);
}

export function previousPeriod(period: string): string {
  if (!isValidPeriod(period)) throw new Error('Periodo inválido.');
  const [year, month] = period.split('-').map(Number);
  if (year === 1 && month === 1) throw new Error('Periodo fuera de rango.');
  const previousYear = month === 1 ? year - 1 : year;
  const previousMonth = month === 1 ? 12 : month - 1;
  return formatPeriodISO(previousYear, previousMonth);
}

export function periodLabel(period: string): string {
  if (!isValidPeriod(period)) return period;
  const [year, month] = period.split('-').map(Number);
  return `${MONTH_NAMES[month - 1]} ${year}`;
}

export function shortPeriodLabel(period: string): string {
  if (!isValidPeriod(period)) return period;
  const [year, month] = period.split('-').map(Number);
  const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  return `${months[month - 1]} ${year}`;
}

export function shortDate(value: string): string {
  if (!isValidDate(value)) return value;
  const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  return `${value.slice(8, 10)} ${months[Number(value.slice(5, 7)) - 1]}`;
}

export function formatDisplayDate(value: string): string {
  if (!isValidDate(value)) return value;
  const months = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const day = Number(value.slice(8, 10));
  const month = months[Number(value.slice(5, 7)) - 1];
  const year = value.slice(0, 4);
  return `${day} ${month} ${year}`;
}
