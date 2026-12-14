/**
 * موتور محاسبهٔ «قیمت طلا (زینتی نو، مستعمل و آب‌شده)» — مطابق اکسل محاسبه-طلا-موبایل.xlsx
 * - اصلاح باگ اکسل محاسبه-قیمت-طلا.xlsx: مالیات بر ارزش افزوده فقط روی (اجرت + سود) محاسبه می‌شود، نه روی اصل طلا.
 * - محاسبات دقیق با decimal.js بدون نویز ممیز شناور، با گارد وزن/عیار/کارمزد.
 */
import Decimal from 'decimal.js';

export type GoldTradeSide = 'sell' | 'buy';
export type GoldWeightUnit = 'gram' | 'soot';

/** تبدیل وزن از گرم یا سوت (۱ گرم = ۱۰۰۰ سوت) به گرم */
export function toGrams(value: number, unit: GoldWeightUnit = 'gram'): number {
  if (!Number.isFinite(value)) return 0;
  return unit === 'soot' ? new Decimal(value).div(1000).toNumber() : value;
}

export interface GoldBaseRatesInput {
  /** قیمت فروش هر گرم طلای ۱۸ عیار (تومان) */
  sellPrice18k: number;
  /** قیمت خرید هر گرم طلای ۱۸ عیار (تومان) */
  buyPrice18k: number;
  /** نرخ مالیات بر ارزش افزوده (درصد، پیش‌فرض 10) */
  vatPercent: number;
}

export type GoldWageMode = 'percent' | 'perGram';

export interface NewGoldInput {
  /** وزن (گرم) */
  weightGrams: number;
  /** نوع محاسبه اجرت: درصدی یا مبلغ ثابت به ازای هر گرم */
  wageMode?: GoldWageMode;
  /** اجرت ساخت (درصد، وقتی wageMode = 'percent') */
  wagePercent: number;
  /** اجرت ساخت (تومان به ازای هر گرم، وقتی wageMode = 'perGram') */
  wagePerGram?: number;
  /** سود فروشنده (درصد) */
  profitPercent: number;
}

export interface NewGoldResult {
  isValid: boolean;
  errorReason: string | null;
  /** قیمت خام طلا = وزن × قیمت فروش ۱۸ عیار */
  rawGoldPrice: number;
  /** اجرت ساخت = قیمت طلا × درصد اجرت */
  wageAmount: number;
  /** سود فروشنده = (قیمت طلا + اجرت) × درصد سود */
  sellerProfit: number;
  /** مالیات بر ارزش افزوده = (اجرت + سود) × درصد مالیات */
  vatAmount: number;
  /** مبلغ نهایی دقیق (تومان) */
  exactTotal: number;
  /** مبلغ نهایی رندشده به تومان */
  finalTotal: number;
  /** قیمت تمام‌شده هر گرم */
  effectivePerGram: number;
  /** درصد اضافه‌پرداخت نسبت به قیمت خام طلا */
  markupOverRawPercent: number;
}

export interface BullionOrUsedGoldInput {
  /** نوع معامله: فروش یا خرید */
  side: GoldTradeSide;
  /** وزن (گرم) */
  weightGrams: number;
  /** عیار (مثلاً 750 برای ۱۸ عیار یا 995/999) */
  karat: number;
  /** درصد سود (در فروش) / درصد کسر (در خرید) یا کارمزد */
  ratePercent: number;
  /** آیا در حالت فروش، مالیات ارزش افزوده روی سود/کارمزد محاسبه شود؟ (پیش‌فرض true مطابق اکسل) */
  applyVatOnFee?: boolean;
}

export interface BullionOrUsedGoldResult {
  isValid: boolean;
  errorReason: string | null;
  /** قیمت مبنای گرم ۱۸ عیار بر اساس نوع معامله */
  basePrice18k: number;
  /** ارزش خام طلا = وزن × (عیار / 750) × قیمت مبنا */
  rawGoldValue: number;
  /** سود (در فروش) یا کسر (در خرید) */
  feeOrDeductionAmount: number;
  /** مالیات ارزش افزوده (فقط در فروش، روی سود/کارمزد) */
  vatAmount: number;
  /** مبلغ نهایی دقیق (تومان) */
  exactTotal: number;
  /** مبلغ نهایی رندشده به تومان */
  finalTotal: number;
  /** قیمت تمام‌شده / دریافتی هر گرم */
  effectivePerGram: number;
}

export const DEFAULT_GOLD_BASE_RATES: GoldBaseRatesInput = {
  sellPrice18k: 25_762_000,
  buyPrice18k: 25_762_000,
  vatPercent: 10
};

export const DEFAULT_NEW_GOLD_INPUT: NewGoldInput = {
  weightGrams: 1,
  wagePercent: 15,
  profitPercent: 7
};

export const DEFAULT_USED_GOLD_INPUT: BullionOrUsedGoldInput = {
  side: 'sell',
  weightGrams: 1,
  karat: 750,
  ratePercent: 1,
  applyVatOnFee: true
};

export const DEFAULT_MELTED_GOLD_INPUT: BullionOrUsedGoldInput = {
  side: 'sell',
  weightGrams: 1,
  karat: 750,
  ratePercent: 1,
  applyVatOnFee: true
};

export function evaluateNewGold(rates: GoldBaseRatesInput, input: NewGoldInput): NewGoldResult {
  if (!Number.isFinite(rates.sellPrice18k) || rates.sellPrice18k <= 0) {
    return {
      isValid: false,
      errorReason: 'قیمت فروش گرم ۱۸ عیار باید بیشتر از صفر باشد.',
      rawGoldPrice: 0,
      wageAmount: 0,
      sellerProfit: 0,
      vatAmount: 0,
      exactTotal: 0,
      finalTotal: 0,
      effectivePerGram: 0,
      markupOverRawPercent: 0
    };
  }
  if (!Number.isFinite(input.weightGrams) || input.weightGrams <= 0) {
    return {
      isValid: false,
      errorReason: 'وزن طلا باید بیشتر از صفر باشد.',
      rawGoldPrice: 0,
      wageAmount: 0,
      sellerProfit: 0,
      vatAmount: 0,
      exactTotal: 0,
      finalTotal: 0,
      effectivePerGram: 0,
      markupOverRawPercent: 0
    };
  }
  const wageMode: GoldWageMode = input.wageMode ?? 'percent';
  const wagePerGram = input.wagePerGram ?? 0;

  if (
    (wageMode === 'percent' && (!Number.isFinite(input.wagePercent) || input.wagePercent < 0)) ||
    (wageMode === 'perGram' && (!Number.isFinite(wagePerGram) || wagePerGram < 0)) ||
    !Number.isFinite(input.profitPercent) ||
    input.profitPercent < 0 ||
    !Number.isFinite(rates.vatPercent) ||
    rates.vatPercent < 0
  ) {
    return {
      isValid: false,
      errorReason: 'اجرت، درصد سود و مالیات نمی‌توانند منفی باشند.',
      rawGoldPrice: 0,
      wageAmount: 0,
      sellerProfit: 0,
      vatAmount: 0,
      exactTotal: 0,
      finalTotal: 0,
      effectivePerGram: 0,
      markupOverRawPercent: 0
    };
  }

  const dWeight = new Decimal(input.weightGrams);
  const dSell18k = new Decimal(rates.sellPrice18k);
  const dProfitRate = new Decimal(input.profitPercent).div(100);
  const dVatRate = new Decimal(rates.vatPercent).div(100);

  const rawGold = dWeight.mul(dSell18k);
  const wage =
    wageMode === 'perGram'
      ? dWeight.mul(new Decimal(wagePerGram))
      : rawGold.mul(new Decimal(input.wagePercent).div(100));
  const profit = rawGold.plus(wage).mul(dProfitRate);
  // قانون صحیح مالیات بر ارزش افزوده (مطابق محاسبه-طلا-موبایل): فقط روی اجرت + سود
  const vat = wage.plus(profit).mul(dVatRate);
  const exactTotal = rawGold.plus(wage).plus(profit).plus(vat);
  const finalTotal = exactTotal.toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
  const effectivePerGram = finalTotal.div(dWeight);
  const markupPct = exactTotal.div(rawGold).minus(1).mul(100);

  return {
    isValid: true,
    errorReason: null,
    rawGoldPrice: rawGold.toNumber(),
    wageAmount: wage.toNumber(),
    sellerProfit: profit.toNumber(),
    vatAmount: vat.toNumber(),
    exactTotal: exactTotal.toNumber(),
    finalTotal: finalTotal.toNumber(),
    effectivePerGram: effectivePerGram.toNumber(),
    markupOverRawPercent: markupPct.toNumber()
  };
}

export function evaluateBullionOrUsedGold(
  rates: GoldBaseRatesInput,
  input: BullionOrUsedGoldInput
): BullionOrUsedGoldResult {
  const basePrice = input.side === 'sell' ? rates.sellPrice18k : rates.buyPrice18k;
  if (!Number.isFinite(basePrice) || basePrice <= 0) {
    return {
      isValid: false,
      errorReason: 'قیمت مبنای ۱۸ عیار باید بیشتر از صفر باشد.',
      basePrice18k: 0,
      rawGoldValue: 0,
      feeOrDeductionAmount: 0,
      vatAmount: 0,
      exactTotal: 0,
      finalTotal: 0,
      effectivePerGram: 0
    };
  }
  if (!Number.isFinite(input.weightGrams) || input.weightGrams <= 0) {
    return {
      isValid: false,
      errorReason: 'وزن طلا باید بیشتر از صفر باشد.',
      basePrice18k: basePrice,
      rawGoldValue: 0,
      feeOrDeductionAmount: 0,
      vatAmount: 0,
      exactTotal: 0,
      finalTotal: 0,
      effectivePerGram: 0
    };
  }
  if (!Number.isFinite(input.karat) || input.karat <= 0 || input.karat > 1000) {
    return {
      isValid: false,
      errorReason: 'عیار طلا باید بین ۱ تا ۱۰۰۰ باشد (مثلاً ۷۵۰ برای ۱۸ عیار).',
      basePrice18k: basePrice,
      rawGoldValue: 0,
      feeOrDeductionAmount: 0,
      vatAmount: 0,
      exactTotal: 0,
      finalTotal: 0,
      effectivePerGram: 0
    };
  }
  if (!Number.isFinite(input.ratePercent) || input.ratePercent < 0) {
    return {
      isValid: false,
      errorReason: 'درصد سود/کسر/کارمزد نمی‌تواند منفی باشد.',
      basePrice18k: basePrice,
      rawGoldValue: 0,
      feeOrDeductionAmount: 0,
      vatAmount: 0,
      exactTotal: 0,
      finalTotal: 0,
      effectivePerGram: 0
    };
  }
  if (input.side === 'buy' && input.ratePercent >= 100) {
    return {
      isValid: false,
      errorReason: 'درصد کسر در حالت خرید نمی‌تواند ۱۰۰٪ یا بیشتر باشد.',
      basePrice18k: basePrice,
      rawGoldValue: 0,
      feeOrDeductionAmount: 0,
      vatAmount: 0,
      exactTotal: 0,
      finalTotal: 0,
      effectivePerGram: 0
    };
  }

  if (!Number.isFinite(rates.vatPercent) || rates.vatPercent < 0) {
    return {
      isValid: false,
      errorReason: 'نرخ مالیات بر ارزش افزوده نمی‌تواند منفی باشد.',
      basePrice18k: basePrice,
      rawGoldValue: 0,
      feeOrDeductionAmount: 0,
      vatAmount: 0,
      exactTotal: 0,
      finalTotal: 0,
      effectivePerGram: 0
    };
  }

  const dWeight = new Decimal(input.weightGrams);
  const dKarat = new Decimal(input.karat);
  const dBase = new Decimal(basePrice);
  const dRate = new Decimal(input.ratePercent).div(100);
  const dVatRate = new Decimal(rates.vatPercent).div(100);

  const rawGoldValue = dWeight.mul(dKarat).div(750).mul(dBase);
  const feeOrDeduction = rawGoldValue.mul(dRate);
  const applyVat = input.side === 'sell' && (input.applyVatOnFee ?? true);
  const vat = applyVat ? feeOrDeduction.mul(dVatRate) : new Decimal(0);
  const exactTotal =
    input.side === 'sell' ? rawGoldValue.plus(feeOrDeduction).plus(vat) : rawGoldValue.minus(feeOrDeduction);
  const finalTotal = exactTotal.toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
  const effectivePerGram = finalTotal.div(dWeight);

  return {
    isValid: true,
    errorReason: null,
    basePrice18k: basePrice,
    rawGoldValue: rawGoldValue.toNumber(),
    feeOrDeductionAmount: feeOrDeduction.toNumber(),
    vatAmount: vat.toNumber(),
    exactTotal: exactTotal.toNumber(),
    finalTotal: finalTotal.toNumber(),
    effectivePerGram: effectivePerGram.toNumber()
  };
}
