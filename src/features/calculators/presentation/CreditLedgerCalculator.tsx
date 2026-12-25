/**
 * ماشین‌حساب «دفتر نسیه و چک (مدیریت مطالبات و ضرر خواب پول)» — گام چهارم در گروه کسب‌وکار.
 * - تمام ارقام با اعداد فارسی (toFaDigits) و چیدمان بهینه برای دسکتاپ و PWA موبایل
 * - ذخیره خودکار در localStorage مرورگر + دکمه «بازنشانی به نمونه»
 */
import { useEffect, useMemo, useState } from 'react';
import {
  AlertOctagon,
  Banknote,
  CalendarCheck2,
  CheckCircle2,
  Clock3,
  FileSpreadsheet,
  Phone,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  TrendingDown,
  Users
} from 'lucide-react';
import { Surface } from '@/shared/components/ui/GlassCard';
import { Field, Input } from '@/shared/components/ui/Input';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { SegmentedControl } from '@/shared/components/ui/SegmentedControl';
import { Metric, MetricGrid } from '@/shared/components/ui/FinancialValue';
import { Notice } from '@/shared/components/ui/StateViews';
import { cn } from '@/shared/lib/cn';
import { fmtTomanAmount, toEnDigits, toFaDigits } from '@/shared/utils/formatters';
import {
  DEFAULT_CREDIT_LEDGER_ITEMS,
  evaluateCreditLedger,
  getTodayJalaliString,
  type CreditLedgerItemInput,
  type EvaluatedLedgerRow,
  type LedgerRowStatus,
  type PaymentMethod
} from '@/features/calculators/domain';
import { ResultHero } from './StatCard';
import { numOr } from './parse';

type LedgerViewTab = 'ledger' | 'queue' | 'customers';
type StatusFilter = 'all' | 'open' | 'overdue' | 'due_today' | 'bounced' | 'settled';

const STORAGE_KEY = 'darino_credit_ledger_v1';

interface PersistedState {
  annualInflationPct: string;
  referenceDate: string;
  items: CreditLedgerItemInput[];
}

function groupFaDigits(raw: string): string {
  const en = toEnDigits(raw).replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '');
  if (en === '') return '';
  return toFaDigits(Number(en).toLocaleString('en-US'));
}

function groupFaDecimal(raw: string): string {
  const en = toEnDigits(raw)
    .replace(/[٫،/]/g, '.')
    .replace(/[^\d.]/g, '');
  const parts = en.split('.');
  const clean = parts.length > 1 ? `${parts[0]}.${parts.slice(1).join('')}` : en;
  return toFaDigits(clean);
}

const tomanExact = (v: number | null) =>
  v === null || !Number.isFinite(v) ? '—' : `${toFaDigits(Math.round(v).toLocaleString('en-US'))} تومان`;

const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  credit: 'نسیه',
  check: 'چک صیادی',
  promissory: 'سفته'
};

function statusBadge(row: EvaluatedLedgerRow) {
  switch (row.status) {
    case 'bounced':
      return (
        <Badge tone="loss">
          <AlertOctagon className="h-3 w-3" aria-hidden /> چک برگشتی
          {row.daysOverdue > 0 ? ` (${toFaDigits(row.daysOverdue)} روز)` : ''}
        </Badge>
      );
    case 'overdue':
      return (
        <Badge tone="loss">
          عقب‌افتاده · {toFaDigits(row.daysOverdue)} روز
        </Badge>
      );
    case 'due_today':
      return (
        <Badge tone="warn">
          <Clock3 className="h-3 w-3" aria-hidden /> امروز پیگیری کن
        </Badge>
      );
    case 'pending':
      return (
        <Badge tone="neutral">
          در انتظار ({toFaDigits(row.daysUntilDue)} روز)
        </Badge>
      );
    case 'settled':
      return (
        <Badge tone="gain">
          <CheckCircle2 className="h-3 w-3" aria-hidden /> تسویه
        </Badge>
      );
    case 'overpaid':
      return <Badge tone="warn" className="max-w-full whitespace-normal">بیش‌ازحد پرداخت شده</Badge>;
    default:
      return <Badge tone="loss" className="max-w-full whitespace-normal">تاریخ/مبلغ نامعتبر</Badge>;
  }
}

function loadInitialState(): PersistedState {
  const fallback: PersistedState = {
    annualInflationPct: '۸۰',
    referenceDate: '۱۴۰۵/۰۸/۱۹',
    items: DEFAULT_CREDIT_LEDGER_ITEMS
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    if (!Array.isArray(parsed.items)) return fallback;
    return {
      annualInflationPct: typeof parsed.annualInflationPct === 'string' ? parsed.annualInflationPct : fallback.annualInflationPct,
      referenceDate: typeof parsed.referenceDate === 'string' ? parsed.referenceDate : fallback.referenceDate,
      items: parsed.items
    };
  } catch {
    return fallback;
  }
}

export interface CreditLedgerIncomingInstallment {
  id: string;
  description: string;
  invoiceAmount: number;
  paidAmount: number;
  followUpDate?: string;
}

export function CreditLedgerCalculator({
  incomingInstallment
}: {
  incomingInstallment?: CreditLedgerIncomingInstallment | null;
} = {}) {
  const initial = useMemo(() => loadInitialState(), []);
  const [annualInflationPct, setAnnualInflationPct] = useState(initial.annualInflationPct);
  const [referenceDate, setReferenceDate] = useState(initial.referenceDate);
  const [items, setItems] = useState<CreditLedgerItemInput[]>(initial.items);

  const [viewTab, setViewTab] = useState<LedgerViewTab>('ledger');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [showAddForm, setShowAddForm] = useState(false);

  // فرم افزودن ردیف جدید
  const [newCustomer, setNewCustomer] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newMethod, setNewMethod] = useState<PaymentMethod>('check');
  const [newCheckNumber, setNewCheckNumber] = useState('');
  const [newBankName, setNewBankName] = useState('');
  const [newInvoiceAmount, setNewInvoiceAmount] = useState('');
  const [newPaidAmount, setNewPaidAmount] = useState('۰');
  const [newSaleDate, setNewSaleDate] = useState(initial.referenceDate);
  const [newFollowUpDate, setNewFollowUpDate] = useState('');

  // ویرایش سریع پرداخت جزئی
  const [editingPaidId, setEditingPaidId] = useState<string | null>(null);
  const [editingPaidValue, setEditingPaidValue] = useState('');
  const [appliedIncomingId, setAppliedIncomingId] = useState<string | null>(null);

  if (incomingInstallment && incomingInstallment.id !== appliedIncomingId) {
    setAppliedIncomingId(incomingInstallment.id);
    setItems((prev) => [
      {
        id: `inst-${incomingInstallment.id}`,
        customerName: 'مشتری قسطی (پیش‌نویس)',
        phone: '',
        description: incomingInstallment.description,
        paymentMethod: 'credit',
        invoiceAmount: Math.round(incomingInstallment.invoiceAmount),
        paidAmount: Math.round(incomingInstallment.paidAmount),
        saleDate: toEnDigits(referenceDate) || getTodayJalaliString(),
        followUpDate: incomingInstallment.followUpDate || toEnDigits(referenceDate) || getTodayJalaliString()
      },
      ...prev
    ]);
  }

  useEffect(() => {
    try {
      const payload: PersistedState = { annualInflationPct, referenceDate, items };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // نادیده گرفتن خطای ذخیره در مرورگرهای محدود
    }
  }, [annualInflationPct, referenceDate, items]);

  const result = useMemo(
    () =>
      evaluateCreditLedger({
        annualInflationPercent: numOr(annualInflationPct),
        referenceDate: toEnDigits(referenceDate),
        items
      }),
    [annualInflationPct, referenceDate, items]
  );

  const filteredRows = useMemo(() => {
    const q = toEnDigits(searchQuery).trim().toLowerCase();
    return result.rows.filter((r) => {
      if (statusFilter === 'open' && r.remainingAmount <= 0) return false;
      if (statusFilter === 'overdue' && r.status !== 'overdue' && r.status !== 'bounced') return false;
      if (statusFilter === 'due_today' && r.status !== 'due_today') return false;
      if (statusFilter === 'bounced' && r.status !== 'bounced') return false;
      if (statusFilter === 'settled' && r.status !== 'settled') return false;
      if (!q) return true;
      const hay = `${r.customerName} ${r.phone ?? ''} ${r.description ?? ''} ${r.checkNumber ?? ''} ${r.bankName ?? ''}`.toLowerCase();
      return hay.includes(q) || toEnDigits(hay).includes(q);
    });
  }, [result.rows, searchQuery, statusFilter]);

  function handleAddRow(e: React.FormEvent) {
    e.preventDefault();
    const inv = numOr(newInvoiceAmount);
    if (!newCustomer.trim() || inv <= 0) return;
    const paid = numOr(newPaidAmount);
    const id = `row-${Date.now()}`;
    const next: CreditLedgerItemInput = {
      id,
      customerName: newCustomer.trim(),
      phone: toEnDigits(newPhone).trim(),
      description: newDesc.trim(),
      paymentMethod: newMethod,
      checkNumber: newMethod === 'check' ? newCheckNumber.trim() : undefined,
      bankName: newMethod === 'check' ? newBankName.trim() : undefined,
      bounced: false,
      invoiceAmount: inv,
      paidAmount: Math.max(0, paid),
      saleDate: toEnDigits(newSaleDate) || result.referenceDate,
      followUpDate: toEnDigits(newFollowUpDate) || result.referenceDate
    };
    setItems((prev) => [next, ...prev]);
    setNewCustomer('');
    setNewPhone('');
    setNewDesc('');
    setNewCheckNumber('');
    setNewBankName('');
    setNewInvoiceAmount('');
    setNewPaidAmount('۰');
    setNewFollowUpDate('');
    setShowAddForm(false);
  }

  function handleSettle(id: string) {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, paidAmount: item.invoiceAmount, bounced: false } : item))
    );
  }

  function handleToggleBounced(id: string) {
    setItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, bounced: !item.bounced } : item))
    );
  }

  function handleDelete(id: string) {
    setItems((prev) => prev.filter((item) => item.id !== id));
  }

  function handleSavePaidEdit(id: string) {
    const val = Math.max(0, numOr(editingPaidValue));
    setItems((prev) => prev.map((item) => (item.id === id ? { ...item, paidAmount: val } : item)));
    setEditingPaidId(null);
  }

  function handleResetSample() {
    setAnnualInflationPct('۸۰');
    setReferenceDate('۱۴۰۵/۰۸/۱۹');
    setItems(DEFAULT_CREDIT_LEDGER_ITEMS);
    setSearchQuery('');
    setStatusFilter('all');
  }

  const urgentCount = result.overdueCount + result.bouncedCount + result.dueTodayCount;

  return (
    <div className="space-y-4">
      {/* نوار معرفی و تنظیمات سراسری */}
      <Surface className="space-y-3 border-divider/85 p-3.5 sm:p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-ink sm:text-sm">دفتر نسیه، چک و ضرر خواب پول</p>
            <p className="mt-0.5 text-xs leading-5 text-muted">
              پیگیری سررسید نسیه‌ها و چک‌ها، فهرست تماس‌های امروز و حساب کردن افت ارزش پول طلب‌ها بر اثر تورم.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setReferenceDate(toFaDigits(getTodayJalaliString()))}
            >
              <CalendarCheck2 className="h-3.5 w-3.5" aria-hidden />
              تاریخ امروز سیستم
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={handleResetSample}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden />
              بازنشانی به نمونه
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 border-t border-divider/60 pt-3 sm:grid-cols-3">
          <Field label="تورم سالانه (برای محاسبه خواب پول)" hint="مثلاً ۸۰٪">
            <Input
              dir="ltr"
              inputMode="decimal"
              value={annualInflationPct}
              onChange={(e) => setAnnualInflationPct(groupFaDecimal(e.target.value))}
              suffix="٪"
            />
          </Field>
          <Field label="تاریخ امروز (برای حساب تأخیر)" hint="مثلاً ۱۴۰۵/۰۸/۱۹">
            <Input
              dir="ltr"
              value={referenceDate}
              placeholder="۱۴۰۵/۰۸/۱۹"
              onChange={(e) => setReferenceDate(toFaDigits(e.target.value))}
            />
          </Field>
          <div className="flex items-end">
            <Button
              type="button"
              variant="primary"
              className="w-full"
              onClick={() => setShowAddForm((v) => !v)}
            >
              <Plus className="h-4 w-4" aria-hidden />
              {showAddForm ? 'بستن فرم ثبت فاکتور' : 'ثبت فاکتور نسیه یا چک جدید'}
            </Button>
          </div>
        </div>
      </Surface>

      {/* فرم افزودن فاکتور / چک */}
      {showAddForm && (
        <Surface className="space-y-3 border-accent/35 bg-accent/[0.03] p-4">
          <p className="text-xs font-extrabold text-ink">افزودن ردیف جدید به دفتر</p>
          <form onSubmit={handleAddRow} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Field label="نام مشتری *">
                <Input
                  value={newCustomer}
                  placeholder="مثلاً آقای حسینی"
                  onChange={(e) => setNewCustomer(e.target.value)}
                  required
                />
              </Field>
              <Field label="شماره تماس">
                <Input
                  dir="ltr"
                  inputMode="tel"
                  value={newPhone}
                  placeholder="۰۹۱۲۱۲۳۴۵۶۷"
                  onChange={(e) => setNewPhone(toFaDigits(e.target.value))}
                />
              </Field>
              <Field label="شرح کالا / فاکتور">
                <Input
                  value={newDesc}
                  placeholder="مثلاً ۱۰ کارتن کالا"
                  onChange={(e) => setNewDesc(e.target.value)}
                />
              </Field>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
              <Field label="نوع تسویه">
                <SegmentedControl<PaymentMethod>
                  label="نوع تسویه"
                  size="sm"
                  fill
                  value={newMethod}
                  onChange={setNewMethod}
                  options={[
                    { value: 'credit', label: 'نسیه' },
                    { value: 'check', label: 'چک صیادی' },
                    { value: 'promissory', label: 'سفته' }
                  ]}
                />
              </Field>
              <Field label="مبلغ کل فاکتور *">
                <Input
                  dir="ltr"
                  inputMode="numeric"
                  value={newInvoiceAmount}
                  placeholder="۰"
                  onChange={(e) => setNewInvoiceAmount(groupFaDigits(e.target.value))}
                  suffix="تومان"
                  required
                />
              </Field>
              <Field label="پرداخت‌شده تا الان">
                <Input
                  dir="ltr"
                  inputMode="numeric"
                  value={newPaidAmount}
                  placeholder="۰"
                  onChange={(e) => setNewPaidAmount(groupFaDigits(e.target.value))}
                  suffix="تومان"
                />
              </Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label="تاریخ فروش">
                  <Input
                    dir="ltr"
                    value={newSaleDate}
                    placeholder="۱۴۰۵/۰۸/۱۹"
                    onChange={(e) => setNewSaleDate(toFaDigits(e.target.value))}
                  />
                </Field>
                <Field label="سررسید / پیگیری">
                  <Input
                    dir="ltr"
                    value={newFollowUpDate}
                    placeholder="۱۴۰۵/۰۹/۱۹"
                    onChange={(e) => setNewFollowUpDate(toFaDigits(e.target.value))}
                  />
                </Field>
              </div>
            </div>

            {newMethod === 'check' && (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="شماره چک / صیادی">
                  <Input
                    dir="ltr"
                    value={newCheckNumber}
                    placeholder="مثلاً ۴۸۲۹۱۰"
                    onChange={(e) => setNewCheckNumber(toFaDigits(e.target.value))}
                  />
                </Field>
                <Field label="نام بانک">
                  <Input
                    value={newBankName}
                    placeholder="مثلاً ملت، ملی، سامان"
                    onChange={(e) => setNewBankName(e.target.value)}
                  />
                </Field>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setShowAddForm(false)}>
                انصراف
              </Button>
              <Button type="submit" variant="primary" size="sm">
                ثبت در دفتر
              </Button>
            </div>
          </form>
        </Surface>
      )}

      {/* کارت‌های KPI بالا */}
      <ResultHero
        label={`کل طلب باز از مشتری‌ها (مبنا: ${toFaDigits(result.referenceDate)})`}
        value={<span className="text-accent">{tomanExact(result.totalReceivable)}</span>}
        sub={
          <>
            چک‌ها: <span className="font-bold text-ink">{fmtTomanAmount(result.checkRemainingAmount)}</span>
            {' · '}
            نسیه و سفته: <span className="font-bold text-ink">{fmtTomanAmount(result.creditRemainingAmount)}</span>
            {' · '}
            ارزش واقعی طلب به پول روز فروش:{' '}
            <span className="font-bold text-ink">{tomanExact(result.totalRealPresentValueToday)}</span>
          </>
        }
      >
        <MetricGrid cols={4} className="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          <Metric
            label="پیگیری امروز"
            value={`${toFaDigits(result.dueTodayCount)} فاکتور`}
            sub={`مبلغ: ${fmtTomanAmount(result.dueTodayAmount)}`}
          />
          <Metric
            label="عقب‌افتاده"
            value={
              <span className={result.overdueCount > 0 ? 'text-negative' : 'text-positive'}>
                {toFaDigits(result.overdueCount)} فاکتور
              </span>
            }
            sub={`مبلغ: ${fmtTomanAmount(result.overdueAmount)}`}
          />
          <Metric
            label="چک برگشتی"
            value={
              <span className={result.bouncedCount > 0 ? 'text-negative' : 'text-ink'}>
                {toFaDigits(result.bouncedCount)} چک
              </span>
            }
            sub={`مبلغ: ${fmtTomanAmount(result.bouncedAmount)}`}
          />
          <Metric
            label="هزینه جایگزینی اضافی تا امروز"
            value={
              <span className="num-ltr text-negative"><span dir="rtl" className="persian-amount inline-flex items-baseline gap-1 whitespace-nowrap"><bdi dir="ltr" className="num-ltr">{tomanExact(result.totalReplacementCostExtraSoFar).replace(/ تومان$/, '')}</bdi>{tomanExact(result.totalReplacementCostExtraSoFar).endsWith(' تومان') && <span className="text-[0.76em] font-medium opacity-80">تومان</span>}</span></span>
            }
            sub={`کاهش قدرت خرید فعلی: ${fmtTomanAmount(result.totalPurchasingPowerLossSoFar)}`}
          />
        </MetricGrid>
      </ResultHero>

      {/* زیرتب‌های ۳گانه: دفتر نسیه و چک | پیگیری امروز | جمع هر مشتری */}
      <SegmentedControl<LedgerViewTab>
        label="نمای دفتر نسیه و چک"
        size="sm"
        value={viewTab}
        onChange={setViewTab}
        options={[
          { value: 'ledger', label: `دفتر نسیه و چک (${toFaDigits(result.rows.length)})` },
          { value: 'queue', label: `پیگیری امروز (${toFaDigits(urgentCount)})` },
          { value: 'customers', label: `جمع هر مشتری (${toFaDigits(result.customerSummaries.length)})` }
        ]}
      />

      {/* نمای ۱: دفتر کل فاکتورها و چک‌ها */}
      {viewTab === 'ledger' && (
        <Surface className="space-y-3 p-4 md:p-5">
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" aria-hidden />
              <Input
                value={searchQuery}
                placeholder="جستجوی مشتری، کالا، شماره چک..."
                className="pr-8"
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['all', 'همه'],
                  ['open', 'باز'],
                  ['overdue', 'عقب‌افتاده'],
                  ['due_today', 'امروز'],
                  ['bounced', 'برگشتی'],
                  ['settled', 'تسویه']
                ] as [StatusFilter, string][]
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setStatusFilter(key)}
                  className={cn(
                    'rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition',
                    statusFilter === key
                      ? 'border-accent bg-accent/15 text-accent'
                      : 'border-divider/70 bg-surface-2/40 text-muted hover:text-ink'
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {filteredRows.length === 0 ? (
            <Notice tone="info">هیچ فاکتور یا چکی با این فیلتر پیدا نشد.</Notice>
          ) : (
            <>
              {/* کارت‌های موبایل PWA */}
              <ul className="space-y-2.5 md:hidden">
                {filteredRows.map((row) => (
                  <li
                    key={row.id}
                    className="space-y-2 rounded-xl border border-divider/80 bg-surface-2/30 p-3 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-ink">{row.customerName}</p>
                        <p className="mt-0.5 text-[11px] text-muted">
                          {row.description || 'بدون شرح'} · {PAYMENT_LABEL[row.paymentMethod]}
                          {row.checkNumber ? ` (${toFaDigits(row.checkNumber)} ${row.bankName ?? ''})` : ''}
                        </p>
                      </div>
                      {statusBadge(row)}
                    </div>

                    <div className="grid grid-cols-2 gap-2 border-y border-divider/50 py-2 text-[11px]">
                      <div>
                        <span className="text-muted">مانده طلب: </span>
                        <span className="font-bold text-ink">{tomanExact(row.remainingAmount)}</span>
                      </div>
                      <div>
                        <span className="text-muted">ضرر خواب پول: </span>
                        <span className="font-bold text-negative">{tomanExact(row.inflationLossSoFar)}</span>
                      </div>
                      <div>
                        <span className="text-muted">فروش: </span>
                        <span>{toFaDigits(row.saleDate)}</span>
                      </div>
                      <div>
                        <span className="text-muted">پیگیری: </span>
                        <span>{toFaDigits(row.followUpDate)}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      {row.phone ? (
                        <a
                          href={`tel:${toEnDigits(row.phone)}`}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent"
                        >
                          <Phone className="h-3 w-3" aria-hidden />
                          {toFaDigits(row.phone)}
                        </a>
                      ) : (
                        <span />
                      )}
                      <div className="flex items-center gap-1.5">
                        {row.remainingAmount > 0 && (
                          <Button type="button" variant="outline" size="sm" onClick={() => handleSettle(row.id)}>
                            تسویه
                          </Button>
                        )}
                        {row.paymentMethod === 'check' && row.remainingAmount > 0 && (
                          <Button type="button" variant="outline" size="sm" onClick={() => handleToggleBounced(row.id)}>
                            {row.bounced ? 'رفع برگشت' : 'برگشتی'}
                          </Button>
                        )}
                        <Button type="button" variant="outline" size="sm" onClick={() => handleDelete(row.id)}>
                          <Trash2 className="h-3.5 w-3.5 text-negative" aria-hidden />
                        </Button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>

              {/* جدول دسکتاپ */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-divider text-right text-[11px] font-bold text-muted">
                      <th className="py-2 pe-3">مشتری / تماس</th>
                      <th className="py-2 pe-3">شرح و نوع</th>
                      <th className="py-2 pe-3">فاکتور / پرداخت</th>
                      <th className="py-2 pe-3">مانده</th>
                      <th className="py-2 pe-3">فروش / پیگیری</th>
                      <th className="py-2 pe-3">وضعیت</th>
                      <th className="py-2 pe-3">ضرر خواب پول</th>
                      <th className="py-2">عملیات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-divider/60">
                    {filteredRows.map((row) => (
                      <tr key={row.id} className="hover:bg-surface-2/30">
                        <td className="py-2.5 pe-3">
                          <p className="font-bold text-ink">{row.customerName}</p>
                          {row.phone && <p className="mt-0.5 text-[11px] text-muted">{toFaDigits(row.phone)}</p>}
                        </td>
                        <td className="py-2.5 pe-3">
                          <p className="text-ink">{row.description || '—'}</p>
                          <p className="mt-0.5 text-[11px] text-muted">
                            {PAYMENT_LABEL[row.paymentMethod]}
                            {row.checkNumber ? ` · ش ${toFaDigits(row.checkNumber)}` : ''}
                            {row.bankName ? ` (${row.bankName})` : ''}
                          </p>
                        </td>
                        <td className="py-2.5 pe-3">
                          <p className="text-ink">{tomanExact(row.invoiceAmount)}</p>
                          {editingPaidId === row.id ? (
                            <div className="mt-1 flex items-center gap-1">
                              <Input
                                dir="ltr"
                                inputMode="numeric"
                                value={editingPaidValue}
                                className="h-7 w-28 text-[11px]"
                                onChange={(e) => setEditingPaidValue(groupFaDigits(e.target.value))}
                              />
                              <Button type="button" variant="primary" size="sm" onClick={() => handleSavePaidEdit(row.id)}>
                                ثبت
                              </Button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPaidId(row.id);
                                setEditingPaidValue(toFaDigits(row.paidAmount.toLocaleString('en-US')));
                              }}
                              className="mt-0.5 text-[11px] text-accent hover:underline"
                            >
                              پرداخت: {tomanExact(row.paidAmount)} (ویرایش)
                            </button>
                          )}
                        </td>
                        <td className="py-2.5 pe-3 font-bold text-ink">{tomanExact(row.remainingAmount)}</td>
                        <td className="py-2.5 pe-3 text-[11px] text-muted">
                          <p>فروش: {toFaDigits(row.saleDate)}</p>
                          <p>پیگیری: {toFaDigits(row.followUpDate)}</p>
                        </td>
                        <td className="py-2.5 pe-3">{statusBadge(row)}</td>
                        <td className="py-2.5 pe-3">
                          <p className={cn('font-bold', row.inflationLossSoFar > 0 ? 'text-negative' : 'text-muted')}>
                            {tomanExact(row.inflationLossSoFar)}
                          </p>
                          {row.projectedTotalInflationLoss > row.inflationLossSoFar && (
                            <p className="mt-0.5 text-[10px] text-muted">
                              تا سررسید: {fmtTomanAmount(row.projectedTotalInflationLoss)}
                            </p>
                          )}
                        </td>
                        <td className="py-2.5">
                          <div className="flex items-center gap-1">
                            {row.remainingAmount > 0 && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                title="تسویه کامل"
                                onClick={() => handleSettle(row.id)}
                              >
                                <Banknote className="h-3.5 w-3.5 text-positive" aria-hidden />
                              </Button>
                            )}
                            {row.paymentMethod === 'check' && row.remainingAmount > 0 && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                title={row.bounced ? 'رفع برگشت چک' : 'ثبت چک برگشتی'}
                                onClick={() => handleToggleBounced(row.id)}
                              >
                                <AlertOctagon
                                  className={cn('h-3.5 w-3.5', row.bounced ? 'text-negative' : 'text-muted')}
                                  aria-hidden
                                />
                              </Button>
                            )}
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              title="حذف ردیف"
                              onClick={() => handleDelete(row.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-negative" aria-hidden />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </Surface>
      )}

      {/* نمای ۲: صف پیگیری امروز */}
      {viewTab === 'queue' && (
        <Surface className="space-y-3 p-4 md:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
              <TrendingDown className="h-4 w-4 text-negative" aria-hidden />
              صف پیگیری امروز (به ترتیب اولویت و بیشترین تأخیر)
            </h3>
            <Badge tone="neutral">
              جمع صف: {tomanExact(result.todayFollowUps.reduce((s, r) => s + r.remainingAmount, 0))}
            </Badge>
          </div>

          {result.todayFollowUps.length === 0 ? (
            <Notice tone="info">امروز هیچ فاکتور سررسیدشده یا عقب‌افتاده‌ای برای پیگیری وجود ندارد.</Notice>
          ) : (
            <div className="space-y-2.5">
              {result.todayFollowUps.map((row, idx) => (
                <div
                  key={row.id}
                  className="flex flex-col gap-3 rounded-xl border border-divider/80 bg-surface-2/30 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-accent/15 text-[11px] font-bold text-accent">
                        {toFaDigits(idx + 1)}
                      </span>
                      <span className="text-sm font-bold text-ink">{row.customerName}</span>
                      {statusBadge(row)}
                      <span className="text-[11px] text-muted">
                        {PAYMENT_LABEL[row.paymentMethod]}
                        {row.checkNumber ? ` · ش ${toFaDigits(row.checkNumber)}` : ''}
                      </span>
                    </div>
                    <p className="text-xs text-muted">
                      {row.description || 'بدون شرح'} · تاریخ پیگیری: {toFaDigits(row.followUpDate)} · ضرر خواب پول:{' '}
                      <span className="font-semibold text-negative">{tomanExact(row.inflationLossSoFar)}</span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                    <div className="text-end">
                      <p className="text-sm font-extrabold text-ink">{tomanExact(row.remainingAmount)}</p>
                    </div>
                    {row.phone && (
                      <a
                        href={`tel:${toEnDigits(row.phone)}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-accent/35 bg-accent/10 px-2.5 py-1.5 text-xs font-semibold text-accent hover:bg-accent/15"
                      >
                        <Phone className="h-3.5 w-3.5" aria-hidden />
                        {toFaDigits(row.phone)}
                      </a>
                    )}
                    <Button type="button" variant="outline" size="sm" onClick={() => handleSettle(row.id)}>
                      <CheckCircle2 className="h-3.5 w-3.5 text-positive" aria-hidden />
                      ثبت تسویه
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Surface>
      )}

      {/* نمای ۳: جمع هر مشتری */}
      {viewTab === 'customers' && (
        <Surface className="space-y-3 p-4 md:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
              <Users className="h-4 w-4 text-accent" aria-hidden />
              خلاصه حساب هر مشتری (مرتب‌شده بر اساس بیشترین بدهی)
            </h3>
            <span className="flex items-center gap-1 text-xs text-muted">
              <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden />
              {toFaDigits(result.customerSummaries.length)} مشتری
            </span>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {result.customerSummaries.map((c) => (
              <div
                key={c.key}
                className="space-y-2 rounded-xl border border-divider/80 bg-surface-2/30 p-3.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-sm font-bold text-ink">{c.customerName}</p>
                    <p className="mt-0.5 text-[11px] text-muted">
                      {c.phones.length > 0 ? c.phones.map((p) => toFaDigits(p)).join(' · ') : 'شماره ثبت نشده'}
                    </p>
                  </div>
                  <div className="text-end">
                    <p className="text-sm font-extrabold text-accent">{tomanExact(c.totalRemainingAmount)}</p>
                    <p className="text-[10px] text-muted">مانده طلب</p>
                  </div>
                </div>

                {c.hasMultiplePhones && (
                  <Notice tone="warn">
                    برای این نام بیش از یک شماره تماس ثبت شده؛ اگر دو مشتری هم‌نام هستند، نام یکی را با پسوند مشخص کنید.
                  </Notice>
                )}

                <div className="grid grid-cols-3 gap-2 border-t border-divider/50 pt-2 text-[11px]">
                  <div>
                    <span className="text-muted">فاکتورها: </span>
                    <span className="font-bold text-ink">
                      {toFaDigits(c.invoiceCount)} ({toFaDigits(c.openCount)} باز)
                    </span>
                  </div>
                  <div>
                    <span className="text-muted">عقب‌افتاده: </span>
                    <span className={cn('font-bold', c.overdueCount > 0 ? 'text-negative' : 'text-ink')}>
                      {toFaDigits(c.overdueCount)}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted">خواب پول: </span>
                    <span className="font-bold text-negative">{fmtTomanAmount(c.totalInflationLossSoFar)}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Surface>
      )}
    </div>
  );
}
