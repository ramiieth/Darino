/**
 * موتور محاسبهٔ «به‌روزرسانی قیمت محصولات» (مطابق اکسل به روز رسانی قیمت محصولات.xlsx با اصلاحات لوپ نقد)
 * - بازپخش ترتیبی رویدادهای تغییر قیمت بر اساس تاریخ شمسی (رفع باگ (I + S) * EXP(T) در اکسل که مبلغ ثابت بعدی را هم در درصد قبلی ضرب می‌کرد)
 * - اعتبارسنجی دقیق تاریخ شمسی (جلوگیری از باگ 99999999 اکسل در تاریخ نامعتبر)
 * - گارد درصد کاهش <= -100% (رفع باگ IFERROR(LN(1+N), 0) اکسل که -100% را به 0% تبدیل می‌کرد)
 * - نرمال‌سازی حروف فارسی/عربی (ي/ی، ك/ک، نیم‌فاصله) برای تطبیق دقیق نام کالاها
 * - امکان انتخاب شمول یا عدم شمول تغییرات هم‌روز خرید (>= در برابر >)
 * - محاسبه قیمت فروش رندشده به بالا بر اساس سود عمومی یا سود اختصاصی هر کالا
 */
import Decimal from 'decimal.js';
import { toEnDigits } from '@/shared/utils/formatters';

export const ALL_PRODUCTS_TARGET = 'همه کالاها';
export const DEFAULT_PRICE_UPDATE_GLOBAL_PROFIT_PERCENT = 5;
export const DEFAULT_PRICE_UPDATE_ROUND_STEP = 10_000;

export interface ProductPriceItemInput {
  id: string;
  name: string;
  /** قیمت خرید اولیه (تومان) */
  baseBuyPrice: number;
  /** تاریخ خرید شمسی (مثلاً 1405/08/01) */
  purchaseDate: string;
  /** درصد سود اختصاصی (در صورت null بودن، از درصد سود عمومی استفاده می‌شود) */
  customProfitPercent: number | null;
}

export interface PriceUpdateRuleInput {
  id: string;
  /** تاریخ اعمال تغییر قیمت (شمسی YYYY/MM/DD) */
  date: string;
  /** نام کالا یا «همه کالاها» */
  target: string;
  /** درصد تغییر (مثلاً 5 برای +5% و -3 برای -3%) */
  percentChange: number;
  /** مبلغ تغییر ثابت به تومان (مثلاً 2000000) */
  fixedChange: number;
  /** توضیحات اختیاری */
  note?: string;
}

export interface ProductPriceUpdateOptions {
  /** درصد سود عمومی همه کالاها */
  globalProfitPercent: number;
  /** گام رند کردن قیمت فروش رو به بالا (تومان) */
  roundStep: number;
  /** آیا تغییرات ثبت‌شده در همان روز خرید هم اعمال شوند؟ (>= در برابر >) */
  includeSameDayUpdates: boolean;
}

export interface AppliedRuleDetail {
  ruleId: string;
  date: string;
  target: string;
  percentChange: number;
  fixedChange: number;
  priceBefore: number;
  priceAfter: number;
  note?: string;
}

export interface EvaluatedProductPriceRow {
  id: string;
  name: string;
  baseBuyPrice: number;
  purchaseDate: string;
  purchaseDateKey: number | null;
  customProfitPercent: number | null;
  effectiveProfitPercent: number;
  isValid: boolean;
  errorReason: string | null;
  /** قیمت خرید به‌روزشدهٔ امروز (تومان) */
  todayBuyPrice: number;
  /** تغییر خالص قیمت خرید (تومان) */
  buyPriceDelta: number;
  /** درصد تغییر قیمت خرید */
  buyPriceDeltaPercent: number;
  /** قیمت فروش رندشده به بالا (تومان) */
  sellPrice: number;
  /** سود هر واحد در قیمت فروش (تومان) */
  unitProfit: number;
  /** درصد سود واقعی پس از رند کردن */
  actualProfitPercent: number;
  /** تعداد رویدادهای تغییر قیمت اعمال‌شده */
  appliedRulesCount: number;
  /** جزئیات رویدادهای اعمال‌شده به ترتیب تاریخ */
  appliedRules: AppliedRuleDetail[];
}

export interface EvaluatedPriceRuleStatus {
  id: string;
  isValid: boolean;
  errorReason: string | null;
  dateKey: number | null;
  matchedProductCount: number;
}

export interface ProductPriceUpdateSummary {
  rows: EvaluatedProductPriceRow[];
  ruleStatuses: EvaluatedPriceRuleStatus[];
  validProductCount: number;
  invalidProductCount: number;
  validRuleCount: number;
  invalidRuleCount: number;
  updatedProductCount: number;
  totalBaseBuyValue: number;
  totalTodayBuyValue: number;
  totalSellValue: number;
  totalProfitValue: number;
  averageBuyChangePercent: number;
  maxBuyChangePercent: number | null;
  minBuyChangePercent: number | null;
}

export const DEFAULT_PRICE_UPDATE_OPTIONS: ProductPriceUpdateOptions = {
  globalProfitPercent: DEFAULT_PRICE_UPDATE_GLOBAL_PROFIT_PERCENT,
  roundStep: DEFAULT_PRICE_UPDATE_ROUND_STEP,
  includeSameDayUpdates: true
};

/**
 * داده‌های نمونه برگرفته از اکسل مرجع (لیست قیمت گوشی‌ها + ۲ رویداد افزایش قیمت)
 */
export const DEFAULT_PRICE_UPDATE_PRODUCTS: ProductPriceItemInput[] = [
  { id: 'pp-1', name: 'S25 FE 256/8 Vi سفید', baseBuyPrice: 227_999_000, purchaseDate: '1405/08/01', customProfitPercent: null },
  { id: 'pp-2', name: 'S25 FE 256/8 Vi مشکی براق', baseBuyPrice: 224_000_000, purchaseDate: '1405/08/01', customProfitPercent: 7 },
  { id: 'pp-3', name: 'S25 FE 256/8 Vi آبی روشن', baseBuyPrice: 223_599_000, purchaseDate: '1405/08/01', customProfitPercent: null },
  { id: 'pp-4', name: 'S25 FE 256/8 Vi سرمه‌ای', baseBuyPrice: 222_000_000, purchaseDate: '1405/08/01', customProfitPercent: null },
  { id: 'pp-5', name: 'A57 512/12 Vi خاکستری', baseBuyPrice: 195_000_000, purchaseDate: '1405/08/01', customProfitPercent: null },
  { id: 'pp-6', name: 'A57 256/12 Vi سرمه‌ای', baseBuyPrice: 173_000_000, purchaseDate: '1405/08/01', customProfitPercent: null },
  { id: 'pp-7', name: 'A57 256/8 Vi سرمه‌ای', baseBuyPrice: 163_500_000, purchaseDate: '1405/08/01', customProfitPercent: null },
  { id: 'pp-8', name: 'A56 256/8 Vi مشکی', baseBuyPrice: 145_000_000, purchaseDate: '1405/08/01', customProfitPercent: null },
  { id: 'pp-9', name: 'A37 256/12 Vi سفید', baseBuyPrice: 137_000_000, purchaseDate: '1405/08/01', customProfitPercent: null },
  { id: 'pp-10', name: 'A36 256/8 Vi یاسی', baseBuyPrice: 114_449_000, purchaseDate: '1405/08/01', customProfitPercent: null },
  { id: 'pp-11', name: 'A27 256/8 Vi مشکی', baseBuyPrice: 111_199_000, purchaseDate: '1405/08/01', customProfitPercent: null },
  { id: 'pp-12', name: 'A26 256/8 Vi سفید', baseBuyPrice: 102_500_000, purchaseDate: '1405/08/01', customProfitPercent: null }
];

export const DEFAULT_PRICE_UPDATE_RULES: PriceUpdateRuleInput[] = [
  {
    id: 'pu-1',
    date: '1405/08/05',
    target: ALL_PRODUCTS_TARGET,
    percentChange: 5,
    fixedChange: 0,
    note: 'لیست جدید پخش'
  },
  {
    id: 'pu-2',
    date: '1405/08/10',
    target: 'S25 FE 256/8 Vi سفید',
    percentChange: 0,
    fixedChange: 2_000_000,
    note: 'افزایش اختصاصی رنگ سفید'
  }
];

/**
 * نرمال‌سازی متن فارسی/عربی برای تطبیق دقیق نام کالا و «همه کالاها»
 */
export function normalizeProductKey(value: string): string {
  return toEnDigits(value)
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/\u200c/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * تجزیهٔ امن تاریخ شمسی (YYYY/MM/DD یا YYYY-MM-DD) به عدد قابل مقایسه YYYYMMDD
 * در صورت نامعتبر بودن تاریخ، null برمی‌گرداند (برخلاف اکسل که 99999999 می‌گذاشت).
 */
export function parseJalaliDateKey(raw: string): number | null {
  const clean = toEnDigits(raw).trim();
  if (!clean) return null;
  const match = clean.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  if (!Number.isInteger(year) || year < 1300 || year > 1500) return null;
  if (!Number.isInteger(month) || month < 1 || month > 12) return null;
  const maxDay = month <= 6 ? 31 : month <= 11 ? 30 : 30;
  if (!Number.isInteger(day) || day < 1 || day > maxDay) return null;

  return year * 10_000 + month * 100 + day;
}

function ceilToStep(value: Decimal, step: number): Decimal {
  if (step <= 1) {
    return value.toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
  }
  const dStep = new Decimal(step);
  // گارد ممیز شناور معادل ROUND(..., 6) قبل از ROUNDUP
  const units = value.div(dStep).toDecimalPlaces(6, Decimal.ROUND_HALF_UP);
  return units.ceil().mul(dStep);
}

export function evaluateProductPriceUpdates(
  products: ProductPriceItemInput[],
  rules: PriceUpdateRuleInput[],
  options: ProductPriceUpdateOptions = DEFAULT_PRICE_UPDATE_OPTIONS
): ProductPriceUpdateSummary {
  const globalProfit = Number.isFinite(options.globalProfitPercent)
    ? options.globalProfitPercent
    : DEFAULT_PRICE_UPDATE_GLOBAL_PROFIT_PERCENT;
  const roundStep =
    Number.isFinite(options.roundStep) && options.roundStep >= 1
      ? options.roundStep
      : DEFAULT_PRICE_UPDATE_ROUND_STEP;
  const includeSameDay = options.includeSameDayUpdates;
  const allProductsKey = normalizeProductKey(ALL_PRODUCTS_TARGET);

  // ۱) اعتبارسنجی رویدادهای تغییر قیمت و آماده‌سازی برای مرتب‌سازی زمانی
  const ruleMatchCounts = new Map<string, number>();
  const validatedRules = rules.map((rule, idx) => {
    ruleMatchCounts.set(rule.id, 0);
    const dateKey = parseJalaliDateKey(rule.date);
    const targetKey = normalizeProductKey(rule.target);

    let errorReason: string | null = null;
    if (!targetKey) {
      errorReason = 'نام کالا یا «همه کالاها» مشخص نشده است.';
    } else if (dateKey === null) {
      errorReason = 'تاریخ رویداد نامعتبر است (فرمت صحیح: ۱۴۰۵/۰۸/۰۵).';
    } else if (!Number.isFinite(rule.percentChange) || rule.percentChange <= -100) {
      errorReason = 'درصد تغییر باید بیشتر از ۱۰۰-٪ باشد.';
    } else if (!Number.isFinite(rule.fixedChange)) {
      errorReason = 'مبلغ تغییر ثابت نامعتبر است.';
    }

    return {
      rule,
      index: idx,
      dateKey,
      targetKey,
      isValid: errorReason === null,
      errorReason
    };
  });

  // مرتب‌سازی صعودی بر اساس تاریخ شمسی (در تاریخ یکسان، ترتیب ثبت حفظ می‌شود)
  const sortedValidRules = validatedRules
    .filter((r) => r.isValid && r.dateKey !== null)
    .sort((a, b) => {
      if (a.dateKey! !== b.dateKey!) return a.dateKey! - b.dateKey!;
      return a.index - b.index;
    });

  let validProductCount = 0;
  let invalidProductCount = 0;
  let updatedProductCount = 0;
  let totalBaseBuyValue = 0;
  let totalTodayBuyValue = 0;
  let totalSellValue = 0;
  let totalProfitValue = 0;
  let maxBuyChangePercent: number | null = null;
  let minBuyChangePercent: number | null = null;

  const rows: EvaluatedProductPriceRow[] = products.map((product) => {
    const productKey = normalizeProductKey(product.name);
    const purchaseDateKey = parseJalaliDateKey(product.purchaseDate);
    const effectiveProfitPct =
      product.customProfitPercent !== null && Number.isFinite(product.customProfitPercent)
        ? product.customProfitPercent
        : globalProfit;

    let errorReason: string | null = null;
    if (!productKey) {
      errorReason = 'نام کالا وارد نشده است.';
    } else if (!Number.isFinite(product.baseBuyPrice) || product.baseBuyPrice <= 0) {
      errorReason = 'قیمت خرید باید بیشتر از صفر باشد.';
    } else if (purchaseDateKey === null) {
      errorReason = 'تاریخ خرید نامعتبر است (فرمت صحیح: ۱۴۰۵/۰۸/۰۱).';
    } else if (!Number.isFinite(effectiveProfitPct) || effectiveProfitPct <= -100) {
      errorReason = 'درصد سود نامعتبر است.';
    }

    if (errorReason !== null || purchaseDateKey === null) {
      invalidProductCount += 1;
      return {
        id: product.id,
        name: product.name,
        baseBuyPrice: product.baseBuyPrice,
        purchaseDate: product.purchaseDate,
        purchaseDateKey,
        customProfitPercent: product.customProfitPercent,
        effectiveProfitPercent: effectiveProfitPct,
        isValid: false,
        errorReason,
        todayBuyPrice: 0,
        buyPriceDelta: 0,
        buyPriceDeltaPercent: 0,
        sellPrice: 0,
        unitProfit: 0,
        actualProfitPercent: 0,
        appliedRulesCount: 0,
        appliedRules: []
      };
    }

    // ۲) بازپخش ترتیبی رویدادها بر اساس تاریخ
    let currentPrice = new Decimal(product.baseBuyPrice);
    const appliedRules: AppliedRuleDetail[] = [];

    for (const r of sortedValidRules) {
      const ruleDateKey = r.dateKey!;
      const dateMatches = includeSameDay ? ruleDateKey >= purchaseDateKey : ruleDateKey > purchaseDateKey;
      if (!dateMatches) continue;

      const targetMatches = r.targetKey === allProductsKey || r.targetKey === productKey;
      if (!targetMatches) continue;

      ruleMatchCounts.set(r.rule.id, (ruleMatchCounts.get(r.rule.id) ?? 0) + 1);

      const priceBefore = currentPrice;
      const pctFactor = new Decimal(1).plus(new Decimal(r.rule.percentChange).div(100));
      const fixedDelta = new Decimal(r.rule.fixedChange);
      currentPrice = currentPrice.mul(pctFactor).plus(fixedDelta);
      if (currentPrice.lt(0)) {
        currentPrice = new Decimal(0);
      }

      appliedRules.push({
        ruleId: r.rule.id,
        date: r.rule.date,
        target: r.rule.target,
        percentChange: r.rule.percentChange,
        fixedChange: r.rule.fixedChange,
        priceBefore: priceBefore.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
        priceAfter: currentPrice.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
        note: r.rule.note
      });
    }

    const todayBuyDecimal = currentPrice.toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
    const baseBuyDecimal = new Decimal(product.baseBuyPrice);
    const buyDeltaDecimal = todayBuyDecimal.minus(baseBuyDecimal);
    const buyDeltaPct = buyDeltaDecimal.div(baseBuyDecimal).mul(100).toNumber();

    const exactSell = todayBuyDecimal.mul(new Decimal(1).plus(new Decimal(effectiveProfitPct).div(100)));
    const sellPriceDecimal = ceilToStep(exactSell, roundStep);
    const unitProfitDecimal = sellPriceDecimal.minus(todayBuyDecimal);
    const actualProfitPct = todayBuyDecimal.gt(0)
      ? unitProfitDecimal.div(todayBuyDecimal).mul(100).toNumber()
      : 0;

    validProductCount += 1;
    if (appliedRules.length > 0) updatedProductCount += 1;
    totalBaseBuyValue += baseBuyDecimal.toNumber();
    totalTodayBuyValue += todayBuyDecimal.toNumber();
    totalSellValue += sellPriceDecimal.toNumber();
    totalProfitValue += unitProfitDecimal.toNumber();

    if (maxBuyChangePercent === null || buyDeltaPct > maxBuyChangePercent) {
      maxBuyChangePercent = buyDeltaPct;
    }
    if (minBuyChangePercent === null || buyDeltaPct < minBuyChangePercent) {
      minBuyChangePercent = buyDeltaPct;
    }

    return {
      id: product.id,
      name: product.name,
      baseBuyPrice: product.baseBuyPrice,
      purchaseDate: product.purchaseDate,
      purchaseDateKey,
      customProfitPercent: product.customProfitPercent,
      effectiveProfitPercent: effectiveProfitPct,
      isValid: true,
      errorReason: null,
      todayBuyPrice: todayBuyDecimal.toNumber(),
      buyPriceDelta: buyDeltaDecimal.toNumber(),
      buyPriceDeltaPercent: buyDeltaPct,
      sellPrice: sellPriceDecimal.toNumber(),
      unitProfit: unitProfitDecimal.toNumber(),
      actualProfitPercent: actualProfitPct,
      appliedRulesCount: appliedRules.length,
      appliedRules
    };
  });

  const ruleStatuses: EvaluatedPriceRuleStatus[] = validatedRules.map((r) => ({
    id: r.rule.id,
    isValid: r.isValid,
    errorReason: r.errorReason,
    dateKey: r.dateKey,
    matchedProductCount: ruleMatchCounts.get(r.rule.id) ?? 0
  }));

  const validRuleCount = ruleStatuses.filter((r) => r.isValid).length;
  const invalidRuleCount = ruleStatuses.length - validRuleCount;

  const averageBuyChangePercent =
    totalBaseBuyValue > 0
      ? new Decimal(totalTodayBuyValue - totalBaseBuyValue).div(totalBaseBuyValue).mul(100).toNumber()
      : 0;

  return {
    rows,
    ruleStatuses,
    validProductCount,
    invalidProductCount,
    validRuleCount,
    invalidRuleCount,
    updatedProductCount,
    totalBaseBuyValue,
    totalTodayBuyValue,
    totalSellValue,
    totalProfitValue,
    averageBuyChangePercent,
    maxBuyChangePercent,
    minBuyChangePercent
  };
}
