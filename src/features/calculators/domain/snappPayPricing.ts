/**
 * ============================================================
 *  موتور محاسبه «قیمت‌گذاری اسنپ‌پی و فروش اعتباری چندکالایی (BNPL)»
 * ============================================================
 *  - پیاده‌سازی دقیق فرمول‌های فایل «قیمتگذاری اسنپپی.xlsx» با decimal.js
 *  - محاسبهٔ هم‌زمان:
 *    ۱. خواب کالا در انبار (بر اساس دوره خرید مجدد و موجودی باقیمانده)
 *    ۲. تاخیر تسویه اسنپ‌پی و تبدیل تورم سالانه به نرخ تنزیل مرکب
 *    ۳. کارمزد صنفی اسنپ‌پی (تنظیم سراسری + امکان شخصی‌سازی برای هر کالا)
 *    ۴. مقایسهٔ سود واقعی فروش با قیمت نقد معمولی در اسنپ‌پی (معمولاً زیان‌ده) در برابر قیمت پیشنهادی
 */
import Decimal from 'decimal.js';
import { D, round12 } from './money';

export type LeftoverStockLevel = 'almost_none' | 'a_little' | 'about_half' | 'full_batch';

export const LEFTOVER_STOCK_FACTORS: Record<LeftoverStockLevel, number> = {
  almost_none: 0,
  a_little: 0.25,
  about_half: 0.5,
  full_batch: 1.0
};

export const LEFTOVER_STOCK_LABELS: Record<LeftoverStockLevel, string> = {
  almost_none: 'تقریباً هیچی (میانگین ۰.۵× دوره خرید)',
  a_little: 'یه کم (میانگین ۰.۷۵× دوره خرید)',
  about_half: 'حدود نصفش (میانگین ۱× دوره خرید)',
  full_batch: 'به اندازه‌ی یه بار خرید (میانگین ۱.۵× دوره خرید)'
};

export interface SnappPayProductInput {
  id: string;
  name: string;
  /** قیمت خرید کالا (تومان) */
  buyPrice: number;
  /** سود دلخواه اختصاصی کالا (درصد)؛ اگر null/undefined باشد از سود پیش‌فرض سراسری استفاده می‌شود */
  profitPercent?: number | null;
  /** کارمزد اسنپ‌پی اختصاصی کالا (درصد)؛ اگر null/undefined باشد از کارمزد سراسری استفاده می‌شود */
  feePercent?: number | null;
  /** هر چند روز یک‌بار این کالا خریداری می‌شود؛ اگر null/undefined باشد از دوره خرید سراسری استفاده می‌شود */
  restockDays?: number | null;
}

export interface SnappPaySettingsInput {
  /** کارمزد اسنپ‌پی برای صنف (درصد، مثلاً 12) */
  defaultFeePercent: number;
  /** تورم سالانه (درصد، مثلاً 80) */
  annualInflationPercent: number;
  /** مدت تسویهٔ اسنپ‌پی (روز، مثلاً 60) */
  settlementDelayDays: number;
  /** دورهٔ خرید مجدد عمومی انبار (روز، مثلاً 30) */
  defaultRestockDays: number;
  /** موجودی باقیمانده هنگام رسیدن بار جدید */
  leftoverStockLevel: LeftoverStockLevel;
  /** سود دلخواه پیش‌فرض (درصد، مثلاً 25) */
  defaultProfitPercent: number;
  /** گام رند کردن قیمت رو به بالا (تومان، مثلاً 10000؛ 1 یا 0 یعنی بدون رند کردن مضربی) */
  roundStep: number;
}

export interface SnappPayProductResult {
  id: string;
  name: string;
  buyPrice: number;
  appliedProfitPercent: number;
  appliedFeePercent: number;
  appliedRestockDays: number;
  averageHoldingDays: number;
  /** قیمت نقدی معمولی (بدون تعدیل خواب انبار) */
  ordinaryCashPrice: number;
  /** قیمت نقدی با حساب تورم خواب انبار */
  inflationAdjustedCashPrice: number;
  /** قیمت پیشنهادی برای ثبت در اسنپ‌پی */
  suggestedSnappPayPrice: number;
  /** اگر با قیمت نقد معمولی روی اسنپ‌پی بفروشید، سود/زیان واقعی به پول روز خرید چقدر است؟ */
  realProfitIfSoldAtOrdinaryCash: number;
  /** سود واقعی به پول روز خرید با قیمت پیشنهادی اسنپ‌پی */
  realProfitAtSuggestedPrice: number;
  /** چند درصد گران‌تر از قیمت نقدی معمولی */
  markupOverOrdinaryCashPercent: number;
  isValid: boolean;
  errorReason?: string;
}

export interface SnappPaySummaryResult {
  monthlyInflationPercent: number;
  defaultHoldingDays: number;
  roundedDefaultHoldingDays: number;
  inventoryTurnoverPerMonth: number | null;
  settlementMonths: number;
  validSettings: boolean;
  settingsError?: string;
  rows: SnappPayProductResult[];
  /** جمع تعداد کالاهایی که با قیمت نقد روی اسنپ‌پی زیان می‌دهند */
  lossIfSoldAtCashCount: number;
  /** میانگین درصد گران‌تر بودن قیمت اسنپ‌پی از نقد */
  averageMarkupPercent: number | null;
}

const DAYS_PER_MONTH = 365 / 12; // 30.416666666666668

/** پیاده‌سازی دقیق ROUNDUP(ROUND(value / step, 6), 0) * step مشابه اکسل */
function roundUpToStep(value: Decimal, step: number): number {
  const safeStep = step >= 1 ? step : 1;
  const ratio = value.div(safeStep);
  const rounded6 = new Decimal(ratio.toFixed(6, Decimal.ROUND_HALF_UP));
  return rounded6.ceil().mul(safeStep).toNumber();
}

export const DEFAULT_SNAPP_PAY_SETTINGS: SnappPaySettingsInput = {
  defaultFeePercent: 12,
  annualInflationPercent: 80,
  settlementDelayDays: 60,
  defaultRestockDays: 30,
  leftoverStockLevel: 'a_little',
  defaultProfitPercent: 25,
  roundStep: 10_000
};

export const DEFAULT_SNAPP_PAY_PRODUCTS: SnappPayProductInput[] = [
  { id: 'sp-1', name: 'گوشی موبایل', buyPrice: 28_000_000, profitPercent: 10, feePercent: null, restockDays: 7 },
  { id: 'sp-2', name: 'هدفون بی‌سیم', buyPrice: 3_200_000, profitPercent: null, feePercent: null, restockDays: null },
  { id: 'sp-3', name: 'کفش ورزشی', buyPrice: 2_400_000, profitPercent: 30, feePercent: 15, restockDays: 60 },
  { id: 'sp-4', name: 'یخچال ساید', buyPrice: 110_000_000, profitPercent: 8, feePercent: null, restockDays: null },
  { id: 'sp-5', name: 'کرم ضدآفتاب', buyPrice: 420_000, profitPercent: 35, feePercent: null, restockDays: 14 }
];

export function evaluateSnappPayPricing(
  settings: SnappPaySettingsInput,
  products: SnappPayProductInput[]
): SnappPaySummaryResult {
  const leftoverFactor = LEFTOVER_STOCK_FACTORS[settings.leftoverStockLevel] ?? 0.25;
  const annualInf = Math.max(0, Math.min(1000, settings.annualInflationPercent)) / 100;
  const defaultFee = settings.defaultFeePercent / 100;
  const settlementDays = Math.max(0, settings.settlementDelayDays);
  const defaultRestock = Math.max(0, settings.defaultRestockDays);
  const roundStep = settings.roundStep >= 1 ? settings.roundStep : 1;

  const monthlyInf = Math.pow(1 + annualInf, 1 / 12) - 1;
  const defaultHoldingDays = defaultRestock * (0.5 + leftoverFactor);
  const settlementMonths = settlementDays / DAYS_PER_MONTH;
  const settlementDiscountFactor = Math.pow(1 + monthlyInf, -settlementDays / DAYS_PER_MONTH);
  const inventoryTurnoverPerMonth = defaultHoldingDays > 0 ? DAYS_PER_MONTH / defaultHoldingDays : null;

  let settingsError: string | undefined;
  if (defaultFee < 0 || defaultFee >= 1) {
    settingsError = 'کارمزد اسنپ‌پی باید بین ۰ تا کمتر از ۱۰۰ درصد باشد.';
  } else if (settings.annualInflationPercent < 0 || settings.annualInflationPercent > 1000) {
    settingsError = 'تورم سالانه باید بین ۰ تا ۱۰۰۰ درصد باشد.';
  }

  const rows: SnappPayProductResult[] = products.map((p) => {
    const appliedProfitPct =
      p.profitPercent !== null && p.profitPercent !== undefined ? p.profitPercent : settings.defaultProfitPercent;
    const appliedFeePct =
      p.feePercent !== null && p.feePercent !== undefined ? p.feePercent : settings.defaultFeePercent;
    const appliedRestock = p.restockDays !== null && p.restockDays !== undefined ? p.restockDays : defaultRestock;
    const avgHoldingDays =
      p.restockDays !== null && p.restockDays !== undefined
        ? p.restockDays * (0.5 + leftoverFactor)
        : defaultHoldingDays;

    if (
      settingsError ||
      !Number.isFinite(p.buyPrice) ||
      p.buyPrice <= 0 ||
      appliedProfitPct <= -100 ||
      appliedFeePct < 0 ||
      appliedFeePct >= 100
    ) {
      return {
        id: p.id,
        name: p.name,
        buyPrice: p.buyPrice,
        appliedProfitPercent: appliedProfitPct,
        appliedFeePercent: appliedFeePct,
        appliedRestockDays: appliedRestock,
        averageHoldingDays: round12(avgHoldingDays),
        ordinaryCashPrice: 0,
        inflationAdjustedCashPrice: 0,
        suggestedSnappPayPrice: 0,
        realProfitIfSoldAtOrdinaryCash: 0,
        realProfitAtSuggestedPrice: 0,
        markupOverOrdinaryCashPercent: 0,
        isValid: false,
        errorReason:
          settingsError ??
          (appliedFeePct >= 100 || appliedFeePct < 0
            ? 'کارمزد کالا نامعتبر است'
            : appliedProfitPct <= -100
              ? 'درصد سود باید بیشتر از ۱۰۰- درصد باشد'
              : 'قیمت خرید باید بیشتر از صفر باشد')
      };
    }

    const buyD = D(p.buyPrice);
    const profitRateD = D(appliedProfitPct).div(100);
    const feeRate = appliedFeePct / 100;
    const invDiscountFactor = Math.pow(1 + monthlyInf, -avgHoldingDays / DAYS_PER_MONTH);

    const targetWithProfit = buyD.mul(D(1).plus(profitRateD));
    const ordinaryCashPrice = roundUpToStep(targetWithProfit, roundStep);
    const inflationAdjustedCashPrice = roundUpToStep(targetWithProfit.div(invDiscountFactor), roundStep);
    const snappDenominator = D(invDiscountFactor).mul(settlementDiscountFactor).mul(1 - feeRate);
    const suggestedSnappPayPrice = roundUpToStep(targetWithProfit.div(snappDenominator), roundStep);

    const realProfitIfSoldAtOrdinaryCash = Math.round(
      ordinaryCashPrice * (1 - feeRate) * invDiscountFactor * settlementDiscountFactor - p.buyPrice
    );
    const realProfitAtSuggestedPrice = Math.round(
      suggestedSnappPayPrice * (1 - feeRate) * invDiscountFactor * settlementDiscountFactor - p.buyPrice
    );
    const markupOverOrdinaryCashPercent =
      ordinaryCashPrice > 0 ? round12((suggestedSnappPayPrice / ordinaryCashPrice - 1) * 100) : 0;

    return {
      id: p.id,
      name: p.name,
      buyPrice: p.buyPrice,
      appliedProfitPercent: appliedProfitPct,
      appliedFeePercent: appliedFeePct,
      appliedRestockDays: appliedRestock,
      averageHoldingDays: round12(avgHoldingDays),
      ordinaryCashPrice,
      inflationAdjustedCashPrice,
      suggestedSnappPayPrice,
      realProfitIfSoldAtOrdinaryCash,
      realProfitAtSuggestedPrice,
      markupOverOrdinaryCashPercent,
      isValid: true
    };
  });

  const validRows = rows.filter((r) => r.isValid);
  const lossIfSoldAtCashCount = validRows.filter((r) => r.realProfitIfSoldAtOrdinaryCash < 0).length;
  const averageMarkupPercent =
    validRows.length > 0
      ? round12(validRows.reduce((s, r) => s + r.markupOverOrdinaryCashPercent, 0) / validRows.length)
      : null;

  return {
    monthlyInflationPercent: round12(monthlyInf * 100),
    defaultHoldingDays: round12(defaultHoldingDays),
    roundedDefaultHoldingDays: Math.round(defaultHoldingDays),
    inventoryTurnoverPerMonth: inventoryTurnoverPerMonth !== null ? round12(inventoryTurnoverPerMonth) : null,
    settlementMonths: round12(settlementMonths),
    validSettings: !settingsError,
    settingsError,
    rows,
    lossIfSoldAtCashCount,
    averageMarkupPercent
  };
}
