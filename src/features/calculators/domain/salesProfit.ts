/**
 * محاسبه‌گر سود واقعی فروش و قیمت‌گذاری کالا — برگرفته از مدل حسابداری خرده‌فروشی و فروشگاه
 * به‌همراه اصلاحات کلیدی:
 *   ۱) تفکیک شفاف «بازده روی کل هزینه‌ها» و «حاشیه سود خالص روی فروش»
 *   ۲) هم‌ترازی مالیات روی سود ماهانه و درصد سود
 *   ۳) امکان انتخاب روش سرشکن هزینهٔ ثابت بین «درصدی از فروش» و «سهم برابر به ازای هر سفارش»
 *   ۴) محاسبهٔ فروش سربه‌سر ماهانه (سود صفر)
 *   ۵) امکان اختیاری لحاظ کردن تورم / هزینهٔ جایگزینی کالا به نرخ روز
 *
 * همهٔ محاسبات با decimal.js انجام می‌شود.
 */
import { D, round12, type Decimal } from './money';

export type FixedCostAllocationMode = 'percent_of_sale' | 'per_order';
export type TargetProfitBasis = 'after_tax' | 'before_tax';
export type ProductStatus = 'loss' | 'low_profit' | 'good';

export interface SalesProfitInput {
  /** هزینه‌های ثابت ماهانه (تومان) */
  monthlyFixedCosts: number;
  /** فروش کل یا پیش‌بینی‌شدهٔ ماه (تومان) */
  monthlyRevenue: number;
  /** بهای خرید جنس‌هایی که در ماه فروخته شده (تومان) */
  monthlyCogs: number;
  /** تعداد سفارش‌های ماه (عدد) */
  monthlyOrders: number;
  /** جمع هزینه‌های ثابت هر سفارش: بسته‌بندی + ارسال + ... (تومان) */
  perOrderVariableCost: number;
  /** جمع هزینه‌های درصدی از مبلغ فروش: کارمزد درگاه + کمیسیون + مرجوعی + ... (٪) */
  variableSalesPercent: number;
  /** آیا مالیات بر سود اعمال شود؟ */
  taxEnabled: boolean;
  /** نرخ مالیات بر سود (٪، ۰ تا ۹۹) */
  taxRatePercent: number;
  /** سود خالص دلخواه از قیمت تمام‌شده (٪) */
  targetProfitPercent: number;
  /** مبنای سود دلخواه: بعد از مالیات یا قبل از مالیات */
  targetProfitBasis: TargetProfitBasis;
  /** پلهٔ رند کردن قیمت فروش پیشنهادی (تومان، مثلاً ۱۰٬۰۰۰) */
  priceRoundingStep: number;
  /** روش سرشکن هزینهٔ ثابت روی هر کالا */
  allocationMode: FixedCostAllocationMode;
  /** درصد افزایش هزینهٔ جایگزینی کالا نسبت به قیمت خرید قبلی (۰ = بدون تعدیل تورمی) */
  replacementInflationPercent?: number;
}

export interface SalesProfitSummary {
  monthlyFixedCosts: number;
  effectiveCogs: number;
  totalVariablePerOrderCosts: number;
  totalVariablePercentCosts: number;
  totalMonthlyCost: number;

  preTaxProfit: number;
  taxAmount: number;
  netProfit: number;

  /** سود خالص ÷ کل هزینهٔ ماه (مطابق مبنای اکسل «سود از قیمت تمام‌شده») */
  returnOnCostPercent: number;
  /** سود قبل از مالیات ÷ کل هزینهٔ ماه */
  preTaxReturnOnCostPercent: number;
  /** حاشیه سود خالص روی مبلغ فروش (سود خالص ÷ فروش کل) */
  netMarginOnSalesPercent: number;

  /** الان به‌طور میانگین چند درصد روی قیمت خرید کشیده شده است */
  currentMarkupPercent: number | null;
  /** برای رسیدن به سود دلخواه، روی میانگین خرید چند درصد باید کشید (null = غیرممکن) */
  requiredMarkupPercent: number | null;
  /** حداقل فروش ماهانه برای سربه‌سر شدن (سود خالص صفر) */
  monthlyBreakEvenSales: number | null;

  /** سهم هزینه‌های ثابت از هر ۱۰۰ تومان فروش */
  fixedSharePer100Tomans: number;
  /** سهم هزینهٔ ثابت هر سفارش (تومان) */
  fixedCostPerOrder: number;
  /** نرخ کارمزد و هزینه‌های درصدی (۰..۱) */
  variableSalesRate: number;
  /** مجموع سهم درصدی سربار ثابت + متغیر در مدل درصدی */
  combinedPercentOverheadRate: number;
  /** نرخ مالیات مؤثر (۰..۰.۹۹) */
  effectiveTaxRate: number;
  /** سود هدف قبل از مالیات (نسبت روی بهای تمام‌شده) */
  preTaxTargetRate: number;
  /** ضریب هدف (۱ + preTaxTargetRate) */
  targetMultiplier: number;
  /** مخرج فرمول قیمت پیشنهادی در مدل درصدی */
  percentModelDenominator: number;
  /** پلهٔ رندسازی معتبر (≥ ۱) */
  roundingStep: number;
  /** آیا تعداد سفارش صفر یا خالی است؟ */
  ordersMissing: boolean;
  /** هشدار تخصیص هزینه ثابت در حالت نبود تعداد سفارش */
  fixedCostAllocationWarning: string | null;
  /** معادل حاشیه سود ناخالص روی فروش برای نرخ مارکاپ فعلی (٪) */
  currentGrossMarginPercent: number | null;
  /** سهم هزینه متغیر هر سفارش از فروش (۰..۱) */
  perOrderVariableShare: number;
}

export interface ProductPricingInput {
  id: string;
  name: string;
  purchasePrice: number;
  sellingPrice: number | null;
}

export interface ProductPricingResult {
  id: string;
  name: string;
  purchasePrice: number;
  effectivePurchasePrice: number;
  sellingPrice: number | null;

  /** قیمت تمام‌شدهٔ واقعی کالا (تومان) */
  totalCost: number;
  /** سود هر فروش (پس از کسر مالیات در صورت فعال بودن) */
  netProfit: number | null;
  /** درصد سود نسبت به قیمت تمام‌شده */
  profitOnCostPercent: number | null;
  /** درصد سود نسبت به قیمت فروش */
  profitOnSalesPercent: number | null;
  /** وضعیت سودآوری */
  status: ProductStatus | null;

  /** قیمت فروش پیشنهادی رندشده به بالا (null = غیرممکن) */
  suggestedPriceRounded: number | null;
  /** درصد کشیدن روی قیمت خرید برای قیمت پیشنهادی */
  suggestedMarkupPercent: number | null;
}

const max0 = (v: Decimal) => (v.isNegative() ? D(0) : v);

function roundUpToStep(value: Decimal, step: Decimal): number {
  if (step.lte(1)) return Math.ceil(value.toNumber());
  const units = value.div(step).toDecimalPlaces(6, 4); // ROUND_HALF_UP matching Excel ROUND(..., 6)
  return Math.ceil(units.toNumber()) * step.toNumber();
}

export function calcSalesProfitSummary(input: SalesProfitInput): SalesProfitSummary | null {
  const revenue = D(input.monthlyRevenue);
  const rawCogs = D(input.monthlyCogs);
  if (revenue.lte(0) || rawCogs.lte(0)) return null;

  const fixed = max0(D(input.monthlyFixedCosts));
  const orders = max0(D(input.monthlyOrders));
  const perOrder = max0(D(input.perOrderVariableCost));
  const inflationRate = max0(D(input.replacementInflationPercent ?? 0)).div(100);
  const effectiveCogs = rawCogs.times(D(1).plus(inflationRate));

  const rawVarPct = D(input.variableSalesPercent).div(100);
  const varRate = rawVarPct.isNegative() ? D(0) : rawVarPct.gte(0.99) ? D(0.99) : rawVarPct;

  const rawTax = input.taxEnabled ? D(input.taxRatePercent).div(100) : D(0);
  const taxRate = rawTax.isNegative() ? D(0) : rawTax.gte(0.99) ? D(0.99) : rawTax;

  const targetRate = max0(D(input.targetProfitPercent).div(100));
  const preTaxTargetRate =
    input.taxEnabled && input.targetProfitBasis === 'after_tax'
      ? targetRate.div(D(1).minus(taxRate))
      : targetRate;
  const targetMult = D(1).plus(preTaxTargetRate);

  const totalPerOrder = orders.times(perOrder);
  const totalVarPct = varRate.times(revenue);
  const totalMonthlyCost = effectiveCogs.plus(fixed).plus(totalPerOrder).plus(totalVarPct);

  const preTaxProfit = revenue.minus(totalMonthlyCost);
  const taxAmount = input.taxEnabled ? taxRate.times(max0(preTaxProfit)) : D(0);
  const netProfit = preTaxProfit.minus(taxAmount);

  const returnOnCost = totalMonthlyCost.gt(0) ? netProfit.div(totalMonthlyCost).times(100) : D(0);
  const preTaxReturnOnCost = totalMonthlyCost.gt(0) ? preTaxProfit.div(totalMonthlyCost).times(100) : D(0);
  const netMarginOnSales = revenue.gt(0) ? netProfit.div(revenue).times(100) : D(0);

  const currentMarkup = effectiveCogs.gt(0) ? revenue.div(effectiveCogs).minus(1).times(100) : null;

  const fixedShareRate = fixed.div(revenue);
  const combinedPercentRate = fixedShareRate.plus(varRate);
  const percentDenom = D(1).minus(targetMult.times(combinedPercentRate));

  // میانگین خرید هر سفارش و مارکاپ لازم (مطابق H26..H28 اکسل)
  let requiredMarkup: number | null = null;
  if (orders.gt(0)) {
    const avgCogsPerOrder = effectiveCogs.div(orders);
    const fixedPerOrder = fixed.div(orders);
    const avgDenom = D(1).minus(targetMult.times(varRate));
    if (avgCogsPerOrder.gt(0) && avgDenom.gt(0)) {
      const targetAvgPrice = targetMult.times(avgCogsPerOrder.plus(perOrder).plus(fixedPerOrder)).div(avgDenom);
      if (targetAvgPrice.gt(0)) {
        requiredMarkup = round12(targetAvgPrice.div(avgCogsPerOrder).minus(1).times(100));
      }
    }
  }

  // فروش ماهانهٔ سربه‌سر (سود صفر): هزینه بسته‌بندی/ارسال هر سفارش یک هزینه متغیر است و در مخرج (حاشیه مشارکت) لحاظ می‌شود.
  const cogsShare = effectiveCogs.div(revenue);
  const perOrderShare = totalPerOrder.div(revenue);
  const contributionRatio = D(1).minus(cogsShare).minus(varRate).minus(perOrderShare);
  const monthlyBreakEvenSales = contributionRatio.gt(0)
    ? round12(fixed.div(contributionRatio))
    : null;

  const ordersMissing = orders.lte(0);
  const fixedCostAllocationWarning =
    ordersMissing && input.allocationMode === 'per_order'
      ? 'تعداد سفارش ماه صفر یا خالی است؛ برای تخصیص دقیق هزینه ثابت هر سفارش، تعداد سفارش را وارد کنید یا آگاهانه روش «درصدی از قیمت فروش» را انتخاب کنید.'
      : null;

  const currentGrossMargin =
    revenue.gt(0) ? revenue.minus(effectiveCogs).div(revenue).times(100) : null;

  const stepNum = Math.max(1, Math.round(input.priceRoundingStep || 1));

  return {
    monthlyFixedCosts: round12(fixed),
    effectiveCogs: round12(effectiveCogs),
    totalVariablePerOrderCosts: round12(totalPerOrder),
    totalVariablePercentCosts: round12(totalVarPct),
    totalMonthlyCost: round12(totalMonthlyCost),
    preTaxProfit: round12(preTaxProfit),
    taxAmount: round12(taxAmount),
    netProfit: round12(netProfit),
    returnOnCostPercent: round12(returnOnCost),
    preTaxReturnOnCostPercent: round12(preTaxReturnOnCost),
    netMarginOnSalesPercent: round12(netMarginOnSales),
    currentMarkupPercent: currentMarkup ? round12(currentMarkup) : null,
    requiredMarkupPercent: requiredMarkup,
    monthlyBreakEvenSales,
    fixedSharePer100Tomans: round12(fixedShareRate.times(100)),
    fixedCostPerOrder: orders.gt(0) ? round12(fixed.div(orders)) : 0,
    variableSalesRate: round12(varRate),
    combinedPercentOverheadRate: round12(combinedPercentRate),
    effectiveTaxRate: round12(taxRate),
    preTaxTargetRate: round12(preTaxTargetRate),
    targetMultiplier: round12(targetMult),
    percentModelDenominator: round12(percentDenom),
    roundingStep: stepNum,
    ordersMissing,
    fixedCostAllocationWarning,
    currentGrossMarginPercent: currentGrossMargin ? round12(currentGrossMargin) : null,
    perOrderVariableShare: round12(perOrderShare)
  };
}

export function calcProductPricing(
  product: ProductPricingInput,
  input: SalesProfitInput,
  summary: SalesProfitSummary
): ProductPricingResult | null {
  const buy = D(product.purchasePrice);
  if (buy.lte(0)) return null;

  const inflationRate = max0(D(input.replacementInflationPercent ?? 0)).div(100);
  const effectiveBuy = buy.times(D(1).plus(inflationRate));
  const perOrder = max0(D(input.perOrderVariableCost));
  const step = D(summary.roundingStep);
  const targetMult = D(summary.targetMultiplier);
  const varRate = D(summary.variableSalesRate);
  const overheadRate = D(summary.combinedPercentOverheadRate);
  const fixedPerOrder = D(summary.fixedCostPerOrder);

  // ۱) قیمت فروش پیشنهادی
  let rawSuggested: Decimal | null = null;
  if (input.allocationMode === 'per_order') {
    const denom = D(1).minus(targetMult.times(varRate));
    if (denom.gt(0)) {
      rawSuggested = targetMult.times(effectiveBuy.plus(perOrder).plus(fixedPerOrder)).div(denom);
    }
  } else {
    const denom = D(summary.percentModelDenominator);
    if (denom.gt(0)) {
      rawSuggested = targetMult.times(effectiveBuy.plus(perOrder)).div(denom);
    }
  }

  const suggestedRounded = rawSuggested && rawSuggested.gt(0) ? roundUpToStep(rawSuggested, step) : null;
  const suggestedMarkup =
    suggestedRounded !== null ? round12(D(suggestedRounded).div(effectiveBuy).minus(1).times(100)) : null;

  // ۲) قیمت تمام‌شده و سود واقعی فروش فعلی (یا پیشنهادی در صورت خالی بودن قیمت فروش)
  const sellNum = product.sellingPrice !== null && product.sellingPrice > 0 ? product.sellingPrice : null;
  const refPrice = sellNum !== null ? D(sellNum) : suggestedRounded !== null ? D(suggestedRounded) : D(0);

  const totalCost =
    input.allocationMode === 'per_order'
      ? effectiveBuy.plus(perOrder).plus(fixedPerOrder).plus(varRate.times(refPrice))
      : effectiveBuy.plus(perOrder).plus(overheadRate.times(refPrice));

  let netProfit: number | null = null;
  let profitOnCost: number | null = null;
  let profitOnSales: number | null = null;
  let status: ProductStatus | null = null;

  if (sellNum !== null) {
    const sell = D(sellNum);
    const preTax = sell.minus(totalCost);
    // سود نمایش‌داده‌شده در جدول تک‌کالا همیشه پس از کسر مالیات (در صورت فعال بودن) محاسبه می‌شود.
    const afterTax = input.taxEnabled
      ? preTax.minus(D(summary.effectiveTaxRate).times(max0(preTax)))
      : preTax;
    netProfit = round12(afterTax);
    profitOnCost = totalCost.gt(0) ? round12(afterTax.div(totalCost).times(100)) : null;
    profitOnSales = sell.gt(0) ? round12(afterTax.div(sell).times(100)) : null;

    const targetPct = Math.max(0, input.targetProfitPercent);
    if (afterTax.isNegative()) status = 'loss';
    else if (profitOnCost !== null && profitOnCost < targetPct - 0.001) status = 'low_profit';
    else status = 'good';
  }

  return {
    id: product.id,
    name: product.name,
    purchasePrice: round12(buy),
    effectivePurchasePrice: round12(effectiveBuy),
    sellingPrice: sellNum,
    totalCost: Math.round(totalCost.toNumber()),
    netProfit: netProfit !== null ? Math.round(netProfit) : null,
    profitOnCostPercent: profitOnCost,
    profitOnSalesPercent: profitOnSales,
    status,
    suggestedPriceRounded: suggestedRounded,
    suggestedMarkupPercent: suggestedMarkup
  };
}
