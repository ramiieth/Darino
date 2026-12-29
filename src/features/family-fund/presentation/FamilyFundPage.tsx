import { useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowUpRight,
  Download,
  Edit2,
  HeartHandshake,
  Plus,
  RotateCcw,
  Trash2,
  TrendingUp,
  Upload
} from 'lucide-react';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { Field, Select } from '@/shared/components/ui/Input';
import { Dialog } from '@/shared/components/ui/Sheet';
import { SmartDateField } from '@/shared/components/ui/SmartDateField';
import { cn } from '@/shared/lib/cn';
import { useFamilyFundStore } from '../data/familyFundStore';
import {
  buildHistoryEvents,
  computeFullPeriodReport,
  computeFundSummary,
  computeMonthlyReports,
  filterHistoryEvents,
  isoToJalaliPeriod,
  TRANSFER_STATUS_LABEL
} from '../domain/ledger';
import type {
  BankTransferRecord,
  HistoryEvent,
  HistoryEventType,
  TransferStatus,
  UsdtLotRecord,
  UsdtSaleRecord
} from '../domain/types';
import {
  fmtIsoJalali,
  fmtTomanAmount,
  fmtTomanSigned,
  fmtUsdt,
  fmtUsdtSigned,
  hairlineCardClass,
  isoToTs,
  JALALI_MONTHS,
  todayIso,
  toFaDigits,
  tsToIso
} from './format';
import { AddLotSheet, SaleSheet, TransferSheet } from './FundModals';
import { SetupWizard } from './SetupWizard';
import { TetherLogo, TomanLogo, UsdcLogo } from './CurrencyLogos';
import { AnalyticsTab } from './AnalyticsTab';

type MainTab = 'dashboard' | 'operations' | 'history' | 'reports' | 'analytics';

const EVENT_TYPE_BADGE: Record<HistoryEventType, string> = {
  initial: 'موجودی اولیه',
  addition: 'افزودن تتر',
  sale: 'فروش تتر',
  transfer: 'واریز بانکی'
};

export function FamilyFundPage() {
  const {
    data,
    setupFund,
    addUsdtLot,
    updateUsdtLot,
    deleteUsdtLot,
    addSale,
    updateSale,
    deleteSale,
    addTransfer,
    updateTransfer,
    deleteTransfer,
    resetFund,
    importData
  } = useFamilyFundStore();

  const [tab, setTab] = useState<MainTab>('dashboard');
  const [saleSheetOpen, setSaleSheetOpen] = useState(false);
  const [transferSheetOpen, setTransferSheetOpen] = useState(false);
  const [lotSheetOpen, setLotSheetOpen] = useState(false);

  const [editingSale, setEditingSale] = useState<UsdtSaleRecord | null>(null);
  const [editingTransfer, setEditingTransfer] = useState<BankTransferRecord | null>(null);
  const [editingLot, setEditingLot] = useState<UsdtLotRecord | null>(null);

  const [confirmDelete, setConfirmDelete] = useState<HistoryEvent | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'error' | 'warn' | 'ok'; text: string } | null>(null);

  // فیلترهای تاریخچه
  const [typeFilter, setTypeFilter] = useState<'all' | HistoryEventType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | TransferStatus>('all');
  const [yearFilter, setYearFilter] = useState<string>('all');
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [fromDate, setFromDate] = useState<string>('');
  const [toDate, setToDate] = useState<string>('');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const { summary, computedSales } = useMemo(() => computeFundSummary(data), [data]);
  const allEvents = useMemo(() => buildHistoryEvents(data, computedSales), [data, computedSales]);
  const monthlyReports = useMemo(() => computeMonthlyReports(data, computedSales), [data, computedSales]);
  const fullReport = useMemo(() => computeFullPeriodReport(data, computedSales), [data, computedSales]);

  const availableYears = useMemo(() => {
    const years = new Set<string>();
    for (const ev of allEvents) {
      const y = isoToJalaliPeriod(ev.date).year;
      if (y !== '0000') years.add(y);
    }
    return [...years].sort().reverse();
  }, [allEvents]);

  const filteredEvents = useMemo(
    () =>
      filterHistoryEvents(allEvents, {
        type: typeFilter,
        transferStatus: statusFilter,
        jalaliYear: yearFilter,
        jalaliMonth: monthFilter,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined
      }),
    [allEvents, typeFilter, statusFilter, yearFilter, monthFilter, fromDate, toDate]
  );

  function showMsg(tone: 'error' | 'warn' | 'ok', text: string) {
    setFeedback({ tone, text });
    window.setTimeout(() => setFeedback(null), 4500);
  }

  function handleExportBackup() {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `darino-family-fund-${todayIso()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleImportFile(file: File | undefined) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const res = importData(parsed);
        if (!res.ok) showMsg('error', res.error ?? 'فایل پشتیبان معتبر نیست.');
        else showMsg('ok', 'اطلاعات صندوق با موفقیت بازیابی شد.');
      } catch {
        showMsg('error', 'خطا در خواندن فایل JSON.');
      }
    };
    reader.readAsText(file);
  }

  function handleEditEvent(ev: HistoryEvent) {
    if (ev.type === 'sale' && ev.rawSale) {
      setEditingSale(ev.rawSale);
      setSaleSheetOpen(true);
    } else if (ev.type === 'transfer' && ev.rawTransfer) {
      setEditingTransfer(ev.rawTransfer);
      setTransferSheetOpen(true);
    } else if (ev.rawLot) {
      setEditingLot(ev.rawLot);
      setLotSheetOpen(true);
    }
  }

  function handleConfirmDelete() {
    if (!confirmDelete) return;
    let res: { ok: boolean; error?: string; warning?: string } = { ok: true };
    if (confirmDelete.type === 'sale') res = deleteSale(confirmDelete.recordId);
    else if (confirmDelete.type === 'transfer') res = deleteTransfer(confirmDelete.recordId);
    else res = deleteUsdtLot(confirmDelete.recordId);

    setConfirmDelete(null);
    if (!res.ok) showMsg('error', res.error ?? 'امکان حذف این رکورد وجود ندارد.');
    else if (res.warning) showMsg('warn', res.warning);
    else showMsg('ok', 'رکورد حذف و محاسبات به‌روزرسانی شد.');
  }

  if (!data.config?.setupCompleted) {
    return (
      <div className="space-y-4 pb-8" dir="rtl">
        <SetupWizard
          onSubmit={(input) => {
            const res = setupFund(input);
            if (res.ok) showMsg('ok', 'صندوق حمایتی خانواده راه‌اندازی شد.');
            return res;
          }}
        />
      </div>
    );
  }

  const diffIsPositive = (summary.valuationDiffToman ?? 0) > 0;
  const diffIsNegative = (summary.valuationDiffToman ?? 0) < 0;

  const valuationLabel =
    summary.counts.sales === 0
      ? 'هنوز فروشی ثبت نشده'
      : summary.valuationDiffToman !== null
        ? fmtTomanSigned(summary.valuationDiffToman)
        : 'نرخ ورود ثبت نشده';

  return (
    <div className="mx-auto w-full max-w-5xl space-y-3 pb-10" dir="rtl">
      {/* ۱. هدر جمع‌وجور */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-violet-500/12 text-violet-600 dark:bg-violet-400/15 dark:text-violet-300">
              <HeartHandshake className="h-3.5 w-3.5" />
            </span>
            <h1 className="text-[15px] font-bold text-ink sm:text-base">صندوق حمایتی خانواده</h1>
            <Badge tone="brand" className="text-[10px]">مستقل</Badge>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-muted">
            مدیریت فروش تتر و واریز بانکی صندوق — جدا از دارایی شخصی و بدون انتقال خودکار.
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportBackup}
            className="h-8 px-2.5 text-[11px]"
            icon={<Download className="h-3.5 w-3.5" />}
            title="خروجی پشتیبان JSON"
          >
            پشتیبان
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            className="h-8 px-2.5 text-[11px]"
            icon={<Upload className="h-3.5 w-3.5" />}
            title="بازیابی فایل پشتیبان"
          >
            بازیابی
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(e) => {
              handleImportFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => setConfirmResetOpen(true)}
            aria-label="بازنشانی صندوق"
            title="بازنشانی صندوق"
          >
            <RotateCcw className="h-3.5 w-3.5 text-muted" />
          </Button>
        </div>
      </div>

      {feedback && (
        <div
          className={cn(
            'rounded-xl px-3 py-2 text-[11px] font-medium',
            feedback.tone === 'error' && 'bg-negative/10 text-negative',
            feedback.tone === 'warn' && 'bg-amber-500/12 text-amber-800 dark:text-amber-300',
            feedback.tone === 'ok' && 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
          )}
        >
          {feedback.text}
        </div>
      )}

      {/* ۲. نوار ۵ تب مرتب و کاملاً جاگیر در PWA بدون بریدگی */}
      <div
        role="tablist"
        aria-label="بخش‌های صندوق حمایتی"
        className="grid grid-cols-5 gap-1 rounded-2xl border border-white/80 bg-surface-2/85 p-1 shadow-[0_1px_8px_rgba(15,23,42,0.03)] dark:border-white/10"
      >
        {(
          [
            { id: 'dashboard', label: 'داشبورد' },
            { id: 'operations', label: 'عملیات' },
            { id: 'history', label: 'تاریخچه', badge: allEvents.length },
            { id: 'reports', label: 'گزارش' },
            { id: 'analytics', label: 'تحلیل' }
          ] as { id: MainTab; label: string; badge?: number }[]
        ).map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={cn(
                'flex h-8 min-w-0 items-center justify-center gap-1 rounded-xl px-1 text-[10.5px] font-semibold transition-all sm:h-9 sm:px-1.5 sm:text-xs',
                active
                  ? 'bg-card text-ink shadow-sm'
                  : 'text-muted hover:text-ink'
              )}
            >
              <span className="truncate">{item.label}</span>
              {typeof item.badge === 'number' && item.badge > 0 && (
                <span
                  className={cn(
                    'hidden shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums sm:inline-block',
                    active ? 'bg-violet-500/12 text-violet-700 dark:text-violet-300' : 'bg-card/70 text-muted'
                  )}
                >
                  {toFaDigits(item.badge)}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* ۳. دکمه‌های عملیات اصلی — کوتاه، خوانا و بدون بیرون‌زدگی در موبایل */}
      {(tab === 'dashboard' || tab === 'operations') && (
        <div className="grid grid-cols-3 gap-2">
          <Button
            onClick={() => {
              setEditingSale(null);
              setSaleSheetOpen(true);
            }}
            disabled={summary.usdtBalance <= 0}
            className="h-9 min-w-0 rounded-xl bg-sky-600 px-2 text-[11px] font-semibold text-white hover:bg-sky-700 sm:h-10 sm:text-xs"
            icon={<ArrowUpRight className="h-3.5 w-3.5 shrink-0" />}
          >
            <span className="truncate">فروش تتر</span>
          </Button>
          <Button
            onClick={() => {
              setEditingTransfer(null);
              setTransferSheetOpen(true);
            }}
            disabled={summary.availableToTransferToman <= 0}
            className="h-9 min-w-0 rounded-xl bg-emerald-600 px-2 text-[11px] font-semibold text-white hover:bg-emerald-700 sm:h-10 sm:text-xs"
            icon={<ArrowDownLeft className="h-3.5 w-3.5 shrink-0" />}
          >
            <span className="truncate">واریز بانکی</span>
          </Button>
          <Button
            variant="outline"
            onClick={() => {
              setEditingLot(null);
              setLotSheetOpen(true);
            }}
            className="h-9 min-w-0 rounded-xl px-2 text-[11px] font-semibold sm:h-10 sm:text-xs"
            icon={<Plus className="h-3.5 w-3.5 shrink-0" />}
          >
            <span className="truncate">افزودن تتر</span>
          </Button>
        </div>
      )}

      {/* ======================== تب داشبورد ======================== */}
      {tab === 'dashboard' && (
        <div className="space-y-3">
          {/* نوار ارزهای صندوق: تتر (فعال) · یواس‌دی کوین (به‌زودی) · تومان (فعال) */}
          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/70 bg-card/80 px-2.5 py-1 text-[10.5px] font-semibold text-ink shadow-[0_1px_6px_rgba(15,23,42,0.03)] dark:border-emerald-500/20">
              <TetherLogo size={15} />
              <span>تتر</span>
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-sky-200/70 bg-card/80 px-2.5 py-1 text-[10.5px] font-semibold text-ink shadow-[0_1px_6px_rgba(15,23,42,0.03)] dark:border-sky-500/20">
              <UsdcLogo size={15} />
              <span>یواس‌دی کوین</span>
              <span className="rounded-full bg-sky-500/10 px-1.5 py-0.5 text-[9px] font-semibold text-sky-700 dark:text-sky-300">
                به‌زودی
              </span>
            </div>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200/70 bg-card/80 px-2.5 py-1 text-[10.5px] font-semibold text-ink shadow-[0_1px_6px_rgba(15,23,42,0.03)] dark:border-emerald-500/20">
              <TomanLogo size={15} />
              <span>تومان</span>
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden />
            </div>
          </div>

          {/* ۵ شاخص مستقل با عنوان‌های کوتاه و بدون بریدگی */}
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            <KpiCard
              title="موجودی تتر"
              value={fmtUsdt(summary.usdtBalance)}
              sub="آماده فروش در صرافی"
              tone="sky"
              icon={<TetherLogo size={14} />}
            />
            <KpiCard
              title="موجودی تومانی"
              value={fmtTomanAmount(summary.exchangeTomanBalance)}
              sub={
                summary.pendingTransferWithdrawnToman > 0
                  ? `آزاد: ${fmtTomanAmount(summary.availableToTransferToman)}`
                  : 'کیف پول ریالی صرافی'
              }
              tone="violet"
              icon={<TomanLogo size={14} />}
            />
            <KpiCard
              title="مجموع فروش تتر"
              value={fmtUsdt(summary.totalUsdtSold)}
              sub={`خالص: ${fmtTomanAmount(summary.totalSalesNetToman)}`}
              tone="neutral"
              icon={<TetherLogo size={14} />}
            />
            <KpiCard
              title="واریز به بانک"
              value={fmtTomanAmount(summary.totalBankDepositedToman)}
              sub="انتقال‌های انجام‌شده"
              tone="emerald"
              icon={<TomanLogo size={14} />}
            />
            <KpiCard
              title="در انتظار واریز"
              value={fmtTomanAmount(summary.pendingDepositToman)}
              sub={
                summary.pendingTransferWithdrawnToman > 0
                  ? `${fmtTomanAmount(summary.pendingTransferWithdrawnToman)} در صف`
                  : 'در کیف پول صرافی'
              }
              tone="amber"
              icon={<TomanLogo size={14} />}
              className="col-span-2 sm:col-span-1"
            />
          </div>

          {/* وضعیت جریان پول: صرافی ← کیف پول ریالی ← حساب بانکی */}
          <div className={cn(hairlineCardClass, 'p-3')}>
            <div className="mb-2 text-[11px] font-bold text-ink">جریان وجوه صندوق</div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-[1fr_auto_1fr_auto_1fr] sm:items-center sm:gap-2">
              <div className="flex min-w-0 items-center justify-between gap-2 rounded-xl bg-sky-500/8 px-2.5 py-2 dark:bg-sky-400/10">
                <div className="flex min-w-0 items-center gap-1.5">
                  <TetherLogo size={16} />
                  <span className="truncate text-[11px] font-medium text-muted">صرافی (تتر)</span>
                </div>
                <span className="shrink-0 whitespace-nowrap text-[11px] font-bold tabular-nums text-sky-700 dark:text-sky-300 sm:text-xs">
                  {fmtUsdt(summary.usdtBalance)}
                </span>
              </div>

              <ArrowLeft className="mx-auto hidden h-3.5 w-3.5 text-subtle sm:block" />

              <div className="flex min-w-0 items-center justify-between gap-2 rounded-xl bg-violet-500/8 px-2.5 py-2 dark:bg-violet-400/10">
                <div className="flex min-w-0 items-center gap-1.5">
                  <TomanLogo size={16} />
                  <span className="truncate text-[11px] font-medium text-muted">کیف پول ریالی</span>
                </div>
                <span className="shrink-0 whitespace-nowrap text-[11px] font-bold tabular-nums text-violet-700 dark:text-violet-300 sm:text-xs">
                  {fmtTomanAmount(summary.exchangeTomanBalance)}
                </span>
              </div>

              <ArrowLeft className="mx-auto hidden h-3.5 w-3.5 text-subtle sm:block" />

              <div className="flex min-w-0 items-center justify-between gap-2 rounded-xl bg-emerald-500/8 px-2.5 py-2 dark:bg-emerald-400/10">
                <div className="flex min-w-0 items-center gap-1.5">
                  <TomanLogo size={16} />
                  <span className="truncate text-[11px] font-medium text-muted">حساب بانکی</span>
                </div>
                <span className="shrink-0 whitespace-nowrap text-[11px] font-bold tabular-nums text-emerald-700 dark:text-emerald-300 sm:text-xs">
                  {fmtTomanAmount(summary.totalBankDepositedToman)}
                </span>
              </div>
            </div>

            {/* اختلاف ارزش ورود و فروش (FIFO) */}
            <div className="mt-2.5 flex flex-col gap-1.5 border-t border-divider/70 pt-2.5 text-[11px] sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-1.5">
                <TrendingUp className="h-3.5 w-3.5 shrink-0 text-muted" />
                <span className="font-medium text-muted">اختلاف ارزش تتر در زمان ورود و فروش</span>
                <Badge tone="neutral" className="text-[10px]">FIFO</Badge>
                {summary.counts.sales > 0 && summary.hasIncompleteEntryRate && (
                  <Badge tone="warn" className="text-[10px]">نرخ ناقص</Badge>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                {summary.weightedAvgSaleRateToman !== null && (
                  <span className="whitespace-nowrap text-muted">
                    میانگین فروش:{' '}
                    <strong className="tabular-nums text-ink">
                      {fmtTomanAmount(summary.weightedAvgSaleRateToman)}
                    </strong>
                  </span>
                )}
                <span
                  className={cn(
                    'whitespace-nowrap font-bold tabular-nums',
                    summary.counts.sales === 0 || summary.valuationDiffToman === null
                      ? 'text-muted'
                      : diffIsPositive
                        ? 'text-emerald-700 dark:text-emerald-300'
                        : diffIsNegative
                          ? 'text-negative'
                          : 'text-ink'
                  )}
                >
                  {valuationLabel}
                </span>
              </div>
            </div>
          </div>

          {/* خلاصه ۳ عملیات اخیر در داشبورد */}
          <div className={cn(hairlineCardClass, 'p-3')}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <h2 className="text-xs font-bold text-ink">آخرین عملیات</h2>
              {allEvents.length > 0 && (
                <button
                  type="button"
                  onClick={() => setTab('history')}
                  className="text-[11px] font-semibold text-accent hover:underline"
                >
                  همه ({toFaDigits(allEvents.length)})
                </button>
              )}
            </div>
            {allEvents.length === 0 ? (
              <p className="py-4 text-center text-[11px] text-muted">هنوز عملیاتی ثبت نشده است.</p>
            ) : (
              <div className="space-y-2">
                {allEvents.slice(0, 3).map((ev) => (
                  <EventRow
                    key={ev.id}
                    event={ev}
                    onEdit={() => handleEditEvent(ev)}
                    onDelete={() => setConfirmDelete(ev)}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ======================== تب عملیات ======================== */}
      {tab === 'operations' && (
        <div className={cn(hairlineCardClass, 'p-3')}>
          <div className="mb-2 flex items-center justify-between gap-2">
            <h2 className="text-xs font-bold text-ink">عملیات ثبت‌شده ({toFaDigits(allEvents.length)})</h2>
            <span className="text-[10px] text-muted">برای ثبت جدید از دکمه‌های بالا استفاده کنید</span>
          </div>
          {allEvents.length === 0 ? (
            <p className="py-6 text-center text-[11px] text-muted">هنوز عملیاتی ثبت نشده است.</p>
          ) : (
            <div className="space-y-2">
              {allEvents.slice(0, 12).map((ev) => (
                <EventRow
                  key={ev.id}
                  event={ev}
                  showDetails
                  onEdit={() => handleEditEvent(ev)}
                  onDelete={() => setConfirmDelete(ev)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* ======================== تب تاریخچه ======================== */}
      {tab === 'history' && (
        <div className={cn(hairlineCardClass, 'space-y-3 p-3')}>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Field label="نوع عملیات">
              <Select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as 'all' | HistoryEventType)}>
                <option value="all">همه</option>
                <option value="sale">فروش تتر</option>
                <option value="transfer">واریز بانکی</option>
                <option value="addition">افزودن تتر</option>
                <option value="initial">موجودی اولیه</option>
              </Select>
            </Field>
            <Field label="وضعیت انتقال">
              <Select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'all' | TransferStatus)}
              >
                <option value="all">همه</option>
                <option value="completed">{TRANSFER_STATUS_LABEL.completed}</option>
                <option value="pending">{TRANSFER_STATUS_LABEL.pending}</option>
                <option value="failed_returned">{TRANSFER_STATUS_LABEL.failed_returned}</option>
              </Select>
            </Field>
            <Field label="سال شمسی">
              <Select value={yearFilter} onChange={(e) => setYearFilter(e.target.value)}>
                <option value="all">همه سال‌ها</option>
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    {toFaDigits(y)}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="ماه شمسی">
              <Select value={monthFilter} onChange={(e) => setMonthFilter(e.target.value)}>
                <option value="all">همه ماه‌ها</option>
                {JALALI_MONTHS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          <details className="rounded-xl border border-divider/70 bg-surface-2/40 px-3 py-2">
            <summary className="cursor-pointer text-[11px] font-semibold text-muted">
              فیلتر بازه زمانی دلخواه
            </summary>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <SmartDateField
                label="از تاریخ"
                value={fromDate ? isoToTs(fromDate) : null}
                onChange={(ts) => setFromDate(ts ? tsToIso(ts) : '')}
              />
              <SmartDateField
                label="تا تاریخ"
                value={toDate ? isoToTs(toDate) : null}
                onChange={(ts) => setToDate(ts ? tsToIso(ts) : '')}
              />
            </div>
          </details>

          {filteredEvents.length === 0 ? (
            <p className="py-6 text-center text-[11px] text-muted">هیچ عملیاتی با این فیلترها پیدا نشد.</p>
          ) : (
            <div className="space-y-2">
              {filteredEvents.map((ev) => (
                <EventRow
                  key={ev.id}
                  event={ev}
                  showDetails
                  onEdit={() => handleEditEvent(ev)}
                  onDelete={() => setConfirmDelete(ev)}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {/* ======================== تب گزارش ======================== */}
      {tab === 'reports' && (
        <div className="space-y-3">
          <div className={cn(hairlineCardClass, 'p-3 sm:p-4')}>
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-bold text-ink sm:text-sm">گزارش کل دوره</h2>
              <Badge tone="brand" className="text-[10px]">تخصیص: FIFO</Badge>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
              <MiniMetric label="کل تتر فروخته‌شده" value={fmtUsdt(fullReport.usdtSold)} />
              <MiniMetric
                label="میانگین نرخ فروش"
                value={
                  fullReport.weightedAvgSaleRateToman !== null
                    ? fmtTomanAmount(fullReport.weightedAvgSaleRateToman)
                    : '—'
                }
              />
              <MiniMetric label="مبلغ ناخالص فروش" value={fmtTomanAmount(fullReport.salesGrossToman)} />
              <MiniMetric label="کارمزد فروش" value={fmtTomanAmount(fullReport.salesFeesToman)} />
              <MiniMetric label="خالص فروش" value={fmtTomanAmount(fullReport.salesNetToman)} />
              <MiniMetric label="واریز موفق به بانک" value={fmtTomanAmount(fullReport.bankDepositedToman)} />
              <MiniMetric label="مانده ریالی صرافی" value={fmtTomanAmount(fullReport.endingExchangeToman)} />
              <MiniMetric label="مانده تتر صرافی" value={fmtUsdt(fullReport.endingUsdt)} />
            </div>
          </div>

          <div className={cn(hairlineCardClass, 'p-3 sm:p-4')}>
            <h2 className="mb-2.5 text-xs font-bold text-ink sm:text-sm">گزارش ماهانه</h2>
            {monthlyReports.length === 0 ? (
              <p className="py-4 text-center text-[11px] text-muted">داده‌ای برای گزارش ماهانه وجود ندارد.</p>
            ) : (
              <>
                <div className="space-y-2 md:hidden">
                  {monthlyReports.map((r) => (
                    <div key={r.key} className="rounded-xl border border-divider/80 bg-surface-2/40 p-2.5 text-[11px]">
                      <div className="flex items-center justify-between gap-2 border-b border-divider/70 pb-1.5">
                        <span className="font-bold text-ink">{toFaDigits(r.label)}</span>
                        <span className="whitespace-nowrap font-semibold tabular-nums text-sky-700 dark:text-sky-300">
                          مانده: {fmtUsdt(r.endingUsdt)}
                        </span>
                      </div>
                      <div className="mt-2 grid grid-cols-2 gap-1.5">
                        <span className="text-muted">فروش تتر:</span>
                        <span className="text-left font-semibold tabular-nums text-ink">{fmtUsdt(r.usdtSold)}</span>
                        <span className="text-muted">خالص فروش:</span>
                        <span className="text-left font-semibold tabular-nums text-ink">{fmtTomanAmount(r.salesNetToman)}</span>
                        <span className="text-muted">واریز به بانک:</span>
                        <span className="text-left font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                          {fmtTomanAmount(r.bankDepositedToman)}
                        </span>
                        <span className="text-muted">مانده ریالی:</span>
                        <span className="text-left font-semibold tabular-nums text-ink">
                          {fmtTomanAmount(r.endingExchangeToman)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full text-right text-xs">
                    <thead>
                      <tr className="border-b border-divider text-[11px] text-muted">
                        <th className="py-2 font-semibold">ماه</th>
                        <th className="py-2 font-semibold">فروش تتر</th>
                        <th className="py-2 font-semibold">میانگین نرخ</th>
                        <th className="py-2 font-semibold">خالص فروش</th>
                        <th className="py-2 font-semibold">واریز به بانک</th>
                        <th className="py-2 font-semibold">مانده ریالی</th>
                        <th className="py-2 font-semibold">مانده تتر</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-divider/60">
                      {monthlyReports.map((r) => (
                        <tr key={r.key}>
                          <td className="py-2 font-semibold text-ink">{toFaDigits(r.label)}</td>
                          <td className="whitespace-nowrap py-2 tabular-nums">{fmtUsdt(r.usdtSold)}</td>
                          <td className="whitespace-nowrap py-2 tabular-nums">
                            {r.weightedAvgSaleRateToman !== null
                              ? fmtTomanAmount(r.weightedAvgSaleRateToman)
                              : '—'}
                          </td>
                          <td className="whitespace-nowrap py-2 tabular-nums">{fmtTomanAmount(r.salesNetToman)}</td>
                          <td className="whitespace-nowrap py-2 font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                            {fmtTomanAmount(r.bankDepositedToman)}
                          </td>
                          <td className="whitespace-nowrap py-2 tabular-nums">{fmtTomanAmount(r.endingExchangeToman)}</td>
                          <td className="whitespace-nowrap py-2 font-semibold tabular-nums text-sky-700 dark:text-sky-300">
                            {fmtUsdt(r.endingUsdt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* ======================== تب تحلیل ======================== */}
      {tab === 'analytics' && <AnalyticsTab data={data} summary={summary} />}

      {/* مودال‌های عملیاتی */}
      <SaleSheet
        open={saleSheetOpen}
        onClose={() => {
          setSaleSheetOpen(false);
          setEditingSale(null);
        }}
        availableUsdt={summary.usdtBalance}
        editing={editingSale}
        onSave={(input, id) => {
          const res = id ? updateSale(id, input) : addSale(input);
          if (res.ok) showMsg('ok', id ? 'فروش تتر ویرایش شد.' : 'فروش تتر ثبت شد.');
          return res;
        }}
      />

      <TransferSheet
        open={transferSheetOpen}
        onClose={() => {
          setTransferSheetOpen(false);
          setEditingTransfer(null);
        }}
        availableToTransferToman={summary.availableToTransferToman}
        editing={editingTransfer}
        onSave={(input, id) => {
          const res = id ? updateTransfer(id, input) : addTransfer(input);
          if (res.ok) showMsg('ok', id ? 'انتقال بانکی ویرایش شد.' : 'انتقال بانکی ثبت شد.');
          return res;
        }}
      />

      <AddLotSheet
        open={lotSheetOpen}
        onClose={() => {
          setLotSheetOpen(false);
          setEditingLot(null);
        }}
        editing={editingLot}
        onSave={(input, id) => {
          const res = id ? updateUsdtLot(id, input) : addUsdtLot(input);
          if (res.ok) showMsg('ok', id ? 'ورود تتر ویرایش شد.' : 'تتر جدید به صندوق اضافه شد.');
          return res;
        }}
      />

      <Dialog
        open={!!confirmDelete}
        onClose={() => setConfirmDelete(null)}
        title="حذف رکورد"
        description="با حذف این رکورد، موجودی‌ها و محاسبات FIFO مجدداً به‌روزرسانی می‌شوند. اگر رکورد دیگری به آن وابسته باشد، سیستم از حذف جلوگیری می‌کند."
        footer={
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setConfirmDelete(null)} className="flex-1">
              انصراف
            </Button>
            <Button variant="destructive" onClick={handleConfirmDelete} className="flex-1">
              تایید و حذف
            </Button>
          </div>
        }
      >
        <p className="text-xs text-muted" dir="rtl">
          {confirmDelete ? `${confirmDelete.title} — ${fmtIsoJalali(confirmDelete.date)}` : ''}
        </p>
      </Dialog>

      <Dialog
        open={confirmResetOpen}
        onClose={() => setConfirmResetOpen(false)}
        title="بازنشانی کامل صندوق"
        description="همهٔ سوابق ثبت‌شده در صندوق حمایتی خانواده از این دستگاه پاک می‌شوند. پیشنهاد می‌شود ابتدا فایل پشتیبان دانلود کنید."
        footer={
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setConfirmResetOpen(false)} className="flex-1">
              انصراف
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                resetFund();
                setConfirmResetOpen(false);
              }}
              className="flex-1"
            >
              پاک‌کردن و شروع مجدد
            </Button>
          </div>
        }
      >
        <p className="text-xs text-muted" dir="rtl">
          این عملیات تاثیری روی دارایی‌های شخصی یا سایر بخش‌های دارینو ندارد.
        </p>
      </Dialog>
    </div>
  );
}

/* ======================== کامپوننت‌های داخلی کوچک و ظریف ======================== */

function KpiCard({
  title,
  value,
  sub,
  tone,
  icon,
  className
}: {
  title: string;
  value: string;
  sub: string;
  tone: 'sky' | 'violet' | 'emerald' | 'amber' | 'neutral';
  icon?: React.ReactNode;
  className?: string;
}) {
  const toneBorder: Record<typeof tone, string> = {
    sky: 'border-sky-200/70 dark:border-sky-500/20',
    violet: 'border-violet-200/70 dark:border-violet-500/20',
    emerald: 'border-emerald-200/70 dark:border-emerald-500/20',
    amber: 'border-amber-200/70 dark:border-amber-500/20',
    neutral: 'border-white/80 dark:border-white/10'
  };
  const toneText: Record<typeof tone, string> = {
    sky: 'text-sky-700 dark:text-sky-300',
    violet: 'text-violet-700 dark:text-violet-300',
    emerald: 'text-emerald-700 dark:text-emerald-300',
    amber: 'text-amber-700 dark:text-amber-300',
    neutral: 'text-ink'
  };

  return (
    <div
      className={cn(
        'min-w-0 rounded-2xl border bg-card/75 p-2.5 shadow-[0_1px_10px_rgba(15,23,42,0.03)] backdrop-blur-md sm:p-3',
        toneBorder[tone],
        className
      )}
    >
      <div className="flex items-center gap-1.5">
        {icon}
        <span className="truncate text-[10.5px] font-semibold text-muted sm:text-[11px]">{title}</span>
      </div>
      <div className={cn('mt-1 truncate whitespace-nowrap text-[12px] font-bold tabular-nums sm:text-[13px]', toneText[tone])}>
        {value}
      </div>
      <div className="mt-0.5 truncate text-[10px] text-subtle">{sub}</div>
    </div>
  );
}

function MiniMetric({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-xl bg-surface-2/60 p-2.5">
      <div className="truncate text-[10px] text-muted">{label}</div>
      <div className="mt-0.5 truncate whitespace-nowrap text-[11.5px] font-bold tabular-nums text-ink sm:text-xs">
        {value}
      </div>
    </div>
  );
}

function EventRow({
  event,
  showDetails = false,
  onEdit,
  onDelete
}: {
  event: HistoryEvent;
  showDetails?: boolean;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const badgeTone =
    event.type === 'sale'
      ? 'info'
      : event.type === 'transfer'
        ? event.status === 'completed'
          ? 'gain'
          : event.status === 'pending'
            ? 'warn'
            : 'loss'
        : 'brand';

  const badgeText =
    event.type === 'transfer' && event.status
      ? TRANSFER_STATUS_LABEL[event.status]
      : EVENT_TYPE_BADGE[event.type];

  return (
    <div className="rounded-xl border border-divider/70 bg-surface-2/35 p-2.5 transition-colors hover:bg-surface-2/60">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11.5px] font-bold text-ink sm:text-xs">{event.title}</span>
            <Badge tone={badgeTone} className="text-[10px]">
              {badgeText}
            </Badge>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10.5px] text-muted">
            <span className="tabular-nums">{fmtIsoJalali(event.date)}</span>
            <span aria-hidden>·</span>
            <span className="break-words">{event.subtitle}</span>
          </div>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-0.5">
          {event.usdtDelta !== 0 && (
            <span
              className={cn(
                'whitespace-nowrap text-[11px] font-bold tabular-nums sm:text-xs',
                event.usdtDelta > 0 ? 'text-violet-700 dark:text-violet-300' : 'text-sky-700 dark:text-sky-300'
              )}
            >
              {fmtUsdtSigned(event.usdtDelta)}
            </span>
          )}
          {event.type === 'sale' && event.rawSale && (
            <span className="whitespace-nowrap text-[11px] font-bold tabular-nums text-ink">
              {fmtTomanSigned(event.rawSale.netToman)}
            </span>
          )}
          {event.type === 'transfer' && event.rawTransfer && (
            <span
              className={cn(
                'whitespace-nowrap text-[11px] font-bold tabular-nums',
                event.status === 'completed'
                  ? 'text-emerald-700 dark:text-emerald-300'
                  : event.status === 'pending'
                    ? 'text-amber-700 dark:text-amber-300'
                    : 'text-negative'
              )}
            >
              {fmtTomanAmount(event.rawTransfer.depositedToman)}
            </span>
          )}
        </div>
      </div>

      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-divider/60 pt-1.5 text-[10px] text-muted">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
          {showDetails && event.rawSale && (
            <>
              <span className="whitespace-nowrap">ناخالص: {fmtTomanAmount(event.rawSale.grossToman)}</span>
              <span className="whitespace-nowrap">کارمزد: {fmtTomanAmount(event.rawSale.totalDeductionsToman)}</span>
              {event.rawSale.valuationDiffToman !== null && (
                <span className="whitespace-nowrap">اختلاف FIFO: {fmtTomanSigned(event.rawSale.valuationDiffToman)}</span>
              )}
            </>
          )}
          {showDetails && event.rawTransfer && (
            <>
              <span className="whitespace-nowrap">برداشت: {fmtTomanAmount(event.rawTransfer.withdrawnToman)}</span>
              {event.rawTransfer.bankFeeToman > 0 && (
                <span className="whitespace-nowrap">کارمزد: {fmtTomanAmount(event.rawTransfer.bankFeeToman)}</span>
              )}
            </>
          )}
          {showDetails && event.rawLot?.note && <span className="break-words">{event.rawLot.note}</span>}
          {showDetails && event.rawSale?.note && <span className="break-words">{event.rawSale.note}</span>}
          {showDetails && event.rawTransfer?.note && <span className="break-words">{event.rawTransfer.note}</span>}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={onEdit}
            className="inline-flex items-center gap-0.5 rounded-lg px-1.5 py-0.5 text-[10px] font-medium text-muted hover:bg-card hover:text-ink"
            aria-label="ویرایش"
          >
            <Edit2 className="h-3 w-3" />
            <span>ویرایش</span>
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="inline-flex items-center gap-0.5 rounded-lg px-1.5 py-0.5 text-[10px] font-medium text-muted hover:bg-negative/10 hover:text-negative"
            aria-label="حذف"
          >
            <Trash2 className="h-3 w-3" />
            <span>حذف</span>
          </button>
        </div>
      </div>
    </div>
  );
}
