import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SNAPP_PAY_PRODUCTS,
  DEFAULT_SNAPP_PAY_SETTINGS,
  evaluateSnappPayPricing
} from './snappPayPricing';

describe('snappPayPricing', () => {
  it('تطابق عددی دقیق با هر ۵ ردیف نمونهٔ اکسل قیمتگذاری اسنپپی.xlsx', () => {
    const res = evaluateSnappPayPricing(DEFAULT_SNAPP_PAY_SETTINGS, DEFAULT_SNAPP_PAY_PRODUCTS);

    expect(res.validSettings).toBe(true);
    expect(res.monthlyInflationPercent).toBeCloseTo(5.020168, 5);
    expect(res.defaultHoldingDays).toBeCloseTo(22.5, 5);
    expect(res.roundedDefaultHoldingDays).toBe(23);
    expect(res.inventoryTurnoverPerMonth).toBeCloseTo(1.35185185, 5);
    expect(res.settlementMonths).toBeCloseTo(1.97260274, 5);

    // ۱. گوشی موبایل
    const r0 = res.rows[0];
    expect(r0.averageHoldingDays).toBeCloseTo(5.25, 5);
    expect(r0.ordinaryCashPrice).toBe(30_800_000);
    expect(r0.inflationAdjustedCashPrice).toBe(31_070_000);
    expect(r0.suggestedSnappPayPrice).toBe(38_880_000);
    expect(r0.realProfitIfSoldAtOrdinaryCash).toBe(-3_599_481);
    expect(r0.realProfitAtSuggestedPrice).toBe(2_801_694);
    expect(r0.markupOverOrdinaryCashPercent).toBeCloseTo(26.2338, 3);

    // ۲. هدفون بی‌سیم
    const r1 = res.rows[1];
    expect(r1.appliedProfitPercent).toBe(25);
    expect(r1.appliedFeePercent).toBe(12);
    expect(r1.ordinaryCashPrice).toBe(4_000_000);
    expect(r1.inflationAdjustedCashPrice).toBe(4_150_000);
    expect(r1.suggestedSnappPayPrice).toBe(5_200_000);
    expect(r1.realProfitIfSoldAtOrdinaryCash).toBe(-117_919);
    expect(r1.realProfitAtSuggestedPrice).toBe(806_706);
    expect(r1.markupOverOrdinaryCashPercent).toBeCloseTo(30.0, 4);

    // ۳. کفش ورزشی
    const r2 = res.rows[2];
    expect(r2.averageHoldingDays).toBeCloseTo(45, 5);
    expect(r2.ordinaryCashPrice).toBe(3_120_000);
    expect(r2.inflationAdjustedCashPrice).toBe(3_360_000);
    expect(r2.suggestedSnappPayPrice).toBe(4_350_000);
    expect(r2.realProfitIfSoldAtOrdinaryCash).toBe(-160_562);
    expect(r2.realProfitAtSuggestedPrice).toBe(722_293);
    expect(r2.markupOverOrdinaryCashPercent).toBeCloseTo(39.4231, 3);

    // ۴. یخچال ساید
    const r3 = res.rows[3];
    expect(r3.ordinaryCashPrice).toBe(118_800_000);
    expect(r3.inflationAdjustedCashPrice).toBe(123_190_000);
    expect(r3.suggestedSnappPayPrice).toBe(154_190_000);
    expect(r3.realProfitIfSoldAtOrdinaryCash).toBe(-18_462_187);
    expect(r3.realProfitAtSuggestedPrice).toBe(8_806_527);
    expect(r3.markupOverOrdinaryCashPercent).toBeCloseTo(29.7896, 3);

    // ۵. کرم ضدآفتاب
    const r4 = res.rows[4];
    expect(r4.averageHoldingDays).toBeCloseTo(10.5, 5);
    expect(r4.ordinaryCashPrice).toBe(570_000);
    expect(r4.inflationAdjustedCashPrice).toBe(580_000);
    expect(r4.suggestedSnappPayPrice).toBe(730_000);
    expect(r4.realProfitIfSoldAtOrdinaryCash).toBe(27_766);
    expect(r4.realProfitAtSuggestedPrice).toBe(153_455);
    expect(r4.markupOverOrdinaryCashPercent).toBeCloseTo(28.0702, 3);

    expect(res.lossIfSoldAtCashCount).toBe(4);
  });

  it('جلوگیری از خطای تقسیم بر صفر در کارمزد ۱۰۰ درصد یا بیشتر', () => {
    const res = evaluateSnappPayPricing(
      { ...DEFAULT_SNAPP_PAY_SETTINGS, defaultFeePercent: 100 },
      [DEFAULT_SNAPP_PAY_PRODUCTS[0]]
    );
    expect(res.validSettings).toBe(false);
    expect(res.rows[0].isValid).toBe(false);
  });
});
