import { describe, expect, it } from 'vitest';
import {
  calcActualBusinessPerformance,
  calcCapitalAlternativeBenchmark,
  calcCapitalCatchUpSales,
  calcInventoryPreservation,
  calcProductPricing,
  calcSalesProfitSummary,
  calcThreeTierBreakEven,
  evaluateBreakEvenStatus
} from './index';

describe('یکپارچگی اقتصادی تب اول و دوم (Startup Capital, 3-Tier BE, 4-Tier Pricing)', () => {
  it('تفکیک ماهیت سرمایه، پرچم‌گذاری نرخ تاریخی نامشخص و نبود دوباره‌شماری بدهی', () => {
    const res = calcCapitalAlternativeBenchmark({
      currentUsdRate: 290_000,
      currentGold18kPricePerGram: 12_000_000,
      totalRemainingLiabilities: 300_000_000, // چک خرید کالا
      items: [
        {
          id: 'dep',
          name: 'ودیعه مغازه',
          category: 'deposit',
          paidAmount: 1_000_000_000,
          currentValue: 1_000_000_000,
          recoverableValue: 1_000_000_000,
          usdRateAtPayment: 100_000,
          gold18kPricePerGramAtPayment: 6_000_000
        },
        {
          id: 'inv',
          name: 'موجودی نقدی اولیه',
          category: 'inventory_initial',
          paidAmount: 700_000_000,
          currentValue: 700_000_000,
          recoverableValue: 700_000_000,
          usdRateAtPayment: 100_000,
          gold18kPricePerGramAtPayment: 6_000_000
        },
        {
          id: 'decor',
          name: 'دکور',
          category: 'decor',
          paidAmount: 200_000_000,
          currentValue: 80_000_000,
          recoverableValue: 80_000_000,
          usdRateAtPayment: 100_000
          // بدون نرخ طلا -> نباید نرخ فرضی بسازد
        },
        {
          id: 'hidden',
          name: 'هزینه‌های پنهان',
          category: 'hidden_costs',
          paidAmount: 50_000_000,
          currentValue: 0,
          recoverableValue: 0
          // بدون نرخ دلار و طلا -> باید ناقص اعلام شود
        }
      ]
    });

    expect(res.totalPaidCapital).toBe(1_950_000_000);
    expect(res.totalRecoverablePrincipal).toBe(1_780_000_000);
    expect(res.financialLiabilitiesTotal).toBe(300_000_000);
    expect(res.netRecoverableValue).toBe(1_480_000_000);
    expect(res.hasMissingUsdRates).toBe(true);
    expect(res.hasMissingGoldRates).toBe(true);
    expect(res.rows.find((r) => r.id === 'hidden')?.missingUsdRate).toBe(true);
    expect(res.rows.find((r) => r.id === 'decor')?.missingGoldRate).toBe(true);
    // بنچمارک دلار و طلا مستقل هستند
    expect(res.usdNetGapInDollars).toBeCloseTo(res.usdNetGapToman / 290_000, 4);
    expect(res.goldNetGapInGrams).toBeCloseTo(res.goldNetGapToman / 12_000_000, 4);
  });

  it('محاسبه عملکرد واقعی سرمایه‌گذاری با احتساب برداشت مالک و بدهی‌ها', () => {
    const perf = calcActualBusinessPerformance({
      initialCapitalPaid: 2_000_000_000,
      subsequentInvestments: 200_000_000,
      currentRecoverableAssets: 1_800_000_000,
      cashAndBankBalance: 300_000_000,
      receivablesRecoverable: 150_000_000,
      ownerWithdrawals: 400_000_000,
      remainingLiabilities: 250_000_000
    });
    expect(perf.totalCapitalPutIn).toBe(2_200_000_000);
    expect(perf.netCurrentEquity).toBe(2_000_000_000);
    expect(perf.totalValueIncludingWithdrawals).toBe(2_400_000_000);
    expect(perf.netEconomicGainLoss).toBe(200_000_000);
    expect(perf.isGain).toBe(true);
  });

  it('محاسبه فروش جبرانی سرمایه با حاشیه مشارکت واقعی و مالیات (بدون فرض رشد آینده)', () => {
    const catchUp = calcCapitalCatchUpSales({
      shortfallToman: 240_000_000,
      recoveryMonths: 12,
      contributionMarginRatioPercent: 25,
      taxEnabled: true,
      taxRatePercent: 20,
      operatingDaysPerMonth: 30,
      economicBreakEvenMonthlySales: 600_000_000,
      futureAnnualAssetGrowthPercent: 0
    });

    expect(catchUp.assumesFutureGrowth).toBe(false);
    expect(catchUp.label).toContain('بدون فرض افزایش آینده');
    expect(catchUp.requiredMonthlyNetProfit).toBe(20_000_000);
    expect(catchUp.requiredMonthlyPreTaxProfit).toBe(25_000_000);
    expect(catchUp.extraMonthlySales).toBe(100_000_000);
    expect(catchUp.extraDailySales).toBeCloseTo(3_333_333.33, 1);
    expect(catchUp.totalMonthlySalesWithEconomicBE).toBe(700_000_000);
  });

  it('قانون تفاضل حقوق مالک بدون دوباره‌شماری و وضعیت ۷ حالته سربه‌سر', () => {
    const be = calcThreeTierBreakEven({
      monthlyCashFixedCosts: 120_000_000, // شامل ۳۰ میلیون حقوق واقعی مالک
      monthlyDepreciation: 10_000_000,
      ownerLaborOpportunityMonthly: 50_000_000,
      ownerSalaryPaidInFixed: 30_000_000, // فقط ۲۰ میلیون مابه‌التفاوت باید اضافه شود
      depositOpportunityMonthly: 5_000_000,
      equipmentOpportunityMonthly: 3_000_000,
      inventoryOpportunityMonthly: 2_000_000,
      grossMarginPercent: 30,
      variableSalesPercent: 0,
      operatingDaysPerMonth: 30
    });

    expect(be.effectiveOwnerLaborMonthly).toBe(20_000_000);
    expect(be.effectiveCapitalOpportunityMonthly).toBe(10_000_000);
    expect(be.ownerLaborDoubleCountPrevented).toBe(true);
    expect(be.tierOrderValid).toBe(true);

    expect(
      evaluateBreakEvenStatus(
        350_000_000,
        be.cash.monthlyRequiredSales,
        be.accounting.monthlyRequiredSales,
        be.economic.monthlyRequiredSales
      ).kind
    ).toBe('cash_loss');

    expect(
      evaluateBreakEvenStatus(
        420_000_000,
        be.cash.monthlyRequiredSales,
        be.accounting.monthlyRequiredSales,
        be.economic.monthlyRequiredSales
      ).kind
    ).toBe('cash_surplus_accounting_loss');

    expect(
      evaluateBreakEvenStatus(
        450_000_000,
        be.cash.monthlyRequiredSales,
        be.accounting.monthlyRequiredSales,
        be.economic.monthlyRequiredSales
      ).kind
    ).toBe('accounting_profit_economic_loss');

    expect(
      evaluateBreakEvenStatus(
        600_000_000,
        be.cash.monthlyRequiredSales,
        be.accounting.monthlyRequiredSales,
        be.economic.monthlyRequiredSales
      ).kind
    ).toBe('economic_profit');
  });

  it('حفظ موجودی کالا در برابر دلار و طلای ۱۸ عیار', () => {
    const pres = calcInventoryPreservation({
      initialInventoryTomans: 1_000_000_000,
      usdRateAtBuy: 100_000,
      currentUsdRate: 250_000,
      gold18kPriceAtBuy: 5_000_000,
      currentGold18kPrice: 11_000_000
    });
    expect(pres.usdAtBuy).toBe(10_000);
    expect(pres.usdReplacementTodayTomans).toBe(2_500_000_000);
    expect(pres.usdReplacementGapTomans).toBe(1_500_000_000);
    expect(pres.goldGramsAtBuy).toBe(200);
    expect(pres.goldReplacementTodayTomans).toBe(2_200_000_000);
    expect(pres.goldReplacementGapTomans).toBe(1_200_000_000);
  });

  it('سناریوی ۱ (پوشاک و کفش): انطباق کامل سربه‌سر ۳ سطحی بین تب اول و تب دوم + ۴ سطح قیمت کالا', () => {
    const shared = {
      monthlyFixedCosts: 125_000_000,
      monthlyDepreciation: 15_000_000,
      ownerLaborOpportunityMonthly: 50_000_000,
      ownerSalaryPaidInFixed: 30_000_000, // diff = 20m
      depositOpportunityMonthly: 10_000_000,
      monthlyRevenue: 1_000_000_000,
      monthlyCogs: 650_000_000, // gross margin = 35%
      monthlyOrders: 500,
      perOrderVariableCost: 40_000, // total = 20m = 2% of revenue
      variableSalesPercent: 3
    };

    const tab1 = calcThreeTierBreakEven({
      monthlyCashFixedCosts: shared.monthlyFixedCosts,
      monthlyDepreciation: shared.monthlyDepreciation,
      ownerLaborOpportunityMonthly: shared.ownerLaborOpportunityMonthly,
      ownerSalaryPaidInFixed: shared.ownerSalaryPaidInFixed,
      depositOpportunityMonthly: shared.depositOpportunityMonthly,
      grossMarginPercent: 35,
      variableSalesPercent: shared.variableSalesPercent,
      perOrderVariableSharePercent: 2,
      operatingDaysPerMonth: 30
    });

    const input2 = {
      monthlyFixedCosts: shared.monthlyFixedCosts,
      monthlyRevenue: shared.monthlyRevenue,
      monthlyCogs: shared.monthlyCogs,
      monthlyOrders: shared.monthlyOrders,
      perOrderVariableCost: shared.perOrderVariableCost,
      variableSalesPercent: shared.variableSalesPercent,
      taxEnabled: true,
      taxRatePercent: 15,
      targetProfitPercent: 10,
      targetProfitBasis: 'after_tax' as const,
      targetProfitOn: 'cost' as const,
      priceRoundingStep: 10_000,
      allocationMode: 'percent_of_sale' as const,
      monthlyDepreciation: shared.monthlyDepreciation,
      ownerLaborOpportunityMonthly: shared.ownerLaborOpportunityMonthly,
      ownerSalaryPaidInFixed: shared.ownerSalaryPaidInFixed,
      depositOpportunityMonthly: shared.depositOpportunityMonthly
    };

    const tab2 = calcSalesProfitSummary(input2)!;

    // انطباق دقیق سه نقطه سربه‌سر بین تب اول و تب دوم
    expect(tab2.cashBreakEvenSales).toBeCloseTo(tab1.cash.monthlyRequiredSales!, 1);
    expect(tab2.accountingBreakEvenSales).toBeCloseTo(tab1.accounting.monthlyRequiredSales!, 1);
    expect(tab2.economicBreakEvenSales).toBeCloseTo(tab1.economic.monthlyRequiredSales!, 1);

    const p = calcProductPricing(
      { id: 'shoe1', name: 'کفش چرم', purchasePrice: 1_500_000, sellingPrice: 2_300_000 },
      input2,
      tab2
    )!;

    expect(p.cashFloorPrice!).toBeLessThanOrEqual(p.accountingFloorPrice!);
    expect(p.accountingFloorPrice!).toBeLessThanOrEqual(p.economicFloorPrice!);
    expect(p.economicFloorPrice!).toBeLessThanOrEqual(p.suggestedPriceRounded!);
    expect(p.cashUnitProfit).toBeGreaterThan(p.accountingUnitProfit!);
    expect(p.accountingUnitProfit).toBeGreaterThan(p.economicUnitProfit!);
  });

  it('سناریوی ۲ (موبایل و دیجیتال) و ۳ (عمده‌فروشی مواد غذایی): بررسی نظم سطوح و سود اقتصادی', () => {
    const mobileInput = {
      monthlyFixedCosts: 80_000_000,
      monthlyRevenue: 2_000_000_000,
      monthlyCogs: 1_760_000_000, // gross margin = 12%
      monthlyOrders: 80,
      perOrderVariableCost: 150_000,
      variableSalesPercent: 1,
      taxEnabled: false,
      taxRatePercent: 0,
      targetProfitPercent: 5,
      targetProfitBasis: 'before_tax' as const,
      targetProfitOn: 'sales' as const,
      priceRoundingStep: 50_000,
      allocationMode: 'percent_of_sale' as const,
      monthlyDepreciation: 12_000_000,
      ownerLaborOpportunityMonthly: 40_000_000,
      ownerSalaryPaidInFixed: 25_000_000,
      inventoryOpportunityMonthly: 18_000_000
    };
    const mobileSummary = calcSalesProfitSummary(mobileInput)!;
    expect(mobileSummary.monthlyTierOrderValid).toBe(true);
    expect(mobileSummary.cashBreakEvenSales!).toBeLessThan(mobileSummary.accountingBreakEvenSales!);
    expect(mobileSummary.accountingBreakEvenSales!).toBeLessThan(mobileSummary.economicBreakEvenSales!);

    const groceryInput = {
      monthlyFixedCosts: 60_000_000,
      monthlyRevenue: 1_500_000_000,
      monthlyCogs: 1_275_000_000, // gross margin = 15%
      monthlyOrders: 300,
      perOrderVariableCost: 20_000,
      variableSalesPercent: 0.5,
      taxEnabled: true,
      taxRatePercent: 10,
      targetProfitPercent: 6,
      targetProfitBasis: 'after_tax' as const,
      targetProfitOn: 'cost' as const,
      priceRoundingStep: 5_000,
      allocationMode: 'per_order' as const,
      monthlyDepreciation: 8_000_000,
      ownerLaborOpportunityMonthly: 35_000_000,
      ownerSalaryPaidInFixed: 35_000_000, // کاملاً پرداخت شده -> ۰ افزوده
      depositOpportunityMonthly: 5_000_000
    };
    const grocerySummary = calcSalesProfitSummary(groceryInput)!;
    expect(grocerySummary.effectiveOwnerLaborAddOn).toBe(0);
    expect(grocerySummary.monthlyTierOrderValid).toBe(true);

    const oil = calcProductPricing(
      { id: 'oil', name: 'کارتن روغن', purchasePrice: 900_000, sellingPrice: 1_250_000 },
      groceryInput,
      grocerySummary
    )!;
    expect(oil.tierStatus).toBe('economic_profit');
    expect(oil.economicUnitProfit).toBeGreaterThan(0);
  });
});
