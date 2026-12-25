/**
 * ============================================================
 *  موتور محاسبه «دفتر نسیه و چک (مدیریت مطالبات و ضرر خواب پول)»
 * ============================================================
 *  - محاسبه با decimal.js (بدون خطای ممیز شناور)
 *  - هم‌خوانی دقیق با منطق تقویم شمسی (چرخه ۳۳ سالهٔ کبیسه) و فرمول تنزیل مرکب
 *  - رفع خطاهای نسخهٔ اکسل:
 *    ۱. پشتیبانی واقعی از «چک صیادی»، «نسیه» و «سفته» (شماره چک/صیادی، نام بانک و وضعیت برگشتی)
 *    ۲. نمایش هم‌زمان «ضرر خواب پول تا امروز» و «ضرر پیش‌بینی‌شده تا سررسید» + «ارزش واقعی طلب به پول امروز»
 *    ۳. حذف باگ تفسیر درصد تورم (۲٪ دقیقاً ۲٪ است، نه ۲۰۰٪)
 *    ۴. نمایش شماره تماس و هشدار تداخل نام در جدول «جمع هر مشتری»
 *    ۵. اولویت‌بندی صف «پیگیری امروز» (چک برگشتی، سپس بیشترین روز تأخیر)
 */
import Decimal from 'decimal.js';
import { D, round12 } from './money';
import { isJalaliLeapYear, jalaliMonthDays, parseJalaliDate } from './installmentSales';

export type PaymentMethod = 'credit' | 'check' | 'promissory';

export type LedgerRowStatus =
  | 'settled'
  | 'overpaid'
  | 'bounced'
  | 'overdue'
  | 'due_today'
  | 'pending'
  | 'invalid';

export interface CreditLedgerItemInput {
  id: string;
  customerName: string;
  phone?: string;
  description?: string;
  paymentMethod: PaymentMethod;
  checkNumber?: string;
  bankName?: string;
  bounced?: boolean;
  invoiceAmount: number;
  paidAmount: number;
  saleDate: string;
  followUpDate: string;
}

export interface CreditLedgerInput {
  /** نرخ تورم سالانه (درصد، مثلاً 80 یعنی 80%) */
  annualInflationPercent: number;
  /** تاریخ مبنا (امروز) به فرمت شمسی YYYY/MM/DD؛ در صورت خالی بودن، تاریخ امروز سیستم استفاده می‌شود */
  referenceDate?: string;
  items: CreditLedgerItemInput[];
}

export interface EvaluatedLedgerRow extends CreditLedgerItemInput {
  remainingAmount: number;
  status: LedgerRowStatus;
  daysSinceSale: number;
  daysOverdue: number;
  daysUntilDue: number;
  /** هزینه جایگزینی اضافی از تاریخ فروش تا امروز (معادل فیلد سازگار قبلی inflationLossSoFar) */
  inflationLossSoFar: number;
  /** کاهش قدرت خرید فعلی مانده طلب (remainingAmount − realPresentValueToday) */
  purchasingPowerLossSoFar: number;
  /** هزینه جایگزینی اضافی برای حفظ همان قدرت خرید تا امروز */
  replacementCostExtraSoFar: number;
  /** ضرر خواب پول پیش‌بینی‌شده از فروش تا سررسید (یا امروز اگر سررسید گذشته باشد) */
  projectedTotalInflationLoss: number;
  /** ارزش واقعی مانده طلب به پول روز فروش (قدرت خرید فعلی طلب) */
  realPresentValueToday: number;
}

export interface CustomerLedgerSummary {
  key: string;
  customerName: string;
  phones: string[];
  hasMultiplePhones: boolean;
  invoiceCount: number;
  openCount: number;
  overdueCount: number;
  bouncedCount: number;
  totalInvoiceAmount: number;
  totalPaidAmount: number;
  totalRemainingAmount: number;
  totalInflationLossSoFar: number;
  totalProjectedInflationLoss: number;
}

export interface CreditLedgerResult {
  referenceDate: string;
  annualInflationPercent: number;
  totalReceivable: number;
  totalInvoiceAmount: number;
  totalPaidAmount: number;
  dueTodayCount: number;
  dueTodayAmount: number;
  overdueCount: number;
  overdueAmount: number;
  bouncedCount: number;
  bouncedAmount: number;
  checkRemainingAmount: number;
  creditRemainingAmount: number;
  totalInflationLossSoFar: number;
  /** جمع کاهش قدرت خرید فعلی مطالبات باز (remainingAmount − PV) */
  totalPurchasingPowerLossSoFar: number;
  /** جمع هزینه جایگزینی اضافی مطالبات باز */
  totalReplacementCostExtraSoFar: number;
  totalProjectedInflationLoss: number;
  totalRealPresentValueToday: number;
  rows: EvaluatedLedgerRow[];
  todayFollowUps: EvaluatedLedgerRow[];
  customerSummaries: CustomerLedgerSummary[];
}

/** تبدیل تاریخ شمسی (سال/ماه/روز) به شماره روز متوالی */
export function jalaliToSerial(y: number, m: number, d: number): number {
  let days = (y - 1) * 365;
  for (let yr = 1; yr < y; yr++) {
    if (isJalaliLeapYear(yr)) days += 1;
  }
  for (let mo = 1; mo < m; mo++) {
    days += jalaliMonthDays(y, mo);
  }
  return days + d;
}

/** تبدیل تاریخ میلادی به شمسی (الگوریتم استاندارد کاظم‌پور / بیدگلی) */
export function gregorianToJalali(gy: number, gm: number, gd: number): { y: number; m: number; d: number } {
  const gdm = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days =
    355666 +
    365 * gy +
    Math.floor((gy2 + 3) / 4) -
    Math.floor((gy2 + 99) / 100) +
    Math.floor((gy2 + 399) / 400) +
    gd +
    gdm[gm - 1];
  let jy = -1595 + 33 * Math.floor(days / 12053);
  days %= 12053;
  jy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    jy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  const jm = days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
  const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
  return { y: jy, m: jm, d: jd };
}

export function getTodayJalaliString(now: Date = new Date()): string {
  const { y, m, d } = gregorianToJalali(now.getFullYear(), now.getMonth() + 1, now.getDate());
  return `${y}/${String(m).padStart(2, '0')}/${String(d).padStart(2, '0')}`;
}

function normalizeText(raw?: string): string {
  return (raw ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک');
}

function calcCompoundInflationLoss(remaining: Decimal, inflRate: number, days: number): number {
  if (remaining.lte(0) || inflRate <= 0 || days <= 0) return 0;
  const factor = Math.pow(1 + inflRate, days / 365) - 1;
  return Math.round(remaining.mul(factor).toNumber());
}

function calcPresentValueToday(remaining: Decimal, inflRate: number, days: number): number {
  if (remaining.lte(0)) return 0;
  if (inflRate <= 0 || days <= 0) return Math.round(remaining.toNumber());
  const divisor = Math.pow(1 + inflRate, days / 365);
  return Math.round(remaining.div(divisor).toNumber());
}

/** داده‌های نمونهٔ پیش‌فرض (هم‌تراز با فایل اکسل مرجع کاربر) */
export const DEFAULT_CREDIT_LEDGER_ITEMS: CreditLedgerItemInput[] = [
  {
    id: 'row-1',
    customerName: 'آقای کریمی',
    phone: '09121234567',
    description: '۲۰ کارتن روغن',
    paymentMethod: 'credit',
    invoiceAmount: 48_000_000,
    paidAmount: 20_000_000,
    saleDate: '1405/06/10',
    followUpDate: '1405/08/10'
  },
  {
    id: 'row-2',
    customerName: 'فروشگاه ستاره',
    phone: '09351112233',
    description: 'برنج ۱۰ کیسه',
    paymentMethod: 'check',
    checkNumber: '۴۸۲۹۱۰',
    bankName: 'ملت',
    bounced: false,
    invoiceAmount: 35_000_000,
    paidAmount: 0,
    saleDate: '1405/07/02',
    followUpDate: '1405/08/19'
  },
  {
    id: 'row-3',
    customerName: 'سوپر امید',
    phone: '09187654321',
    description: 'شوینده',
    paymentMethod: 'check',
    checkNumber: '۷۷۳۱۰۴',
    bankName: 'ملی',
    bounced: false,
    invoiceAmount: 12_500_000,
    paidAmount: 5_000_000,
    saleDate: '1405/07/20',
    followUpDate: '1405/08/25'
  },
  {
    id: 'row-4',
    customerName: 'آقای کریمی',
    phone: '09121234567',
    description: 'حبوبات',
    paymentMethod: 'credit',
    invoiceAmount: 18_000_000,
    paidAmount: 0,
    saleDate: '1405/07/15',
    followUpDate: '1405/08/15'
  },
  {
    id: 'row-5',
    customerName: 'خانم رحیمی',
    phone: '09389998877',
    description: 'چای و قند',
    paymentMethod: 'credit',
    invoiceAmount: 7_000_000,
    paidAmount: 7_000_000,
    saleDate: '1405/05/28',
    followUpDate: '1405/07/28'
  },
  {
    id: 'row-6',
    customerName: 'فروشگاه ستاره',
    phone: '09351112233',
    description: 'رب و کنسرو',
    paymentMethod: 'credit',
    invoiceAmount: 9_000_000,
    paidAmount: 0,
    saleDate: '1405/08/05',
    followUpDate: '1405/08/19'
  }
];

export function evaluateCreditLedger(input: CreditLedgerInput): CreditLedgerResult {
  const inflPct = Math.max(0, Number.isFinite(input.annualInflationPercent) ? input.annualInflationPercent : 0);
  const inflRate = inflPct / 100;

  const parsedRef = parseJalaliDate(input.referenceDate);
  const effectiveRefStr = parsedRef
    ? `${parsedRef.y}/${String(parsedRef.m).padStart(2, '0')}/${String(parsedRef.d).padStart(2, '0')}`
    : getTodayJalaliString();
  const refParts = parseJalaliDate(effectiveRefStr)!;
  const todaySerial = jalaliToSerial(refParts.y, refParts.m, refParts.d);

  const rows: EvaluatedLedgerRow[] = input.items.map((item) => {
    const inv = D(Math.max(0, Number.isFinite(item.invoiceAmount) ? item.invoiceAmount : 0));
    const paid = D(Math.max(0, Number.isFinite(item.paidAmount) ? item.paidAmount : 0));
    const rawRemaining = inv.minus(paid);
    const remainingAmount = rawRemaining.gt(0) ? round12(rawRemaining) : 0;

    const saleParsed = parseJalaliDate(item.saleDate);
    const followParsed = parseJalaliDate(item.followUpDate);
    const saleSerial = saleParsed ? jalaliToSerial(saleParsed.y, saleParsed.m, saleParsed.d) : null;
    const followSerial = followParsed ? jalaliToSerial(followParsed.y, followParsed.m, followParsed.d) : null;

    let status: LedgerRowStatus = 'pending';
    let daysSinceSale = 0;
    let daysOverdue = 0;
    let daysUntilDue = 0;

    if (inv.lte(0) && paid.lte(0)) {
      status = 'invalid';
    } else if (rawRemaining.lt(0)) {
      status = 'overpaid';
    } else if (rawRemaining.eq(0)) {
      status = 'settled';
    } else if (!saleSerial || !followSerial) {
      status = 'invalid';
    } else {
      daysSinceSale = Math.max(0, todaySerial - saleSerial);
      if (item.paymentMethod === 'check' && item.bounced) {
        status = 'bounced';
        daysOverdue = Math.max(0, todaySerial - followSerial);
      } else if (todaySerial > followSerial) {
        status = 'overdue';
        daysOverdue = todaySerial - followSerial;
      } else if (todaySerial === followSerial) {
        status = 'due_today';
      } else {
        status = 'pending';
        daysUntilDue = followSerial - todaySerial;
      }
    }

    const remDec = D(remainingAmount);
    const projectedEndSerial = followSerial ? Math.max(todaySerial, followSerial) : todaySerial;
    const projectedDays = saleSerial ? Math.max(0, projectedEndSerial - saleSerial) : 0;

    const isInactive = status === 'settled' || status === 'overpaid' || status === 'invalid';
    const replacementCostExtraSoFar = isInactive
      ? 0
      : calcCompoundInflationLoss(remDec, inflRate, daysSinceSale);
    const inflationLossSoFar = replacementCostExtraSoFar;

    const projectedTotalInflationLoss = isInactive
      ? 0
      : calcCompoundInflationLoss(remDec, inflRate, projectedDays);

    const realPresentValueToday = isInactive
      ? 0
      : calcPresentValueToday(remDec, inflRate, daysSinceSale);

    const purchasingPowerLossSoFar = isInactive
      ? 0
      : Math.max(0, Math.round(remainingAmount - realPresentValueToday));

    return {
      ...item,
      remainingAmount,
      status,
      daysSinceSale,
      daysOverdue,
      daysUntilDue,
      inflationLossSoFar,
      purchasingPowerLossSoFar,
      replacementCostExtraSoFar,
      projectedTotalInflationLoss,
      realPresentValueToday
    };
  });

  // جمع کل‌ها
  let totalReceivable = D(0);
  let totalInvoiceAmount = D(0);
  let totalPaidAmount = D(0);
  let dueTodayCount = 0;
  let dueTodayAmount = D(0);
  let overdueCount = 0;
  let overdueAmount = D(0);
  let bouncedCount = 0;
  let bouncedAmount = D(0);
  let checkRemainingAmount = D(0);
  let creditRemainingAmount = D(0);
  let totalInflationLossSoFar = 0;
  let totalPurchasingPowerLossSoFar = 0;
  let totalReplacementCostExtraSoFar = 0;
  let totalProjectedInflationLoss = 0;
  let totalRealPresentValueToday = 0;

  for (const r of rows) {
    totalInvoiceAmount = totalInvoiceAmount.plus(Math.max(0, r.invoiceAmount));
    totalPaidAmount = totalPaidAmount.plus(Math.max(0, r.paidAmount));
    if (r.remainingAmount > 0) {
      totalReceivable = totalReceivable.plus(r.remainingAmount);
      if (r.paymentMethod === 'check') checkRemainingAmount = checkRemainingAmount.plus(r.remainingAmount);
      else creditRemainingAmount = creditRemainingAmount.plus(r.remainingAmount);
    }
    if (r.status === 'due_today') {
      dueTodayCount += 1;
      dueTodayAmount = dueTodayAmount.plus(r.remainingAmount);
    } else if (r.status === 'overdue') {
      overdueCount += 1;
      overdueAmount = overdueAmount.plus(r.remainingAmount);
    } else if (r.status === 'bounced') {
      bouncedCount += 1;
      bouncedAmount = bouncedAmount.plus(r.remainingAmount);
    }
    totalInflationLossSoFar += r.inflationLossSoFar;
    totalPurchasingPowerLossSoFar += r.purchasingPowerLossSoFar;
    totalReplacementCostExtraSoFar += r.replacementCostExtraSoFar;
    totalProjectedInflationLoss += r.projectedTotalInflationLoss;
    totalRealPresentValueToday += r.realPresentValueToday;
  }

  // صف پیگیری امروز: برگشتی، عقب افتاده، سررسید امروز — مرتب بر اساس اولویت و بیشترین تأخیر
  const todayFollowUps = rows
    .filter((r) => r.status === 'bounced' || r.status === 'overdue' || r.status === 'due_today')
    .sort((a, b) => {
      if (a.status === 'bounced' && b.status !== 'bounced') return -1;
      if (b.status === 'bounced' && a.status !== 'bounced') return 1;
      if (b.daysOverdue !== a.daysOverdue) return b.daysOverdue - a.daysOverdue;
      return b.remainingAmount - a.remainingAmount;
    });

  // جمع‌بندی به تفکیک مشتری
  const customerMap = new Map<string, CustomerLedgerSummary>();
  for (const r of rows) {
    const cleanName = normalizeText(r.customerName);
    if (!cleanName) continue;
    const existing = customerMap.get(cleanName);
    const phoneClean = normalizeText(r.phone);
    if (!existing) {
      customerMap.set(cleanName, {
        key: cleanName,
        customerName: r.customerName.trim(),
        phones: phoneClean ? [phoneClean] : [],
        hasMultiplePhones: false,
        invoiceCount: 1,
        openCount: r.remainingAmount > 0 ? 1 : 0,
        overdueCount: r.status === 'overdue' || r.status === 'bounced' ? 1 : 0,
        bouncedCount: r.status === 'bounced' ? 1 : 0,
        totalInvoiceAmount: Math.max(0, r.invoiceAmount),
        totalPaidAmount: Math.max(0, r.paidAmount),
        totalRemainingAmount: r.remainingAmount,
        totalInflationLossSoFar: r.inflationLossSoFar,
        totalProjectedInflationLoss: r.projectedTotalInflationLoss
      });
    } else {
      if (phoneClean && !existing.phones.includes(phoneClean)) {
        existing.phones.push(phoneClean);
        existing.hasMultiplePhones = existing.phones.length > 1;
      }
      existing.invoiceCount += 1;
      if (r.remainingAmount > 0) existing.openCount += 1;
      if (r.status === 'overdue' || r.status === 'bounced') existing.overdueCount += 1;
      if (r.status === 'bounced') existing.bouncedCount += 1;
      existing.totalInvoiceAmount += Math.max(0, r.invoiceAmount);
      existing.totalPaidAmount += Math.max(0, r.paidAmount);
      existing.totalRemainingAmount += r.remainingAmount;
      existing.totalInflationLossSoFar += r.inflationLossSoFar;
      existing.totalProjectedInflationLoss += r.projectedTotalInflationLoss;
    }
  }

  const customerSummaries = Array.from(customerMap.values()).sort(
    (a, b) => b.totalRemainingAmount - a.totalRemainingAmount || b.totalInvoiceAmount - a.totalInvoiceAmount
  );

  return {
    referenceDate: effectiveRefStr,
    annualInflationPercent: inflPct,
    totalReceivable: round12(totalReceivable),
    totalInvoiceAmount: round12(totalInvoiceAmount),
    totalPaidAmount: round12(totalPaidAmount),
    dueTodayCount,
    dueTodayAmount: round12(dueTodayAmount),
    overdueCount,
    overdueAmount: round12(overdueAmount),
    bouncedCount,
    bouncedAmount: round12(bouncedAmount),
    checkRemainingAmount: round12(checkRemainingAmount),
    creditRemainingAmount: round12(creditRemainingAmount),
    totalInflationLossSoFar,
    totalPurchasingPowerLossSoFar,
    totalReplacementCostExtraSoFar,
    totalProjectedInflationLoss,
    totalRealPresentValueToday,
    rows,
    todayFollowUps,
    customerSummaries
  };
}
