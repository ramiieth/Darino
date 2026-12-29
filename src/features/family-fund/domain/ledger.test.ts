import { describe, expect, it } from 'vitest';
import {
  buildHistoryEvents,
  computeFullPeriodReport,
  computeFundSummary,
  computeMonthlyReports,
  filterHistoryEvents,
  validateLotMutation,
  validateSale,
  validateSaleDelete,
  validateTransfer
} from './ledger';
import type { FamilyFundData } from './types';

function makeBaseFund(): FamilyFundData {
  return {
    version: 1,
    config: {
      setupMode: 'from_scratch',
      setupCompleted: true,
      setupDate: '2026-09-23', // ۱۴۰۵/۰۷/۰۱
      initialExchangeToman: 0,
      historicalBankTotalToman: 0
    },
    lots: [
      {
        id: 'lot_initial',
        kind: 'initial',
        date: '2026-09-23',
        grossUsdt: 10000,
        transferFeeUsdt: 0,
        netUsdt: 10000,
        entryRateToman: 140000,
        referenceTomanValue: 1_400_000_000,
        createdAt: 1000
      }
    ],
    sales: [],
    transfers: []
  };
}

describe('صندوق حمایتی خانواده — سناریوهای اصلی حسابداری مستقل', () => {
  it('سناریوی ۱: ثبت موجودی اولیه ۱۰٬۰۰۰ تتر', () => {
    const data = makeBaseFund();
    const { summary } = computeFundSummary(data);

    expect(summary.usdtBalance).toBe(10000);
    expect(summary.initialNetUsdt).toBe(10000);
    expect(summary.exchangeTomanBalance).toBe(0);
    expect(summary.totalBankDepositedToman).toBe(0);
    expect(summary.totalUsdtSold).toBe(0);
    expect(summary.allocationMethod).toBe('FIFO');
  });

  it('سناریوی ۲: فروش جزئی ۳٬۰۰۰ تتر با نرخ ۱۵۰٬۰۰۰ تومان ← ۷٬۰۰۰ تتر باقی‌مانده + اضافه شدن خالص تومان به صرافی', () => {
    const data = makeBaseFund();
    data.sales.push({
      id: 'sale_1',
      date: '2026-09-25',
      usdtSold: 3000,
      saleRateToman: 150000,
      exchangeFeeToman: 900000,
      otherDeductionsToman: 100000,
      createdAt: 2000
    });

    const { summary, computedSales } = computeFundSummary(data);

    expect(summary.usdtBalance).toBe(7000);
    expect(summary.totalUsdtSold).toBe(3000);
    expect(computedSales[0].grossToman).toBe(450_000_000);
    expect(computedSales[0].totalDeductionsToman).toBe(1_000_000);
    expect(computedSales[0].netToman).toBe(449_000_000);
    expect(summary.exchangeTomanBalance).toBe(449_000_000);
    expect(summary.pendingDepositToman).toBe(449_000_000);
    expect(summary.totalBankDepositedToman).toBe(0);
    // اختلاف ارزش ورود (۱۴۰٬۰۰۰) و فروش (۱۵۰٬۰۰۰) برای ۳٬۰۰۰ تتر = ۳۰٬۰۰۰٬۰۰۰ تومان
    expect(summary.valuationDiffToman).toBe(30_000_000);
  });

  it('سناریوی ۳: فروش دوم ۲٬۰۰۰ تتر با نرخ ۱۵۵٬۰۰۰ تومان ← به‌روزرسانی مانده، میانگین وزنی نرخ و اختلاف ارزش', () => {
    const data = makeBaseFund();
    data.sales.push(
      {
        id: 'sale_1',
        date: '2026-09-25',
        usdtSold: 3000,
        saleRateToman: 150000,
        exchangeFeeToman: 0,
        otherDeductionsToman: 0,
        createdAt: 2000
      },
      {
        id: 'sale_2',
        date: '2026-09-28',
        usdtSold: 2000,
        saleRateToman: 155000,
        exchangeFeeToman: 500000,
        otherDeductionsToman: 0,
        createdAt: 3000
      }
    );

    const { summary } = computeFundSummary(data);

    expect(summary.usdtBalance).toBe(5000);
    expect(summary.totalUsdtSold).toBe(5000);
    expect(summary.totalSalesGrossToman).toBe(760_000_000); // 450M + 310M
    expect(summary.totalSalesNetToman).toBe(759_500_000);
    // میانگین وزنی نرخ فروش: 760,000,000 / 5,000 = 152,000
    expect(summary.weightedAvgSaleRateToman).toBe(152000);
    // اختلاف ارزش کل: 3000*(10000) + 2000*(15000) = 60,000,000
    expect(summary.valuationDiffToman).toBe(60_000_000);
  });

  it('سناریوی ۴: انتقال جزئی به بانک صندوق حمایتی خانواده + تفکیک وضعیت در انتظار و ناموفق', () => {
    const data = makeBaseFund();
    data.sales.push({
      id: 'sale_1',
      date: '2026-09-25',
      usdtSold: 3000,
      saleRateToman: 150000,
      exchangeFeeToman: 0,
      otherDeductionsToman: 0,
      createdAt: 2000
    });
    data.transfers.push(
      {
        id: 'tr_done',
        date: '2026-09-26',
        withdrawnToman: 200_000_000,
        bankFeeToman: 50_000,
        depositedToman: 199_950_000,
        status: 'completed',
        createdAt: 2100
      },
      {
        id: 'tr_pending',
        date: '2026-09-27',
        withdrawnToman: 100_000_000,
        bankFeeToman: 0,
        depositedToman: 100_000_000,
        status: 'pending',
        createdAt: 2200
      },
      {
        id: 'tr_failed',
        date: '2026-09-28',
        withdrawnToman: 50_000_000,
        bankFeeToman: 0,
        depositedToman: 50_000_000,
        status: 'failed_returned',
        createdAt: 2300
      }
    );

    const { summary } = computeFundSummary(data);

    // فقط انتقال موفق از موجودی ریالی صرافی کسر می‌شود (450M - 200M = 250M)
    expect(summary.exchangeTomanBalance).toBe(250_000_000);
    // مبلغ در انتظار جداگانه نمایش داده می‌شود و آزاد قابل برداشت 150M است
    expect(summary.pendingTransferWithdrawnToman).toBe(100_000_000);
    expect(summary.availableToTransferToman).toBe(150_000_000);
    // فقط انتقال موفق در مجموع واریز به بانک صندوق حمایتی خانواده محاسبه می‌شود
    expect(summary.totalBankDepositedToman).toBe(199_950_000);
    expect(summary.totalBankFeesToman).toBe(50_000);
    expect(summary.counts.pendingTransfers).toBe(1);
    expect(summary.counts.failedTransfers).toBe(1);
  });

  it('سناریوی ۵: فروش و واریز در چند ماه ← صحت گزارش ماهانه و گزارش کل دوره', () => {
    const data = makeBaseFund();
    // مهر ۱۴۰۵
    data.sales.push({
      id: 'sale_m1',
      date: '2026-10-05',
      usdtSold: 2000,
      saleRateToman: 150000,
      exchangeFeeToman: 0,
      otherDeductionsToman: 0,
      createdAt: 2000
    });
    data.transfers.push({
      id: 'tr_m1',
      date: '2026-10-10',
      withdrawnToman: 180_000_000,
      bankFeeToman: 0,
      depositedToman: 180_000_000,
      status: 'completed',
      createdAt: 2500
    });
    // آبان ۱۴۰۵
    data.sales.push({
      id: 'sale_m2',
      date: '2026-11-05',
      usdtSold: 1000,
      saleRateToman: 160000,
      exchangeFeeToman: 0,
      otherDeductionsToman: 0,
      createdAt: 3000
    });
    data.transfers.push({
      id: 'tr_m2',
      date: '2026-11-12',
      withdrawnToman: 100_000_000,
      bankFeeToman: 0,
      depositedToman: 100_000_000,
      status: 'completed',
      createdAt: 3500
    });

    const monthly = computeMonthlyReports(data);
    const full = computeFullPeriodReport(data);

    expect(monthly).toHaveLength(2);
    expect(monthly[0].key).toBe('1405/07');
    expect(monthly[0].usdtSold).toBe(2000);
    expect(monthly[0].bankDepositedToman).toBe(180_000_000);
    expect(monthly[0].endingUsdt).toBe(8000);
    expect(monthly[0].endingExchangeToman).toBe(120_000_000);

    expect(monthly[1].key).toBe('1405/08');
    expect(monthly[1].usdtSold).toBe(1000);
    expect(monthly[1].bankDepositedToman).toBe(100_000_000);
    expect(monthly[1].endingUsdt).toBe(7000);
    expect(monthly[1].endingExchangeToman).toBe(180_000_000); // 120M + 160M - 100M

    expect(full.usdtSold).toBe(3000);
    expect(full.salesGrossToman).toBe(460_000_000);
    expect(full.bankDepositedToman).toBe(280_000_000);
    expect(full.endingUsdt).toBe(7000);
    expect(full.endingExchangeToman).toBe(180_000_000);
  });

  it('سناریوی ۶: افزودن دستی تتر در آینده ← به‌روزرسانی مانده بدون تغییر سوابق قبلی و تخصیص FIFO', () => {
    const data = makeBaseFund();
    data.lots[0].netUsdt = 1000;
    data.lots[0].grossUsdt = 1000;
    data.lots[0].entryRateToman = 140000;

    // فروش قبلی ۶۰۰ تتر از لات اول
    data.sales.push({
      id: 'sale_1',
      date: '2026-09-25',
      usdtSold: 600,
      saleRateToman: 150000,
      exchangeFeeToman: 0,
      otherDeductionsToman: 0,
      createdAt: 2000
    });

    // افزودن دستی ۵۰۰ تتر جدید با نرخ ۱۶۰٬۰۰۰
    data.lots.push({
      id: 'lot_add_1',
      kind: 'addition',
      date: '2026-10-01',
      grossUsdt: 500,
      transferFeeUsdt: 0,
      netUsdt: 500,
      entryRateToman: 160000,
      referenceTomanValue: 80_000_000,
      createdAt: 3000
    });

    // فروش ۷۰۰ تتر: باید ۴۰۰ تتر از لات اول (۱۴۰٬۰۰۰) و ۳۰۰ تتر از لات دوم (۱۶۰٬۰۰۰) مصرف شود
    data.sales.push({
      id: 'sale_2',
      date: '2026-10-05',
      usdtSold: 700,
      saleRateToman: 155000,
      exchangeFeeToman: 0,
      otherDeductionsToman: 0,
      createdAt: 4000
    });

    const { summary, computedSales } = computeFundSummary(data);

    expect(summary.usdtBalance).toBe(200); // 1000 + 500 - 600 - 700
    expect(summary.addedNetUsdt).toBe(500);
    // فروش اول فقط از لات اول
    expect(computedSales[0].fifoAllocations).toHaveLength(1);
    expect(computedSales[0].valuationDiffToman).toBe(6_000_000);
    // فروش دوم FIFO بین دو لات
    expect(computedSales[1].fifoAllocations).toHaveLength(2);
    expect(computedSales[1].fifoAllocations[0]).toMatchObject({ lotId: 'lot_initial', usdtUsed: 400 });
    expect(computedSales[1].fifoAllocations[1]).toMatchObject({ lotId: 'lot_add_1', usdtUsed: 300 });
    // اختلاف فروش دوم: 400*(155k-140k) + 300*(155k-160k) = 6,000,000 - 1,500,000 = 4,500,000
    expect(computedSales[1].valuationDiffToman).toBe(4_500_000);
    expect(summary.valuationDiffToman).toBe(10_500_000);
  });

  it('اعتبارسنجی: جلوگیری از فروش بیشتر از موجودی، برداشت بیشتر از آزاد، و حذف وابسته', () => {
    const data = makeBaseFund();
    expect(
      validateSale(data, {
        usdtSold: 10001,
        saleRateToman: 150000,
        exchangeFeeToman: 0,
        otherDeductionsToman: 0
      }).ok
    ).toBe(false);

    data.sales.push({
      id: 'sale_1',
      date: '2026-09-25',
      usdtSold: 1000,
      saleRateToman: 150000,
      exchangeFeeToman: 0,
      otherDeductionsToman: 0,
      createdAt: 2000
    });

    expect(validateLotMutation(data, 'lot_initial', 500).ok).toBe(false);
    expect(validateLotMutation(data, 'lot_initial', null).ok).toBe(false);

    expect(
      validateTransfer(data, {
        withdrawnToman: 200_000_000,
        bankFeeToman: 0,
        status: 'completed'
      }).ok
    ).toBe(false);

    data.transfers.push({
      id: 'tr_1',
      date: '2026-09-26',
      withdrawnToman: 100_000_000,
      bankFeeToman: 0,
      depositedToman: 100_000_000,
      status: 'completed',
      createdAt: 2500
    });

    expect(validateSaleDelete(data, 'sale_1').ok).toBe(false);
  });

  it('شروع از موجودی فعلی + نرخ ورود نامشخص (بدون جعل نرخ تاریخی)', () => {
    const data: FamilyFundData = {
      version: 1,
      config: {
        setupMode: 'current_balance',
        setupCompleted: true,
        setupDate: '2026-12-01',
        initialExchangeToman: 50_000_000,
        historicalBankTotalToman: 400_000_000
      },
      lots: [
        {
          id: 'lot_cur',
          kind: 'initial',
          date: '2026-12-01',
          grossUsdt: 4000,
          transferFeeUsdt: 0,
          netUsdt: 4000,
          entryRateToman: null,
          referenceTomanValue: null,
          createdAt: 1000
        }
      ],
      sales: [
        {
          id: 'sale_cur',
          date: '2026-12-02',
          usdtSold: 500,
          saleRateToman: 150000,
          exchangeFeeToman: 0,
          otherDeductionsToman: 0,
          createdAt: 2000
        }
      ],
      transfers: []
    };

    const { summary } = computeFundSummary(data);
    expect(summary.usdtBalance).toBe(3500);
    expect(summary.exchangeTomanBalance).toBe(125_000_000); // 50M + 75M
    expect(summary.totalBankDepositedToman).toBe(400_000_000);
    expect(summary.valuationDiffToman).toBeNull();
    expect(summary.hasIncompleteEntryRate).toBe(true);

    const events = buildHistoryEvents(data);
    expect(filterHistoryEvents(events, { type: 'sale' })).toHaveLength(1);
    expect(filterHistoryEvents(events, { type: 'transfer' })).toHaveLength(0);
  });
});
