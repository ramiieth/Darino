/**
 * موتور تحلیل اقتصادی کسب‌وکار (مراحل ۲ و ۳)
 *
 * - تبدیل دوطرفه مارکاپ (روی خرید) و حاشیه سود (روی فروش)
 * - برآورد بهای جایگزینی بر اساس حساسیت ارزی (با اولویت عدد دستی کاربر)
 * - نقطه سربه‌سر ۳ سطحی: نقدی، حسابداری، اقتصادی (بدون دوباره‌شماری حقوق مالک)
 * - بنچمارک تجمعی سرمایه اولیه و جریان‌های نقدی تاریخ‌دار در برابر دلار و طلای ۱۸ عیار
 *   (کاملاً مجزا از نقطه سربه‌سر اقتصادی ماهانه)
 */
import { D, round12 } from './money';

export const DEFAULT_LAST_YEAR_USD_RATE = 133_500;
export const DEFAULT_CURRENT_USD_RATE = 291_000;
export const DEFAULT_OWNER_LABOR_MONTHLY = 35_000_000;
export const DEFAULT_OPERATING_DAYS_PER_MONTH = 30;

/** تبدیل مارکاپ (درصد سود روی بهای خرید) به حاشیه سود ناخالص (درصد روی فروش) */
export function markupToMarginPercent(markupPercent: number): number | null {
  if (!Number.isFinite(markupPercent) || markupPercent <= -100) return null;
  const m = D(markupPercent).div(100);
  const denom = D(1).plus(m);
  if (denom.lte(0)) return null;
  return round12(m.div(denom).mul(100));
}

/** تبدیل حاشیه سود ناخالص (درصد روی فروش) به مارکاپ (درصد سود روی بهای خرید) */
export function marginToMarkupPercent(marginPercent: number): number | null {
  if (!Number.isFinite(marginPercent) || marginPercent >= 100) return null;
  const g = D(marginPercent).div(100);
  const denom = D(1).minus(g);
  if (denom.lte(0)) return null;
  return round12(g.div(denom).mul(100));
}

export interface ReplacementCostInput {
  historicalUnitCost: number;
  /** حساسیت ارزی کالا بین ۰ تا ۱ (۰ = کاملاً ریالی، ۱ = کاملاً دلاری) */
  fxSensitivityRatio: number;
  lastYearUsdRate?: number;
  currentUsdRate?: number;
  /** اگر کاربر مستقیماً بهای جایگزینی را وارد کند، اولویت با همین عدد است */
  manualReplacementUnitCost?: number;
}

export interface ReplacementCostResult {
  unitCostUsed: number;
  basis: 'manual' | 'fx_estimated' | 'historical';
  fxChangeRatio: number;
  extraPerUnit: number;
}

export function estimateReplacementCost(input: ReplacementCostInput): ReplacementCostResult {
  const historical = D(Math.max(0, input.historicalUnitCost || 0));
  const lastUsd = D(Math.max(1, input.lastYearUsdRate || DEFAULT_LAST_YEAR_USD_RATE));
  const currentUsd = D(Math.max(1, input.currentUsdRate || DEFAULT_CURRENT_USD_RATE));
  const fxRatio = currentUsd.div(lastUsd);

  if (input.manualReplacementUnitCost != null && input.manualReplacementUnitCost > 0) {
    const manual = D(input.manualReplacementUnitCost);
    return {
      unitCostUsed: round12(manual),
      basis: 'manual',
      fxChangeRatio: round12(fxRatio),
      extraPerUnit: round12(manual.minus(historical))
    };
  }

  const sensitivity = Math.min(1, Math.max(0, input.fxSensitivityRatio || 0));
  if (sensitivity === 0 || historical.lte(0)) {
    return {
      unitCostUsed: round12(historical),
      basis: 'historical',
      fxChangeRatio: round12(fxRatio),
      extraPerUnit: 0
    };
  }

  const s = D(sensitivity);
  const multiplier = D(1).minus(s).plus(s.mul(fxRatio));
  const estimated = historical.mul(multiplier);
  return {
    unitCostUsed: round12(estimated),
    basis: 'fx_estimated',
    fxChangeRatio: round12(fxRatio),
    extraPerUnit: round12(estimated.minus(historical))
  };
}

export interface ThreeTierBreakEvenInput {
  /** هزینه‌های ثابت نقدی ماهانه (اجاره، حقوق واقعی کارکنان، قبوض، اینترنت و ...) */
  monthlyCashFixedCosts: number;
  /** استهلاک ماهانه دکور، تجهیزات، کولر و ... */
  monthlyDepreciation: number;
  /** ارزش کار/دستمزد فرصت مالک در ماه (پیش‌فرض ۳۵٬۰۰۰٬۰۰۰ تومان) */
  ownerLaborOpportunityMonthly?: number;
  /** اگر حقوق مالک قبلاً در هزینه‌های ثابت نقدی لحاظ شده، true باشد تا دوباره‌شماری نشود */
  ownerSalaryAlreadyIncludedInFixed?: boolean;
  /** هزینه فرصت سرمایه قفل‌شده در ماه (اختیاری؛ مجزا از تورم/جایگزینی و استهلاک) */
  monthlyCapitalOpportunityCost?: number;
  /** حاشیه سود ناخالص روی فروش (درصد، مثلاً ۳۰) */
  grossMarginPercent: number;
  /** درصد هزینه‌های متغیر روی فروش (کارمزد پرداخت، بسته‌بندی درصدی و ...) */
  variableSalesPercent?: number;
  /** تعداد روز کاری ماه (پیش‌فرض ۳۰) */
  operatingDaysPerMonth?: number;
  /** میانگین مبلغ هر سفارش (اختیاری برای محاسبه تعداد سفارش لازم) */
  averageOrderValue?: number;
}

export interface BreakEvenTierResult {
  monthlyRequiredFixed: number;
  monthlyRequiredSales: number | null;
  dailyRequiredSales: number | null;
  monthlyRequiredOrders: number | null;
  dailyRequiredOrders: number | null;
}

export interface ThreeTierBreakEvenResult {
  contributionMarginRatioPercent: number;
  operatingDaysPerMonth: number;
  effectiveOwnerLaborMonthly: number;
  ownerLaborDoubleCountPrevented: boolean;
  cash: BreakEvenTierResult;
  accounting: BreakEvenTierResult;
  economic: BreakEvenTierResult;
  warning: string | null;
}

function buildTier(
  requiredFixed: ReturnType<typeof D>,
  cr: ReturnType<typeof D>,
  days: ReturnType<typeof D>,
  aov: ReturnType<typeof D>
): BreakEvenTierResult {
  if (cr.lte(0)) {
    return {
      monthlyRequiredFixed: round12(requiredFixed),
      monthlyRequiredSales: null,
      dailyRequiredSales: null,
      monthlyRequiredOrders: null,
      dailyRequiredOrders: null
    };
  }
  const monthlySales = requiredFixed.div(cr);
  const dailySales = monthlySales.div(days);
  const monthlyOrders = aov.gt(0) ? monthlySales.div(aov) : null;
  const dailyOrders = monthlyOrders ? monthlyOrders.div(days) : null;
  return {
    monthlyRequiredFixed: round12(requiredFixed),
    monthlyRequiredSales: round12(monthlySales),
    dailyRequiredSales: round12(dailySales),
    monthlyRequiredOrders: monthlyOrders ? round12(monthlyOrders) : null,
    dailyRequiredOrders: dailyOrders ? round12(dailyOrders) : null
  };
}

export function calcThreeTierBreakEven(input: ThreeTierBreakEvenInput): ThreeTierBreakEvenResult {
  const cashFixed = D(Math.max(0, input.monthlyCashFixedCosts || 0));
  const dep = D(Math.max(0, input.monthlyDepreciation || 0));
  const rawOwnerLabor = D(
    Math.max(0, input.ownerLaborOpportunityMonthly ?? DEFAULT_OWNER_LABOR_MONTHLY)
  );
  const ownerIncluded = Boolean(input.ownerSalaryAlreadyIncludedInFixed);
  const effectiveOwnerLabor = ownerIncluded ? D(0) : rawOwnerLabor;
  const capOpp = D(Math.max(0, input.monthlyCapitalOpportunityCost || 0));

  const gm = D(input.grossMarginPercent || 0).div(100);
  const varPct = D(Math.max(0, input.variableSalesPercent || 0)).div(100);
  const cr = gm.minus(varPct);
  const days = D(Math.max(1, Math.min(31, Math.round(input.operatingDaysPerMonth || DEFAULT_OPERATING_DAYS_PER_MONTH))));
  const aov = D(Math.max(0, input.averageOrderValue || 0));

  const warning = cr.lte(0)
    ? 'حاشیه مشارکت (حاشیه سود ناخالص منهای هزینه‌های متغیر فروش) صفر یا منفی است؛ فروش بیشتر زیان را افزایش می‌دهد.'
    : null;

  return {
    contributionMarginRatioPercent: round12(cr.mul(100)),
    operatingDaysPerMonth: days.toNumber(),
    effectiveOwnerLaborMonthly: round12(effectiveOwnerLabor),
    ownerLaborDoubleCountPrevented: ownerIncluded && rawOwnerLabor.gt(0),
    cash: buildTier(cashFixed, cr, days, aov),
    accounting: buildTier(cashFixed.plus(dep), cr, days, aov),
    economic: buildTier(cashFixed.plus(dep).plus(effectiveOwnerLabor).plus(capOpp), cr, days, aov),
    warning
  };
}

export type CapitalItemCategory =
  | 'deposit'
  | 'decor'
  | 'ac'
  | 'shelving'
  | 'computer'
  | 'renovation'
  | 'other';

export interface CapitalItemInput {
  id: string;
  name: string;
  category: CapitalItemCategory;
  /** مبلغ پرداخت‌شده در تاریخ پرداخت (تومان) */
  paidAmount: number;
  /** ارزش فعلی تخمینی (تومان) */
  currentValue: number;
  /** مبلغ قابل بازیابی در صورت خروج از کسب‌وکار (تومان) */
  recoverableValue: number;
  /** تاریخ پرداخت (اختیاری، مثلاً ۱۴۰۴/۰۷/۰۱) */
  paymentDate?: string;
  /** نرخ خرید دلار در تاریخ پرداخت (تومان) */
  usdRateAtPayment?: number;
  /** قیمت خرید هر گرم طلای ۱۸ عیار در تاریخ پرداخت (تومان) */
  gold18kPricePerGramAtPayment?: number;
}

export interface CapitalBenchmarkInput {
  items: CapitalItemInput[];
  /** نرخ فروش/معادل روز دلار برای ارزیابی (پیش‌فرض ۲۹۱٬۰۰۰ تومان) */
  currentUsdRate: number;
  /** قیمت روز هر گرم طلای ۱۸ عیار برای ارزیابی (اختیاری) */
  currentGold18kPricePerGram?: number;
}

export interface CapitalBenchmarkRow extends CapitalItemInput {
  usdEquivalentBought: number | null;
  usdValueTodayToman: number | null;
  goldGramsBought: number | null;
  goldValueTodayToman: number | null;
}

export interface CapitalBenchmarkResult {
  totalPaidCapital: number;
  totalCurrentValue: number;
  totalRecoverablePrincipal: number;
  unrecoverableSunkCost: number;
  usdBenchmarkedPaidTotal: number;
  totalUsdEquivalentBought: number;
  totalUsdValueTodayToman: number;
  /** اختلاف ارزش فعلی دارایی/قابل‌بازیابی با سناریوی نگهداری دلار (مثبت = بهتر از دلار) */
  usdNetGapToman: number;
  goldBenchmarkedPaidTotal: number;
  totalGoldGramsBought: number;
  totalGoldValueTodayToman: number;
  /** اختلاف ارزش فعلی دارایی/قابل‌بازیابی با سناریوی نگهداری طلای ۱۸ عیار */
  goldNetGapToman: number;
  rows: CapitalBenchmarkRow[];
  /** یادآور معماری برای جلوگیری از دوباره‌شماری */
  separationNote: string;
}

export function calcCapitalAlternativeBenchmark(
  input: CapitalBenchmarkInput
): CapitalBenchmarkResult {
  const currentUsd = D(Math.max(0, input.currentUsdRate || 0));
  const currentGold = D(Math.max(0, input.currentGold18kPricePerGram || 0));

  let totalPaid = D(0);
  let totalCurrent = D(0);
  let totalRecoverable = D(0);

  let usdBenchPaid = D(0);
  let totalUsdBought = D(0);
  let totalUsdToday = D(0);

  let goldBenchPaid = D(0);
  let totalGoldBought = D(0);
  let totalGoldToday = D(0);

  const rows: CapitalBenchmarkRow[] = input.items.map((item) => {
    const paid = D(Math.max(0, item.paidAmount || 0));
    const cur = D(Math.max(0, item.currentValue || 0));
    const rec = D(Math.max(0, item.recoverableValue || 0));

    totalPaid = totalPaid.plus(paid);
    totalCurrent = totalCurrent.plus(cur);
    totalRecoverable = totalRecoverable.plus(rec);

    let usdEq: number | null = null;
    let usdValToday: number | null = null;
    if (item.usdRateAtPayment && item.usdRateAtPayment > 0 && currentUsd.gt(0) && paid.gt(0)) {
      const bought = paid.div(D(item.usdRateAtPayment));
      const todayVal = bought.mul(currentUsd);
      usdEq = round12(bought);
      usdValToday = round12(todayVal);
      usdBenchPaid = usdBenchPaid.plus(paid);
      totalUsdBought = totalUsdBought.plus(bought);
      totalUsdToday = totalUsdToday.plus(todayVal);
    }

    let goldG: number | null = null;
    let goldValToday: number | null = null;
    if (
      item.gold18kPricePerGramAtPayment &&
      item.gold18kPricePerGramAtPayment > 0 &&
      currentGold.gt(0) &&
      paid.gt(0)
    ) {
      const grams = paid.div(D(item.gold18kPricePerGramAtPayment));
      const todayVal = grams.mul(currentGold);
      goldG = round12(grams);
      goldValToday = round12(todayVal);
      goldBenchPaid = goldBenchPaid.plus(paid);
      totalGoldBought = totalGoldBought.plus(grams);
      totalGoldToday = totalGoldToday.plus(todayVal);
    }

    return {
      ...item,
      usdEquivalentBought: usdEq,
      usdValueTodayToman: usdValToday,
      goldGramsBought: goldG,
      goldValueTodayToman: goldValToday
    };
  });

  return {
    totalPaidCapital: round12(totalPaid),
    totalCurrentValue: round12(totalCurrent),
    totalRecoverablePrincipal: round12(totalRecoverable),
    unrecoverableSunkCost: round12(totalPaid.minus(totalRecoverable)),
    usdBenchmarkedPaidTotal: round12(usdBenchPaid),
    totalUsdEquivalentBought: round12(totalUsdBought),
    totalUsdValueTodayToman: round12(totalUsdToday),
    usdNetGapToman: round12(totalRecoverable.minus(totalUsdToday)),
    goldBenchmarkedPaidTotal: round12(goldBenchPaid),
    totalGoldGramsBought: round12(totalGoldBought),
    totalGoldValueTodayToman: round12(totalGoldToday),
    goldNetGapToman: round12(totalRecoverable.minus(totalGoldToday)),
    rows,
    separationNote:
      'این مقایسه یک بنچمارک تجمعی سرمایه اولیه (در برابر دلار و طلای ۱۸ عیار) است و کاملاً جدا از نقطه سربه‌سر اقتصادی ماهانه نمایش داده می‌شود تا هزینه فرصت دو بار شمرده نشود.'
  };
}
