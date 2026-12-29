import { fmtTomanAmount, toEnDigits, toFaDigits } from '@/shared/utils/formatters';
import { formatGregorianIso, formatJalali, parseIsoToTs } from '@/shared/utils/jalali';

export { fmtTomanAmount, toFaDigits };

/** نشانه‌های جداسازی جهت یونیکد برای نمایش صحیح علامت + و - سمت چپ عدد در متن راست‌به‌چپ */
const RLI = '\u2067';
const LRI = '\u2066';
const PDI = '\u2069';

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
  return `${toFaDigits(formatted)}\u00A0تتر`;
}

/** نمایش علامت‌دار تتر با علامت همیشه در سمت چپ عدد (بدون برعکس‌شدن در RTL) */
export function fmtUsdtSigned(amount: number | null | undefined, maxDecimals = 2): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return '—';
  const abs = Math.abs(amount);
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals
  });
  const sign = amount > 0 ? '+' : amount < 0 ? '-' : '';
  return `${RLI}${LRI}${sign}${toFaDigits(formatted)}${PDI}\u00A0تتر${PDI}`;
}

/** نمایش علامت‌دار تومان با علامت همیشه در سمت چپ عدد (بدون برعکس‌شدن در RTL) */
export function fmtTomanSigned(amount: number | null | undefined): string {
  if (amount === null || amount === undefined || !Number.isFinite(amount)) return '—';
  const sign = amount > 0 ? '+' : amount < 0 ? '-' : '';
  const num = toFaDigits(Math.round(Math.abs(amount)).toLocaleString('en-US'));
  return `${RLI}${LRI}${sign}${num}${PDI}\u00A0تومان${PDI}`;
}

/** نمایش علامت‌دار درصد با علامت همیشه در سمت چپ عدد */
export function fmtPctSigned(pct: number | null | undefined, maxDecimals = 1): string {
  if (pct === null || pct === undefined || !Number.isFinite(pct)) return '—';
  const sign = pct > 0 ? '+' : pct < 0 ? '-' : '';
  const num = toFaDigits(Math.abs(pct).toLocaleString('en-US', { maximumFractionDigits: maxDecimals }));
  return `${LRI}${sign}${num}٪${PDI}`;
}

/** تبدیل ورودی فارسی/انگلیسی با کاما به عدد معتبر */
export function parseNumericInput(raw: string): number {
  const cleaned = toEnDigits(raw).replace(/[,\s٬_]/g, '').replace(/٫/g, '.');
  if (!cleaned || cleaned === '-') return 0;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

/** کلاس واحد کارت‌های شیشه‌ای با حاشیه سفید ظریف دورتادور برای نسخه PWA و وب */
export const whiteFrameCardClass =
  'min-w-0 rounded-2xl border border-white/95 bg-card/88 shadow-[0_2px_14px_rgba(15,23,42,0.045)] ring-1 ring-slate-900/[0.045] backdrop-blur-md dark:border-white/15 dark:bg-card/80 dark:shadow-[0_2px_16px_rgba(0,0,0,0.28)] dark:ring-white/[0.05]';

/** کلاس مشترک کارت‌های ظریف داخلی/ثانویه ماژول صندوق حمایتی */
export const hairlineCardClass =
  'min-w-0 rounded-2xl border border-white/85 bg-card/78 shadow-[0_1px_10px_rgba(15,23,42,0.03)] ring-1 ring-slate-900/[0.035] backdrop-blur-md dark:border-white/12 dark:bg-card/70 dark:ring-white/[0.04]';

/** پنل پیش‌نمایش عددی ظریف داخل مودال‌ها و ویزارد */
export const previewPanelClass =
  'rounded-xl border border-white/90 bg-surface-2/65 p-3 ring-1 ring-slate-900/[0.035] dark:border-white/10 dark:bg-surface-2/50 dark:ring-white/[0.04]';
