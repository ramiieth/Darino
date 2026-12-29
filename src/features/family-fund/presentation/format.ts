import { fmtTomanAmount, toEnDigits, toFaDigits } from '@/shared/utils/formatters';
import { formatGregorianIso, formatJalali, parseIsoToTs } from '@/shared/utils/jalali';

export { fmtTomanAmount, toFaDigits };

export const JALALI_MONTHS = [
  { value: '01', label: 'فروردین' },
  { value: '02', label: 'اردیبهشت' },
  { value: '03', label: 'خرداد' },
  { value: '04', label: 'تیر' },
  { value: '05', label: 'مرداد' },
  { value: '06', label: 'شهریور' },
  { value: '07', label: 'مهر' },
  { value: '08', label: 'آبان' },
  { value: '09', label: 'آذر' },
  { value: '10', label: 'دی' },
  { value: '11', label: 'بهمن' },
  { value: '12', label: 'اسفند' }
];

export function todayIso(): string {
  return formatGregorianIso(Date.now());
}

export function isoToTs(iso: string): number | null {
  return parseIsoToTs(iso);
}

export function tsToIso(ts: number | null): string {
  if (!ts) return todayIso();
  return formatGregorianIso(ts);
}

export function fmtIsoJalali(iso: string): string {
  const ts = parseIsoToTs(iso);
  return ts ? formatJalali(ts) : toFaDigits(iso);
}

export function fmtUsdt(amount: number | null | undefined, maxDecimals = 2): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return '—';
  const formatted = amount.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals
  });
  return `${toFaDigits(formatted)}\u00A0USDT`;
}

export function fmtTomanSigned(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return '—';
  const sign = amount > 0 ? '+' : amount < 0 ? '-' : '';
  return `${sign}${fmtTomanAmount(Math.abs(amount))}`;
}

/** تبدیل ورودی فارسی/انگلیسی با کاما به عدد معتبر */
export function parseNumericInput(raw: string): number {
  const cleaned = toEnDigits(raw).replace(/[,\s٬_]/g, '').replace(/٫/g, '.');
  if (!cleaned || cleaned === '-') return 0;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

/** کلاس مشترک کارت‌های ظریف دارینو */
export const hairlineCardClass =
  'rounded-2xl border border-white/80 bg-card/75 shadow-[0_1px_10px_rgba(15,23,42,0.03)] backdrop-blur-md dark:border-white/10 dark:bg-card/70';
