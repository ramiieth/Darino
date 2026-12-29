import { describe, expect, it } from 'vitest';
import {
  buildExecutiveEconomicSummary,
  calcCapitalAlternativeBenchmark,
  calcCapitalCatchUpSales,
  calcInventoryReplacementSummary,
  calcThreeTierBreakEven,
  evaluateBreakEvenStatus
} from './businessEconomics';

describe('Executive Economic Summary & Double-Count Audit (دورهای ۱ تا ۵)', () => {
  it('سناریوی ۱ (کفش ۱۰۰۰ عدد): سود تاریخی ۳ میلیارد ≠ سود جایگزینی (-۱ میلیارد) و هشدار در خلاصه نهایی', () => {
    const replacement = calcInventoryReplacementSummary([
      {
        id: 'shoe',
        name: 'کفش',
        quantityTotal: 1_000,
        quantitySold: 1_000,
        historicalUnitCost: 3_000_000,
        currentSellingPrice: 6_000_000,
        manualReplacementUnitCost: 7_000_000
      }
    ]);

    const threeTier = calcThreeTierBreakEven({
      monthlyCashFixedCosts: 200_000_000,
      monthlyDepreciation: 30_000_000,
      ownerLaborOpportunityMonthly: 50_000_000,
      monthlyCapitalOpportunityCost: 20_000_000,
      grossMarginPercent: 30,
      variableSalesPercent: 2
    });
    const status = evaluateBreakEvenStatus(
      800_000_000,
      threeTier.cash.monthlyRequiredSales,
      threeTier.accounting.monthlyRequiredSales,
      threeTier.economic.monthlyRequiredSales
    );

    const exec = buildExecutiveEconomicSummary({
      actualMonthlySales: 800_000_000,
      threeTier,
      status,
      replacement
    });

    expect(replacement.totalHistoricalGrossProfit).toBe(3_000_000_000);
    expect(replacement.totalReplacementGrossProfit).toBe(-1_000_000_000);
    expect(replacement.totalRestockCapitalGap).toBe(-1_000_000_000);
    expect(exec.auditItems.some((a) => a.code === 'paper_profit_restock_shortfall')).toBe(true);
    expect(exec.narrativeLines.some((l) => l.includes('کسری سرمایه'))).toBe(true);
  });

  it('سناریوی ۲ (پول پیش + تجهیزات + بدهی چکی + دستمزد واقعی مالک): بدون دوباره‌شماری و ترتیب صحیح سربه‌سر', () => {
    const benchmark = calcCapitalAlternativeBenchmark({
      items: [
        {
          id: 'dep',
          name: 'پول پیش',
          category: 'deposit',
          paidAmount: 500_000_000,
          currentValue: 500_000_000,
          recoverableValue: 500_000_000,
          usdRateAtPayment: 100_000,
          gold18kPricePerGramAtPayment: 5_000_000
        },
        {
          id: 'inv',
          name: 'خرید اولیه کالا',
          category: 'inventory_initial',
          paidAmount: 800_000_000,
          currentValue: 900_000_000,
          recoverableValue: 800_000_000,
          usdRateAtPayment: 100_000,
          gold18kPricePerGramAtPayment: 5_000_000
        },
        {
          id: 'permits',
          name: 'مجوز و راه‌اندازی',
          category: 'permits_launch',
          paidAmount: 100_000_000,
          currentValue: 0,
          recoverableValue: 0,
          usdRateAtPayment: 100_000,
          gold18kPricePerGramAtPayment: 5_000_000
        }
      ],
      currentUsdRate: 150_000,
      currentGold18kPricePerGram: 8_000_000,
      totalRemainingLiabilities: 200_000_000
    });

    // کل سرمایه اولیه = 1.4B، قابل بازیابی = 1.3B، غیرقابل‌بازیابی = 100M، بدهی = 200M، خالص = 1.1B
    expect(benchmark.totalPaidCapital).toBe(1_400_000_000);
    expect(benchmark.totalRecoverablePrincipal).toBe(1_300_000_000);
    expect(benchmark.sunkCostsTotal).toBe(100_000_000);
    expect(benchmark.financialLiabilitiesTotal).toBe(200_000_000);
    expect(benchmark.netRecoverableValue).toBe(1_100_000_000);

    // ارزش دلاری امروز = 14,000 * 150,000 = 2.1B -> عقب‌ماندگی = -1.0B
    expect(benchmark.totalUsdValueTodayToman).toBe(2_100_000_000);
    expect(benchmark.usdNetGapToman).toBe(-1_000_000_000);

    const threeTier = calcThreeTierBreakEven({
      monthlyCashFixedCosts: 150_000_000,
      monthlyDepreciation: 25_000_000,
      ownerLaborOpportunityMonthly: 50_000_000,
      ownerSalaryPaidInFixed: 20_000_000, // فقط ۳۰ میلیون مابه‌التفاوت باید اضافه شود
      monthlyCapitalOpportunityCost: 30_000_000,
      grossMarginPercent: 32,
      variableSalesPercent: 2
    });
    expect(threeTier.effectiveOwnerLaborMonthly).toBe(30_000_000);
    expect(threeTier.ownerLaborDoubleCountPrevented).toBe(true);
    expect(threeTier.tierOrderValid).toBe(true);
    expect(threeTier.cash.monthlyRequiredSales!).toBeLessThan(threeTier.accounting.monthlyRequiredSales!);
    expect(threeTier.accounting.monthlyRequiredSales!).toBeLessThan(threeTier.economic.monthlyRequiredSales!);

    const catchUp = calcCapitalCatchUpSales({
      shortfallToman: 1_000_000_000,
      recoveryMonths: 12,
      contributionMarginRatioPercent: threeTier.contributionMarginRatioPercent,
      economicBreakEvenMonthlySales: threeTier.economic.monthlyRequiredSales
    });

    const status = evaluateBreakEvenStatus(
      600_000_000,
      threeTier.cash.monthlyRequiredSales,
      threeTier.accounting.monthlyRequiredSales,
      threeTier.economic.monthlyRequiredSales
    );

    const exec = buildExecutiveEconomicSummary({
      actualMonthlySales: 600_000_000,
      threeTier,
      status,
      benchmark,
      catchUp
    });

    expect(exec.auditItems.some((a) => a.code === 'owner_labor_overlap')).toBe(true);
    expect(exec.capitalStatusLabel).toBe('عقب‌تر از دلار و طلا');
    expect(exec.catchUpTotalMonthlySales).toBeGreaterThan(threeTier.economic.monthlyRequiredSales!);
    expect(exec.capitalComparisonTitle).toBe('مقایسه ارزش سرمایه‌گذاری اولیه با دلار و طلا');
  });

  it('سناریوی ۳ (نرخ تاریخی دلار/طلا ناموجود): عدد فرضی نمی‌سازد و کمبود داده را گزارش می‌دهد', () => {
    const benchmark = calcCapitalAlternativeBenchmark({
      items: [
        {
          id: 'dep-only',
          name: 'پول پیش',
          category: 'deposit',
          paidAmount: 300_000_000,
          currentValue: 300_000_000,
          recoverableValue: 300_000_000
        }
      ],
      currentUsdRate: 150_000
    });

    const threeTier = calcThreeTierBreakEven({
      monthlyCashFixedCosts: 50_000_000,
      monthlyDepreciation: 0,
      ownerLaborOpportunityMonthly: 0,
      monthlyCapitalOpportunityCost: 0,
      grossMarginPercent: 25
    });
    const status = evaluateBreakEvenStatus(
      100_000_000,
      threeTier.cash.monthlyRequiredSales,
      threeTier.accounting.monthlyRequiredSales,
      threeTier.economic.monthlyRequiredSales
    );

    const exec = buildExecutiveEconomicSummary({
      actualMonthlySales: 100_000_000,
      threeTier,
      status,
      benchmark
    });

    expect(exec.usdGapTomans).toBeNull();
    expect(exec.goldGapTomans).toBeNull();
    expect(exec.auditItems.some((a) => a.code === 'missing_historical_usd')).toBe(true);
    expect(exec.auditItems.some((a) => a.code === 'missing_historical_gold')).toBe(true);
  });
});
