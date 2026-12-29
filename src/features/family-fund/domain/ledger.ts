import Decimal from 'decimal.js';
import { tsToJalaali, parseIsoToTs } from '@/shared/utils/jalali';
import type {
  BankTransferRecord,
  ComputedSale,
  FamilyFundData,
  FifoAllocationPiece,
  FundSummary,
  HistoryEvent,
  HistoryFilters,
  PeriodReport,
  TransferStatus,
  UsdtLotRecord,
  UsdtSaleRecord,
  ValidationResult
} from './types';

Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

const d = (v: number | string | null | undefined) => new Decimal(v && Number.isFinite(Number(v)) ? v : 0);
const num = (x: Decimal, dp = 6) => Number(x.toDecimalPlaces(dp, Decimal.ROUND_HALF_UP).toString());
const tomanNum = (x: Decimal) => Number(x.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toString());

const JALALI_MONTH_NAMES = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند'
];

export const EMPTY_FUND_DATA: FamilyFundData = {
  version: 1,
  config: null,
  lots: [],
  sales: [],
  transfers: []
};

export const TRANSFER_STATUS_LABEL: Record<TransferStatus, string> = {
  pending: 'در انتظار انتقال',
  completed: 'انتقال انجام شد',
  failed_returned: 'ناموفق یا برگشت‌خورده'
};

/** مرتب‌سازی زمانی قطعی برای FIFO و تاریخچه */
function compareChronological<T extends { date: string; createdAt: number; id: string }>(a: T, b: T): number {
  if (a.date !== b.date) return a.date.localeCompare(b.date);
  if (a.createdAt !== b.createdAt) return a.createdAt - b.createdAt;
  return a.id.localeCompare(b.id);
}

/** تبدیل تاریخ ISO به کلید ماه شمسی: { year: "1405", month: "09", key: "1405/09", label: "آذر ۱۴۰۵" } */
export function isoToJalaliPeriod(isoDate: string): { year: string; month: string; key: string; label: string } {
  const ts = parseIsoToTs(isoDate);
  if (!ts) {
    return { year: '0000', month: '00', key: 'unknown', label: 'نامشخص' };
  }
  const j = tsToJalaali(ts);
  const year = String(j.year);
  const month = String(j.month).padStart(2, '0');
  const monthName = JALALI_MONTH_NAMES[j.month - 1] ?? month;
  return {
    year,
    month,
    key: `${year}/${month}`,
    label: `${monthName} ${year}`
  };
}

/** محاسبهٔ FIFO برای همهٔ فروش‌های تتر (بر اساس ترتیب زمانی لات‌ها) */
export function computeSalesWithFifo(lots: UsdtLotRecord[], sales: UsdtSaleRecord[]): ComputedSale[] {
  const sortedLots = [...lots].sort(compareChronological);
  const sortedSales = [...sales].sort(compareChronological);

  // صف باقی‌ماندهٔ لات‌ها برای تخصیص FIFO
  const lotQueues = sortedLots.map((lot) => ({
    lot,
    remaining: d(lot.netUsdt)
  }));

  let lotIndex = 0;

  return sortedSales.map((sale) => {
    const soldDec = d(sale.usdtSold);
    const rateDec = d(sale.saleRateToman);
    const feeDec = d(sale.exchangeFeeToman);
    const otherDec = d(sale.otherDeductionsToman);

    const grossDec = soldDec.mul(rateDec);
    const totalDedDec = feeDec.add(otherDec);
    const netDec = Decimal.max(0, grossDec.sub(totalDedDec));

    let needed = soldDec;
    const fifoAllocations: FifoAllocationPiece[] = [];
    let valuationDiffSum = d(0);
    let matchedWithRate = d(0);
    let hasIncompleteEntryRate = false;

    while (needed.gt(0) && lotIndex < lotQueues.length) {
      const current = lotQueues[lotIndex];
      if (current.remaining.lte(0)) {
        lotIndex += 1;
        continue;
      }

      const used = Decimal.min(needed, current.remaining);
      current.remaining = current.remaining.sub(used);
      needed = needed.sub(used);

      const saleGrossPiece = used.mul(rateDec);
      if (current.lot.entryRateToman !== null && current.lot.entryRateToman > 0) {
        const entryRateDec = d(current.lot.entryRateToman);
        const entryValueDec = used.mul(entryRateDec);
        const diffDec = saleGrossPiece.sub(entryValueDec);
        valuationDiffSum = valuationDiffSum.add(diffDec);
        matchedWithRate = matchedWithRate.add(used);
        fifoAllocations.push({
          lotId: current.lot.id,
          lotKind: current.lot.kind,
          lotDate: current.lot.date,
          usdtUsed: num(used, 6),
          entryRateToman: current.lot.entryRateToman,
          entryValueToman: tomanNum(entryValueDec),
          saleGrossToman: tomanNum(saleGrossPiece),
          valuationDiffToman: tomanNum(diffDec)
        });
      } else {
        hasIncompleteEntryRate = true;
        fifoAllocations.push({
          lotId: current.lot.id,
          lotKind: current.lot.kind,
          lotDate: current.lot.date,
          usdtUsed: num(used, 6),
          entryRateToman: null,
          entryValueToman: null,
          saleGrossToman: tomanNum(saleGrossPiece),
          valuationDiffToman: null
        });
      }
    }

    // در حالت نادر که فروش از مجموع لات‌ها بیشتر باشد (با اعتبارسنجی جلوی آن گرفته می‌شود)
    if (needed.gt(0)) {
      hasIncompleteEntryRate = true;
    }

    return {
      ...sale,
      grossToman: tomanNum(grossDec),
      totalDeductionsToman: tomanNum(totalDedDec),
      netToman: tomanNum(netDec),
      fifoAllocations,
      valuationDiffToman: matchedWithRate.gt(0) ? tomanNum(valuationDiffSum) : null,
      matchedWithRateUsdt: num(matchedWithRate, 6),
      hasIncompleteEntryRate
    };
  });
}

/** محاسبهٔ خلاصهٔ دقیق و مستقل صندوق (بدون دوباره‌شماری) */
export function computeFundSummary(data: FamilyFundData): { summary: FundSummary; computedSales: ComputedSale[] } {
  const computedSales = computeSalesWithFifo(data.lots, data.sales);

  let initialNetUsdt = d(0);
  let addedNetUsdt = d(0);
  for (const lot of data.lots) {
    const net = d(lot.netUsdt);
    if (lot.kind === 'initial') initialNetUsdt = initialNetUsdt.add(net);
    else addedNetUsdt = addedNetUsdt.add(net);
  }
  const totalNetUsdtIn = initialNetUsdt.add(addedNetUsdt);

  let totalUsdtSold = d(0);
  let totalSalesGrossToman = d(0);
  let totalSalesFeesToman = d(0);
  let totalSalesNetToman = d(0);
  let totalValuationDiff = d(0);
  let hasAnyRatedMatch = false;
  let hasIncompleteEntryRate = false;

  for (const sale of computedSales) {
    totalUsdtSold = totalUsdtSold.add(d(sale.usdtSold));
    totalSalesGrossToman = totalSalesGrossToman.add(d(sale.grossToman));
    totalSalesFeesToman = totalSalesFeesToman.add(d(sale.totalDeductionsToman));
    totalSalesNetToman = totalSalesNetToman.add(d(sale.netToman));
    if (sale.valuationDiffToman !== null) {
      totalValuationDiff = totalValuationDiff.add(d(sale.valuationDiffToman));
      hasAnyRatedMatch = true;
    }
    if (sale.hasIncompleteEntryRate) hasIncompleteEntryRate = true;
  }

  const usdtBalance = Decimal.max(0, totalNetUsdtIn.sub(totalUsdtSold));
  const weightedAvgSaleRateToman = totalUsdtSold.gt(0)
    ? tomanNum(totalSalesGrossToman.div(totalUsdtSold))
    : null;

  let completedWithdrawn = d(0);
  let completedDeposited = d(0);
  let completedBankFees = d(0);
  let pendingWithdrawn = d(0);
  let pendingCount = 0;
  let failedCount = 0;

  for (const tr of data.transfers) {
    if (tr.status === 'completed') {
      completedWithdrawn = completedWithdrawn.add(d(tr.withdrawnToman));
      completedDeposited = completedDeposited.add(d(tr.depositedToman));
      completedBankFees = completedBankFees.add(d(tr.bankFeeToman));
    } else if (tr.status === 'pending') {
      pendingWithdrawn = pendingWithdrawn.add(d(tr.withdrawnToman));
      pendingCount += 1;
    } else {
      failedCount += 1;
    }
  }

  const initialExchangeToman = d(data.config?.initialExchangeToman ?? 0);
  const historicalBankTotalToman = d(data.config?.historicalBankTotalToman ?? 0);

  // دفتر تومانی صرافی صندوق حمایتی خانواده = موجودی اولیه + خالص فروش‌ها - برداشت‌های موفق بانکی
  const exchangeTomanBalance = Decimal.max(0, initialExchangeToman.add(totalSalesNetToman).sub(completedWithdrawn));
  // مبلغ آزاد قابل برداشت جدید = موجودی ریالی صرافی - انتقال‌های در انتظار
  const availableToTransferToman = Decimal.max(0, exchangeTomanBalance.sub(pendingWithdrawn));
  // دفتر بانکی صندوق حمایتی خانواده = واریزهای قبلی + واریزهای موفق جدید
  const totalBankDepositedToman = historicalBankTotalToman.add(completedDeposited);

  return {
    computedSales,
    summary: {
      usdtBalance: num(usdtBalance, 6),
      exchangeTomanBalance: tomanNum(exchangeTomanBalance),
      pendingTransferWithdrawnToman: tomanNum(pendingWithdrawn),
      availableToTransferToman: tomanNum(availableToTransferToman),
      totalUsdtSold: num(totalUsdtSold, 6),
      totalSalesGrossToman: tomanNum(totalSalesGrossToman),
      totalSalesFeesToman: tomanNum(totalSalesFeesToman),
      totalSalesNetToman: tomanNum(totalSalesNetToman),
      weightedAvgSaleRateToman,
      totalBankDepositedToman: tomanNum(totalBankDepositedToman),
      totalBankFeesToman: tomanNum(completedBankFees),
      completedWithdrawnToman: tomanNum(completedWithdrawn),
      pendingDepositToman: tomanNum(exchangeTomanBalance),
      initialNetUsdt: num(initialNetUsdt, 6),
      addedNetUsdt: num(addedNetUsdt, 6),
      totalNetUsdtIn: num(totalNetUsdtIn, 6),
      valuationDiffToman: hasAnyRatedMatch ? tomanNum(totalValuationDiff) : null,
      hasIncompleteEntryRate,
      allocationMethod: 'FIFO',
      counts: {
        lots: data.lots.length,
        sales: data.sales.length,
        transfers: data.transfers.length,
        pendingTransfers: pendingCount,
        failedTransfers: failedCount
      }
    }
  };
}

/** اعتبارسنجی ثبت یا ویرایش فروش تتر */
export function validateSale(
  data: FamilyFundData,
  input: { usdtSold: number; saleRateToman: number; exchangeFeeToman: number; otherDeductionsToman: number },
  excludeSaleId?: string
): ValidationResult {
  if (!Number.isFinite(input.usdtSold) || input.usdtSold <= 0) {
    return { ok: false, error: 'مقدار تتر فروخته‌شده باید بیشتر از صفر باشد.' };
  }
  if (!Number.isFinite(input.saleRateToman) || input.saleRateToman <= 0) {
    return { ok: false, error: 'قیمت فروش هر تتر باید بیشتر از صفر باشد.' };
  }
  if (input.exchangeFeeToman < 0 || input.otherDeductionsToman < 0) {
    return { ok: false, error: 'کارمزد و کسورات نمی‌تواند منفی باشد.' };
  }

  const gross = d(input.usdtSold).mul(d(input.saleRateToman));
  const totalDed = d(input.exchangeFeeToman).add(d(input.otherDeductionsToman));
  if (totalDed.gt(gross)) {
    return { ok: false, error: 'مجموع کارمزد و کسورات نباید از مبلغ ناخالص فروش بیشتر باشد.' };
  }

  const totalIn = data.lots.reduce((acc, l) => acc.add(d(l.netUsdt)), d(0));
  const alreadySold = data.sales
    .filter((s) => s.id !== excludeSaleId)
    .reduce((acc, s) => acc.add(d(s.usdtSold)), d(0));
  const available = Decimal.max(0, totalIn.sub(alreadySold));

  if (d(input.usdtSold).gt(available)) {
    return {
      ok: false,
      error: `موجودی تتر کافی نیست. حداکثر قابل فروش: ${num(available, 6)} USDT`
    };
  }

  return { ok: true };
}

/** اعتبارسنجی ثبت یا ویرایش واریز به بانک صندوق حمایتی خانواده */
export function validateTransfer(
  data: FamilyFundData,
  input: { withdrawnToman: number; bankFeeToman: number; status: TransferStatus },
  excludeTransferId?: string
): ValidationResult {
  if (!Number.isFinite(input.withdrawnToman) || input.withdrawnToman <= 0) {
    return { ok: false, error: 'مبلغ برداشت از صرافی باید بیشتر از صفر باشد.' };
  }
  if (!Number.isFinite(input.bankFeeToman) || input.bankFeeToman < 0) {
    return { ok: false, error: 'کارمزد انتقال بانکی نمی‌تواند منفی باشد.' };
  }
  if (d(input.bankFeeToman).gte(d(input.withdrawnToman))) {
    return { ok: false, error: 'کارمزد انتقال بانکی باید کمتر از مبلغ برداشت‌شده باشد.' };
  }

  // فقط انتقال‌های در انتظار و انجام‌شده از موجودی آزاد صرافی کسر/رزرو می‌شوند
  if (input.status !== 'failed_returned') {
    const filtered: FamilyFundData = {
      ...data,
      transfers: data.transfers.filter((t) => t.id !== excludeTransferId)
    };
    const { summary } = computeFundSummary(filtered);
    if (d(input.withdrawnToman).gt(d(summary.availableToTransferToman))) {
      return {
        ok: false,
        error: `موجودی ریالی آزاد صرافی کافی نیست. حداکثر قابل برداشت: ${summary.availableToTransferToman.toLocaleString('en-US')} تومان`
      };
    }
  }

  return { ok: true };
}

/** اعتبارسنجی ویرایش یا حذف لات تتر (جلوگیری از منفی شدن موجودی تتر) */
export function validateLotMutation(
  data: FamilyFundData,
  lotId: string,
  nextNetUsdt: number | null // null = delete
): ValidationResult {
  const totalInWithout = data.lots
    .filter((l) => l.id !== lotId)
    .reduce((acc, l) => acc.add(d(l.netUsdt)), d(0));
  const projectedIn = nextNetUsdt === null ? totalInWithout : totalInWithout.add(d(nextNetUsdt));
  const totalSold = data.sales.reduce((acc, s) => acc.add(d(s.usdtSold)), d(0));

  if (projectedIn.lt(totalSold)) {
    return {
      ok: false,
      error: `با این تغییر، موجودی تتر منفی می‌شود (مجموع فروش‌های ثبت‌شده: ${num(totalSold, 6)} USDT). ابتدا فروش‌های وابسته را اصلاح کنید.`
    };
  }
  if (data.sales.length > 0) {
    return {
      ok: true,
      warning: 'تغییر یا حذف این ورود تتر، محاسبهٔ FIFO و اختلاف ارزش فروش‌های قبلی را مجدداً به‌روزرسانی می‌کند.'
    };
  }
  return { ok: true };
}

/** اعتبارسنجی حذف فروش (جلوگیری از منفی شدن موجودی تومانی صرافی) */
export function validateSaleDelete(data: FamilyFundData, saleId: string): ValidationResult {
  const remainingData: FamilyFundData = {
    ...data,
    sales: data.sales.filter((s) => s.id !== saleId)
  };
  const { computedSales } = computeFundSummary(remainingData);
  const netSales = computedSales.reduce((acc, s) => acc.add(d(s.netToman)), d(0));
  const initialExchange = d(data.config?.initialExchangeToman ?? 0);
  const committedWithdrawals = data.transfers
    .filter((t) => t.status !== 'failed_returned')
    .reduce((acc, t) => acc.add(d(t.withdrawnToman)), d(0));

  if (initialExchange.add(netSales).lt(committedWithdrawals)) {
    return {
      ok: false,
      error: 'امکان حذف این فروش وجود ندارد زیرا بخشی از مبلغ آن در انتقال بانکی مصرف یا رزرو شده است.'
    };
  }

  return {
    ok: true,
    warning: data.transfers.length > 0
      ? 'حذف این فروش، موجودی تتر، موجودی ریالی صرافی و محاسبات FIFO را مجدداً محاسبه می‌کند.'
      : undefined
  };
}

/** ساخت لیست یکپارچه تاریخچه عملیات صندوق (جدیدترین بالا) */
export function buildHistoryEvents(data: FamilyFundData, computedSales?: ComputedSale[]): HistoryEvent[] {
  const sales = computedSales ?? computeSalesWithFifo(data.lots, data.sales);
  const events: HistoryEvent[] = [];

  for (const lot of data.lots) {
    events.push({
      id: `lot-${lot.id}`,
      recordId: lot.id,
      type: lot.kind,
      date: lot.date,
      createdAt: lot.createdAt,
      title: lot.kind === 'initial' ? 'ثبت موجودی اولیه تتر' : 'افزودن تتر به صندوق',
      subtitle:
        lot.entryRateToman !== null
          ? `نرخ ورود: ${lot.entryRateToman.toLocaleString('en-US')} تومان`
          : 'نرخ ورود نامشخص (دستی)',
      usdtDelta: lot.netUsdt,
      tomanDelta: 0,
      rawLot: lot
    });
  }

  for (const sale of sales) {
    events.push({
      id: `sale-${sale.id}`,
      recordId: sale.id,
      type: 'sale',
      date: sale.date,
      createdAt: sale.createdAt,
      title: 'فروش تتر',
      subtitle: `نرخ ${sale.saleRateToman.toLocaleString('en-US')} تومان`,
      usdtDelta: -sale.usdtSold,
      tomanDelta: sale.netToman,
      rawSale: sale
    });
  }

  for (const tr of data.transfers) {
    events.push({
      id: `tr-${tr.id}`,
      recordId: tr.id,
      type: 'transfer',
      date: tr.date,
      createdAt: tr.createdAt,
      title: 'واریز به بانک صندوق حمایتی خانواده',
      subtitle: TRANSFER_STATUS_LABEL[tr.status],
      usdtDelta: 0,
      tomanDelta: tr.status === 'completed' ? -tr.withdrawnToman : 0,
      status: tr.status,
      rawTransfer: tr
    });
  }

  // جدیدترین بالا
  return events.sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    if (a.createdAt !== b.createdAt) return b.createdAt - a.createdAt;
    return b.id.localeCompare(a.id);
  });
}

/** فیلتر تاریخچه بر اساس نوع، وضعیت انتقال، سال/ماه شمسی یا بازه دلخواه */
export function filterHistoryEvents(events: HistoryEvent[], filters: HistoryFilters): HistoryEvent[] {
  return events.filter((ev) => {
    if (filters.type && filters.type !== 'all' && ev.type !== filters.type) return false;
    if (
      filters.transferStatus &&
      filters.transferStatus !== 'all' &&
      (ev.type !== 'transfer' || ev.status !== filters.transferStatus)
    ) {
      return false;
    }
    if (filters.fromDate && ev.date < filters.fromDate) return false;
    if (filters.toDate && ev.date > filters.toDate) return false;

    if (filters.jalaliYear || filters.jalaliMonth) {
      const p = isoToJalaliPeriod(ev.date);
      if (filters.jalaliYear && filters.jalaliYear !== 'all' && p.year !== filters.jalaliYear) return false;
      if (filters.jalaliMonth && filters.jalaliMonth !== 'all' && p.month !== filters.jalaliMonth) return false;
    }
    return true;
  });
}

/** گزارش ماهانهٔ صندوق با مانده‌های تجمعی پایان هر ماه */
export function computeMonthlyReports(data: FamilyFundData, computedSales?: ComputedSale[]): PeriodReport[] {
  const sales = computedSales ?? computeSalesWithFifo(data.lots, data.sales);
  const periodKeys = new Set<string>();
  const labels = new Map<string, string>();

  const register = (iso: string) => {
    const p = isoToJalaliPeriod(iso);
    periodKeys.add(p.key);
    labels.set(p.key, p.label);
    return p.key;
  };

  for (const l of data.lots) register(l.date);
  for (const s of sales) register(s.date);
  for (const t of data.transfers) register(t.date);

  const sortedKeys = [...periodKeys].sort();

  let runningUsdt = d(0);
  let runningExchangeToman = d(data.config?.initialExchangeToman ?? 0);

  const reports: PeriodReport[] = [];

  for (const key of sortedKeys) {
    let usdtAdded = d(0);
    let lotInThisMonth = d(0);
    for (const l of data.lots) {
      if (isoToJalaliPeriod(l.date).key === key) {
        lotInThisMonth = lotInThisMonth.add(d(l.netUsdt));
        if (l.kind === 'addition') usdtAdded = usdtAdded.add(d(l.netUsdt));
      }
    }

    let usdtSold = d(0);
    let salesGross = d(0);
    let salesFees = d(0);
    let salesNet = d(0);
    let valDiff = d(0);
    let hasRated = false;
    let hasIncomplete = false;
    let saleCount = 0;

    for (const s of sales) {
      if (isoToJalaliPeriod(s.date).key === key) {
        usdtSold = usdtSold.add(d(s.usdtSold));
        salesGross = salesGross.add(d(s.grossToman));
        salesFees = salesFees.add(d(s.totalDeductionsToman));
        salesNet = salesNet.add(d(s.netToman));
        if (s.valuationDiffToman !== null) {
          valDiff = valDiff.add(d(s.valuationDiffToman));
          hasRated = true;
        }
        if (s.hasIncompleteEntryRate) hasIncomplete = true;
        saleCount += 1;
      }
    }

    let bankDeposited = d(0);
    let bankWithdrawnCompleted = d(0);
    let bankFees = d(0);
    let pendingTransfer = d(0);
    let transferCount = 0;

    for (const t of data.transfers) {
      if (isoToJalaliPeriod(t.date).key === key) {
        transferCount += 1;
        if (t.status === 'completed') {
          bankDeposited = bankDeposited.add(d(t.depositedToman));
          bankWithdrawnCompleted = bankWithdrawnCompleted.add(d(t.withdrawnToman));
          bankFees = bankFees.add(d(t.bankFeeToman));
        } else if (t.status === 'pending') {
          pendingTransfer = pendingTransfer.add(d(t.withdrawnToman));
        }
      }
    }

    runningUsdt = Decimal.max(0, runningUsdt.add(lotInThisMonth).sub(usdtSold));
    runningExchangeToman = Decimal.max(0, runningExchangeToman.add(salesNet).sub(bankWithdrawnCompleted));

    reports.push({
      key,
      label: labels.get(key) ?? key,
      usdtSold: num(usdtSold, 6),
      weightedAvgSaleRateToman: usdtSold.gt(0) ? tomanNum(salesGross.div(usdtSold)) : null,
      salesGrossToman: tomanNum(salesGross),
      salesFeesToman: tomanNum(salesFees),
      salesNetToman: tomanNum(salesNet),
      usdtAdded: num(usdtAdded, 6),
      bankDepositedToman: tomanNum(bankDeposited),
      bankFeesToman: tomanNum(bankFees),
      pendingTransferToman: tomanNum(pendingTransfer),
      valuationDiffToman: hasRated ? tomanNum(valDiff) : null,
      hasIncompleteEntryRate: hasIncomplete,
      endingExchangeToman: tomanNum(runningExchangeToman),
      endingUsdt: num(runningUsdt, 6),
      saleCount,
      transferCount
    });
  }

  return reports;
}

/** گزارش کل دوره */
export function computeFullPeriodReport(data: FamilyFundData, computedSales?: ComputedSale[]): PeriodReport {
  const { summary } = computedSales
    ? { summary: computeFundSummary(data).summary }
    : computeFundSummary(data);

  return {
    key: 'all',
    label: 'کل دوره',
    usdtSold: summary.totalUsdtSold,
    weightedAvgSaleRateToman: summary.weightedAvgSaleRateToman,
    salesGrossToman: summary.totalSalesGrossToman,
    salesFeesToman: summary.totalSalesFeesToman,
    salesNetToman: summary.totalSalesNetToman,
    usdtAdded: summary.addedNetUsdt,
    bankDepositedToman: summary.totalBankDepositedToman,
    bankFeesToman: summary.totalBankFeesToman,
    pendingTransferToman: summary.pendingTransferWithdrawnToman,
    valuationDiffToman: summary.valuationDiffToman,
    hasIncompleteEntryRate: summary.hasIncompleteEntryRate,
    endingExchangeToman: summary.exchangeTomanBalance,
    endingUsdt: summary.usdtBalance,
    saleCount: summary.counts.sales,
    transferCount: summary.counts.transfers
  };
}
