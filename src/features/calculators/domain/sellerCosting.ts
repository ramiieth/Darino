/**
 * موتور محاسبهٔ «بهای تمام‌شده کالا و COGS فروشنده» (مطابق اکسل بهای تمام شده-فروشنده.xlsx)
 * - بخش ۱: بهای تمام‌شدهٔ واقعی هر واحد (با احتساب برگشتی، هزینه حمل، سایر هزینه‌ها و تخفیف خرید) و حداقل قیمت فروش رندشده
 * - بخش ۲: صورت بهای تمام‌شدهٔ کالای فروش‌رفته در یک دوره (COGS)
 * - اصلاح خطاهای اکسل: گارد ممیز شناور قبل از ROUNDUP، گارد منفی‌شدن بهای تمام‌شده بر اثر تخفیف بالا،
 *   گارد برگشتی بیشتر از خرید حتی در حالت تعداد خرید صفر، و گارد منفی‌شدن COGS.
 */
import Decimal from 'decimal.js';

export interface SellerCostingProductInput {
  id: string;
  name: string;
  /** قیمت خرید هر واحد (تومان) */
  unitBuyPrice: number;
  /** تعداد خرید کل */
  purchasedQty: number;
  /** تعداد برگشتی به تامین‌کننده */
  returnedQty: number;
  /** هزینه حمل کل سفارش (تومان) */
  shippingCost: number;
  /** سایر هزینه‌های جانبی کل (تومان) */
  otherCosts: number;
  /** تخفیف خرید کل (تومان) */
  purchaseDiscount: number;
  /** درصد سود دلخواه (مثلاً 30 برای 30%) */
  desiredProfitPercent: number;
  /** قیمت جایگزینی فعلی هر واحد (اختیاری؛ در صورت ورود، بر تخمین تاریخی اولویت دارد) */
  replacementUnitCost?: number | null;
}

export interface SellerCostingProductRow {
  id: string;
  name: string;
  unitBuyPrice: number;
  purchasedQty: number;
  returnedQty: number;
  netQty: number;
  shippingCost: number;
  otherCosts: number;
  purchaseDiscount: number;
  desiredProfitPercent: number;
  isValid: boolean;
  errorReason: string | null;
  /** جمع بهای تمام‌شدهٔ کل کالاهای باقی‌مانده (تومان) */
  totalLandedCost: number;
  /** بهای تمام‌شدهٔ دقیق هر واحد (تومان) */
  exactUnitCost: number;
  /** بهای تمام‌شدهٔ رندشدهٔ هر واحد (معادل ROUND(V,0) در اکسل) */
  roundedUnitCost: number;
  /** حداقل قیمت فروش با سود دلخواه و رند رو به بالا */
  minSellingPrice: number;
  /** سود هر واحد در حداقل قیمت فروش */
  unitProfitAtMinPrice: number;
  /** درصد سود واقعی روی بهای تمام‌شده پس از رند کردن */
  actualMarkupPercent: number;
  /** ارزش کل فروش در حداقل قیمت پیشنهادی */
  totalRevenueAtMinPrice: number;
  /** سود کل سفارش در حداقل قیمت پیشنهادی */
  totalProfitAtMinPrice: number;
  /** قیمت جایگزینی واردشده توسط کاربر (در صورت وجود) */
  replacementUnitCost: number | null;
  /** مبنای فعال برای پیشنهاد قیمت فروش */
  costBasisUsed: 'historical' | 'replacement';
}

export interface SellerCostingSummary {
  rows: SellerCostingProductRow[];
  validCount: number;
  invalidCount: number;
  totalNetUnits: number;
  totalNetPurchaseCost: number;
  totalShippingAndOther: number;
  totalDiscounts: number;
  totalLandedCost: number;
  totalRevenueAtMinPrice: number;
  totalProfitAtMinPrice: number;
}

export interface SellerPeriodCogsInput {
  /** موجودی کالای اول دوره (تومان) */
  beginningInventory: number;
  /** خرید طی دوره (تومان) */
  periodPurchases: number;
  /** هزینه حمل خرید (تومان) */
  purchaseFreight: number;
  /** برگشت از خرید (تومان) */
  purchaseReturns: number;
  /** تخفیفات خرید (تومان) */
  purchaseDiscounts: number;
  /** موجودی کالای پایان دوره (تومان) */
  endingInventory: number;
  /** درآمد فروش دوره (اختیاری — برای محاسبه سود ناخالص) */
  periodRevenue?: number | null;
}

export interface SellerPeriodCogsResult {
  /** خرید خالص = خرید + حمل - برگشت - تخفیف */
  netPurchases: number;
  /** کالای آماده برای فروش = اول دوره + خرید خالص */
  goodsAvailableForSale: number;
  /** بهای تمام‌شده کالای فروش‌رفته (COGS) = آماده برای فروش - پایان دوره */
  cogs: number;
  /** سود ناخالص دوره (در صورت ثبت فروش دوره) */
  grossProfit: number | null;
  /** حاشیه سود ناخالص دوره (درصد) */
  grossMarginPercent: number | null;
  /** هشدارهای حسابداری */
  warnings: string[];
}

export const DEFAULT_SELLER_COSTING_ROUND_STEP = 1_000;

export const DEFAULT_SELLER_COSTING_PRODUCTS: SellerCostingProductInput[] = [
  {
    id: 'sc-1',
    name: 'کفش ورزشی',
    unitBuyPrice: 1_850_000,
    purchasedQty: 40,
    returnedQty: 0,
    shippingCost: 2_400_000,
    otherCosts: 1_000_000,
    purchaseDiscount: 0,
    desiredProfitPercent: 30
  },
  {
    id: 'sc-2',
    name: 'تی‌شرت نخی',
    unitBuyPrice: 320_000,
    purchasedQty: 120,
    returnedQty: 10,
    shippingCost: 1_800_000,
    otherCosts: 600_000,
    purchaseDiscount: 1_200_000,
    desiredProfitPercent: 30
  },
  {
    id: 'sc-3',
    name: 'شلوار جین',
    unitBuyPrice: 980_000,
    purchasedQty: 60,
    returnedQty: 0,
    shippingCost: 1_500_000,
    otherCosts: 900_000,
    purchaseDiscount: 0,
    desiredProfitPercent: 30
  },
  {
    id: 'sc-4',
    name: 'هودی',
    unitBuyPrice: 1_250_000,
    purchasedQty: 50,
    returnedQty: 5,
    shippingCost: 1_200_000,
    otherCosts: 500_000,
    purchaseDiscount: 2_500_000,
    desiredProfitPercent: 30
  },
  {
    id: 'sc-5',
    name: 'جوراب (بسته ۳ تایی)',
    unitBuyPrice: 145_000,
    purchasedQty: 200,
    returnedQty: 0,
    shippingCost: 800_000,
    otherCosts: 0,
    purchaseDiscount: 0,
    desiredProfitPercent: 30
  }
];

export const DEFAULT_SELLER_PERIOD_COGS: SellerPeriodCogsInput = {
  beginningInventory: 120_000_000,
  periodPurchases: 260_000_000,
  purchaseFreight: 7_700_000,
  purchaseReturns: 2_500_000,
  purchaseDiscounts: 1_200_000,
  endingInventory: 140_000_000,
  periodRevenue: null
};

function ceilToStep(value: Decimal, step: number): Decimal {
  if (step <= 1) {
    return value.toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
  }
  const dStep = new Decimal(step);
  // گارد ممیز شناور معادل ROUND(..., 6) قبل از ROUNDUP
  const units = value.div(dStep).toDecimalPlaces(6, Decimal.ROUND_HALF_UP);
  return units.ceil().mul(dStep);
}

function invalidRow(item: SellerCostingProductInput, netQty: number, errorReason: string): SellerCostingProductRow {
  return {
    id: item.id,
    name: item.name,
    unitBuyPrice: item.unitBuyPrice,
    purchasedQty: item.purchasedQty,
    returnedQty: item.returnedQty,
    netQty,
    shippingCost: item.shippingCost,
    otherCosts: item.otherCosts,
    purchaseDiscount: item.purchaseDiscount,
    desiredProfitPercent: item.desiredProfitPercent,
    isValid: false,
    errorReason,
    totalLandedCost: 0,
    exactUnitCost: 0,
    roundedUnitCost: 0,
    minSellingPrice: 0,
    unitProfitAtMinPrice: 0,
    actualMarkupPercent: 0,
    totalRevenueAtMinPrice: 0,
    totalProfitAtMinPrice: 0,
    replacementUnitCost: item.replacementUnitCost ?? null,
    costBasisUsed: 'historical'
  };
}

export function evaluateSellerCostingProducts(
  products: SellerCostingProductInput[],
  roundStep = DEFAULT_SELLER_COSTING_ROUND_STEP
): SellerCostingSummary {
  const safeRoundStep = Number.isFinite(roundStep) && roundStep >= 1 ? roundStep : DEFAULT_SELLER_COSTING_ROUND_STEP;

  let validCount = 0;
  let invalidCount = 0;
  let totalNetUnits = 0;
  let totalNetPurchaseCost = 0;
  let totalShippingAndOther = 0;
  let totalDiscounts = 0;
  let totalLandedCostSum = 0;
  let totalRevenueAtMinPriceSum = 0;
  let totalProfitAtMinPriceSum = 0;

  const rows: SellerCostingProductRow[] = products.map((item) => {
    const netQty = item.purchasedQty - item.returnedQty;

    if (!item.name.trim()) {
      invalidCount += 1;
      return invalidRow(item, netQty, 'نام کالا وارد نشده است.');
    }
    if (!Number.isFinite(item.unitBuyPrice) || item.unitBuyPrice <= 0) {
      invalidCount += 1;
      return invalidRow(item, netQty, 'قیمت خرید واحد باید بیشتر از صفر باشد.');
    }
    if (!Number.isFinite(item.purchasedQty) || item.purchasedQty <= 0) {
      invalidCount += 1;
      return invalidRow(item, netQty, 'تعداد خرید باید بیشتر از صفر باشد.');
    }
    if (!Number.isFinite(item.returnedQty) || item.returnedQty < 0) {
      invalidCount += 1;
      return invalidRow(item, netQty, 'تعداد برگشتی نمی‌تواند منفی باشد.');
    }
    if (netQty <= 0) {
      invalidCount += 1;
      return invalidRow(item, netQty, 'برگشتی زیاده (تعداد برگشتی برابر یا بیشتر از تعداد خرید است).');
    }
    if (
      !Number.isFinite(item.shippingCost) ||
      item.shippingCost < 0 ||
      !Number.isFinite(item.otherCosts) ||
      item.otherCosts < 0 ||
      !Number.isFinite(item.purchaseDiscount) ||
      item.purchaseDiscount < 0
    ) {
      invalidCount += 1;
      return invalidRow(item, netQty, 'هزینه‌های حمل، سایر هزینه‌ها و تخفیف نمی‌توانند منفی باشند.');
    }
    if (!Number.isFinite(item.desiredProfitPercent) || item.desiredProfitPercent <= -100) {
      invalidCount += 1;
      return invalidRow(item, netQty, 'درصد سود دلخواه نامعتبر است.');
    }

    const dBuy = new Decimal(item.unitBuyPrice);
    const dNetQty = new Decimal(netQty);
    const dShip = new Decimal(item.shippingCost);
    const dOther = new Decimal(item.otherCosts);
    const dDiscount = new Decimal(item.purchaseDiscount);
    const dProfitRatio = new Decimal(item.desiredProfitPercent).div(100);

    const netPurchaseCost = dBuy.mul(dNetQty);
    const totalLanded = netPurchaseCost.plus(dShip).plus(dOther).minus(dDiscount);

    if (totalLanded.lte(0)) {
      invalidCount += 1;
      return invalidRow(
        item,
        netQty,
        'تخفیف خرید از مجموع خرید خالص و هزینه‌ها بیشتر است و بهای تمام‌شده منفی یا صفر می‌شود.'
      );
    }

    const exactUnitCost = totalLanded.div(dNetQty);
    const roundedUnitCost = exactUnitCost.toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
    const hasReplacement =
      item.replacementUnitCost !== null &&
      item.replacementUnitCost !== undefined &&
      Number.isFinite(item.replacementUnitCost) &&
      item.replacementUnitCost > 0;
    const pricingBasis = hasReplacement ? new Decimal(item.replacementUnitCost!) : exactUnitCost;
    const exactSelling = pricingBasis.mul(new Decimal(1).plus(dProfitRatio));
    const minSellingPrice = ceilToStep(exactSelling, safeRoundStep);
    const unitProfit = minSellingPrice.minus(pricingBasis);
    const actualMarkupPct = minSellingPrice.div(pricingBasis).minus(1).mul(100);
    const totalRevenue = minSellingPrice.mul(dNetQty);
    const totalProfit = totalRevenue.minus(totalLanded);

    validCount += 1;
    totalNetUnits += netQty;
    totalNetPurchaseCost += netPurchaseCost.toNumber();
    totalShippingAndOther += dShip.plus(dOther).toNumber();
    totalDiscounts += dDiscount.toNumber();
    totalLandedCostSum += totalLanded.toNumber();
    totalRevenueAtMinPriceSum += totalRevenue.toNumber();
    totalProfitAtMinPriceSum += totalProfit.toNumber();

    return {
      id: item.id,
      name: item.name,
      unitBuyPrice: item.unitBuyPrice,
      purchasedQty: item.purchasedQty,
      returnedQty: item.returnedQty,
      netQty,
      shippingCost: item.shippingCost,
      otherCosts: item.otherCosts,
      purchaseDiscount: item.purchaseDiscount,
      desiredProfitPercent: item.desiredProfitPercent,
      isValid: true,
      errorReason: null,
      totalLandedCost: totalLanded.toNumber(),
      exactUnitCost: exactUnitCost.toNumber(),
      roundedUnitCost: roundedUnitCost.toNumber(),
      minSellingPrice: minSellingPrice.toNumber(),
      unitProfitAtMinPrice: unitProfit.toNumber(),
      actualMarkupPercent: actualMarkupPct.toNumber(),
      totalRevenueAtMinPrice: totalRevenue.toNumber(),
      totalProfitAtMinPrice: totalProfit.toNumber(),
      replacementUnitCost: hasReplacement ? item.replacementUnitCost! : null,
      costBasisUsed: hasReplacement ? 'replacement' : 'historical'
    };
  });

  return {
    rows,
    validCount,
    invalidCount,
    totalNetUnits,
    totalNetPurchaseCost,
    totalShippingAndOther,
    totalDiscounts,
    totalLandedCost: totalLandedCostSum,
    totalRevenueAtMinPrice: totalRevenueAtMinPriceSum,
    totalProfitAtMinPrice: totalProfitAtMinPriceSum
  };
}

export function evaluateSellerPeriodCogs(input: SellerPeriodCogsInput): SellerPeriodCogsResult {
  const warnings: string[] = [];

  const beg = new Decimal(Math.max(0, Number.isFinite(input.beginningInventory) ? input.beginningInventory : 0));
  const pur = new Decimal(Math.max(0, Number.isFinite(input.periodPurchases) ? input.periodPurchases : 0));
  const frg = new Decimal(Math.max(0, Number.isFinite(input.purchaseFreight) ? input.purchaseFreight : 0));
  const ret = new Decimal(Math.max(0, Number.isFinite(input.purchaseReturns) ? input.purchaseReturns : 0));
  const dis = new Decimal(Math.max(0, Number.isFinite(input.purchaseDiscounts) ? input.purchaseDiscounts : 0));
  const end = new Decimal(Math.max(0, Number.isFinite(input.endingInventory) ? input.endingInventory : 0));

  const netPurchases = pur.plus(frg).minus(ret).minus(dis);
  if (netPurchases.lt(0)) {
    warnings.push('مجموع برگشت از خرید و تخفیفات از خرید طی دوره و حمل بیشتر است (خرید خالص منفی).');
  }

  const goodsAvailable = beg.plus(netPurchases);
  const cogs = goodsAvailable.minus(end);
  if (cogs.lt(0)) {
    warnings.push('موجودی پایان دوره از کل کالای آماده برای فروش بیشتر است و بهای تمام‌شدهٔ کالای فروش‌رفته منفی شده است.');
  }

  let grossProfit: number | null = null;
  let grossMarginPercent: number | null = null;
  if (input.periodRevenue !== null && input.periodRevenue !== undefined && Number.isFinite(input.periodRevenue) && input.periodRevenue > 0) {
    const rev = new Decimal(input.periodRevenue);
    const gp = rev.minus(cogs);
    grossProfit = gp.toNumber();
    grossMarginPercent = gp.div(rev).mul(100).toNumber();
  }

  return {
    netPurchases: netPurchases.toNumber(),
    goodsAvailableForSale: goodsAvailable.toNumber(),
    cogs: cogs.toNumber(),
    grossProfit,
    grossMarginPercent,
    warnings
  };
}
