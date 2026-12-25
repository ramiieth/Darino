import { describe, expect, it } from 'vitest';
import {
  calcInventoryReplacementItem,
  calcInventoryReplacementSummary
} from './businessEconomics';
import {
  calcProductPricing,
  calcSalesProfitSummary,
  type SalesProfitInput
} from './salesProfit';

describe('Replacement Cost & Repeatable Profit (بهای جایگزینی کالا و سود قابل تکرار)', () => {
  it('computes the exact shoe scenario: 1000 units, 3M buy, 6M sell, 7M replacement', () => {
    const res = calcInventoryReplacementItem({
      id: 'shoe-1',
      name: 'کفش ورزشی',
      quantityTotal: 1_000,
      quantitySold: 1_000,
      historicalUnitCost: 3_000_000,
      currentSellingPrice: 6_000_000,
      manualReplacementUnitCost: 7_000_000
    });

    expect(res.replacementBasis).toBe('manual_supplier');
    expect(res.soldHistoricalCogs).toBe(3_000_000_000);
    expect(res.soldRevenue).toBe(6_000_000_000);
    expect(res.historicalGrossProfit).toBe(3_000_000_000);
    expect(res.soldReplacementGoodsCost).toBe(7_000_000_000);
    expect(res.soldTotalRestockNeeded).toBe(7_000_000_000);
    expect(res.replacementGrossProfit).toBe(-1_000_000_000);
    expect(res.soldAvailableForRestock).toBe(6_000_000_000);
    expect(res.restockCapitalGap).toBe(-1_000_000_000);
    expect(res.inventoryPreservationUnitPrice).toBe(7_000_000);
    expect(res.hasPaperProfitButShortfall).toBe(true);
    expect(res.quantityRemaining).toBe(0);
  });

  it('gives priority to manual supplier price over FX/inflation estimate', () => {
    const res = calcInventoryReplacementItem({
      id: 'p-priority',
      name: 'گوشی',
      quantityTotal: 10,
      quantitySold: 10,
      historicalUnitCost: 20_000_000,
      currentSellingPrice: 28_000_000,
      manualReplacementUnitCost: 25_000_000,
      estimateIncreasePercent: 100
    });

    expect(res.replacementBasis).toBe('manual_supplier');
    expect(res.replacementUnitCostUsed).toBe(25_000_000);
    expect(res.replacementGrossProfit).toBe(30_000_000);
    expect(res.restockCapitalGap).toBe(30_000_000);
    expect(res.hasPaperProfitButShortfall).toBe(false);
  });

  it('falls back to optional item-level FX/inflation estimate when manual price is missing', () => {
    const res = calcInventoryReplacementItem({
      id: 'p-est',
      name: 'کابل',
      quantityTotal: 100,
      quantitySold: 60,
      historicalUnitCost: 100_000,
      currentSellingPrice: 150_000,
      estimateIncreasePercent: 40
    });

    expect(res.replacementBasis).toBe('fx_or_inflation_estimate');
    expect(res.replacementUnitCostUsed).toBe(140_000);
    expect(res.quantityRemaining).toBe(40);
    expect(res.remainingHistoricalValue).toBe(4_000_000);
    expect(res.remainingReplacementValue).toBe(5_600_000);
    expect(res.soldHistoricalCogs).toBe(6_000_000);
    expect(res.soldReplacementGoodsCost).toBe(8_400_000);
  });

  it('includes restock freight/misc and variable selling costs in restock capital gap', () => {
    const summary = calcInventoryReplacementSummary([
      {
        id: 'shoe-extra',
        name: 'کفش چرم',
        quantityTotal: 50,
        quantitySold: 40,
        historicalUnitCost: 2_000_000,
        currentSellingPrice: 4_000_000,
        manualReplacementUnitCost: 3_500_000,
        restockFreightPerUnit: 100_000,
        restockMiscPerUnit: 50_000,
        variableCostPerSoldUnit: 200_000
      },
      {
        id: 'belt',
        name: 'کمربند',
        quantityTotal: 100,
        quantitySold: 100,
        historicalUnitCost: 300_000,
        currentSellingPrice: 600_000,
        manualReplacementUnitCost: 400_000,
        restockFreightPerUnit: 20_000,
        variableCostPerSoldUnit: 30_000
      }
    ]);

    expect(summary.totalUnitsSold).toBe(140);
    expect(summary.totalUnitsRemaining).toBe(10);
    // shoe: avail=(4M-200k)*40=152M, need=(3.5M+150k)*40=146M -> +6M
    // belt: avail=(600k-30k)*100=57M, need=(400k+20k)*100=42M -> +15M
    expect(summary.totalAvailableForRestock).toBe(209_000_000);
    expect(summary.totalRestockNeeded).toBe(188_000_000);
    expect(summary.totalRestockCapitalGap).toBe(21_000_000);
    expect(summary.totalRestockExtraCosts).toBe(8_000_000);
  });

  it('separates inventory preservation price from cash/accounting/economic break-even floors in Tab 2', () => {
    const input: SalesProfitInput = {
      monthlyFixedCosts: 200_000_000,
      monthlyRevenue: 6_000_000_000,
      monthlyCogs: 3_000_000_000,
      monthlyOrders: 1_000,
      perOrderVariableCost: 50_000,
      variableSalesPercent: 2,
      taxEnabled: false,
      taxRatePercent: 0,
      targetProfitPercent: 10,
      targetProfitBasis: 'after_tax',
      targetProfitOn: 'cost',
      priceRoundingStep: 10_000,
      allocationMode: 'per_order',
      monthlyDepreciation: 30_000_000,
      ownerLaborOpportunityMonthly: 50_000_000,
      depositOpportunityMonthly: 20_000_000
    };

    const summary = calcSalesProfitSummary(input);
    expect(summary).not.toBeNull();

    const shoeAtPreservation = calcProductPricing(
      {
        id: 'shoe-pres',
        name: 'کفش',
        purchasePrice: 3_000_000,
        replacementPrice: 7_000_000,
        pricingBasis: 'replacement',
        sellingPrice: 7_000_000,
        quantityTotal: 1_000,
        expectedMonthlyUnits: 1_000
      },
      input,
      summary!
    );

    expect(shoeAtPreservation).not.toBeNull();
    // قیمت حفظ موجودی دقیقاً ۷ میلیون است
    expect(shoeAtPreservation!.inventoryPreservationPrice).toBe(7_000_000);
    // فروش به قیمت ۷ میلیون فقط حفظ موجودی است و نباید سربه‌سر نقدی/اقتصادی محسوب شود
    expect(shoeAtPreservation!.priceLadderStatus).toBe('at_preservation');
    expect(shoeAtPreservation!.cashFloorPrice!).toBeGreaterThan(7_000_000);
    expect(shoeAtPreservation!.accountingFloorPrice!).toBeGreaterThan(shoeAtPreservation!.cashFloorPrice!);
    expect(shoeAtPreservation!.economicFloorPrice!).toBeGreaterThan(shoeAtPreservation!.accountingFloorPrice!);
    expect(shoeAtPreservation!.suggestedPriceRounded!).toBeGreaterThan(shoeAtPreservation!.economicFloorPrice!);
    expect(shoeAtPreservation!.historicalUnitGrossProfit).toBe(4_000_000);
    expect(shoeAtPreservation!.replacementUnitGrossProfit).toBe(0);
  });
});
