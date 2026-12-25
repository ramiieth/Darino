import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CURRENT_USD_RATE,
  DEFAULT_LAST_YEAR_USD_RATE,
  DEFAULT_OWNER_LABOR_MONTHLY,
  calcCapitalAlternativeBenchmark,
  calcSalesProfitSummary,
  calcThreeTierBreakEven,
  estimateReplacementCost,
  evaluateCreditLedger,
  evaluateSellerCostingProducts,
  marginToMarkupPercent,
  markupToMarginPercent
} from './index';

describe('businessEconomics domain (Stages 2 & 3)', () => {
  it('تبدیل دقیق و دوطرفه مارکاپ و حاشیه سود', () => {
    // 25% markup -> 20% margin
    expect(markupToMarginPercent(25)).toBeCloseTo(20, 6);
    expect(marginToMarkupPercent(20)).toBeCloseTo(25, 6);
    // 30% markup -> 23.076923% margin
    expect(markupToMarginPercent(30)).toBeCloseTo(23.076923, 5);
    expect(marginToMarkupPercent(100)).toBeNull();
  });

  it('برآورد بهای جایگزینی بر اساس سناریوی دلار با اولویت عدد دستی کاربر', () => {
    const fxEst = estimateReplacementCost({
      historicalUnitCost: 1_000_000,
      fxSensitivityRatio: 0.8,
      lastYearUsdRate: DEFAULT_LAST_YEAR_USD_RATE,
      currentUsdRate: DEFAULT_CURRENT_USD_RATE
    });
    expect(fxEst.basis).toBe('fx_estimated');
    expect(fxEst.fxChangeRatio).toBeCloseTo(291_000 / 133_500, 4);
    expect(fxEst.unitCostUsed).toBeGreaterThan(1_900_000);

    const manual = estimateReplacementCost({
      historicalUnitCost: 1_000_000,
      fxSensitivityRatio: 1,
      manualReplacementUnitCost: 1_750_000
    });
    expect(manual.basis).toBe('manual');
    expect(manual.unitCostUsed).toBe(1_750_000);
    expect(manual.extraPerUnit).toBe(750_000);
  });

  it('نقطه سربه‌سر ۳ سطحی (نقدی، حسابداری، اقتصادی) و جلوگیری از دوباره‌شماری حقوق مالک', () => {
    // مثال اجاره ۱۰۰ میلیون در ماه، حاشیه سود ۳۰٪، ۳۰ روز کاری
    const be = calcThreeTierBreakEven({
      monthlyCashFixedCosts: 100_000_000,
      monthlyDepreciation: 10_000_000,
      ownerLaborOpportunityMonthly: DEFAULT_OWNER_LABOR_MONTHLY,
      grossMarginPercent: 30,
      variableSalesPercent: 0,
      operatingDaysPerMonth: 30,
      averageOrderValue: 2_000_000
    });

    expect(be.cash.monthlyRequiredSales).toBeCloseTo(333_333_333.33, 1);
    expect(be.cash.dailyRequiredSales).toBeCloseTo(11_111_111.11, 1);
    expect(be.accounting.monthlyRequiredSales).toBeCloseTo(366_666_666.67, 1);
    expect(be.economic.monthlyRequiredSales).toBeCloseTo(483_333_333.33, 1);
    expect(be.economic.monthlyRequiredOrders).toBeCloseTo(241.67, 1);
    expect(be.ownerLaborDoubleCountPrevented).toBe(false);

    const noDouble = calcThreeTierBreakEven({
      monthlyCashFixedCosts: 100_000_000,
      monthlyDepreciation: 10_000_000,
      ownerLaborOpportunityMonthly: DEFAULT_OWNER_LABOR_MONTHLY,
      ownerSalaryAlreadyIncludedInFixed: true,
      grossMarginPercent: 30
    });
    expect(noDouble.ownerLaborDoubleCountPrevented).toBe(true);
    expect(noDouble.effectiveOwnerLaborMonthly).toBe(0);
    expect(noDouble.economic.monthlyRequiredSales).toBeCloseTo(
      noDouble.accounting.monthlyRequiredSales!,
      2
    );
  });

  it('بنچمارک تجمعی سرمایه اولیه در برابر دلار و طلای ۱۸ عیار', () => {
    const res = calcCapitalAlternativeBenchmark({
      currentUsdRate: DEFAULT_CURRENT_USD_RATE,
      currentGold18kPricePerGram: 12_000_000,
      items: [
        {
          id: 'dep',
          name: 'ودیعه مغازه',
          category: 'deposit',
          paidAmount: 500_000_000,
          currentValue: 500_000_000,
          recoverableValue: 500_000_000,
          paymentDate: '1404/07/01',
          usdRateAtPayment: 133_500,
          gold18kPricePerGramAtPayment: 6_000_000
        },
        {
          id: 'dec',
          name: 'دکور و قفسه‌بندی',
          category: 'decor',
          paidAmount: 200_000_000,
          currentValue: 120_000_000,
          recoverableValue: 60_000_000,
          paymentDate: '1404/07/10',
          usdRateAtPayment: 134_000,
          gold18kPricePerGramAtPayment: 6_200_000
        }
      ]
    });

    expect(res.totalPaidCapital).toBe(700_000_000);
    expect(res.totalRecoverablePrincipal).toBe(560_000_000);
    expect(res.unrecoverableSunkCost).toBe(140_000_000);
    expect(res.totalUsdValueTodayToman).toBeGreaterThan(1_500_000_000);
    expect(res.totalGoldValueTodayToman).toBeGreaterThan(1_300_000_000);
    expect(res.usdNetGapToman).toBeLessThan(0);
  });

  it('مدیریت پایدار ورودی‌های صفر و ناقص بدون خطای NaN', () => {
    const be = calcThreeTierBreakEven({
      monthlyCashFixedCosts: 0,
      monthlyDepreciation: 0,
      grossMarginPercent: 0,
      variableSalesPercent: 5
    });
    expect(be.warning).not.toBeNull();
    expect(be.cash.monthlyRequiredSales).toBeNull();
    expect(be.economic.monthlyRequiredSales).toBeNull();
  });
});

describe('سه سناریوی واقعی بین‌صنفی (Stage 4 Integration Checks)', () => {
  it('سناریو الف: پوشاک و کفش', () => {
    const cost = evaluateSellerCostingProducts([
      {
        id: 'shoe',
        name: 'کفش ورزشی',
        unitBuyPrice: 1_850_000,
        purchasedQty: 40,
        returnedQty: 0,
        shippingCost: 2_400_000,
        otherCosts: 1_000_000,
        purchaseDiscount: 0,
        desiredProfitPercent: 30
      }
    ]);
    expect(cost.rows[0].roundedUnitCost).toBe(1_935_000);

    const sales = calcSalesProfitSummary({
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
    })!;
    expect(sales.monthlyBreakEvenSales).toBeCloseTo(677_710_843.37, 1);

    const ledger = evaluateCreditLedger({
      annualInflationPercent: 80,
      referenceDate: '1405/08/19',
      items: [
        {
          id: 'l-a',
          customerName: 'مشتری پوشاک',
          phone: '',
          description: 'فروش نسیه',
          paymentMethod: 'credit',
          invoiceAmount: 2_516_000,
          paidAmount: 0,
          saleDate: '1405/06/20',
          followUpDate: '1405/08/10'
        }
      ]
    });
    expect(ledger.totalReplacementCostExtraSoFar).toBeGreaterThan(
      ledger.totalPurchasingPowerLossSoFar
    );
  });

  it('سناریو ب: موبایل و دیجیتال', () => {
    const cost = evaluateSellerCostingProducts([
      {
        id: 'mob',
        name: 'گوشی هوشمند',
        unitBuyPrice: 24_000_000,
        purchasedQty: 10,
        returnedQty: 0,
        shippingCost: 500_000,
        otherCosts: 200_000,
        purchaseDiscount: 1_000_000,
        desiredProfitPercent: 12
      }
    ]);
    expect(cost.rows[0].roundedUnitCost).toBe(23_970_000);

    const sales = calcSalesProfitSummary({
      monthlyFixedCosts: 60_000_000,
      monthlyRevenue: 1_500_000_000,
      monthlyCogs: 1_320_000_000,
      monthlyOrders: 55,
      perOrderVariableCost: 120_000,
      variableSalesPercent: 1,
      taxEnabled: true,
      taxRatePercent: 10,
      targetProfitPercent: 5,
      targetProfitBasis: 'after_tax',
      priceRoundingStep: 10_000,
      allocationMode: 'percent_of_sale',
      replacementInflationPercent: 0
    })!;
    expect(sales.monthlyBreakEvenSales).toBeCloseTo(568_181_818.18, 1);
  });

  it('سناریو ج: عمده‌فروشی مواد غذایی', () => {
    const cost = evaluateSellerCostingProducts([
      {
        id: 'food',
        name: 'کارتن مواد غذایی',
        unitBuyPrice: 2_000_000,
        purchasedQty: 50,
        returnedQty: 5,
        shippingCost: 4_500_000,
        otherCosts: 0,
        purchaseDiscount: 2_000_000,
        desiredProfitPercent: 18
      }
    ]);
    expect(cost.rows[0].roundedUnitCost).toBe(2_055_556);

    const sales = calcSalesProfitSummary({
      monthlyFixedCosts: 80_000_000,
      monthlyRevenue: 1_200_000_000,
      monthlyCogs: 1_000_000_000,
      monthlyOrders: 240,
      perOrderVariableCost: 25_000,
      variableSalesPercent: 0.5,
      taxEnabled: false,
      taxRatePercent: 0,
      targetProfitPercent: 8,
      targetProfitBasis: 'before_tax',
      priceRoundingStep: 1_000,
      allocationMode: 'percent_of_sale',
      replacementInflationPercent: 0
    })!;
    expect(sales.monthlyBreakEvenSales).toBeCloseTo(510_638_297.87, 1);
  });
});
