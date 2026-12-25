/**
 * ============================================================
 *  موتور محاسبه «فروش قسطی و فروش اعتباری (BNPL / اسنپ‌پی)»
 * ============================================================
 *  - محاسبه با decimal.js (بدون خطای ممیز شناور)
 *  - رفع خطاهای نسخهٔ اکسل:
 *    ۱. پشتیبانی دقیق از سال کبیسهٔ شمسی (اسفند ۳۰ روزه در سال‌های کبیسه)
 *    ۲. اعمال دقیق «فاصله تا اولین قسط (ماه)» در فرمول تنزیل PV
 *    ۳. تفکیک شفاف «درصد از قیمت نقد» و «مبلغ ثابت تومان» برای پیش‌پرداخت
 *    ۴. افزودن «ریسک نکول / هزینهٔ مالی اضافه (درصد سالانه)» به تورم
 *    ۵. محاسبهٔ نرخ مؤثر ماهانهٔ روی مانده (IRR ماهانه) برای مقایسه با نرخ بازار
 */
import Decimal from 'decimal.js';
import { D, round12 } from './money';

export type DownPaymentMode = 'percent' | 'amount';
export type InstallmentRoundStep = 'auto' | 0 | 1000 | 10000 | 50000 | 100000;

export interface InstallmentSalesInput {
  /** قیمت خرید یا تمام‌شدهٔ کالا (تومان) */
  costPrice: number;
  /** سود نقدی مورد انتظار روی قیمت خرید (درصد، مثلاً 20) */
  targetProfitPercent: number;
  /** نحوهٔ ورود پیش‌پرداخت: درصدی از قیمت نقد یا مبلغ ثابت تومان */
  downPaymentMode: DownPaymentMode;
  /** مقدار پیش‌پرداخت (درصد 0..100 یا مبلغ تومان) */
  downPaymentValue: number;
  /** تعداد اقساط (1..60 ماه) */
  installmentCount: number;
  /** تورم سالانهٔ مورد انتظار (درصد، مثلاً 80) */
  annualInflationPercent: number;
  /** ریسک نکول یا هزینهٔ تامین مالی اضافه (درصد سالانه، پیش‌فرض 0) */
  extraRiskAnnualPercent?: number;
  /** احتمال نکول سالانه (درصد 0..100، اختیاری) */
  defaultProbabilityPercent?: number;
  /** نرخ بازیابی مطالبات نکول‌شده (درصد 0..100، اختیاری) */
  recoveryRatePercent?: number;
  /** فاصله تا اولین قسط از زمان فروش (ماه، پیش‌فرض 1) */
  firstInstallmentDelayMonths?: number;
  /** تاریخ شمسی اختیاری اولین قسط به فرمت YYYY/MM/DD */
  firstInstallmentJalali?: string;
  /** گام رند کردن مبلغ قسط رو به بالا ('auto' یا مضرب تومان) */
  roundStep?: InstallmentRoundStep;
}

export interface InstallmentRow {
  index: number;
  label: string;
  jalaliDate: string | null;
  amount: number;
  presentValue: number;
}

export interface InstallmentSalesResult {
  cashPriceWithProfit: number;
  downPaymentAmount: number;
  downPaymentPercentOfCash: number;
  financedPrincipal: number;
  effectiveAnnualDiscountPercent: number;
  monthlyDiscountRatePercent: number;
  pvFactor: number;
  rawMonthlyInstallment: number;
  appliedRoundStep: number;
  roundedMonthlyInstallment: number;
  totalNominalReceived: number;
  markupOverCashPercent: number;
  realPresentValue: number;
  realProfitToday: number;
  realProfitOnCostPercent: number;
  /** زیان اعتباری مورد انتظار سالانه بر اساس احتمال نکول × (۱ − نرخ بازیابی) */
  expectedCreditLossAnnualPercent: number;
  effectiveMonthlyIrrPercent: number | null;
  zeroInterestMonthlyInstallment: number;
  zeroInterestPresentValue: number;
  zeroInterestRealProfitToday: number;
  schedule: InstallmentRow[];
}

export interface BnplInput {
  /** قیمت نقدی هدف (قیمت نقدی با سود) */
  cashPriceWithProfit: number;
  /** نرخ تنزیل سالانهٔ موثر (تورم + ریسک، درصد) */
  annualDiscountPercent: number;
  /** کارمزد پلتفرم اعتباری مثل اسنپ‌پی/دیجی‌پی (درصد 0..90) */
  platformFeePercent: number;
  /** تاخیر تسویه پلتفرم (روز 0..365) */
  settlementDelayDays: number;
  /** گام رند کردن رو به بالا */
  roundStep?: InstallmentRoundStep;
}

export interface BnplResult {
  rawListingPrice: number;
  suggestedListingPrice: number;
  platformFeeAmount: number;
  netSettlementNominal: number;
  netSettlementPresentValue: number;
  markupOverCashPercent: number;
}

/** تشخیص سال کبیسهٔ شمسی (چرخه ۳۳ ساله رسمی ایران برای بازه ۱۲۴۴ تا ۱۴۷۲) */
export function isJalaliLeapYear(jy: number): boolean {
  const remainders = new Set([1, 5, 9, 13, 17, 22, 26, 30]);
  const mod = ((jy % 33) + 33) % 33;
  return remainders.has(mod);
}

/** تعداد روزهای ماه شمسی با پشتیبانی از سال کبیسه */
export function jalaliMonthDays(jy: number, jm: number): number {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return isJalaliLeapYear(jy) ? 30 : 29;
}

/** پارس تاریخ شمسی به فرمت YYYY/MM/DD یا YYYY-MM-DD */
export function parseJalaliDate(raw?: string): { y: number; m: number; d: number } | null {
  if (!raw) return null;
  const normalized = raw
    .trim()
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0))
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[-.]/g, '/');
  const m = normalized.match(/^(\d{4})\/(\d{1,2})\/(\d{1,2})$/);
  if (!m) return null;
  const y = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (y < 1300 || month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { y, m: month, d: day };
}

/** افزودن offset ماه به تاریخ شمسی با رعایت روزهای آخر ماه و کبیسه */
export function addJalaliMonths(
  base: { y: number; m: number; d: number },
  monthOffset: number
): string {
  const totalMonths = base.m - 1 + monthOffset;
  const y = base.y + Math.floor(totalMonths / 12);
  const m = (totalMonths % 12) + 1;
  const maxD = jalaliMonthDays(y, m);
  const d = Math.min(base.d, maxD);
  const mm = String(m).padStart(2, '0');
  const dd = String(d).padStart(2, '0');
  return `${y}/${mm}/${dd}`;
}

function resolveRoundStep(rawValue: Decimal, mode: InstallmentRoundStep = 'auto'): number {
  if (mode !== 'auto') return mode;
  return rawValue.gte(1_000_000) ? 10_000 : 1_000;
}

function ceilToStep(value: Decimal, step: number): Decimal {
  if (value.lte(0)) return D(0);
  if (step <= 0) return value;
  return value.div(step).ceil().mul(step);
}

/**
 * محاسبهٔ نرخ بازده داخلی ماهانه (IRR) برای جریان اقساط مساوی نسبت به ماندهٔ قسطی‌شده:
 * P = A * sum_{k=0..n-1} 1 / (1 + r)^(d0 + k)
 */
function solveMonthlyIrrPercent(
  principal: Decimal,
  installment: Decimal,
  count: number,
  delayMonths: number
): number | null {
  if (principal.lte(0) || installment.lte(0) || count <= 0) return null;
  const totalNominal = installment.mul(count);
  if (totalNominal.lte(principal)) return 0;

  const pvAtRate = (r: number): number => {
    const a = installment.toNumber();
    if (r === 0) return a * count;
    let sum = 0;
    for (let k = 0; k < count; k++) {
      sum += a / Math.pow(1 + r, delayMonths + k);
    }
    return sum;
  };

  const target = principal.toNumber();
  let lo = 0;
  let hi = 1.0; // 100% monthly
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    const pv = pvAtRate(mid);
    if (pv > target) lo = mid;
    else hi = mid;
  }
  return round12(((lo + hi) / 2) * 100);
}

/** محاسبهٔ کامل فروش قسطی و جدول اقساط */
export function calcInstallmentPlan(input: InstallmentSalesInput): InstallmentSalesResult | null {
  if (!Number.isFinite(input.costPrice) || input.costPrice <= 0) return null;
  const n = Math.min(60, Math.max(1, Math.floor(input.installmentCount)));
  if (!Number.isFinite(n) || n <= 0) return null;

  const cost = D(input.costPrice);
  const profitRate = D(input.targetProfitPercent).div(100);
  const cashPrice = cost.mul(D(1).plus(profitRate));
  if (cashPrice.lte(0)) return null;

  const downRaw = D(Math.max(0, input.downPaymentValue));
  const downAmount =
    input.downPaymentMode === 'percent'
      ? cashPrice.mul(Decimal.min(downRaw, 100)).div(100)
      : Decimal.min(downRaw, cashPrice);

  const downPctOfCash = cashPrice.gt(0) ? downAmount.div(cashPrice).mul(100) : D(0);
  const financed = cashPrice.minus(downAmount);

  const inf = D(Math.max(0, input.annualInflationPercent)).div(100);
  const extraRisk = D(Math.max(0, input.extraRiskAnnualPercent ?? 0)).div(100);
  const pd = D(Math.min(100, Math.max(0, input.defaultProbabilityPercent ?? 0))).div(100);
  const recovery = D(Math.min(100, Math.max(0, input.recoveryRatePercent ?? 0))).div(100);
  const expectedCreditLoss = pd.mul(D(1).minus(recovery));
  const totalRisk = extraRisk.plus(expectedCreditLoss);
  const effectiveAnnual = D(1).plus(inf).mul(D(1).plus(totalRisk)).minus(1);

  const monthlyRate = effectiveAnnual.gt(0)
    ? D(Math.pow(D(1).plus(effectiveAnnual).toNumber(), 1 / 12) - 1)
    : D(0);

  const delayMonths = Math.max(0, Math.floor(input.firstInstallmentDelayMonths ?? 1));

  // PV factor = sum_{k=0..n-1} 1 / (1 + i)^(delayMonths + k)
  let pvFactor = D(0);
  if (monthlyRate.isZero()) {
    pvFactor = D(n);
  } else {
    const onePlusR = D(1).plus(monthlyRate);
    for (let k = 0; k < n; k++) {
      pvFactor = pvFactor.plus(D(1).div(onePlusR.pow(delayMonths + k)));
    }
  }

  const rawInstallment = pvFactor.gt(0) ? financed.div(pvFactor) : D(0);
  const appliedStep = resolveRoundStep(rawInstallment, input.roundStep ?? 'auto');
  const roundedInstallment = ceilToStep(rawInstallment, appliedStep);

  const totalNominal = downAmount.plus(roundedInstallment.mul(n));
  const markupOverCash = cashPrice.gt(0) ? totalNominal.div(cashPrice).minus(1).mul(100) : D(0);

  const realPV = downAmount.plus(roundedInstallment.mul(pvFactor));
  const realProfitToday = realPV.minus(cost);
  const realProfitOnCostPct = realProfitToday.div(cost).mul(100);

  const irrMonthlyPct = solveMonthlyIrrPercent(financed, roundedInstallment, n, delayMonths);

  // سناریوی مقایسه: فروش قسطی بدون کارمزد (به همان قیمت نقد)
  const zeroInterestInstallment = financed.div(n);
  const zeroInterestPV = downAmount.plus(zeroInterestInstallment.mul(pvFactor));
  const zeroInterestProfitToday = zeroInterestPV.minus(cost);

  const parsedDate = parseJalaliDate(input.firstInstallmentJalali);
  const schedule: InstallmentRow[] = [];
  if (roundedInstallment.gt(0)) {
    const onePlusR = D(1).plus(monthlyRate);
    for (let k = 0; k < n; k++) {
      const idx = k + 1;
      const pv = monthlyRate.isZero()
        ? roundedInstallment
        : roundedInstallment.div(onePlusR.pow(delayMonths + k));
      schedule.push({
        index: idx,
        label: `قسط ${idx}`,
        jalaliDate: parsedDate ? addJalaliMonths(parsedDate, k) : null,
        amount: round12(roundedInstallment),
        presentValue: round12(pv)
      });
    }
  }

  return {
    cashPriceWithProfit: round12(cashPrice),
    downPaymentAmount: round12(downAmount),
    downPaymentPercentOfCash: round12(downPctOfCash),
    financedPrincipal: round12(financed),
    effectiveAnnualDiscountPercent: round12(effectiveAnnual.mul(100)),
    monthlyDiscountRatePercent: round12(monthlyRate.mul(100)),
    pvFactor: round12(pvFactor),
    rawMonthlyInstallment: round12(rawInstallment),
    appliedRoundStep: appliedStep,
    roundedMonthlyInstallment: round12(roundedInstallment),
    totalNominalReceived: round12(totalNominal),
    markupOverCashPercent: round12(markupOverCash),
    realPresentValue: round12(realPV),
    realProfitToday: round12(realProfitToday),
    realProfitOnCostPercent: round12(realProfitOnCostPct),
    expectedCreditLossAnnualPercent: round12(expectedCreditLoss.mul(100)),
    effectiveMonthlyIrrPercent: irrMonthlyPct,
    zeroInterestMonthlyInstallment: round12(zeroInterestInstallment),
    zeroInterestPresentValue: round12(zeroInterestPV),
    zeroInterestRealProfitToday: round12(zeroInterestProfitToday),
    schedule
  };
}

/** محاسبهٔ قیمت ثبت در اسنپ‌پی و پلتفرم‌های فروش اعتباری (BNPL) */
export function calcBnplPricing(input: BnplInput): BnplResult | null {
  if (!Number.isFinite(input.cashPriceWithProfit) || input.cashPriceWithProfit <= 0) return null;
  const cash = D(input.cashPriceWithProfit);
  const fee = D(Math.min(90, Math.max(0, input.platformFeePercent))).div(100);
  const days = Math.min(365, Math.max(0, input.settlementDelayDays));
  const annualRate = D(Math.max(0, input.annualDiscountPercent)).div(100);

  const inflationFactor = D(Math.pow(D(1).plus(annualRate).toNumber(), days / 365));
  const rawListing = cash.mul(inflationFactor).div(D(1).minus(fee));
  const step = resolveRoundStep(rawListing, input.roundStep ?? 'auto');
  const suggested = ceilToStep(rawListing, step);

  const feeAmount = suggested.mul(fee);
  const netNominal = suggested.minus(feeAmount);
  const netPV = netNominal.div(inflationFactor);
  const markupPct = suggested.div(cash).minus(1).mul(100);

  return {
    rawListingPrice: round12(rawListing),
    suggestedListingPrice: round12(suggested),
    platformFeeAmount: round12(feeAmount),
    netSettlementNominal: round12(netNominal),
    netSettlementPresentValue: round12(netPV),
    markupOverCashPercent: round12(markupPct)
  };
}
