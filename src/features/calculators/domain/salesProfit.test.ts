import { describe, expect, it } from 'vitest';
import {
  calcProductPricing,
  calcSalesProfitSummary,
  type SalesProfitInput
} from '@/features/calculators/domain';

const EXCEL_BASE: SalesProfitInput = {
  monthlyFixedCosts: 125_000_000,
  monthlyRevenue: 900_000_000,
  monthlyCogs: 690_000_000,
  monthlyOrders: 650,
  perOrderVariableCost: 40_000,
  variableSalesPercent: 2,
  taxEnabled: true,
  taxRatePercent: 15,
  targetProfitPercent: 10,
  targetProfitBasis: 'after_tax',
  priceRoundingStep: 10_000,
  allocationMode: 'percent_of_sale',
  replacementInflationPercent: 0
};

describe('محاسبه‌گر سود واقعی فروش و قیمت‌گذاری کالا', () => {
  it('تطابق کامل با مقادیر مرجع فایل اکسل در حالت استاندارد', () => {
    const s = calcSalesProfitSummary(EXCEL_BASE)!;
    expect(s.preTaxProfit).toBe(41_000_000);
    expect(s.taxAmount).toBe(6_150_000);
    expect(s.netProfit).toBe(34_850_000);
    expect(s.totalMonthlyCost).toBe(859_000_000);
    expect(s.returnOnCostPercent).toBeCloseTo(4.05704307, 5);
    expect(s.netMarginOnSalesPercent).toBeCloseTo(3.87222222, 5);
    expect(s.currentMarkupPercent).toBeCloseTo(30.4347826, 5);
    expect(s.requiredMarkupPercent).toBeCloseTo(39.3379724, 5);
    expect(s.fixedSharePer100Tomans).toBeCloseTo(13.8888889, 5);
    // فرمول اصلاح‌شده: هزینه بسته‌بندی/ارسال هر سفارش (۲۶٬۰۰۰٬۰۰۰ / ۹۰۰٬۰۰۰٬۰۰۰) در حاشیه مشارکت (مخرج) لحاظ می‌شود
    expect(s.monthlyBreakEvenSales).toBeCloseTo(677_710_843.37, 1);
    expect(s.perOrderVariableShare).toBeCloseTo(26_000_000 / 900_000_000, 6);
    expect(s.currentGrossMarginPercent).toBeCloseTo(23.333333, 4);
    expect(s.ordersMissing).toBe(false);
    expect(s.fixedCostAllocationWarning).toBeNull();
  });

  it('قیمت تمام‌شده، ضرر و قیمت پیشنهادی کالا مطابق نمونهٔ اکسل (کابل شارژ تایپ‌سی)', () => {
    const s = calcSalesProfitSummary(EXCEL_BASE)!;
    const p = calcProductPricing(
      { id: '1', name: 'کابل شارژ تایپ‌سی', purchasePrice: 120_000, sellingPrice: 160_000 },
      EXCEL_BASE,
      s
    )!;
    expect(p.totalCost).toBe(185_422);
    expect(p.netProfit).toBe(-25_422);
    expect(p.status).toBe('loss');
    expect(p.suggestedPriceRounded).toBe(220_000);
    expect(p.suggestedMarkupPercent).toBeCloseTo(83.3333, 3);
  });

  it('کالای سودآور (اسپیکر بلوتوث) با وضعیت «خوب»', () => {
    const s = calcSalesProfitSummary(EXCEL_BASE)!;
    const p = calcProductPricing(
      { id: '8', name: 'اسپیکر بلوتوث', purchasePrice: 2_000_000, sellingPrice: 2_800_000 },
      EXCEL_BASE,
      s
    )!;
    expect(p.totalCost).toBe(2_484_889);
    expect(p.netProfit).toBe(267_844);
    expect(p.status).toBe('good');
    expect(p.suggestedPriceRounded).toBe(2_780_000);
  });

  it('مدل سرشکن برابر به ازای هر سفارش از زیان پنهان کالای ارزان جلوگیری می‌کند', () => {
    const perOrderInput: SalesProfitInput = { ...EXCEL_BASE, allocationMode: 'per_order' };
    const s = calcSalesProfitSummary(perOrderInput)!;
    const p = calcProductPricing(
      { id: '1', name: 'کابل شارژ', purchasePrice: 120_000, sellingPrice: 160_000 },
      perOrderInput,
      s
    )!;
    // سهم ثابت هر سفارش ~۱۹۲٬۳۰۸ + ۱۲۰٬۰۰۰ خرید + ۴۰٬۰۰۰ ارسال + کارمزد
    expect(p.totalCost).toBeGreaterThan(350_000);
    expect(p.suggestedPriceRounded).toBeGreaterThan(390_000);
  });

  it('تعدیل تورمی بهای جایگزینی کالا سود اسمی کاغذی را کاهش می‌دهد', () => {
    const inflated = calcSalesProfitSummary({ ...EXCEL_BASE, replacementInflationPercent: 10 })!;
    // ۶۹۰ میلیون × ۱.۱ = ۷۵۹ میلیون → سود خالص باید منفی شود
    expect(inflated.effectiveCogs).toBe(759_000_000);
    expect(inflated.netProfit).toBeLessThan(0);
    expect(inflated.taxAmount).toBe(0);
  });

  it('هشدار تخصیص هزینه ثابت هنگام صفر بودن تعداد سفارش در حالت per_order', () => {
    const s = calcSalesProfitSummary({
      ...EXCEL_BASE,
      monthlyOrders: 0,
      allocationMode: 'per_order'
    })!;
    expect(s.ordersMissing).toBe(true);
    expect(s.fixedCostAllocationWarning).not.toBeNull();
    expect(s.fixedCostAllocationWarning).toContain('تعداد سفارش');
  });
});
