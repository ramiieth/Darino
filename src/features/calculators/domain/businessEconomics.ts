/**
 * موتور تحلیل اقتصادی کسب‌وکار (مراحل ۲ و ۳ + ارتقای تحلیل جامع سرمایه و سربه‌سر ۳ سطحی)
 *
 * - تبدیل دوطرفه مارکاپ (روی خرید) و حاشیه سود (روی فروش)
 * - برآورد بهای جایگزینی بر اساس حساسیت ارزی (با اولویت عدد دستی کاربر)
 * - نقطه سربه‌سر ۳ سطحی: نقدی، حسابداری، اقتصادی (بدون دوباره‌شماری حقوق مالک)
 * - ارزیابی وضعیت کسب‌وکار در ۷ حالت نسبت به سطوح سربه‌سر
 * - بنچمارک جامع سرمایه‌گذاری راه‌اندازی (۱۱ سرفصل و تفکیک ماهیت) در برابر دلار و طلای ۱۸ عیار
 * - محاسبه فروش لازم برای جبران عقب‌ماندگی سرمایه بر مبنای حاشیه مشارکت واقعی و مالیات
 * - مقایسه حفظ موجودی کالا در برابر دلار و طلای ۱۸ عیار
 */
import { D, round12, type Decimal } from './money';

export const DEFAULT_LAST_YEAR_USD_RATE = 133_500;
export const DEFAULT_CURRENT_USD_RATE = 291_000;
export const DEFAULT_OWNER_LABOR_MONTHLY = 35_000_000;
export const DEFAULT_OPERATING_DAYS_PER_MONTH = 30;

const max0 = (v: Decimal) => (v.isNegative() ? D(0) : v);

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
  /** ارزش کار/دستمزد فرصت مالک در ماه */
  ownerLaborOpportunityMonthly?: number;
  /** اگر حقوق مالک قبلاً به‌طور کامل در هزینه‌های ثابت نقدی لحاظ شده، true باشد تا دوباره‌شماری نشود */
  ownerSalaryAlreadyIncludedInFixed?: boolean;
  /** مبلغ دستمزد واقعی مالک که در هزینه‌های نقدی پرداخت شده (فقط مابه‌التفاوت به اقتصادی اضافه می‌شود) */
  ownerSalaryPaidInFixed?: number;
  /** هزینه فرصت سرمایه قفل‌شده در ماه (مجموع یا مقدار مستقیم) */
  monthlyCapitalOpportunityCost?: number;
  /** تفکیک اختیاری هزینه فرصت ماهانه برای شفافیت */
  depositOpportunityMonthly?: number;
  equipmentOpportunityMonthly?: number;
  inventoryOpportunityMonthly?: number;
  /** حاشیه سود ناخالص روی فروش (درصد، مثلاً ۳۰) */
  grossMarginPercent: number;
  /** درصد هزینه‌های متغیر روی فروش (کارمزد پرداخت، بسته‌بندی درصدی و ...) */
  variableSalesPercent?: number;
  /** سهم هزینه‌های متغیر به ازای هر سفارش از مبلغ فروش (درصد، اختیاری) */
  perOrderVariableSharePercent?: number;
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
  requiredAverageOrderValue: number | null;
}

export interface ThreeTierBreakEvenResult {
  contributionMarginRatioPercent: number;
  operatingDaysPerMonth: number;
  effectiveOwnerLaborMonthly: number;
  effectiveCapitalOpportunityMonthly: number;
  ownerLaborDoubleCountPrevented: boolean;
  tierOrderValid: boolean;
  tierOrderWarning: string | null;
  cash: BreakEvenTierResult;
  accounting: BreakEvenTierResult;
  economic: BreakEvenTierResult;
  warning: string | null;
}

function buildTier(
  requiredFixed: Decimal,
  cr: Decimal,
  days: Decimal,
  aov: Decimal
): BreakEvenTierResult {
  if (cr.lte(0)) {
    return {
      monthlyRequiredFixed: round12(requiredFixed),
      monthlyRequiredSales: null,
      dailyRequiredSales: null,
      monthlyRequiredOrders: null,
      dailyRequiredOrders: null,
      requiredAverageOrderValue: null
    };
  }
  const monthlySales = requiredFixed.div(cr);
  const dailySales = monthlySales.div(days);
  const monthlyOrders = aov.gt(0) ? monthlySales.div(aov) : null;
  const dailyOrders = monthlyOrders ? monthlyOrders.div(days) : null;
  const reqAov = monthlyOrders && monthlyOrders.gt(0) ? monthlySales.div(monthlyOrders) : null;
  return {
    monthlyRequiredFixed: round12(requiredFixed),
    monthlyRequiredSales: round12(monthlySales),
    dailyRequiredSales: round12(dailySales),
    monthlyRequiredOrders: monthlyOrders ? round12(monthlyOrders) : null,
    dailyRequiredOrders: dailyOrders ? round12(dailyOrders) : null,
    requiredAverageOrderValue: reqAov ? round12(reqAov) : null
  };
}

export function calcThreeTierBreakEven(input: ThreeTierBreakEvenInput): ThreeTierBreakEvenResult {
  const cashFixed = max0(D(input.monthlyCashFixedCosts || 0));
  const dep = max0(D(input.monthlyDepreciation || 0));
  const rawOwnerLabor = max0(
    D(input.ownerLaborOpportunityMonthly ?? DEFAULT_OWNER_LABOR_MONTHLY)
  );
  const ownerIncluded = Boolean(input.ownerSalaryAlreadyIncludedInFixed);
  const ownerPaidInFixed = max0(D(input.ownerSalaryPaidInFixed || 0));

  let effectiveOwnerLabor: Decimal;
  let prevented = false;
  if (ownerIncluded) {
    effectiveOwnerLabor = D(0);
    prevented = rawOwnerLabor.gt(0);
  } else if (ownerPaidInFixed.gt(0)) {
    effectiveOwnerLabor = max0(rawOwnerLabor.minus(ownerPaidInFixed));
    prevented = rawOwnerLabor.gt(0);
  } else {
    effectiveOwnerLabor = rawOwnerLabor;
  }

  const splitOpp = max0(D(input.depositOpportunityMonthly || 0))
    .plus(max0(D(input.equipmentOpportunityMonthly || 0)))
    .plus(max0(D(input.inventoryOpportunityMonthly || 0)));
  const capOpp =
    input.monthlyCapitalOpportunityCost !== undefined
      ? max0(D(input.monthlyCapitalOpportunityCost || 0))
      : splitOpp;

  const gm = D(input.grossMarginPercent || 0).div(100);
  const varPct = max0(D(input.variableSalesPercent || 0)).div(100);
  const perOrderVarPct = max0(D(input.perOrderVariableSharePercent || 0)).div(100);
  const cr = gm.minus(varPct).minus(perOrderVarPct);
  const days = D(Math.max(1, Math.min(31, Math.round(input.operatingDaysPerMonth || DEFAULT_OPERATING_DAYS_PER_MONTH))));
  const aov = max0(D(input.averageOrderValue || 0));

  const cash = buildTier(cashFixed, cr, days, aov);
  const accounting = buildTier(cashFixed.plus(dep), cr, days, aov);
  const economic = buildTier(cashFixed.plus(dep).plus(effectiveOwnerLabor).plus(capOpp), cr, days, aov);

  const tierOrderValid =
    cash.monthlyRequiredSales === null ||
    accounting.monthlyRequiredSales === null ||
    economic.monthlyRequiredSales === null
      ? true
      : cash.monthlyRequiredSales <= accounting.monthlyRequiredSales + 0.01 &&
        accounting.monthlyRequiredSales <= economic.monthlyRequiredSales + 0.01;

  const tierOrderWarning = tierOrderValid
    ? null
    : 'ترتیب سطوح سربه‌سر غیرمعمول است؛ مقادیر منفی یا ناهماهنگ در هزینه‌ها را بررسی کنید.';

  const warning = cr.lte(0)
    ? 'حاشیه مشارکت (حاشیه سود ناخالص منهای هزینه‌های متغیر فروش) صفر یا منفی است؛ فروش بیشتر زیان را افزایش می‌دهد.'
    : null;

  return {
    contributionMarginRatioPercent: round12(cr.mul(100)),
    operatingDaysPerMonth: days.toNumber(),
    effectiveOwnerLaborMonthly: round12(effectiveOwnerLabor),
    effectiveCapitalOpportunityMonthly: round12(capOpp),
    ownerLaborDoubleCountPrevented: prevented,
    tierOrderValid,
    tierOrderWarning,
    cash,
    accounting,
    economic,
    warning
  };
}

export type BreakEvenStatusKind =
  | 'cash_loss'
  | 'at_cash_be'
  | 'cash_surplus_accounting_loss'
  | 'at_accounting_be'
  | 'accounting_profit_economic_loss'
  | 'at_economic_be'
  | 'economic_profit';

export interface BreakEvenStatusResult {
  kind: BreakEvenStatusKind;
  label: string;
  description: string;
  gapToCash: number | null;
  gapToAccounting: number | null;
  gapToEconomic: number | null;
}

export function evaluateBreakEvenStatus(
  actualMonthlySales: number,
  cashMonthlyBE: number | null,
  accountingMonthlyBE: number | null,
  economicMonthlyBE: number | null
): BreakEvenStatusResult {
  const actual = D(Math.max(0, actualMonthlySales || 0));
  const tol = D(1_000); // تلرانس ۱٬۰۰۰ تومان برای برابری عددی

  const gapToCash = cashMonthlyBE !== null ? round12(actual.minus(D(cashMonthlyBE))) : null;
  const gapToAccounting =
    accountingMonthlyBE !== null ? round12(actual.minus(D(accountingMonthlyBE))) : null;
  const gapToEconomic =
    economicMonthlyBE !== null ? round12(actual.minus(D(economicMonthlyBE))) : null;

  if (cashMonthlyBE === null || accountingMonthlyBE === null || economicMonthlyBE === null) {
    return {
      kind: 'cash_loss',
      label: 'قابل محاسبه نیست',
      description: 'حاشیه مشارکت صفر یا منفی است و افزایش فروش زیان را جبران نمی‌کند.',
      gapToCash,
      gapToAccounting,
      gapToEconomic
    };
  }

  const c = D(cashMonthlyBE);
  const a = D(accountingMonthlyBE);
  const e = D(economicMonthlyBE);

  if (actual.lt(c.minus(tol))) {
    return {
      kind: 'cash_loss',
      label: 'زیان نقدی',
      description: 'فروش فعلی کمتر از سربه‌سر نقدی است و بخشی از هزینه‌های نقدی و جاری پوشش داده نمی‌شود.',
      gapToCash,
      gapToAccounting,
      gapToEconomic
    };
  }
  if (actual.minus(c).abs().lte(tol) && a.gt(c.plus(tol))) {
    return {
      kind: 'at_cash_be',
      label: 'در سربه‌سر نقدی',
      description: 'هزینه‌های نقدی پوشش داده می‌شوند، اما هنوز استهلاک و ارزش کار مالک جبران نشده است.',
      gapToCash,
      gapToAccounting,
      gapToEconomic
    };
  }
  if (actual.lt(a.minus(tol))) {
    return {
      kind: 'cash_surplus_accounting_loss',
      label: 'مازاد نقدی، زیان حسابداری',
      description: 'هزینه‌های نقدی پوشش داده شده‌اند، اما پس از کسر استهلاک، سود حسابداری هنوز منفی است.',
      gapToCash,
      gapToAccounting,
      gapToEconomic
    };
  }
  if (actual.minus(a).abs().lte(tol) && e.gt(a.plus(tol))) {
    return {
      kind: 'at_accounting_be',
      label: 'در سربه‌سر حسابداری',
      description: 'سود یا زیان حسابداری صفر است، اما هزینه فرصت سرمایه و ارزش کار مالک هنوز کامل جبران نشده است.',
      gapToCash,
      gapToAccounting,
      gapToEconomic
    };
  }
  if (actual.lt(e.minus(tol))) {
    return {
      kind: 'accounting_profit_economic_loss',
      label: 'سود حسابداری، پایین‌تر از سربه‌سر اقتصادی',
      description: 'سود حسابداری مثبت است، اما ارزش کار مالک و هزینه فرصت سرمایه هنوز کامل جبران نشده است.',
      gapToCash,
      gapToAccounting,
      gapToEconomic
    };
  }
  if (actual.minus(e).abs().lte(tol)) {
    return {
      kind: 'at_economic_be',
      label: 'در سربه‌سر اقتصادی',
      description: 'تمام هزینه‌های نقدی، استهلاک، ارزش کار مالک و هزینه فرصت سرمایه پوشش داده شده‌اند.',
      gapToCash,
      gapToAccounting,
      gapToEconomic
    };
  }
  return {
    kind: 'economic_profit',
    label: 'سود اقتصادی',
    description: 'کسب‌وکار تمام هزینه‌های نقدی، حسابداری و اقتصادی را پوشش داده و وارد محدوده سود اقتصادی واقعی شده است.',
    gapToCash,
    gapToAccounting,
    gapToEconomic
  };
}

export type CapitalItemCategory =
  | 'deposit'
  | 'inventory_initial'
  | 'decor'
  | 'ac'
  | 'shelving'
  | 'computer'
  | 'accessories'
  | 'freight_setup'
  | 'permits_launch'
  | 'hidden_costs'
  | 'working_capital'
  | 'renovation'
  | 'other';

export type CapitalNature =
  | 'recoverable_asset'
  | 'sunk_cost'
  | 'working_capital'
  | 'financial_liability';

export const DEFAULT_NATURE_BY_CATEGORY: Record<CapitalItemCategory, CapitalNature> = {
  deposit: 'recoverable_asset',
  inventory_initial: 'working_capital',
  decor: 'recoverable_asset',
  ac: 'recoverable_asset',
  shelving: 'recoverable_asset',
  computer: 'recoverable_asset',
  accessories: 'recoverable_asset',
  freight_setup: 'sunk_cost',
  permits_launch: 'sunk_cost',
  hidden_costs: 'sunk_cost',
  working_capital: 'working_capital',
  renovation: 'sunk_cost',
  other: 'sunk_cost'
};

export interface CapitalItemInput {
  id: string;
  name: string;
  category: CapitalItemCategory;
  /** ماهیت اقتصادی قلم (اختیاری؛ پیش‌فرض از دسته‌بندی استخراج می‌شود) */
  nature?: CapitalNature;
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
  /** درصد پرداخت نقدی برای سرمایه اولیه خرید کالا (۰ تا ۱۰۰؛ مابقی چکی) */
  cashSharePercent?: number;
  /** توضیح اختیاری */
  note?: string;
}

export interface CapitalBenchmarkInput {
  items: CapitalItemInput[];
  /** نرخ فروش/معادل روز دلار برای ارزیابی */
  currentUsdRate: number;
  /** قیمت روز هر گرم طلای ۱۸ عیار برای ارزیابی (اختیاری) */
  currentGold18kPricePerGram?: number;
  /** بدهی‌ها و تعهدات باقی‌مانده (چک، وام و ...) — جدا از سرمایه‌گذاری نقدی */
  totalRemainingLiabilities?: number;
}

export interface CapitalBenchmarkRow extends CapitalItemInput {
  resolvedNature: CapitalNature;
  usdEquivalentBought: number | null;
  usdValueTodayToman: number | null;
  goldGramsBought: number | null;
  goldValueTodayToman: number | null;
  missingUsdRate: boolean;
  missingGoldRate: boolean;
}

export interface CapitalBenchmarkResult {
  totalPaidCapital: number;
  totalCurrentValue: number;
  totalRecoverablePrincipal: number;
  unrecoverableSunkCost: number;
  /** تفکیک مجموع بر اساس ماهیت اقتصادی */
  recoverableAssetsTotal: number;
  sunkCostsTotal: number;
  workingCapitalTotal: number;
  financialLiabilitiesTotal: number;
  /** ارزش خالص قابل بازیابی پس از کسر بدهی‌ها */
  netRecoverableValue: number;
  /** بنچمارک دلار */
  usdBenchmarkedPaidTotal: number;
  totalUsdEquivalentBought: number;
  totalUsdValueTodayToman: number;
  /** اختلاف ارزش خالص قابل بازیابی با سناریوی نگهداری دلار (مثبت = جلوتر از دلار) */
  usdNetGapToman: number;
  usdNetGapInDollars: number | null;
  hasMissingUsdRates: boolean;
  /** بنچمارک طلای ۱۸ عیار */
  goldBenchmarkedPaidTotal: number;
  totalGoldGramsBought: number;
  totalGoldValueTodayToman: number;
  /** اختلاف ارزش خالص قابل بازیابی با سناریوی نگهداری طلای ۱۸ عیار (مثبت = جلوتر از طلا) */
  goldNetGapToman: number;
  goldNetGapInGrams: number | null;
  hasMissingGoldRates: boolean;
  rows: CapitalBenchmarkRow[];
  /** یادآور معماری برای جلوگیری از دوباره‌شماری */
  separationNote: string;
}

export function calcCapitalAlternativeBenchmark(
  input: CapitalBenchmarkInput
): CapitalBenchmarkResult {
  const currentUsd = max0(D(input.currentUsdRate || 0));
  const currentGold = max0(D(input.currentGold18kPricePerGram || 0));

  let totalPaid = D(0);
  let totalCurrent = D(0);
  let totalRecoverable = D(0);

  let recoverableAssetsTotal = D(0);
  let sunkCostsTotal = D(0);
  let workingCapitalTotal = D(0);
  let liabilitiesFromItems = D(0);

  let usdBenchPaid = D(0);
  let totalUsdBought = D(0);
  let totalUsdToday = D(0);
  let hasMissingUsdRates = false;

  let goldBenchPaid = D(0);
  let totalGoldBought = D(0);
  let totalGoldToday = D(0);
  let hasMissingGoldRates = false;

  const rows: CapitalBenchmarkRow[] = input.items.map((item) => {
    const resolvedNature = item.nature ?? DEFAULT_NATURE_BY_CATEGORY[item.category] ?? 'sunk_cost';
    const paid = max0(D(item.paidAmount || 0));
    const cur = max0(D(item.currentValue || 0));
    const rec = max0(D(item.recoverableValue || 0));

    if (resolvedNature === 'financial_liability') {
      liabilitiesFromItems = liabilitiesFromItems.plus(paid);
    } else {
      totalPaid = totalPaid.plus(paid);
      totalCurrent = totalCurrent.plus(cur);
      totalRecoverable = totalRecoverable.plus(rec);

      if (resolvedNature === 'recoverable_asset') {
        recoverableAssetsTotal = recoverableAssetsTotal.plus(rec);
        const sunkPortion = max0(paid.minus(rec));
        sunkCostsTotal = sunkCostsTotal.plus(sunkPortion);
      } else if (resolvedNature === 'working_capital') {
        workingCapitalTotal = workingCapitalTotal.plus(paid);
        const sunkPortion = max0(paid.minus(rec));
        sunkCostsTotal = sunkCostsTotal.plus(sunkPortion);
      } else {
        sunkCostsTotal = sunkCostsTotal.plus(max0(paid.minus(rec)));
      }
    }

    let usdEq: number | null = null;
    let usdValToday: number | null = null;
    let missingUsdRate = false;
    if (resolvedNature !== 'financial_liability' && paid.gt(0)) {
      if (item.usdRateAtPayment && item.usdRateAtPayment > 0 && currentUsd.gt(0)) {
        const bought = paid.div(D(item.usdRateAtPayment));
        const todayVal = bought.mul(currentUsd);
        usdEq = round12(bought);
        usdValToday = round12(todayVal);
        usdBenchPaid = usdBenchPaid.plus(paid);
        totalUsdBought = totalUsdBought.plus(bought);
        totalUsdToday = totalUsdToday.plus(todayVal);
      } else {
        missingUsdRate = true;
        hasMissingUsdRates = true;
      }
    }

    let goldG: number | null = null;
    let goldValToday: number | null = null;
    let missingGoldRate = false;
    if (resolvedNature !== 'financial_liability' && paid.gt(0)) {
      if (item.gold18kPricePerGramAtPayment && item.gold18kPricePerGramAtPayment > 0 && currentGold.gt(0)) {
        const grams = paid.div(D(item.gold18kPricePerGramAtPayment));
        const todayVal = grams.mul(currentGold);
        goldG = round12(grams);
        goldValToday = round12(todayVal);
        goldBenchPaid = goldBenchPaid.plus(paid);
        totalGoldBought = totalGoldBought.plus(grams);
        totalGoldToday = totalGoldToday.plus(todayVal);
      } else {
        missingGoldRate = true;
        hasMissingGoldRates = true;
      }
    }

    return {
      ...item,
      resolvedNature,
      usdEquivalentBought: usdEq,
      usdValueTodayToman: usdValToday,
      goldGramsBought: goldG,
      goldValueTodayToman: goldValToday,
      missingUsdRate,
      missingGoldRate
    };
  });

  const financialLiabilitiesTotal = liabilitiesFromItems.plus(
    max0(D(input.totalRemainingLiabilities || 0))
  );
  const netRecoverableValue = totalRecoverable.minus(financialLiabilitiesTotal);
  const usdNetGap = netRecoverableValue.minus(totalUsdToday);
  const goldNetGap = netRecoverableValue.minus(totalGoldToday);

  return {
    totalPaidCapital: round12(totalPaid),
    totalCurrentValue: round12(totalCurrent),
    totalRecoverablePrincipal: round12(totalRecoverable),
    unrecoverableSunkCost: round12(max0(totalPaid.minus(totalRecoverable))),
    recoverableAssetsTotal: round12(recoverableAssetsTotal),
    sunkCostsTotal: round12(sunkCostsTotal),
    workingCapitalTotal: round12(workingCapitalTotal),
    financialLiabilitiesTotal: round12(financialLiabilitiesTotal),
    netRecoverableValue: round12(netRecoverableValue),
    usdBenchmarkedPaidTotal: round12(usdBenchPaid),
    totalUsdEquivalentBought: round12(totalUsdBought),
    totalUsdValueTodayToman: round12(totalUsdToday),
    usdNetGapToman: round12(usdNetGap),
    usdNetGapInDollars: currentUsd.gt(0) ? round12(usdNetGap.div(currentUsd)) : null,
    hasMissingUsdRates,
    goldBenchmarkedPaidTotal: round12(goldBenchPaid),
    totalGoldGramsBought: round12(totalGoldBought),
    totalGoldValueTodayToman: round12(totalGoldToday),
    goldNetGapToman: round12(goldNetGap),
    goldNetGapInGrams: currentGold.gt(0) ? round12(goldNetGap.div(currentGold)) : null,
    hasMissingGoldRates,
    rows,
    separationNote:
      'این مقایسه یک بنچمارک تجمعی سرمایه اولیه (در برابر دلار و طلای ۱۸ عیار) است و کاملاً جدا از نقطه سربه‌سر اقتصادی ماهانه نمایش داده می‌شود تا هزینه فرصت دو بار شمرده نشود.'
  };
}

export interface ActualPerformanceInput {
  initialCapitalPaid: number;
  subsequentInvestments: number;
  currentRecoverableAssets: number;
  cashAndBankBalance: number;
  receivablesRecoverable: number;
  ownerWithdrawals: number;
  remainingLiabilities: number;
}

export interface ActualPerformanceResult {
  totalCapitalPutIn: number;
  netCurrentEquity: number;
  totalValueIncludingWithdrawals: number;
  netEconomicGainLoss: number;
  isGain: boolean;
}

export function calcActualBusinessPerformance(
  input: ActualPerformanceInput
): ActualPerformanceResult {
  const putIn = max0(D(input.initialCapitalPaid)).plus(max0(D(input.subsequentInvestments)));
  const assets = max0(D(input.currentRecoverableAssets))
    .plus(max0(D(input.cashAndBankBalance)))
    .plus(max0(D(input.receivablesRecoverable)));
  const liab = max0(D(input.remainingLiabilities));
  const equity = assets.minus(liab);
  const totalWithWithdrawals = equity.plus(max0(D(input.ownerWithdrawals)));
  const gainLoss = totalWithWithdrawals.minus(putIn);

  return {
    totalCapitalPutIn: round12(putIn),
    netCurrentEquity: round12(equity),
    totalValueIncludingWithdrawals: round12(totalWithWithdrawals),
    netEconomicGainLoss: round12(gainLoss),
    isGain: gainLoss.gte(0)
  };
}

export interface CapitalCatchUpInput {
  /** مبلغ عقب‌ماندگی سرمایه (تومان، مثبت = عقب‌تر از معیار) */
  shortfallToman: number;
  /** مدت جبران (ماه، مثلاً ۱۲ یا ۲۴) */
  recoveryMonths: number;
  /** حاشیه مشارکت واقعی (درصد، مثلاً ۲۳) */
  contributionMarginRatioPercent: number;
  /** آیا مالیات بر سود فعال است؟ */
  taxEnabled?: boolean;
  /** نرخ مالیات بر سود (درصد، ۰ تا ۹۹) */
  taxRatePercent?: number;
  /** تعداد روز کاری در ماه */
  operatingDaysPerMonth?: number;
  /** فروش ماهانه سربه‌سر اقتصادی (اختیاری؛ برای نمایش جمع کل فروش موردنیاز) */
  economicBreakEvenMonthlySales?: number | null;
  /** نرخ رشد سالانه پیش‌بینی‌شده دلار یا طلا (اختیاری، پیش‌فرض ۰) */
  futureAnnualAssetGrowthPercent?: number;
}

export interface CapitalCatchUpResult {
  targetShortfallToman: number;
  requiredMonthlyNetProfit: number | null;
  requiredMonthlyPreTaxProfit: number | null;
  extraMonthlySales: number | null;
  extraDailySales: number | null;
  totalMonthlySalesWithEconomicBE: number | null;
  assumesFutureGrowth: boolean;
  label: string;
}

export function calcCapitalCatchUpSales(input: CapitalCatchUpInput): CapitalCatchUpResult {
  const shortfall = max0(D(input.shortfallToman || 0));
  const months = Math.max(1, Math.round(input.recoveryMonths || 12));
  const days = D(Math.max(1, Math.min(31, Math.round(input.operatingDaysPerMonth || DEFAULT_OPERATING_DAYS_PER_MONTH))));
  const cr = D(input.contributionMarginRatioPercent || 0).div(100);
  const rawTax = input.taxEnabled ? D(input.taxRatePercent || 0).div(100) : D(0);
  const taxRate = rawTax.isNegative() ? D(0) : rawTax.gte(0.99) ? D(0.99) : rawTax;
  const futureGrowthAnnual = max0(D(input.futureAnnualAssetGrowthPercent || 0)).div(100);
  const assumesFutureGrowth = futureGrowthAnnual.gt(0);

  const label = assumesFutureGrowth
    ? `جبران عقب‌ماندگی با فرض رشد سالانه ${futureGrowthAnnual.mul(100).toDecimalPlaces(1).toString()}٪ معیار در ${months} ماه آینده`
    : 'جبران عقب‌ماندگی فعلی، بدون فرض افزایش آینده قیمت دلار یا طلا';

  if (shortfall.isZero()) {
    return {
      targetShortfallToman: 0,
      requiredMonthlyNetProfit: 0,
      requiredMonthlyPreTaxProfit: 0,
      extraMonthlySales: 0,
      extraDailySales: 0,
      totalMonthlySalesWithEconomicBE: input.economicBreakEvenMonthlySales ?? null,
      assumesFutureGrowth,
      label
    };
  }

  const targetShortfall = assumesFutureGrowth
    ? shortfall.mul(D(1).plus(futureGrowthAnnual).pow(D(months).div(12)))
    : shortfall;

  const monthlyNet = targetShortfall.div(D(months));
  const monthlyPreTax = input.taxEnabled ? monthlyNet.div(D(1).minus(taxRate)) : monthlyNet;

  if (cr.lte(0)) {
    return {
      targetShortfallToman: round12(targetShortfall),
      requiredMonthlyNetProfit: round12(monthlyNet),
      requiredMonthlyPreTaxProfit: round12(monthlyPreTax),
      extraMonthlySales: null,
      extraDailySales: null,
      totalMonthlySalesWithEconomicBE: null,
      assumesFutureGrowth,
      label
    };
  }

  const extraMonthly = monthlyPreTax.div(cr);
  const extraDaily = extraMonthly.div(days);
  const totalWithBE =
    input.economicBreakEvenMonthlySales != null
      ? round12(D(input.economicBreakEvenMonthlySales).plus(extraMonthly))
      : null;

  return {
    targetShortfallToman: round12(targetShortfall),
    requiredMonthlyNetProfit: round12(monthlyNet),
    requiredMonthlyPreTaxProfit: round12(monthlyPreTax),
    extraMonthlySales: round12(extraMonthly),
    extraDailySales: round12(extraDaily),
    totalMonthlySalesWithEconomicBE: totalWithBE,
    assumesFutureGrowth,
    label
  };
}

export interface InventoryPreservationInput {
  initialInventoryTomans: number;
  usdRateAtBuy: number;
  currentUsdRate: number;
  gold18kPriceAtBuy?: number;
  currentGold18kPrice?: number;
}

export interface InventoryPreservationResult {
  initialInventoryTomans: number;
  usdAtBuy: number | null;
  usdReplacementTodayTomans: number | null;
  usdReplacementGapTomans: number | null;
  goldGramsAtBuy: number | null;
  goldReplacementTodayTomans: number | null;
  goldReplacementGapTomans: number | null;
}

export function calcInventoryPreservation(
  input: InventoryPreservationInput
): InventoryPreservationResult {
  const inv = max0(D(input.initialInventoryTomans || 0));
  const buyUsd = D(input.usdRateAtBuy || 0);
  const curUsd = D(input.currentUsdRate || 0);
  const buyGold = D(input.gold18kPriceAtBuy || 0);
  const curGold = D(input.currentGold18kPrice || 0);

  const hasUsd = inv.gt(0) && buyUsd.gt(0) && curUsd.gt(0);
  const usdBought = hasUsd ? inv.div(buyUsd) : null;
  const usdToday = usdBought ? usdBought.mul(curUsd) : null;

  const hasGold = inv.gt(0) && buyGold.gt(0) && curGold.gt(0);
  const goldBought = hasGold ? inv.div(buyGold) : null;
  const goldToday = goldBought ? goldBought.mul(curGold) : null;

  return {
    initialInventoryTomans: round12(inv),
    usdAtBuy: usdBought ? round12(usdBought) : null,
    usdReplacementTodayTomans: usdToday ? round12(usdToday) : null,
    usdReplacementGapTomans: usdToday ? round12(usdToday.minus(inv)) : null,
    goldGramsAtBuy: goldBought ? round12(goldBought) : null,
    goldReplacementTodayTomans: goldToday ? round12(goldToday) : null,
    goldReplacementGapTomans: goldToday ? round12(goldToday.minus(inv)) : null
  };
}

// ---------------------------------------------------------------------------
// محاسبه بهای جایگزینی کالا و سود قابل تکرار پس از فروش
// (تفکیک سود تاریخی، سود جایگزینی و کسری سرمایه برای خرید مجدد)
// ---------------------------------------------------------------------------

export type ReplacementPriceBasis = 'manual_supplier' | 'fx_or_inflation_estimate' | 'historical';

export interface InventoryReplacementItemInput {
  id: string;
  name: string;
  /** تعداد کل موجودی اولیه یا فعلی */
  quantityTotal: number;
  /** تعداد فروخته‌شده در دوره */
  quantitySold: number;
  /** قیمت خرید تاریخی هر واحد (تومان) */
  historicalUnitCost: number;
  /** تاریخ خرید (اختیاری) */
  purchaseDate?: string;
  /** قیمت فروش فعلی هر واحد (تومان) */
  currentSellingPrice: number;
  /** قیمت جایگزینی واقعی هر واحد اعلام‌شده توسط تأمین‌کننده (اولویت اول) */
  manualReplacementUnitCost?: number | null;
  /** تاریخ قیمت جایگزینی (اختیاری) */
  replacementPriceDate?: string;
  /** نام تأمین‌کننده یا منبع قیمت (اختیاری) */
  supplierName?: string;
  /** درصد تخمینی افزایش قیمت بر اساس دلار یا تورم (فقط وقتی قیمت دستی وارد نشده) */
  estimateIncreasePercent?: number | null;
  /** هزینه حمل و خرید مجدد به ازای هر واحد (تومان) */
  restockFreightPerUnit?: number;
  /** هزینه‌های جانبی تأمین به ازای هر واحد (تومان) */
  restockMiscPerUnit?: number;
  /** هزینه‌های متغیر فروش به ازای هر واحد فروخته‌شده (تومان: بسته‌بندی، ارسال به مشتری، کارمزد و ...) */
  variableCostPerSoldUnit?: number;
}

export interface InventoryReplacementItemResult {
  id: string;
  name: string;
  quantityTotal: number;
  quantitySold: number;
  quantityRemaining: number;
  historicalUnitCost: number;
  replacementUnitCostUsed: number;
  replacementBasis: ReplacementPriceBasis;
  currentSellingPrice: number;
  purchaseDate?: string;
  replacementPriceDate?: string;
  supplierName?: string;
  /** هزینه‌های جدید حمل و تأمین هر واحد */
  restockExtraPerUnit: number;
  /** کل هزینه خرید مجدد یک واحد (قیمت جایگزینی + حمل + جانبی) */
  totalRestockCostPerUnit: number;
  /** حداقل قیمت فروش لازم فقط برای حفظ موجودی کالا */
  inventoryPreservationUnitPrice: number;
  /** سود ناخالص هر واحد بر اساس قیمت خرید تاریخی */
  historicalUnitGrossProfit: number;
  /** سود یا زیان هر واحد بر اساس قیمت جایگزینی امروز */
  replacementUnitGrossProfit: number;
  /** ارقام کل برای تعداد فروخته‌شده */
  soldRevenue: number;
  soldHistoricalCogs: number;
  soldReplacementGoodsCost: number;
  soldRestockExtraCosts: number;
  soldTotalRestockNeeded: number;
  soldVariableSalesCosts: number;
  soldAvailableForRestock: number;
  /** سود بر اساس قیمت خرید اولیه */
  historicalGrossProfit: number;
  /** سود یا زیان بر اساس قیمت خرید مجدد امروز */
  replacementGrossProfit: number;
  /** کسری (منفی) یا مازاد (مثبت) سرمایه برای خرید مجدد موجودی فروخته‌شده */
  restockCapitalGap: number;
  /** موجودی باقی‌مانده (فروش‌نرفته) — جدا از کالاهای فروخته‌شده */
  remainingHistoricalValue: number;
  remainingReplacementValue: number;
  /** آیا سود تاریخی مثبت است اما پول فروش برای خرید مجدد کافی نیست؟ */
  hasPaperProfitButShortfall: boolean;
}

export function calcInventoryReplacementItem(
  item: InventoryReplacementItemInput
): InventoryReplacementItemResult {
  const qtySold = max0(D(item.quantitySold || 0));
  const qtyTotalRaw = max0(D(item.quantityTotal || 0));
  const qtyTotal = qtyTotalRaw.lt(qtySold) ? qtySold : qtyTotalRaw;
  const qtyRemaining = qtyTotal.minus(qtySold);

  const histUnit = max0(D(item.historicalUnitCost || 0));
  const sellUnit = max0(D(item.currentSellingPrice || 0));
  const freightUnit = max0(D(item.restockFreightPerUnit || 0));
  const miscUnit = max0(D(item.restockMiscPerUnit || 0));
  const varSalesUnit = max0(D(item.variableCostPerSoldUnit || 0));

  let repUnit: Decimal;
  let basis: ReplacementPriceBasis;
  if (item.manualReplacementUnitCost != null && item.manualReplacementUnitCost > 0) {
    repUnit = D(item.manualReplacementUnitCost);
    basis = 'manual_supplier';
  } else if (item.estimateIncreasePercent != null && item.estimateIncreasePercent !== 0) {
    const inc = D(item.estimateIncreasePercent).div(100);
    repUnit = max0(histUnit.mul(D(1).plus(inc)));
    basis = 'fx_or_inflation_estimate';
  } else {
    repUnit = histUnit;
    basis = 'historical';
  }

  const restockExtraPerUnit = freightUnit.plus(miscUnit);
  const totalRestockCostPerUnit = repUnit.plus(restockExtraPerUnit);

  const historicalUnitGrossProfit = sellUnit.minus(histUnit);
  const replacementUnitGrossProfit = sellUnit.minus(repUnit);

  const soldRevenue = sellUnit.mul(qtySold);
  const soldHistoricalCogs = histUnit.mul(qtySold);
  const soldReplacementGoodsCost = repUnit.mul(qtySold);
  const soldRestockExtraCosts = restockExtraPerUnit.mul(qtySold);
  const soldTotalRestockNeeded = totalRestockCostPerUnit.mul(qtySold);
  const soldVariableSalesCosts = varSalesUnit.mul(qtySold);
  const soldAvailableForRestock = max0(soldRevenue.minus(soldVariableSalesCosts));

  const historicalGrossProfit = soldRevenue.minus(soldHistoricalCogs);
  const replacementGrossProfit = soldRevenue.minus(soldReplacementGoodsCost);
  const restockCapitalGap = soldAvailableForRestock.minus(soldTotalRestockNeeded);

  const remainingHistoricalValue = histUnit.mul(qtyRemaining);
  const remainingReplacementValue = repUnit.mul(qtyRemaining);

  return {
    id: item.id,
    name: item.name,
    quantityTotal: round12(qtyTotal),
    quantitySold: round12(qtySold),
    quantityRemaining: round12(qtyRemaining),
    historicalUnitCost: round12(histUnit),
    replacementUnitCostUsed: round12(repUnit),
    replacementBasis: basis,
    currentSellingPrice: round12(sellUnit),
    purchaseDate: item.purchaseDate,
    replacementPriceDate: item.replacementPriceDate,
    supplierName: item.supplierName,
    restockExtraPerUnit: round12(restockExtraPerUnit),
    totalRestockCostPerUnit: round12(totalRestockCostPerUnit),
    inventoryPreservationUnitPrice: round12(totalRestockCostPerUnit),
    historicalUnitGrossProfit: round12(historicalUnitGrossProfit),
    replacementUnitGrossProfit: round12(replacementUnitGrossProfit),
    soldRevenue: round12(soldRevenue),
    soldHistoricalCogs: round12(soldHistoricalCogs),
    soldReplacementGoodsCost: round12(soldReplacementGoodsCost),
    soldRestockExtraCosts: round12(soldRestockExtraCosts),
    soldTotalRestockNeeded: round12(soldTotalRestockNeeded),
    soldVariableSalesCosts: round12(soldVariableSalesCosts),
    soldAvailableForRestock: round12(soldAvailableForRestock),
    historicalGrossProfit: round12(historicalGrossProfit),
    replacementGrossProfit: round12(replacementGrossProfit),
    restockCapitalGap: round12(restockCapitalGap),
    remainingHistoricalValue: round12(remainingHistoricalValue),
    remainingReplacementValue: round12(remainingReplacementValue),
    hasPaperProfitButShortfall: historicalGrossProfit.gt(0) && restockCapitalGap.lt(0)
  };
}

export interface InventoryReplacementSummary {
  totalUnitsSold: number;
  totalUnitsRemaining: number;
  totalSalesRevenue: number;
  totalHistoricalCogs: number;
  totalReplacementGoodsCost: number;
  totalRestockExtraCosts: number;
  totalRestockNeeded: number;
  totalVariableSalesCosts: number;
  totalAvailableForRestock: number;
  totalHistoricalGrossProfit: number;
  totalReplacementGrossProfit: number;
  totalRestockCapitalGap: number;
  totalRemainingHistoricalValue: number;
  totalRemainingReplacementValue: number;
  hasPaperProfitButShortfall: boolean;
  items: InventoryReplacementItemResult[];
}

export function calcInventoryReplacementSummary(
  items: InventoryReplacementItemInput[]
): InventoryReplacementSummary {
  const results = items.map(calcInventoryReplacementItem);

  let unitsSold = D(0);
  let unitsRem = D(0);
  let revenue = D(0);
  let histCogs = D(0);
  let repGoods = D(0);
  let restockExtra = D(0);
  let restockNeeded = D(0);
  let varCosts = D(0);
  let available = D(0);
  let histProfit = D(0);
  let repProfit = D(0);
  let gap = D(0);
  let remHist = D(0);
  let remRep = D(0);

  for (const r of results) {
    unitsSold = unitsSold.plus(r.quantitySold);
    unitsRem = unitsRem.plus(r.quantityRemaining);
    revenue = revenue.plus(r.soldRevenue);
    histCogs = histCogs.plus(r.soldHistoricalCogs);
    repGoods = repGoods.plus(r.soldReplacementGoodsCost);
    restockExtra = restockExtra.plus(r.soldRestockExtraCosts);
    restockNeeded = restockNeeded.plus(r.soldTotalRestockNeeded);
    varCosts = varCosts.plus(r.soldVariableSalesCosts);
    available = available.plus(r.soldAvailableForRestock);
    histProfit = histProfit.plus(r.historicalGrossProfit);
    repProfit = repProfit.plus(r.replacementGrossProfit);
    gap = gap.plus(r.restockCapitalGap);
    remHist = remHist.plus(r.remainingHistoricalValue);
    remRep = remRep.plus(r.remainingReplacementValue);
  }

  return {
    totalUnitsSold: round12(unitsSold),
    totalUnitsRemaining: round12(unitsRem),
    totalSalesRevenue: round12(revenue),
    totalHistoricalCogs: round12(histCogs),
    totalReplacementGoodsCost: round12(repGoods),
    totalRestockExtraCosts: round12(restockExtra),
    totalRestockNeeded: round12(restockNeeded),
    totalVariableSalesCosts: round12(varCosts),
    totalAvailableForRestock: round12(available),
    totalHistoricalGrossProfit: round12(histProfit),
    totalReplacementGrossProfit: round12(repProfit),
    totalRestockCapitalGap: round12(gap),
    totalRemainingHistoricalValue: round12(remHist),
    totalRemainingReplacementValue: round12(remRep),
    hasPaperProfitButShortfall: histProfit.gt(0) && gap.lt(0),
    items: results
  };
}

// ---------------------------------------------------------------------------
// جمع‌بندی اجرایی نهایی و ممیزی دوباره‌شماری (مرحله هفتم و نهم)
// ---------------------------------------------------------------------------

export interface DoubleCountAuditItem {
  code:
    | 'owner_labor_overlap'
    | 'missing_historical_usd'
    | 'missing_historical_gold'
    | 'paper_profit_restock_shortfall'
    | 'negative_contribution_margin'
    | 'tier_order_anomaly';
  severity: 'info' | 'warn';
  message: string;
}

export interface ExecutiveEconomicSummaryInput {
  actualMonthlySales: number;
  threeTier: ThreeTierBreakEvenResult;
  status: BreakEvenStatusResult;
  /** نتیجه مقایسه سرمایه اولیه با دلار و طلا (اختیاری) */
  benchmark?: CapitalBenchmarkResult | null;
  /** آیا عملکرد تجمعی کامل شامل برداشت‌ها و سرمایه‌گذاری‌های بعدی وارد شده؟ */
  hasFullCashFlowLedger?: boolean;
  /** نتیجه تحلیل بهای جایگزینی کالا (اختیاری) */
  replacement?: InventoryReplacementSummary | null;
  /** نتیجه فروش لازم برای جبران عقب‌ماندگی (اختیاری) */
  catchUp?: CapitalCatchUpResult | null;
  /** آیا نرخ‌های تاریخی دلار/طلا موجودند؟ */
  usdShortfallLabel?: string;
}

export interface ExecutiveEconomicSummaryResult {
  operatingStatusLabel: string;
  operatingStatusKind: BreakEvenStatusKind;
  capitalComparisonTitle: string;
  capitalStatusLabel: string;
  /** پاسخ‌های کلیدی ۱۰گانه */
  totalStartupCapital: number | null;
  recoverableAssetsValue: number | null;
  netRecoverableValue: number | null;
  sunkCostsTotal: number | null;
  financialLiabilitiesTotal: number | null;
  usdGapTomans: number | null;
  goldGapTomans: number | null;
  cashBreakEvenMonthly: number | null;
  cashBreakEvenDaily: number | null;
  accountingBreakEvenMonthly: number | null;
  accountingBreakEvenDaily: number | null;
  economicBreakEvenMonthly: number | null;
  economicBreakEvenDaily: number | null;
  extraMonthlyNeededForEconomicBE: number | null;
  extraDailyNeededForEconomicBE: number | null;
  catchUpTotalMonthlySales: number | null;
  catchUpExtraDailySales: number | null;
  /** متن توضیحی پویا به زبان ساده بر اساس اعداد واقعی کاربر */
  narrativeLines: string[];
  /** گزارش ممیزی خودکار دوباره‌شماری و کمبود داده */
  auditItems: DoubleCountAuditItem[];
}

function fmtTomanFa(v: number): string {
  const abs = Math.round(Math.abs(v)).toLocaleString('en-US');
  const fa = abs.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
  return `${v < 0 ? '-' : ''}${fa} تومان`;
}

export function auditDoubleCounting(
  input: ExecutiveEconomicSummaryInput
): DoubleCountAuditItem[] {
  const items: DoubleCountAuditItem[] = [];

  if (input.threeTier.ownerLaborDoubleCountPrevented) {
    items.push({
      code: 'owner_labor_overlap',
      severity: 'info',
      message:
        'دستمزد واقعی پرداختی به مالک از ارزش فرصت کار او کسر شد تا کار مالک دو بار شمرده نشود.'
    });
  }

  if (input.benchmark?.hasMissingUsdRates) {
    items.push({
      code: 'missing_historical_usd',
      severity: 'warn',
      message:
        'نرخ تاریخی دلار برای برخی سرمایه‌گذاری‌ها وارد نشده است؛ مقایسه دلاری فقط روی اقلام دارای نرخ انجام شد.'
    });
  }

  if (input.benchmark?.hasMissingGoldRates) {
    items.push({
      code: 'missing_historical_gold',
      severity: 'warn',
      message:
        'قیمت تاریخی طلای ۱۸ عیار برای برخی سرمایه‌گذاری‌ها وارد نشده است؛ مقایسه طلایی فقط روی اقلام دارای قیمت انجام شد.'
    });
  }

  if (input.replacement?.hasPaperProfitButShortfall) {
    items.push({
      code: 'paper_profit_restock_shortfall',
      severity: 'warn',
      message:
        'سود بر اساس قیمت خرید اولیه مثبت است، اما به دلیل رشد قیمت جایگزینی، پول فروش برای خرید مجدد همان تعداد کالا کافی نیست.'
    });
  }

  if (input.threeTier.contributionMarginRatioPercent <= 0) {
    items.push({
      code: 'negative_contribution_margin',
      severity: 'warn',
      message:
        'حاشیه مشارکت صفر یا منفی است؛ افزایش فروش در این ساختار قیمتی زیان را کاهش نمی‌دهد.'
    });
  }

  if (!input.threeTier.tierOrderValid) {
    items.push({
      code: 'tier_order_anomaly',
      severity: 'warn',
      message:
        'ترتیب سه سطح سربه‌سر غیرمعمول است؛ مبنای هزینه‌های ثابت و استهلاک را بررسی کنید.'
    });
  }

  return items;
}

export function buildExecutiveEconomicSummary(
  input: ExecutiveEconomicSummaryInput
): ExecutiveEconomicSummaryResult {
  const { threeTier, status, benchmark, replacement, catchUp } = input;
  const days = Math.max(1, threeTier.operatingDaysPerMonth || DEFAULT_OPERATING_DAYS_PER_MONTH);
  const actual = Math.max(0, input.actualMonthlySales || 0);

  const econMonthly = threeTier.economic.monthlyRequiredSales;
  const extraEconMonthly =
    econMonthly !== null && actual < econMonthly ? round12(D(econMonthly).minus(D(actual))) : 0;
  const extraEconDaily =
    extraEconMonthly !== null && extraEconMonthly > 0
      ? round12(D(extraEconMonthly).div(D(days)))
      : 0;

  const capitalComparisonTitle = input.hasFullCashFlowLedger
    ? 'بازده تجمعی کل کسب‌وکار در مقایسه با دلار و طلا'
    : 'مقایسه ارزش سرمایه‌گذاری اولیه با دلار و طلا';

  let capitalStatusLabel = 'در انتظار ورود نرخ‌های تاریخی';
  let usdGap: number | null = null;
  let goldGap: number | null = null;

  if (benchmark) {
    const hasUsd = benchmark.totalUsdValueTodayToman > 0;
    const hasGold = benchmark.totalGoldValueTodayToman > 0;
    usdGap = hasUsd ? benchmark.usdNetGapToman : null;
    goldGap = hasGold ? benchmark.goldNetGapToman : null;

    if (hasUsd && hasGold) {
      if (benchmark.usdNetGapToman >= 0 && benchmark.goldNetGapToman >= 0) {
        capitalStatusLabel = 'جلوتر از دلار و طلا';
      } else if (benchmark.usdNetGapToman < 0 && benchmark.goldNetGapToman < 0) {
        capitalStatusLabel = 'عقب‌تر از دلار و طلا';
      } else {
        capitalStatusLabel =
          benchmark.usdNetGapToman < 0 ? 'عقب‌تر از دلار، جلوتر از طلا' : 'جلوتر از دلار، عقب‌تر از طلا';
      }
    } else if (hasUsd) {
      capitalStatusLabel = benchmark.usdNetGapToman >= 0 ? 'جلوتر از دلار' : 'عقب‌تر از دلار';
    } else if (hasGold) {
      capitalStatusLabel = benchmark.goldNetGapToman >= 0 ? 'جلوتر از طلا' : 'عقب‌تر از طلا';
    }
  }

  const narrativeLines: string[] = [];

  // ۱. وضعیت فعالیت جاری
  if (threeTier.contributionMarginRatioPercent <= 0) {
    narrativeLines.push(
      'با ترکیب فعلی قیمت و هزینه‌های متغیر، حاشیه مشارکت صفر یا منفی است؛ پیش از افزایش فروش باید قیمت‌گذاری یا بهای خرید اصلاح شود.'
    );
  } else if (status.kind === 'cash_loss') {
    narrativeLines.push(
      `با فروش ماهانه فعلی (${fmtTomanFa(actual)})، درآمد حتی هزینه‌های نقدی و جاری را پوشش نمی‌دهد و فعالیت با کسری نقدینگی روبه‌رو است.`
    );
  } else if (status.kind === 'at_cash_be' || status.kind === 'cash_surplus_accounting_loss') {
    narrativeLines.push(
      `فروش فعلی (${fmtTomanFa(actual)}) هزینه‌های نقدی را پوشش می‌دهد، اما پس از احتساب استهلاک هنوز به سربه‌سر حسابداری نرسیده است.`
    );
  } else if (status.kind === 'at_accounting_be' || status.kind === 'accounting_profit_economic_loss') {
    narrativeLines.push(
      `کسب‌وکار از نظر حسابداری در محدوده سربه‌سر یا سود است، اما هنوز ارزش کار مالک و هزینه فرصت سرمایه به‌طور کامل جبران نشده است.`
    );
  } else {
    narrativeLines.push(
      `فروش ماهانه فعلی (${fmtTomanFa(actual)}) تمام هزینه‌های نقدی، استهلاک، ارزش کار مالک و هزینه فرصت سرمایه را پوشش داده است.`
    );
  }

  // ۲. فاصله تا سربه‌سر اقتصادی
  if (econMonthly !== null && extraEconMonthly > 0) {
    narrativeLines.push(
      `برای رسیدن به سربه‌سر اقتصادی، باید فروش ماهانه به ${fmtTomanFa(econMonthly)} برسد (افزایش ${fmtTomanFa(extraEconMonthly)} در ماه یا ${fmtTomanFa(extraEconDaily)} در روز).`
    );
  }

  // ۳. مقایسه سرمایه اولیه با دلار و طلا
  if (usdGap !== null || goldGap !== null) {
    const parts: string[] = [];
    if (usdGap !== null) {
      parts.push(
        usdGap >= 0
          ? `${fmtTomanFa(usdGap)} جلوتر از دلار`
          : `${fmtTomanFa(Math.abs(usdGap))} عقب‌تر از دلار`
      );
    }
    if (goldGap !== null) {
      parts.push(
        goldGap >= 0
          ? `${fmtTomanFa(goldGap)} جلوتر از طلای ۱۸ عیار`
          : `${fmtTomanFa(Math.abs(goldGap))} عقب‌تر از طلای ۱۸ عیار`
      );
    }
    narrativeLines.push(`ارزش خالص قابل بازیابی سرمایه در حال حاضر ${parts.join(' و ')} است.`);
  } else if (benchmark) {
    narrativeLines.push(
      'برای مقایسه دقیق سرمایه با دلار و طلای ۱۸ عیار، نرخ خرید در تاریخ پرداخت‌ها را وارد کنید.'
    );
  }

  // ۴. هشدار بهای جایگزینی
  if (replacement?.hasPaperProfitButShortfall) {
    narrativeLines.push(
      `توجه: سود بر اساس خرید اولیه ${fmtTomanFa(replacement.totalHistoricalGrossProfit)} است، اما برای خرید مجدد همان تعداد کالا ${fmtTomanFa(Math.abs(replacement.totalRestockCapitalGap))} کسری سرمایه دارید.`
    );
  }

  // ۵. هدف جبران عقب‌ماندگی
  if (catchUp && catchUp.totalMonthlySalesWithEconomicBE !== null && (catchUp.extraMonthlySales ?? 0) > 0) {
    narrativeLines.push(
      `برای پوشش کامل هزینه‌های اقتصادی و جبران عقب‌ماندگی در دوره انتخاب‌شده، به فروش ماهانه ${fmtTomanFa(catchUp.totalMonthlySalesWithEconomicBE)} نیاز دارید.`
    );
  }

  return {
    operatingStatusLabel: status.label,
    operatingStatusKind: status.kind,
    capitalComparisonTitle,
    capitalStatusLabel,
    totalStartupCapital: benchmark ? benchmark.totalPaidCapital : null,
    recoverableAssetsValue: benchmark ? benchmark.totalRecoverablePrincipal : null,
    netRecoverableValue: benchmark ? benchmark.netRecoverableValue : null,
    sunkCostsTotal: benchmark ? benchmark.sunkCostsTotal : null,
    financialLiabilitiesTotal: benchmark ? benchmark.financialLiabilitiesTotal : null,
    usdGapTomans: usdGap,
    goldGapTomans: goldGap,
    cashBreakEvenMonthly: threeTier.cash.monthlyRequiredSales,
    cashBreakEvenDaily: threeTier.cash.dailyRequiredSales,
    accountingBreakEvenMonthly: threeTier.accounting.monthlyRequiredSales,
    accountingBreakEvenDaily: threeTier.accounting.dailyRequiredSales,
    economicBreakEvenMonthly: econMonthly,
    economicBreakEvenDaily: threeTier.economic.dailyRequiredSales,
    extraMonthlyNeededForEconomicBE: extraEconMonthly,
    extraDailyNeededForEconomicBE: extraEconDaily,
    catchUpTotalMonthlySales: catchUp?.totalMonthlySalesWithEconomicBE ?? null,
    catchUpExtraDailySales: catchUp?.extraDailySales ?? null,
    narrativeLines,
    auditItems: auditDoubleCounting(input)
  };
}
