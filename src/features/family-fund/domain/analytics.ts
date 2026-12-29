import Decimal from 'decimal.js';
import type { FamilyFundData, FundSummary } from './types';

Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

const d = (v: number | null | undefined) => new Decimal(v && Number.isFinite(v) ? v : 0);
const toToman = (x: Decimal) => Number(x.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toString());
const toUsdt = (x: Decimal) => Number(x.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toString());
const toPct = (x: Decimal) => Number(x.toDecimalPlaces(1, Decimal.ROUND_HALF_UP).toString());

export interface ReplenishmentPlan {
  months: number;
  monthlyUsdt: number;
  monthlyToman: number | null;
}

export interface FundAnalytics {
  /** کل تتر ورودی صندوق */
  totalInUsdt: number;
  /** تتر باقی‌مانده در صرافی */
  remainingUsdt: number;
  /** کل تتر فروخته‌شده که برای بازگشت به اصل مقدار نیاز به جبران دارد */
  soldUsdt: number;
  /** درصد تتر فروخته‌شده نسبت به کل ورودی */
  soldRatioPct: number;
  /** نرخ زنده تتر مورد استفاده در تحلیل */
  liveRateToman: number | null;
  /** ارزش تومانی کل صندوق هنگام ورود (اگر نرخ ورود همه لات‌ها ثبت شده باشد) */
  entryTotalToman: number | null;
  hasCompleteEntryRates: boolean;
  /** ارزش تومانی فعلی کل صندوق = (تتر باقی‌مانده × نرخ زنده) + ریال صرافی + واریزهای بانکی */
  currentTotalToman: number | null;
  /** رشد یا کاهش تومانی صندوق نسبت به ارزش ورود */
  tomanChange: number | null;
  tomanChangePct: number | null;
  /** ارزش فعلی کل صندوق بر حسب تتر/دلار (شامل معادل دلاری ریال صرافی و واریزهای بانکی) */
  currentTotalUsdt: number | null;
  /** رشد یا کاهش دلاری (تتری) صندوق نسبت به کل تتر ورودی */
  usdtChange: number | null;
  usdtChangePct: number | null;
  /** هزینه تومانی بازخرید کامل تتر فروخته‌شده با نرخ زنده امروز */
  replacementCostToman: number | null;
  /** اختلاف هزینه بازخرید امروز با مبلغ خالص حاصل از فروش (مثبت = بازخرید گران‌تر تمام می‌شود) */
  replacementGapToman: number | null;
  /** درصد رشد مورد نیاز روی تتر باقی‌مانده برای جبران کل تتر فروخته‌شده */
  requiredReturnOnRemainingPct: number | null;
  /** برنامه‌های بازخرید تدریجی (۳، ۶ و ۱۲ ماهه) */
  plans: ReplenishmentPlan[];
}

/** محاسبهٔ گزارش تحلیلی صندوق حمایتی خانواده با نرخ زنده تتر */
export function computeFundAnalytics(
  data: FamilyFundData,
  summary: FundSummary,
  liveRateToman: number | null
): FundAnalytics {
  const totalIn = d(summary.totalNetUsdtIn);
  const remaining = d(summary.usdtBalance);
  const sold = d(summary.totalUsdtSold);
  const soldRatioPct = totalIn.gt(0) ? toPct(sold.div(totalIn).mul(100)) : 0;

  // بررسی کامل بودن نرخ ورود برای محاسبه رشد/کاهش تومانی دقیق
  const hasCompleteEntryRates =
    data.lots.length > 0 && data.lots.every((l) => l.entryRateToman !== null && l.entryRateToman > 0);

  let entryTotalTomanDec = d(0);
  if (hasCompleteEntryRates) {
    for (const lot of data.lots) {
      entryTotalTomanDec = entryTotalTomanDec.add(d(lot.netUsdt).mul(d(lot.entryRateToman)));
    }
    entryTotalTomanDec = entryTotalTomanDec.add(d(data.config?.initialExchangeToman ?? 0));
    entryTotalTomanDec = entryTotalTomanDec.add(d(data.config?.historicalBankTotalToman ?? 0));
  }

  const hasLive = liveRateToman !== null && Number.isFinite(liveRateToman) && liveRateToman > 0;
  const rateDec = hasLive ? d(liveRateToman) : d(0);

  const tomanSideDec = d(summary.exchangeTomanBalance).add(d(summary.totalBankDepositedToman));

  const currentTotalTomanDec = hasLive ? remaining.mul(rateDec).add(tomanSideDec) : null;
  const tomanChangeDec =
    currentTotalTomanDec && hasCompleteEntryRates ? currentTotalTomanDec.sub(entryTotalTomanDec) : null;
  const tomanChangePct =
    tomanChangeDec && entryTotalTomanDec.gt(0) ? toPct(tomanChangeDec.div(entryTotalTomanDec).mul(100)) : null;

  const currentTotalUsdtDec = hasLive ? remaining.add(tomanSideDec.div(rateDec)) : null;
  const usdtChangeDec = currentTotalUsdtDec ? currentTotalUsdtDec.sub(totalIn) : null;
  const usdtChangePct = usdtChangeDec && totalIn.gt(0) ? toPct(usdtChangeDec.div(totalIn).mul(100)) : null;

  const replacementCostDec = hasLive ? sold.mul(rateDec) : null;
  const replacementGapDec = replacementCostDec ? replacementCostDec.sub(d(summary.totalSalesNetToman)) : null;

  const requiredReturnOnRemainingPct =
    sold.gt(0) && remaining.gt(0) ? toPct(sold.div(remaining).mul(100)) : sold.gt(0) ? null : 0;

  const plans: ReplenishmentPlan[] = [3, 6, 12].map((months) => {
    const monthlyUsdtDec = sold.gt(0) ? sold.div(months) : d(0);
    return {
      months,
      monthlyUsdt: toUsdt(monthlyUsdtDec),
      monthlyToman: hasLive && sold.gt(0) ? toToman(monthlyUsdtDec.mul(rateDec)) : null
    };
  });

  return {
    totalInUsdt: toUsdt(totalIn),
    remainingUsdt: toUsdt(remaining),
    soldUsdt: toUsdt(sold),
    soldRatioPct,
    liveRateToman: hasLive ? liveRateToman : null,
    entryTotalToman: hasCompleteEntryRates ? toToman(entryTotalTomanDec) : null,
    hasCompleteEntryRates,
    currentTotalToman: currentTotalTomanDec ? toToman(currentTotalTomanDec) : null,
    tomanChange: tomanChangeDec ? toToman(tomanChangeDec) : null,
    tomanChangePct,
    currentTotalUsdt: currentTotalUsdtDec ? toUsdt(currentTotalUsdtDec) : null,
    usdtChange: usdtChangeDec ? toUsdt(usdtChangeDec) : null,
    usdtChangePct,
    replacementCostToman: replacementCostDec ? toToman(replacementCostDec) : null,
    replacementGapToman: replacementGapDec ? toToman(replacementGapDec) : null,
    requiredReturnOnRemainingPct,
    plans
  };
}
