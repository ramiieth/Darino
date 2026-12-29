import { describe, expect, it } from 'vitest';
import { computeFundAnalytics } from './analytics';
import { computeFundSummary } from './ledger';
import type { FamilyFundData } from './types';

function makeSampleFund(): FamilyFundData {
  return {
    version: 1,
    config: {
      setupMode: 'from_scratch',
      setupCompleted: true,
      setupDate: '2026-03-01',
      initialExchangeToman: 0,
      historicalBankTotalToman: 0
    },
    lots: [
      {
        id: 'lot_1',
        kind: 'initial',
        date: '2026-03-01',
        grossUsdt: 3025,
        transferFeeUsdt: 0,
        netUsdt: 3025,
        entryRateToman: 166000,
        referenceTomanValue: 502_150_000,
        createdAt: 1000
      }
    ],
    sales: [
      {
        id: 'sale_1',
        date: '2026-03-05',
        usdtSold: 65,
        saleRateToman: 170000,
        exchangeFeeToman: 0,
        otherDeductionsToman: 0,
        createdAt: 2000
      }
    ],
    transfers: [
      {
        id: 'tr_1',
        date: '2026-03-06',
        withdrawnToman: 11_050_000,
        bankFeeToman: 0,
        depositedToman: 11_050_000,
        status: 'completed',
        createdAt: 3000
      }
    ]
  };
}

describe('تحلیل صندوق حمایتی خانواده', () => {
  it('محاسبه دقیق جبران تتر، رشد تومانی و تغییر دلاری با نرخ زنده', () => {
    const data = makeSampleFund();
    const { summary } = computeFundSummary(data);
    // نرخ زنده بالاتر از نرخ فروش (۱۸۰٬۰۰۰ تومان)
    const analytics = computeFundAnalytics(data, summary, 180000);

    expect(analytics.soldUsdt).toBe(65);
    expect(analytics.remainingUsdt).toBe(2960);
    expect(analytics.soldRatioPct).toBeCloseTo(2.1, 1);

    // هزینه بازخرید ۶۵ تتر با نرخ ۱۸۰٬۰۰۰ = ۱۱٬۷۰۰٬۰۰۰
    expect(analytics.replacementCostToman).toBe(11_700_000);
    // اختلاف با خالص فروش (۱۱٬۰۵۰٬۰۰۰) = +۶۵۰٬۰۰۰ تومان گران‌تر
    expect(analytics.replacementGapToman).toBe(650_000);

    // ارزش ورود = 3025 * 166,000 = 502,150,000
    expect(analytics.entryTotalToman).toBe(502_150_000);
    // ارزش فعلی = 2960 * 180,000 + 11,050,000 = 543,850,000
    expect(analytics.currentTotalToman).toBe(543_850_000);
    expect(analytics.tomanChange).toBe(41_700_000);

    // ارزش دلاری فعلی = 2960 + (11,050,000 / 180,000) ≈ 3021.39 تتر → کاهش دلاری ≈ -3.61 تتر
    expect(analytics.currentTotalUsdt).toBeCloseTo(3021.39, 1);
    expect(analytics.usdtChange).toBeCloseTo(-3.61, 1);

    // رشد لازم روی ۲٬۹۶۰ تتر برای جبران ۶۵ تتر ≈ ۲.۲٪
    expect(analytics.requiredReturnOnRemainingPct).toBeCloseTo(2.2, 1);
    expect(analytics.plans).toHaveLength(3);
    expect(analytics.plans[0].months).toBe(3);
    expect(analytics.plans[2].months).toBe(12);
  });

  it('وقتی نرخ زنده در دسترس نباشد، مقدار جعلی تولید نمی‌شود', () => {
    const data = makeSampleFund();
    const { summary } = computeFundSummary(data);
    const analytics = computeFundAnalytics(data, summary, null);

    expect(analytics.liveRateToman).toBeNull();
    expect(analytics.currentTotalToman).toBeNull();
    expect(analytics.currentTotalUsdt).toBeNull();
    expect(analytics.replacementCostToman).toBeNull();
    expect(analytics.soldUsdt).toBe(65);
  });
});
