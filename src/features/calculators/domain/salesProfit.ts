/**
 * محاسبه‌گر سود واقعی فروش و قیمت‌گذاری کالا — هماهنگ با منطق سه‌سطحی تب «فروش سربه‌سر و بقا»
 *
 *   ۱) تفکیک شفاف «بازده روی کل هزینه‌ها» و «حاشیه سود خالص روی فروش»
 *   ۲) هم‌ترازی مالیات روی سود مشمول مالیات (نه روی کل فروش)
 *   ۳) سه سطح سود و سربه‌سر ماهانه: نقدی، حسابداری، اقتصادی (بدون دوباره‌شماری حقوق مالک)
 *   ۴) تفکیک مستقل «قیمت حفظ موجودی» (خرید مجدد کالا + حمل/تأمین) از سه سطح سربه‌سر:
 *      - قیمت حفظ موجودی
 *      - کف قیمت نقدی
 *      - کف قیمت حسابداری
 *      - کف قیمت اقتصادی
 *      - قیمت فروش پیشنهادی برای سود هدف
 *   ۵) تفکیک مستقل سود بر مبنای خرید تاریخی، سود بر مبنای بهای جایگزینی، و کسری/مازاد خرید مجدد
 *
 * همهٔ محاسبات با decimal.js انجام می‌شود.
 */
import { D, round12, type Decimal } from './money';

export type FixedCostAllocationMode = 'percent_of_sale' | 'per_order';
export type TargetProfitBasis = 'after_tax' | 'before_tax';
export type TargetProfitBase = 'cost' | 'sales';
export type ProductStatus = 'loss' | 'low_profit' | 'good';
export type ProductTierStatus =
  | 'cash_loss'
  | 'cash_surplus_accounting_loss'
  | 'accounting_profit_economic_loss'
  | 'at_economic_be'
  | 'economic_profit';
export type ProductPriceLadderStatus =
  | 'below_preservation'
  | 'at_preservation'
  | 'cash_be'
  | 'accounting_be'
  | 'economic_be'
  | 'economic_profit';
export type PricingCostBasis = 'historical' | 'replacement';
export type ProductReplacementBasis = 'manual_supplier' | 'fx_or_inflation_estimate' | 'historical';

export interface SalesProfitInput {
  /** هزینه‌های ثابت نقدی ماهانه (تومان) */
  monthlyFixedCosts: number;
  /** فروش کل یا پیش‌بینی‌شدهٔ ماه (تومان) */
  monthlyRevenue: number;
  /** بهای خرید یا جایگزینی جنس‌هایی که در ماه فروخته شده (تومان) */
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
  /** سود خالص دلخواه از قیمت تمام‌شده یا فروش (٪) */
  targetProfitPercent: number;
  /** مبنای سود دلخواه: بعد از مالیات یا قبل از مالیات */
  targetProfitBasis: TargetProfitBasis;
  /** نسبت سود هدف به بهای تمام‌شده ('cost') یا مبلغ فروش ('sales') — پیش‌فرض 'cost' */
  targetProfitOn?: TargetProfitBase;
  /** پلهٔ رند کردن قیمت فروش پیشنهادی (تومان، مثلاً ۱۰٬۰۰۰) */
  priceRoundingStep: number;
  /** روش سرشکن هزینهٔ ثابت روی هر کالا */
  allocationMode: FixedCostAllocationMode;
  /** درصد افزایش هزینهٔ جایگزینی کالا نسبت به قیمت خرید قبلی (۰ = بدون تعدیل تورمی) */
  replacementInflationPercent?: number;
  /** استهلاک ماهانه دکور و تجهیزات (اختیاری؛ پیش‌فرض ۰) */
  monthlyDepreciation?: number;
  /** ارزش اقتصادی کل کار صاحب کسب‌وکار در ماه (اختیاری؛ پیش‌فرض ۰) */
  ownerLaborOpportunityMonthly?: number;
  /** بخشی از حقوق مالک که قبلاً در هزینه‌های ثابت نقدی ثبت شده (برای جلوگیری از دوباره‌شماری) */
  ownerSalaryPaidInFixed?: number;
  /** هزینه فرصت سرمایه پول پیش در ماه (اختیاری) */
  depositOpportunityMonthly?: number;
  /** هزینه فرصت سرمایه دکور و تجهیزات در ماه (اختیاری) */
  equipmentOpportunityMonthly?: number;
  /** هزینه فرصت سرمایه درگیر در موجودی کالا در ماه (اختیاری) */
  inventoryOpportunityMonthly?: number;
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

  /** سه سطح هزینه و سود ماهانه (هماهنگ با تب اول) */
  monthlyDepreciation: number;
  effectiveOwnerLaborAddOn: number;
  totalOpportunityCostMonthly: number;
  cashFixedCosts: number;
  accountingFixedCosts: number;
  economicFixedCosts: number;
  cashNetProfit: number;
  accountingPreTaxProfit: number;
  accountingNetProfit: number;
  economicNetProfit: number;
  cashBreakEvenSales: number | null;
  accountingBreakEvenSales: number | null;
  economicBreakEvenSales: number | null;
  monthlyTierOrderValid: boolean;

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
  /** حداقل فروش ماهانه برای سربه‌سر شدن نقدی (سود نقدی صفر) */
  monthlyBreakEvenSales: number | null;

  /** سهم هزینه‌های ثابت نقدی از هر ۱۰۰ تومان فروش */
  fixedSharePer100Tomans: number;
  /** سهم هزینهٔ ثابت نقدی هر سفارش (تومان) */
  fixedCostPerOrder: number;
  /** نرخ کارمزد و هزینه‌های درصدی (۰..۱) */
  variableSalesRate: number;
  /** مجموع سهم درصدی سربار ثابت نقدی + متغیر در مدل درصدی */
  combinedPercentOverheadRate: number;
  /** نرخ استهلاک و اقتصادی به‌صورت سهم از فروش یا به‌ازای هر سفارش */
  depreciationShareRate: number;
  depreciationPerOrder: number;
  economicAddOnShareRate: number;
  economicAddOnPerOrder: number;
  /** نرخ مالیات مؤثر (۰..۰.۹۹) */
  effectiveTaxRate: number;
  /** سود هدف قبل از مالیات (نسبت روی مبنای انتخابی) */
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
  /** حاشیه مشارکت واقعی ماهانه (۰..۱) */
  contributionMarginRatioPercent: number;
}

export interface ProductPricingInput {
  id: string;
  name: string;
  purchasePrice: number;
  sellingPrice: number | null;
  /** بهای جایگزینی امروز هر واحد (اختیاری؛ قیمت واقعی تأمین‌کننده اولویت دارد) */
  replacementPrice?: number | null;
  /** درصد تخمینی افزایش قیمت جایگزینی مستقل برای همین کالا (فقط وقتی قیمت دستی نباشد) */
  replacementEstimatePercent?: number | null;
  /** انتخاب مبنای قیمت‌گذاری بین خرید تاریخی و جایگزینی روز */
  pricingBasis?: PricingCostBasis;
  /** تعداد موجودی اولیه یا کل (اختیاری) */
  quantityTotal?: number | null;
  /** تعداد فروش پیش‌بینی‌شده یا واقعی ماهانه این کالا (اختیاری) */
  expectedMonthlyUnits?: number | null;
  /** تاریخ خرید (اختیاری) */
  purchaseDate?: string;
  /** تاریخ قیمت جایگزینی (اختیاری) */
  replacementPriceDate?: string;
  /** نام تأمین‌کننده یا منبع قیمت (اختیاری) */
  supplierName?: string;
  /** هزینه حمل و خرید مجدد هر واحد (تومان، اختیاری) */
  restockFreightPerUnit?: number | null;
  /** هزینه‌های جانبی تأمین هر واحد (تومان، اختیاری) */
  restockMiscPerUnit?: number | null;
}

export interface ProductPricingResult {
  id: string;
  name: string;
  purchasePrice: number;
  replacementPriceUsed: number;
  effectivePurchasePrice: number;
  pricingBasisUsed: PricingCostBasis;
  replacementBasisUsed: ProductReplacementBasis;
  sellingPrice: number | null;

  /** سطح مستقل حفظ موجودی (فقط هزینه خرید مجدد کالا + حمل/جانبی تأمین) */
  inventoryPreservationPrice: number;
  restockExtraPerUnit: number;
  /** سود ناخالص هر واحد بر مبنای خرید تاریخی در برابر بهای جایگزینی امروز */
  historicalUnitGrossProfit: number | null;
  replacementUnitGrossProfit: number | null;
  /** مبلغ قابل تأمین از محل فروش هر واحد برای خرید مجدد و کسری/مازاد آن */
  restockAvailablePerUnit: number | null;
  restockUnitGap: number | null;
  /** نتایج کل برای تعداد فروخته‌شده (در صورت ورود تعداد) */
  soldUnitsCount: number | null;
  remainingUnitsCount: number | null;
  totalSoldRevenue: number | null;
  totalHistoricalGrossProfit: number | null;
  totalReplacementGrossProfit: number | null;
  totalRestockNeeded: number | null;
  totalAvailableForRestock: number | null;
  totalRestockGap: number | null;
  hasPaperProfitButShortfall: boolean;

  /** قیمت تمام‌شدهٔ واقعی نقدی کالا (تومان) */
  totalCost: number;
  /** تفکیک سهم هزینه‌ها به ازای هر واحد */
  fixedCostShare: number;
  variableSalesShare: number;
  depreciationShare: number;
  ownerLaborShare: number;
  opportunityCostShare: number;
  accountingTotalCost: number;
  economicTotalCost: number;

  /** چهار سطح قیمت هر کالا (جدا از قیمت حفظ موجودی) */
  cashFloorPrice: number | null;
  accountingFloorPrice: number | null;
  economicFloorPrice: number | null;
  suggestedPriceRounded: number | null;
  suggestedMarkupPercent: number | null;

  /** سود هر فروش نقدی (پس از کسر مالیات در صورت فعال بودن) */
  netProfit: number | null;
  /** سود یا زیان در سه سطح */
  cashUnitProfit: number | null;
  accountingUnitProfit: number | null;
  economicUnitProfit: number | null;
  /** فاصله قیمت فعلی تا کف‌ها (مثبت = بالاتر از کف) */
  gapToPreservationPrice: number | null;
  gapToCashFloor: number | null;
  gapToAccountingFloor: number | null;
  gapToEconomicFloor: number | null;
  gapToSuggested: number | null;

  /** درصد سود نسبت به قیمت تمام‌شده */
  profitOnCostPercent: number | null;
  /** درصد سود نسبت به قیمت فروش */
  profitOnSalesPercent: number | null;
  /** وضعیت سودآوری کلاسیک */
  status: ProductStatus | null;
  /** وضعیت ۵ حالته نسبت به ۴ سطح قیمت */
  tierStatus: ProductTierStatus | null;
  /** وضعیت ۶ پله‌ای نردبان قیمت شامل حفظ موجودی */
  priceLadderStatus: ProductPriceLadderStatus | null;
  allocationWarning: string | null;
}

const max0 = (v: Decimal) => (v.isNegative() ? D(0) : v);

function roundUpToStep(value: Decimal, step: Decimal): number {
  if (step.lte(1)) return Math.ceil(value.toNumber());
  const units = value.div(step).toDecimalPlaces(6, 4); // ROUND_HALF_UP matching Excel ROUND(..., 6)
  return Math.ceil(units.toNumber()) * step.toNumber();
}

function solveFloorPrice(
  directCost: Decimal,
  fixedPerUnit: Decimal,
  percentOverhead: Decimal,
  step: Decimal
): number | null {
  const denom = D(1).minus(percentOverhead);
  if (denom.lte(0)) return null;
  const raw = directCost.plus(fixedPerUnit).div(denom);
  if (raw.lte(0)) return null;
  return roundUpToStep(raw, step);
}

export function calcSalesProfitSummary(input: SalesProfitInput): SalesProfitSummary | null {
  const revenue = D(input.monthlyRevenue);
  const rawCogs = D(input.monthlyCogs);
  if (revenue.lte(0) || rawCogs.lte(0)) return null;

  const fixed = max0(D(input.monthlyFixedCosts));
  const dep = max0(D(input.monthlyDepreciation ?? 0));
  const rawOwnerOpp = max0(D(input.ownerLaborOpportunityMonthly ?? 0));
  const ownerPaid = max0(D(input.ownerSalaryPaidInFixed ?? 0));
  const ownerAddOn = max0(rawOwnerOpp.minus(ownerPaid));

  const oppCap = max0(D(input.depositOpportunityMonthly ?? 0))
    .plus(max0(D(input.equipmentOpportunityMonthly ?? 0)))
    .plus(max0(D(input.inventoryOpportunityMonthly ?? 0)));

  const accountingFixed = fixed.plus(dep);
  const economicAddOn = ownerAddOn.plus(oppCap);
  const economicFixed = accountingFixed.plus(economicAddOn);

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

  // ۱) سود نقدی (همان تعریف کلاسیک تب دوم)
  const preTaxProfit = revenue.minus(totalMonthlyCost);
  const taxAmount = input.taxEnabled ? taxRate.times(max0(preTaxProfit)) : D(0);
  const netProfit = preTaxProfit.minus(taxAmount);

  // ۲) سود حسابداری (پس از کسر استهلاک؛ مالیات بر سود حسابداری مشمول مالیات)
  const accountingPreTax = preTaxProfit.minus(dep);
  const accountingTax = input.taxEnabled ? taxRate.times(max0(accountingPreTax)) : D(0);
  const accountingNetProfit = accountingPreTax.minus(accountingTax);

  // ۳) سود اقتصادی (پس از کسر مابه‌التفاوت ارزش کار مالک و هزینه فرصت سرمایه)
  const economicNetProfit = accountingNetProfit.minus(economicAddOn);

  const returnOnCost = totalMonthlyCost.gt(0) ? netProfit.div(totalMonthlyCost).times(100) : D(0);
  const preTaxReturnOnCost = totalMonthlyCost.gt(0) ? preTaxProfit.div(totalMonthlyCost).times(100) : D(0);
  const netMarginOnSales = revenue.gt(0) ? netProfit.div(revenue).times(100) : D(0);

  const currentMarkup = effectiveCogs.gt(0) ? revenue.div(effectiveCogs).minus(1).times(100) : null;

  const fixedShareRate = fixed.div(revenue);
  const depShareRate = dep.div(revenue);
  const econAddOnShareRate = economicAddOn.div(revenue);
  const combinedPercentRate = fixedShareRate.plus(varRate);
  const percentDenom = D(1).minus(targetMult.times(combinedPercentRate));

  // میانگین خرید هر سفارش و مارکاپ لازم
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

  // فروش ماهانهٔ سربه‌سر در ۳ سطح (سود صفر)
  const cogsShare = effectiveCogs.div(revenue);
  const perOrderShare = totalPerOrder.div(revenue);
  const contributionRatio = D(1).minus(cogsShare).minus(varRate).minus(perOrderShare);
  const cashBE = contributionRatio.gt(0) ? round12(fixed.div(contributionRatio)) : null;
  const accountingBE = contributionRatio.gt(0) ? round12(accountingFixed.div(contributionRatio)) : null;
  const economicBE = contributionRatio.gt(0) ? round12(economicFixed.div(contributionRatio)) : null;

  const tierOrderValid =
    cashBE === null || accountingBE === null || economicBE === null
      ? true
      : cashBE <= accountingBE + 0.01 && accountingBE <= economicBE + 0.01;

  const ordersMissing = orders.lte(0);
  const fixedCostAllocationWarning =
    ordersMissing && input.allocationMode === 'per_order'
      ? 'تعداد سفارش ماه صفر یا خالی است؛ برای تخصیص دقیق هزینه ثابت هر سفارش، تعداد سفارش را وارد کنید یا روش «به نسبت مبلغ فروش» را انتخاب کنید.'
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
    monthlyDepreciation: round12(dep),
    effectiveOwnerLaborAddOn: round12(ownerAddOn),
    totalOpportunityCostMonthly: round12(oppCap),
    cashFixedCosts: round12(fixed),
    accountingFixedCosts: round12(accountingFixed),
    economicFixedCosts: round12(economicFixed),
    cashNetProfit: round12(netProfit),
    accountingPreTaxProfit: round12(accountingPreTax),
    accountingNetProfit: round12(accountingNetProfit),
    economicNetProfit: round12(economicNetProfit),
    cashBreakEvenSales: cashBE,
    accountingBreakEvenSales: accountingBE,
    economicBreakEvenSales: economicBE,
    monthlyTierOrderValid: tierOrderValid,
    returnOnCostPercent: round12(returnOnCost),
    preTaxReturnOnCostPercent: round12(preTaxReturnOnCost),
    netMarginOnSalesPercent: round12(netMarginOnSales),
    currentMarkupPercent: currentMarkup ? round12(currentMarkup) : null,
    requiredMarkupPercent: requiredMarkup,
    monthlyBreakEvenSales: cashBE,
    fixedSharePer100Tomans: round12(fixedShareRate.times(100)),
    fixedCostPerOrder: orders.gt(0) ? round12(fixed.div(orders)) : 0,
    variableSalesRate: round12(varRate),
    combinedPercentOverheadRate: round12(combinedPercentRate),
    depreciationShareRate: round12(depShareRate),
    depreciationPerOrder: orders.gt(0) ? round12(dep.div(orders)) : 0,
    economicAddOnShareRate: round12(econAddOnShareRate),
    economicAddOnPerOrder: orders.gt(0) ? round12(economicAddOn.div(orders)) : 0,
    effectiveTaxRate: round12(taxRate),
    preTaxTargetRate: round12(preTaxTargetRate),
    targetMultiplier: round12(targetMult),
    percentModelDenominator: round12(percentDenom),
    roundingStep: stepNum,
    ordersMissing,
    fixedCostAllocationWarning,
    currentGrossMarginPercent: currentGrossMargin ? round12(currentGrossMargin) : null,
    perOrderVariableShare: round12(perOrderShare),
    contributionMarginRatioPercent: round12(contributionRatio.times(100))
  };
}

export function calcProductPricing(
  product: ProductPricingInput,
  input: SalesProfitInput,
  summary: SalesProfitSummary
): ProductPricingResult | null {
  const buy = D(product.purchasePrice);
  if (buy.lte(0)) return null;

  const globalInflationRate = max0(D(input.replacementInflationPercent ?? 0)).div(100);
  const itemEstimatePct =
    product.replacementEstimatePercent != null && product.replacementEstimatePercent !== 0
      ? D(product.replacementEstimatePercent).div(100)
      : null;
  const manualReplacement =
    product.replacementPrice != null && product.replacementPrice > 0
      ? D(product.replacementPrice)
      : null;

  // اولویت ۱: قیمت واقعی اعلام‌شده توسط تأمین‌کننده
  // اولویت ۲: تخمین افزایش قیمت مستقل همین کالا
  // اولویت ۳: تورم عمومی جایگزینی (اگر کاربر تنظیم کرده باشد)
  let computedReplacement: Decimal;
  let replacementBasisUsed: ProductReplacementBasis;
  if (manualReplacement) {
    computedReplacement = manualReplacement;
    replacementBasisUsed = 'manual_supplier';
  } else if (itemEstimatePct !== null) {
    computedReplacement = max0(buy.times(D(1).plus(itemEstimatePct)));
    replacementBasisUsed = 'fx_or_inflation_estimate';
  } else if (globalInflationRate.gt(0)) {
    computedReplacement = buy.times(D(1).plus(globalInflationRate));
    replacementBasisUsed = 'fx_or_inflation_estimate';
  } else {
    computedReplacement = buy;
    replacementBasisUsed = 'historical';
  }

  const restockFreight = max0(D(product.restockFreightPerUnit ?? 0));
  const restockMisc = max0(D(product.restockMiscPerUnit ?? 0));
  const restockExtra = restockFreight.plus(restockMisc);
  const inventoryPreservationPrice = Math.round(computedReplacement.plus(restockExtra).toNumber());

  const basis: PricingCostBasis =
    product.pricingBasis ?? (replacementBasisUsed !== 'historical' ? 'replacement' : 'historical');
  const effectiveBuy = basis === 'replacement' ? computedReplacement.plus(restockExtra) : buy;

  const perOrder = max0(D(input.perOrderVariableCost));
  const step = D(summary.roundingStep);
  const targetMult = D(summary.targetMultiplier);
  const targetOn: TargetProfitBase = input.targetProfitOn ?? 'cost';
  const varRate = D(summary.variableSalesRate);
  const overheadRate = D(summary.combinedPercentOverheadRate);
  const fixedPerOrder = D(summary.fixedCostPerOrder);

  const depShareRate = D(summary.depreciationShareRate);
  const depPerOrder = D(summary.depreciationPerOrder);
  const econAddOnRate = D(summary.economicAddOnShareRate);
  const econAddOnPerOrder = D(summary.economicAddOnPerOrder);

  const ownerAddOnRatio =
    summary.effectiveOwnerLaborAddOn + summary.totalOpportunityCostMonthly > 0
      ? D(summary.effectiveOwnerLaborAddOn).div(
          D(summary.effectiveOwnerLaborAddOn).plus(D(summary.totalOpportunityCostMonthly))
        )
      : D(0);

  const isPerOrder = input.allocationMode === 'per_order';
  const allocationWarning =
    isPerOrder && summary.ordersMissing
      ? 'تعداد سفارش ماه صفر است؛ برای دقت سهم هزینه‌های ثابت و اقتصادی، تعداد سفارش یا روش «به نسبت مبلغ فروش» را مشخص کنید.'
      : null;

  // سه کف قیمت (نقدی، حسابداری، اقتصادی) — مستقل از قیمت حفظ موجودی
  const direct = effectiveBuy.plus(perOrder);
  const cashFloorPrice = isPerOrder
    ? solveFloorPrice(direct, fixedPerOrder, varRate, step)
    : solveFloorPrice(direct, D(0), overheadRate, step);
  const accountingFloorPrice = isPerOrder
    ? solveFloorPrice(direct, fixedPerOrder.plus(depPerOrder), varRate, step)
    : solveFloorPrice(direct, D(0), overheadRate.plus(depShareRate), step);
  const economicFloorPrice = isPerOrder
    ? solveFloorPrice(direct, fixedPerOrder.plus(depPerOrder).plus(econAddOnPerOrder), varRate, step)
    : solveFloorPrice(direct, D(0), overheadRate.plus(depShareRate).plus(econAddOnRate), step);

  // قیمت فروش پیشنهادی برای سود هدف
  let rawSuggested: Decimal | null = null;
  const hasEconomicAddOns =
    summary.monthlyDepreciation > 0 ||
    summary.effectiveOwnerLaborAddOn > 0 ||
    summary.totalOpportunityCostMonthly > 0;

  if (targetOn === 'sales') {
    const preTaxMarginOnSales = D(summary.preTaxTargetRate);
    if (isPerOrder) {
      const totalFixedUnit = hasEconomicAddOns
        ? fixedPerOrder.plus(depPerOrder).plus(econAddOnPerOrder)
        : fixedPerOrder;
      const denom = D(1).minus(varRate).minus(preTaxMarginOnSales);
      if (denom.gt(0)) rawSuggested = direct.plus(totalFixedUnit).div(denom);
    } else {
      const totalOverheadPct = hasEconomicAddOns
        ? overheadRate.plus(depShareRate).plus(econAddOnRate)
        : overheadRate;
      const denom = D(1).minus(totalOverheadPct).minus(preTaxMarginOnSales);
      if (denom.gt(0)) rawSuggested = direct.div(denom);
    }
  } else {
    if (isPerOrder) {
      const totalFixedUnit = hasEconomicAddOns
        ? fixedPerOrder.plus(depPerOrder).plus(econAddOnPerOrder)
        : fixedPerOrder;
      const denom = D(1).minus(targetMult.times(varRate));
      if (denom.gt(0)) {
        rawSuggested = targetMult.times(direct.plus(totalFixedUnit)).div(denom);
      }
    } else {
      const totalOverheadPct = hasEconomicAddOns
        ? overheadRate.plus(depShareRate).plus(econAddOnRate)
        : overheadRate;
      const denom = D(1).minus(targetMult.times(totalOverheadPct));
      if (denom.gt(0)) {
        rawSuggested = targetMult.times(direct).div(denom);
      }
    }
  }

  const suggestedRounded = rawSuggested && rawSuggested.gt(0) ? roundUpToStep(rawSuggested, step) : null;
  const suggestedMarkup =
    suggestedRounded !== null ? round12(D(suggestedRounded).div(effectiveBuy).minus(1).times(100)) : null;

  // هزینه واقعی و سود سه سطحی در قیمت فروش فعلی (یا پیشنهادی در صورت خالی بودن قیمت فروش)
  const sellNum = product.sellingPrice !== null && product.sellingPrice > 0 ? product.sellingPrice : null;
  const refPrice = sellNum !== null ? D(sellNum) : suggestedRounded !== null ? D(suggestedRounded) : D(0);

  const fixedShareDec = isPerOrder
    ? fixedPerOrder
    : D(summary.monthlyFixedCosts).div(D(input.monthlyRevenue)).times(refPrice);
  const varSalesShareDec = varRate.times(refPrice);
  const depShareDec = isPerOrder ? depPerOrder : depShareRate.times(refPrice);
  const econAddOnDec = isPerOrder ? econAddOnPerOrder : econAddOnRate.times(refPrice);
  const ownerLaborShareDec = econAddOnDec.times(ownerAddOnRatio);
  const oppCostShareDec = econAddOnDec.minus(ownerLaborShareDec);

  const totalCost = effectiveBuy.plus(perOrder).plus(fixedShareDec).plus(varSalesShareDec);
  const accountingTotalCost = totalCost.plus(depShareDec);
  const economicTotalCost = accountingTotalCost.plus(econAddOnDec);

  let netProfit: number | null = null;
  let cashUnitProfit: number | null = null;
  let accountingUnitProfit: number | null = null;
  let economicUnitProfit: number | null = null;
  let profitOnCost: number | null = null;
  let profitOnSales: number | null = null;
  let status: ProductStatus | null = null;
  let tierStatus: ProductTierStatus | null = null;
  let priceLadderStatus: ProductPriceLadderStatus | null = null;

  let historicalUnitGrossProfit: number | null = null;
  let replacementUnitGrossProfit: number | null = null;
  let restockAvailablePerUnit: number | null = null;
  let restockUnitGap: number | null = null;
  let hasPaperProfitButShortfall = false;

  const soldQty =
    product.expectedMonthlyUnits != null && product.expectedMonthlyUnits > 0
      ? Math.round(product.expectedMonthlyUnits)
      : null;
  const totalQty =
    product.quantityTotal != null && product.quantityTotal > 0
      ? Math.max(soldQty ?? 0, Math.round(product.quantityTotal))
      : soldQty;
  const remainingQty = totalQty !== null && soldQty !== null ? Math.max(0, totalQty - soldQty) : null;

  let totalSoldRevenue: number | null = null;
  let totalHistoricalGrossProfit: number | null = null;
  let totalReplacementGrossProfit: number | null = null;
  let totalRestockNeeded: number | null = null;
  let totalAvailableForRestock: number | null = null;
  let totalRestockGap: number | null = null;

  if (sellNum !== null) {
    const sell = D(sellNum);
    const cashPreTax = sell.minus(totalCost);
    const cashAfterTax = input.taxEnabled
      ? cashPreTax.minus(D(summary.effectiveTaxRate).times(max0(cashPreTax)))
      : cashPreTax;

    const accPreTax = sell.minus(accountingTotalCost);
    const accAfterTax = input.taxEnabled
      ? accPreTax.minus(D(summary.effectiveTaxRate).times(max0(accPreTax)))
      : accPreTax;

    const econAfterTax = accAfterTax.minus(econAddOnDec);

    const histGrossDec = sell.minus(buy);
    const repGrossDec = sell.minus(computedReplacement);
    const availForRestockDec = max0(sell.minus(perOrder).minus(varSalesShareDec));
    const restockUnitNeedDec = computedReplacement.plus(restockExtra);
    const restockGapDec = availForRestockDec.minus(restockUnitNeedDec);

    historicalUnitGrossProfit = Math.round(histGrossDec.toNumber());
    replacementUnitGrossProfit = Math.round(repGrossDec.toNumber());
    restockAvailablePerUnit = Math.round(availForRestockDec.toNumber());
    restockUnitGap = Math.round(restockGapDec.toNumber());
    hasPaperProfitButShortfall = histGrossDec.gt(0) && restockGapDec.lt(0);

    if (soldQty !== null) {
      const q = D(soldQty);
      totalSoldRevenue = Math.round(sell.mul(q).toNumber());
      totalHistoricalGrossProfit = Math.round(histGrossDec.mul(q).toNumber());
      totalReplacementGrossProfit = Math.round(repGrossDec.mul(q).toNumber());
      totalRestockNeeded = Math.round(restockUnitNeedDec.mul(q).toNumber());
      totalAvailableForRestock = Math.round(availForRestockDec.mul(q).toNumber());
      totalRestockGap = Math.round(restockGapDec.mul(q).toNumber());
    }

    netProfit = round12(cashAfterTax);
    cashUnitProfit = round12(cashAfterTax);
    accountingUnitProfit = round12(accAfterTax);
    economicUnitProfit = round12(econAfterTax);

    profitOnCost = totalCost.gt(0) ? round12(cashAfterTax.div(totalCost).times(100)) : null;
    profitOnSales = sell.gt(0) ? round12(cashAfterTax.div(sell).times(100)) : null;

    const targetPct = Math.max(0, input.targetProfitPercent);
    if (cashAfterTax.isNegative()) status = 'loss';
    else if (profitOnCost !== null && profitOnCost < targetPct - 0.001) status = 'low_profit';
    else status = 'good';

    const tol = D(100);
    if (cashPreTax.lt(tol.neg())) tierStatus = 'cash_loss';
    else if (accPreTax.lt(tol.neg())) tierStatus = 'cash_surplus_accounting_loss';
    else if (econAfterTax.lt(tol.neg())) tierStatus = 'accounting_profit_economic_loss';
    else if (econAfterTax.abs().lte(tol)) tierStatus = 'at_economic_be';
    else tierStatus = 'economic_profit';

    const presPrice = D(inventoryPreservationPrice);
    if (sell.lt(presPrice.minus(tol))) {
      priceLadderStatus = 'below_preservation';
    } else if (cashPreTax.lt(tol.neg())) {
      priceLadderStatus = 'at_preservation';
    } else if (accPreTax.lt(tol.neg())) {
      priceLadderStatus = 'cash_be';
    } else if (econAfterTax.lt(tol.neg())) {
      priceLadderStatus = 'accounting_be';
    } else if (econAfterTax.abs().lte(tol)) {
      priceLadderStatus = 'economic_be';
    } else {
      priceLadderStatus = 'economic_profit';
    }
  }

  return {
    id: product.id,
    name: product.name,
    purchasePrice: round12(buy),
    replacementPriceUsed: round12(computedReplacement),
    effectivePurchasePrice: round12(effectiveBuy),
    pricingBasisUsed: basis,
    replacementBasisUsed,
    inventoryPreservationPrice,
    restockExtraPerUnit: Math.round(restockExtra.toNumber()),
    historicalUnitGrossProfit,
    replacementUnitGrossProfit,
    restockAvailablePerUnit,
    restockUnitGap,
    soldUnitsCount: soldQty,
    remainingUnitsCount: remainingQty,
    totalSoldRevenue,
    totalHistoricalGrossProfit,
    totalReplacementGrossProfit,
    totalRestockNeeded,
    totalAvailableForRestock,
    totalRestockGap,
    hasPaperProfitButShortfall,
    sellingPrice: sellNum,
    totalCost: Math.round(totalCost.toNumber()),
    fixedCostShare: Math.round(fixedShareDec.toNumber()),
    variableSalesShare: Math.round(varSalesShareDec.toNumber()),
    depreciationShare: Math.round(depShareDec.toNumber()),
    ownerLaborShare: Math.round(ownerLaborShareDec.toNumber()),
    opportunityCostShare: Math.round(oppCostShareDec.toNumber()),
    accountingTotalCost: Math.round(accountingTotalCost.toNumber()),
    economicTotalCost: Math.round(economicTotalCost.toNumber()),
    cashFloorPrice,
    accountingFloorPrice,
    economicFloorPrice,
    netProfit: netProfit !== null ? Math.round(netProfit) : null,
    cashUnitProfit: cashUnitProfit !== null ? Math.round(cashUnitProfit) : null,
    accountingUnitProfit: accountingUnitProfit !== null ? Math.round(accountingUnitProfit) : null,
    economicUnitProfit: economicUnitProfit !== null ? Math.round(economicUnitProfit) : null,
    gapToPreservationPrice: sellNum !== null ? Math.round(sellNum - inventoryPreservationPrice) : null,
    gapToCashFloor: sellNum !== null && cashFloorPrice !== null ? Math.round(sellNum - cashFloorPrice) : null,
    gapToAccountingFloor:
      sellNum !== null && accountingFloorPrice !== null ? Math.round(sellNum - accountingFloorPrice) : null,
    gapToEconomicFloor:
      sellNum !== null && economicFloorPrice !== null ? Math.round(sellNum - economicFloorPrice) : null,
    gapToSuggested:
      sellNum !== null && suggestedRounded !== null ? Math.round(sellNum - suggestedRounded) : null,
    profitOnCostPercent: profitOnCost,
    profitOnSalesPercent: profitOnSales,
    status,
    tierStatus,
    priceLadderStatus,
    suggestedPriceRounded: suggestedRounded,
    suggestedMarkupPercent: suggestedMarkup,
    allocationWarning
  };
}
