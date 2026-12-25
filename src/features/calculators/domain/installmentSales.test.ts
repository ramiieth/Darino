import { describe, expect, it } from 'vitest';
import {
  addJalaliMonths,
  calcBnplPricing,
  calcInstallmentPlan,
  isJalaliLeapYear,
  parseJalaliDate
} from './installmentSales';

describe('installmentSales', () => {
  it('تطابق دقیق با مثال مرجع اکسل (۲۰ میلیون، ۲۰٪ سود، ۳۰٪ پیش‌پرداخت، ۱۲ قسط، تورم ۸۰٪)', () => {
    const res = calcInstallmentPlan({
      costPrice: 20_000_000,
      targetProfitPercent: 20,
      downPaymentMode: 'percent',
      downPaymentValue: 30,
      installmentCount: 12,
      annualInflationPercent: 80,
      firstInstallmentJalali: '1405/09/15'
    });

    expect(res).not.toBeNull();
    expect(res!.cashPriceWithProfit).toBe(24_000_000);
    expect(res!.downPaymentAmount).toBe(7_200_000);
    expect(res!.financedPrincipal).toBe(16_800_000);
    expect(res!.monthlyDiscountRatePercent).toBeCloseTo(5.020168, 5);
    expect(res!.pvFactor).toBeCloseTo(8.8531786777, 6);
    expect(res!.rawMonthlyInstallment).toBeCloseTo(1_897_623.51, 1);
    expect(res!.roundedMonthlyInstallment).toBe(1_900_000);
    expect(res!.totalNominalReceived).toBe(30_000_000);
    expect(res!.markupOverCashPercent).toBeCloseTo(25.0, 4);
    expect(res!.realProfitToday).toBeCloseTo(4_021_039.49, 1);
    expect(res!.zeroInterestMonthlyInstallment).toBe(1_400_000);
    expect(res!.zeroInterestRealProfitToday).toBeCloseTo(-405_549.85, 1);
    expect(res!.schedule).toHaveLength(12);
    expect(res!.schedule[0].jalaliDate).toBe('1405/09/15');
    expect(res!.schedule[11].jalaliDate).toBe('1406/08/15');
  });

  it('پشتیبانی دقیق از سال کبیسه شمسی برای اسفند ۳۰ روزه', () => {
    expect(isJalaliLeapYear(1403)).toBe(true);
    expect(isJalaliLeapYear(1404)).toBe(false);

    const leapBase = parseJalaliDate('1403/11/30')!;
    expect(addJalaliMonths(leapBase, 1)).toBe('1403/12/30');

    const normalBase = parseJalaliDate('1404/11/30')!;
    expect(addJalaliMonths(normalBase, 1)).toBe('1404/12/29');
  });

  it('محاسبه دقیق فاصله تا اولین قسط (دوره تنفس) و ریسک نکول اضافه', () => {
    const base = calcInstallmentPlan({
      costPrice: 20_000_000,
      targetProfitPercent: 20,
      downPaymentMode: 'amount',
      downPaymentValue: 7_200_000,
      installmentCount: 12,
      annualInflationPercent: 80,
      extraRiskAnnualPercent: 0,
      firstInstallmentDelayMonths: 1
    })!;

    const delayed = calcInstallmentPlan({
      costPrice: 20_000_000,
      targetProfitPercent: 20,
      downPaymentMode: 'amount',
      downPaymentValue: 7_200_000,
      installmentCount: 12,
      annualInflationPercent: 80,
      extraRiskAnnualPercent: 10,
      firstInstallmentDelayMonths: 2
    })!;

    expect(delayed.pvFactor).toBeLessThan(base.pvFactor);
    expect(delayed.roundedMonthlyInstallment).toBeGreaterThan(base.roundedMonthlyInstallment);
    expect(delayed.effectiveAnnualDiscountPercent).toBeCloseTo(98, 6);
  });

  it('محاسبه قیمت ثبت در اسنپ‌پی و فروش اعتباری با کارمزد و تاخیر تسویه', () => {
    const bnpl = calcBnplPricing({
      cashPriceWithProfit: 24_000_000,
      annualDiscountPercent: 80,
      platformFeePercent: 7,
      settlementDelayDays: 30
    });

    expect(bnpl).not.toBeNull();
    // 24,000,000 * 1.8^(30/365) / 0.93 = 27,085,094 -> ceiling 10,000 -> 27,090,000
    expect(bnpl!.suggestedListingPrice).toBe(27_090_000);
    expect(bnpl!.netSettlementPresentValue).toBeGreaterThanOrEqual(24_000_000);
  });

  it('لحاظ کردن زیان اعتباری مورد انتظار (PD × (1 − Recovery)) در نرخ تنزیل مؤثر', () => {
    const base = calcInstallmentPlan({
      costPrice: 20_000_000,
      targetProfitPercent: 20,
      downPaymentMode: 'percent',
      downPaymentValue: 30,
      installmentCount: 12,
      annualInflationPercent: 80
    })!;

    const withCreditLoss = calcInstallmentPlan({
      costPrice: 20_000_000,
      targetProfitPercent: 20,
      downPaymentMode: 'percent',
      downPaymentValue: 30,
      installmentCount: 12,
      annualInflationPercent: 80,
      defaultProbabilityPercent: 10,
      recoveryRatePercent: 40
    })!;

    // ECL = 10% * (1 - 40%) = 6%
    expect(withCreditLoss.expectedCreditLossAnnualPercent).toBeCloseTo(6, 6);
    expect(withCreditLoss.roundedMonthlyInstallment).toBeGreaterThan(base.roundedMonthlyInstallment);
    expect(withCreditLoss.effectiveAnnualDiscountPercent).toBeCloseTo(
      ((1.8 * 1.06) - 1) * 100,
      4
    );
  });
});
