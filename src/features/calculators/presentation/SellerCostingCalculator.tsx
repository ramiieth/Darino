/**
 * ماشین‌حساب «بهای تمام‌شده فروشنده و COGS» — همهٔ محاسبات در domain/sellerCosting؛
 * این فایل فقط نمایش ساده، روان و قابل تفکیک بین «بهای تمام‌شده هر کالا» و «COGS دوره‌ای» است.
 */
import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calculator,
  PackageCheck,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  TrendingUp
} from 'lucide-react';
import { Surface } from '@/shared/components/ui/GlassCard';
import { Field, Input } from '@/shared/components/ui/Input';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { Metric, MetricGrid } from '@/shared/components/ui/FinancialValue';
import { Notice } from '@/shared/components/ui/StateViews';
import { cn } from '@/shared/lib/cn';
import { toEnDigits, toFaDigits } from '@/shared/utils/formatters';
import {
  DEFAULT_SELLER_COSTING_PRODUCTS,
  DEFAULT_SELLER_COSTING_ROUND_STEP,
  DEFAULT_SELLER_PERIOD_COGS,
  evaluateSellerCostingProducts,
  evaluateSellerPeriodCogs,
  type SellerCostingProductInput
} from '@/features/calculators/domain';
import { ResultHero } from './StatCard';
import { numOr } from './parse';

const STORAGE_KEY = 'darino_seller_costing_v1';

interface PersistedSellerCostingState {
  roundStep: number;
  products: SellerCostingProductInput[];
  beginningInventory: string;
  periodPurchases: string;
  purchaseFreight: string;
  purchaseReturns: string;
  purchaseDiscounts: string;
  endingInventory: string;
  periodRevenue: string;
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

const tomanSigned = (v: number | null) => {
  if (v === null || !Number.isFinite(v)) return '—';
  const rounded = Math.round(v);
  const absFa = toFaDigits(Math.abs(rounded).toLocaleString('en-US'));
  if (rounded > 0) return `+${absFa} تومان`;
  if (rounded < 0) return `-${absFa} تومان`;
  return '۰ تومان';
};

const faPct = (v: number | null, digits = 1) => {
  if (v === null || !Number.isFinite(v)) return '—';
  const rounded = Number(v.toFixed(digits));
  const absFa = toFaDigits(Math.abs(rounded).toLocaleString('en-US', { maximumFractionDigits: digits }));
  if (rounded < 0) return `-${absFa}٪`;
  return `${absFa}٪`;
};

function TomanUnitSpan({ text, className }: { text: string; className?: string }) {
  const hasUnit = text.endsWith(' تومان');
  const numPart = hasUnit ? text.replace(/ تومان$/, '') : text;
  return (
    <span className={cn('num-ltr', className)}>
      <span dir="rtl" className="persian-amount inline-flex items-baseline gap-1 whitespace-nowrap">
        <bdi dir="ltr" className="num-ltr">{numPart}</bdi>
        {hasUnit && <span className="text-[0.76em] font-medium opacity-80">تومان</span>}
      </span>
    </span>
  );
}

function loadInitialState(): PersistedSellerCostingState {
  const fallback: PersistedSellerCostingState = {
    roundStep: DEFAULT_SELLER_COSTING_ROUND_STEP,
    products: DEFAULT_SELLER_COSTING_PRODUCTS,
    beginningInventory: groupFaDigits(String(DEFAULT_SELLER_PERIOD_COGS.beginningInventory)),
    periodPurchases: groupFaDigits(String(DEFAULT_SELLER_PERIOD_COGS.periodPurchases)),
    purchaseFreight: groupFaDigits(String(DEFAULT_SELLER_PERIOD_COGS.purchaseFreight)),
    purchaseReturns: groupFaDigits(String(DEFAULT_SELLER_PERIOD_COGS.purchaseReturns)),
    purchaseDiscounts: groupFaDigits(String(DEFAULT_SELLER_PERIOD_COGS.purchaseDiscounts)),
    endingInventory: groupFaDigits(String(DEFAULT_SELLER_PERIOD_COGS.endingInventory)),
    periodRevenue: ''
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedSellerCostingState>;
    if (!Array.isArray(parsed.products)) return fallback;
    return {
      roundStep: typeof parsed.roundStep === 'number' ? parsed.roundStep : fallback.roundStep,
      products: parsed.products,
      beginningInventory:
        typeof parsed.beginningInventory === 'string' ? parsed.beginningInventory : fallback.beginningInventory,
      periodPurchases:
        typeof parsed.periodPurchases === 'string' ? parsed.periodPurchases : fallback.periodPurchases,
      purchaseFreight:
        typeof parsed.purchaseFreight === 'string' ? parsed.purchaseFreight : fallback.purchaseFreight,
      purchaseReturns:
        typeof parsed.purchaseReturns === 'string' ? parsed.purchaseReturns : fallback.purchaseReturns,
      purchaseDiscounts:
        typeof parsed.purchaseDiscounts === 'string' ? parsed.purchaseDiscounts : fallback.purchaseDiscounts,
      endingInventory:
        typeof parsed.endingInventory === 'string' ? parsed.endingInventory : fallback.endingInventory,
      periodRevenue: typeof parsed.periodRevenue === 'string' ? parsed.periodRevenue : fallback.periodRevenue
    };
  } catch {
    return fallback;
  }
}

export interface SellerCostingHandoffItem {
  id: string;
  name: string;
  unitCost: number;
  suggestedPrice?: number;
}

export function SellerCostingCalculator({
  onSendToPricing,
  onSendToInstallment
}: {
  onSendToPricing?: (item: SellerCostingHandoffItem) => void;
  onSendToInstallment?: (item: SellerCostingHandoffItem) => void;
} = {}) {
  const initial = useMemo(() => loadInitialState(), []);
  const [roundStep, setRoundStep] = useState<number>(initial.roundStep);
  const [products, setProducts] = useState<SellerCostingProductInput[]>(initial.products);

  // بخش دوم: محاسبه دوره‌ای COGS
  const [beginningInventory, setBeginningInventory] = useState(initial.beginningInventory);
  const [periodPurchases, setPeriodPurchases] = useState(initial.periodPurchases);
  const [purchaseFreight, setPurchaseFreight] = useState(initial.purchaseFreight);
  const [purchaseReturns, setPurchaseReturns] = useState(initial.purchaseReturns);
  const [purchaseDiscounts, setPurchaseDiscounts] = useState(initial.purchaseDiscounts);
  const [endingInventory, setEndingInventory] = useState(initial.endingInventory);
  const [periodRevenue, setPeriodRevenue] = useState(initial.periodRevenue);

  const [searchQuery, setSearchQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);

  // فرم افزودن کالا
  const [newName, setNewName] = useState('');
  const [newUnitBuyPrice, setNewUnitBuyPrice] = useState('');
  const [newPurchasedQty, setNewPurchasedQty] = useState('');
  const [newReturnedQty, setNewReturnedQty] = useState('۰');
  const [newShippingCost, setNewShippingCost] = useState('۰');
  const [newOtherCosts, setNewOtherCosts] = useState('۰');
  const [newPurchaseDiscount, setNewPurchaseDiscount] = useState('۰');
  const [newProfitPct, setNewProfitPct] = useState('۳۰');
  const [newReplacementCost, setNewReplacementCost] = useState('');

  useEffect(() => {
    try {
      const payload: PersistedSellerCostingState = {
        roundStep,
        products,
        beginningInventory,
        periodPurchases,
        purchaseFreight,
        purchaseReturns,
        purchaseDiscounts,
        endingInventory,
        periodRevenue
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // نادیده گرفتن خطای ذخیره
    }
  }, [
    roundStep,
    products,
    beginningInventory,
    periodPurchases,
    purchaseFreight,
    purchaseReturns,
    purchaseDiscounts,
    endingInventory,
    periodRevenue
  ]);

  const summary = useMemo(
    () => evaluateSellerCostingProducts(products, roundStep),
    [products, roundStep]
  );

  const periodCogs = useMemo(
    () =>
      evaluateSellerPeriodCogs({
        beginningInventory: numOr(beginningInventory),
        periodPurchases: numOr(periodPurchases),
        purchaseFreight: numOr(purchaseFreight),
        purchaseReturns: numOr(purchaseReturns),
        purchaseDiscounts: numOr(purchaseDiscounts),
        endingInventory: numOr(endingInventory),
        periodRevenue: periodRevenue.trim() === '' ? null : numOr(periodRevenue)
      }),
    [
      beginningInventory,
      periodPurchases,
      purchaseFreight,
      purchaseReturns,
      purchaseDiscounts,
      endingInventory,
      periodRevenue
    ]
  );

  const filteredRows = useMemo(() => {
    const q = toEnDigits(searchQuery).trim().toLowerCase();
    if (!q) return summary.rows;
    return summary.rows.filter((r) => r.name.toLowerCase().includes(q));
  }, [summary.rows, searchQuery]);

  function handleAddProduct(e: React.FormEvent) {
    e.preventDefault();
    const buy = numOr(newUnitBuyPrice);
    const qty = numOr(newPurchasedQty);
    if (!newName.trim() || buy <= 0 || qty <= 0) return;

    setProducts((prev) => [
      ...prev,
      {
        id: `sc-${Date.now()}`,
        name: newName.trim(),
        unitBuyPrice: buy,
        purchasedQty: qty,
        returnedQty: numOr(newReturnedQty),
        shippingCost: numOr(newShippingCost),
        otherCosts: numOr(newOtherCosts),
        purchaseDiscount: numOr(newPurchaseDiscount),
        desiredProfitPercent: numOr(newProfitPct),
        ...(numOr(newReplacementCost) > 0 ? { replacementUnitCost: numOr(newReplacementCost) } : {})
      }
    ]);
    setNewName('');
    setNewUnitBuyPrice('');
    setNewPurchasedQty('');
    setNewReturnedQty('۰');
    setNewShippingCost('۰');
    setNewOtherCosts('۰');
    setNewPurchaseDiscount('۰');
    setNewProfitPct('۳۰');
    setNewReplacementCost('');
    setShowAddForm(false);
  }

  function handleDeleteProduct(id: string) {
    setProducts((prev) => prev.filter((p) => p.id !== id));
  }

  function handleResetSample() {
    setRoundStep(DEFAULT_SELLER_COSTING_ROUND_STEP);
    setProducts(DEFAULT_SELLER_COSTING_PRODUCTS);
    setBeginningInventory(groupFaDigits(String(DEFAULT_SELLER_PERIOD_COGS.beginningInventory)));
    setPeriodPurchases(groupFaDigits(String(DEFAULT_SELLER_PERIOD_COGS.periodPurchases)));
    setPurchaseFreight(groupFaDigits(String(DEFAULT_SELLER_PERIOD_COGS.purchaseFreight)));
    setPurchaseReturns(groupFaDigits(String(DEFAULT_SELLER_PERIOD_COGS.purchaseReturns)));
    setPurchaseDiscounts(groupFaDigits(String(DEFAULT_SELLER_PERIOD_COGS.purchaseDiscounts)));
    setEndingInventory(groupFaDigits(String(DEFAULT_SELLER_PERIOD_COGS.endingInventory)));
    setPeriodRevenue('');
    setSearchQuery('');
  }

  return (
    <div className="space-y-4">
      {/* نوار معرفی بخش اول و دکمه‌های کنترل */}
      <Surface className="space-y-3.5 border-divider/85 p-3.5 sm:p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-ink sm:text-sm">
              بهای تمام‌شده هر کالا و حداقل قیمت فروش
            </p>
            <p className="mt-0.5 text-xs leading-5 text-muted">
              هزینه واقعی تهیه هر کالا را با احتساب حمل، هزینه‌های جانبی، تخفیف و برگشتی محاسبه کنید و قیمت پیشنهادی فروش را بر اساس سود موردنظرتان ببینید.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="گام رند کردن قیمت فروش"
              value={roundStep}
              onChange={(e) => setRoundStep(Number(e.target.value))}
              className="h-9 rounded-xl border border-divider bg-surface-2/60 px-3 text-xs font-semibold text-ink outline-none transition focus:border-accent"
            >
              <option value={1000}>گرد کردن به {toFaDigits('1,000')} تومان</option>
              <option value={5000}>گرد کردن به {toFaDigits('5,000')} تومان</option>
              <option value={10000}>گرد کردن به {toFaDigits('10,000')} تومان</option>
              <option value={50000}>گرد کردن به {toFaDigits('50,000')} تومان</option>
              <option value={1}>بدون گرد کردن</option>
            </select>
            <Button type="button" variant="outline" size="sm" onClick={handleResetSample}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden />
              بازنشانی به نمونه
            </Button>
            <Button type="button" variant="primary" size="sm" onClick={() => setShowAddForm((v) => !v)}>
              <Plus className="h-3.5 w-3.5" aria-hidden />
              {showAddForm ? 'بستن فرم کالا' : 'افزودن کالا'}
            </Button>
          </div>
        </div>
        <p className="text-[11px] leading-5 text-muted">
          این تب شامل دو محاسبه مستقل است: <strong>۱) بهای تمام‌شده هر کالا</strong> برای تعیین هزینه واقعی هر عدد و قیمت فروش، و <strong>۲) هزینه کالاهای فروخته‌شده (COGS)</strong> برای محاسبه هزینه فروش کل یک دوره مالی.
        </p>
      </Surface>

      {/* فرم افزودن کالا */}
      {showAddForm && (
        <Surface className="space-y-3 border-accent/35 bg-accent/[0.03] p-4">
          <p className="text-xs font-extrabold text-ink">ثبت خرید یا کالای جدید (مربوط به بخش ۱: بهای تمام‌شده هر کالا)</p>
          <form onSubmit={handleAddProduct} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="نام کالا *">
                <Input
                  value={newName}
                  placeholder="مثلاً کاپشن زمستانی"
                  onChange={(e) => setNewName(e.target.value)}
                  required
                />
              </Field>
              <Field label="قیمت خرید هر عدد *">
                <Input
                  dir="ltr"
                  inputMode="numeric"
                  value={newUnitBuyPrice}
                  placeholder="۰"
                  onChange={(e) => setNewUnitBuyPrice(groupFaDigits(e.target.value))}
                  suffix="تومان"
                  required
                />
              </Field>
              <Field label="تعداد خرید *">
                <Input
                  dir="ltr"
                  inputMode="numeric"
                  value={newPurchasedQty}
                  placeholder="۰"
                  onChange={(e) => setNewPurchasedQty(groupFaDigits(e.target.value))}
                  suffix="عدد"
                  required
                />
              </Field>
              <Field label="تعداد برگشتی به تأمین‌کننده" hint="از تعداد قابل فروش کم می‌شود">
                <Input
                  dir="ltr"
                  inputMode="numeric"
                  value={newReturnedQty}
                  onChange={(e) => setNewReturnedQty(groupFaDigits(e.target.value))}
                  suffix="عدد"
                />
              </Field>
              <Field label="هزینه حمل خرید (کل سفارش)" hint="جدا از ارسال به مشتری">
                <Input
                  dir="ltr"
                  inputMode="numeric"
                  value={newShippingCost}
                  onChange={(e) => setNewShippingCost(groupFaDigits(e.target.value))}
                  suffix="تومان"
                />
              </Field>
              <Field label="مخارج جانبی (کل سفارش)">
                <Input
                  dir="ltr"
                  inputMode="numeric"
                  value={newOtherCosts}
                  onChange={(e) => setNewOtherCosts(groupFaDigits(e.target.value))}
                  suffix="تومان"
                />
              </Field>
              <Field label="تخفیف خرید (کل سفارش)" hint="از هزینه کل کم می‌شود">
                <Input
                  dir="ltr"
                  inputMode="numeric"
                  value={newPurchaseDiscount}
                  onChange={(e) => setNewPurchaseDiscount(groupFaDigits(e.target.value))}
                  suffix="تومان"
                />
              </Field>
              <Field label="سود هدف نسبت به هزینه">
                <Input
                  dir="ltr"
                  inputMode="decimal"
                  value={newProfitPct}
                  onChange={(e) => setNewProfitPct(groupFaDecimal(e.target.value))}
                  suffix="٪"
                />
              </Field>
              <Field label="بهای جایگزینی روز (اختیاری)" hint="اگر وارد شود مبنای قیمت پیشنهادی خواهد بود">
                <Input
                  dir="ltr"
                  inputMode="numeric"
                  value={newReplacementCost}
                  placeholder="اختیاری"
                  onChange={(e) => setNewReplacementCost(groupFaDigits(e.target.value))}
                  suffix="تومان"
                />
              </Field>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setShowAddForm(false)}>
                انصراف
              </Button>
              <Button type="submit" variant="primary" size="sm">
                افزودن به جدول
              </Button>
            </div>
          </form>
        </Surface>
      )}

      {/* خلاصه بخش ۱: کل بهای تمام‌شده موجودی */}
      <ResultHero
        label="کل بهای تمام‌شده موجودی"
        value={<span className="text-accent">{tomanExact(summary.totalLandedCost)}</span>}
        sub={
          <>
            تعداد کالاهای قابل فروش:{' '}
            <span className="font-bold text-ink">{toFaDigits(summary.totalNetUnits.toLocaleString('en-US'))} عدد</span>
            {' '}(پس از کسر برگشتی در{' '}
            <span className="font-bold text-ink">{toFaDigits(summary.validCount)} گروه کالایی</span>)
          </>
        }
      >
        <MetricGrid cols={4} className="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          <Metric
            label="جمع قیمت خرید کالاها"
            value={tomanExact(summary.totalNetPurchaseCost)}
            sub="پس از کسر تعداد برگشتی"
          />
          <Metric
            label="مجموع هزینه حمل و مخارج جانبی"
            value={tomanExact(summary.totalShippingAndOther)}
            sub={`مجموع تخفیف‌های خرید: ${tomanExact(summary.totalDiscounts)}`}
          />
          <Metric
            label="ارزش فروش کل موجودی"
            value={tomanExact(summary.totalRevenueAtMinPrice)}
            sub="در صورت فروش تمام موجودی با قیمت‌های پیشنهادی"
          />
          <Metric
            label="سود ناخالص پیش‌بینی‌شده"
            value={<TomanUnitSpan text={tomanSigned(summary.totalProfitAtMinPrice)} className="text-positive" />}
            sub="قبل از کسر اجاره، حقوق، مالیات و هزینه‌های جاری"
          />
        </MetricGrid>
      </ResultHero>

      {summary.invalidCount > 0 && (
        <Notice tone="warn">
          {toFaDigits(summary.invalidCount)} ردیف به دلیل خطای ورودی (مثلاً برگشتی بیشتر از خرید یا تخفیف بیش‌ازحد) در جمع کل لحاظ نشده است.
        </Notice>
      )}

      {/* جدول بخش ۱: بهای تمام‌شده و قیمت فروش پیشنهادی هر کالا */}
      <Surface className="space-y-3 p-4 md:p-5">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
              <PackageCheck className="h-4 w-4 text-accent" aria-hidden />
              بهای تمام‌شده و قیمت فروش پیشنهادی هر کالا ({toFaDigits(filteredRows.length)})
            </h3>
            <p className="mt-0.5 text-xs text-muted">
              برای هر کالا تعداد خرید، برگشتی، هزینه‌های جانبی و سود موردنظر را وارد کنید تا هزینه واقعی هر واحد و حداقل قیمت فروش محاسبه شود.
            </p>
          </div>
          <div className="relative sm:w-64">
            <Search
              className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted"
              aria-hidden
            />
            <Input
              value={searchQuery}
              placeholder="جستجوی نام کالا..."
              className="pr-8"
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        {filteredRows.length === 0 ? (
          <Notice tone="info">هیچ کالایی پیدا نشد. با دکمه «افزودن کالا» مورد جدیدی ثبت کنید.</Notice>
        ) : (
          <>
            {/* کارت‌های موبایل PWA */}
            <ul className="space-y-2.5 md:hidden">
              {filteredRows.map((row) => (
                <li
                  key={row.id}
                  className="space-y-2.5 rounded-xl border border-divider/80 bg-surface-2/30 p-3 text-xs"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-ink">{row.name}</p>
                      <p className="mt-0.5 text-[11px] text-muted">
                        خرید هر عدد: {tomanExact(row.unitBuyPrice)} · خرید: {toFaDigits(row.purchasedQty)} · برگشتی:{' '}
                        {toFaDigits(row.returnedQty)} · خالص: {toFaDigits(row.netQty)}
                      </p>
                    </div>
                    <Button type="button" variant="outline" size="sm" onClick={() => handleDeleteProduct(row.id)}>
                      <Trash2 className="h-3.5 w-3.5 text-negative" aria-hidden />
                    </Button>
                  </div>

                  {!row.isValid ? (
                    <Notice tone="error">{row.errorReason}</Notice>
                  ) : (
                    <div className="grid grid-cols-1 gap-2 border-t border-divider/50 pt-2 text-[10px] sm:grid-cols-2">
                      <div className="min-w-0">
                        <p className="text-muted">بهای تمام‌شده هر عدد</p>
                        <p className="font-bold text-ink">{tomanExact(row.roundedUnitCost)}</p>
                      </div>
                      <div className="min-w-0">
                        <p className="text-muted">سهم حمل، هزینه جانبی و تخفیف</p>
                        <p className="font-semibold text-muted">
                          + {tomanExact(row.shippingCost + row.otherCosts)} <span className="text-[9px]">(اضافه به هزینه)</span>
                        </p>
                        {row.purchaseDiscount > 0 && (
                          <p className="text-[10px] text-positive">
                            − {tomanExact(row.purchaseDiscount)} <span className="text-[9px]">(کسر از هزینه)</span>
                          </p>
                        )}
                      </div>
                      <div className="rounded-lg bg-accent/10 p-2 sm:col-span-2">
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <span className="font-bold text-accent">حداقل قیمت فروش</span>
                          <div className="flex flex-wrap gap-1">
                            {row.costBasisUsed === 'replacement' && <Badge tone="warn">مبنا: جایگزینی</Badge>}
                            <Badge tone="neutral">سود هدف {faPct(row.actualMarkupPercent, 1)}</Badge>
                          </div>
                        </div>
                        <p className="mt-1 text-sm font-extrabold text-accent">
                          {tomanExact(row.minSellingPrice)}
                        </p>
                        {(onSendToPricing || onSendToInstallment) && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {onSendToPricing && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  onSendToPricing({
                                    id: `${row.id}-${Date.now()}`,
                                    name: row.name,
                                    unitCost:
                                      row.costBasisUsed === 'replacement' && row.replacementUnitCost
                                        ? row.replacementUnitCost
                                        : row.roundedUnitCost,
                                    suggestedPrice: row.minSellingPrice
                                  })
                                }
                              >
                                ارسال به قیمت‌گذاری
                              </Button>
                            )}
                            {onSendToInstallment && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  onSendToInstallment({
                                    id: `${row.id}-${Date.now()}`,
                                    name: row.name,
                                    unitCost:
                                      row.costBasisUsed === 'replacement' && row.replacementUnitCost
                                        ? row.replacementUnitCost
                                        : row.roundedUnitCost
                                  })
                                }
                              >
                                ارسال به قسطی
                              </Button>
                            )}
                          </div>
                        )}
                      </div>
                      <div>
                        <p className="text-muted">سود ناخالص هر عدد</p>
                        <TomanUnitSpan text={tomanSigned(row.unitProfitAtMinPrice)} className="font-bold text-positive" />
                      </div>
                      <div>
                        <p className="text-muted">سود ناخالص کل این کالا</p>
                        <TomanUnitSpan text={tomanSigned(row.totalProfitAtMinPrice)} className="font-bold text-positive" />
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>

            {/* جدول دسکتاپ */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-divider text-right text-[11px] font-bold text-muted">
                    <th className="py-2 pe-3">نام کالا و تعداد</th>
                    <th className="py-2 pe-3">قیمت خرید هر عدد</th>
                    <th className="py-2 pe-3">سهم حمل، هزینه جانبی و تخفیف</th>
                    <th className="py-2 pe-3">بهای تمام‌شده هر عدد</th>
                    <th className="py-2 pe-3">سود هدف نسبت به هزینه</th>
                    <th className="py-2 pe-3">حداقل قیمت فروش</th>
                    <th className="py-2 pe-3">سود ناخالص هر عدد</th>
                    <th className="py-2">حذف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider/60">
                  {filteredRows.map((row) => (
                    <tr key={row.id} className="hover:bg-surface-2/30">
                      <td className="py-2.5 pe-3">
                        <p className="font-bold text-ink">{row.name}</p>
                        <p className="mt-0.5 text-[11px] text-muted">
                          خرید: {toFaDigits(row.purchasedQty)} · برگشتی: {toFaDigits(row.returnedQty)} · خالص:{' '}
                          <span className="font-semibold text-ink">{toFaDigits(row.netQty)} عدد</span>
                        </p>
                      </td>
                      <td className="py-2.5 pe-3 text-ink">{tomanExact(row.unitBuyPrice)}</td>
                      <td className="py-2.5 pe-3 text-muted">
                        <span className="block">+ {tomanExact(row.shippingCost + row.otherCosts)} (اضافه به هزینه)</span>
                        {row.purchaseDiscount > 0 && (
                          <span className="block text-[11px] text-positive">− {tomanExact(row.purchaseDiscount)} (کسر از هزینه)</span>
                        )}
                      </td>
                      {!row.isValid ? (
                        <td colSpan={4} className="py-2.5 pe-3 text-negative">
                          <span className="inline-flex items-center gap-1">
                            <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
                            {row.errorReason}
                          </span>
                        </td>
                      ) : (
                        <>
                          <td className="py-2.5 pe-3 font-bold text-ink">{tomanExact(row.roundedUnitCost)}</td>
                          <td className="py-2.5 pe-3 text-muted">{faPct(row.desiredProfitPercent, 0)}</td>
                          <td className="py-2.5 pe-3">
                            <span className="inline-flex items-center gap-1 font-extrabold text-accent">
                              <TrendingUp className="h-3.5 w-3.5" aria-hidden />
                              {tomanExact(row.minSellingPrice)}
                            </span>
                          </td>
                          <td className="py-2.5 pe-3">
                            <TomanUnitSpan text={tomanSigned(row.unitProfitAtMinPrice)} className="font-bold text-positive" />
                          </td>
                        </>
                      )}
                      <td className="py-2.5">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          title="حذف کالا"
                          onClick={() => handleDeleteProduct(row.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-negative" aria-hidden />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        <p className="text-[11px] leading-5 text-muted">
          حداقل قیمت فروش بر اساس سود هدف انتخابی شما محاسبه می‌شود. هزینه‌های عمومی مغازه (اجاره، حقوق، قبوض)، مالیات و سایر هزینه‌های عملیاتی در این بخش کسر نمی‌شوند؛ برای محاسبه سود خالص و قیمت‌گذاری نهایی، از تب «سود واقعی و قیمت‌گذاری» استفاده کنید.
        </p>
      </Surface>

      {/* بخش دوم: محاسبه هزینه کالاهای فروخته‌شده در ماه یا سال (COGS) */}
      <Surface className="space-y-4 border-divider/85 p-4 md:p-5">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
            <Calculator className="h-4 w-4 text-accent" aria-hidden />
            محاسبه هزینه کالاهای فروخته‌شده در ماه یا سال (COGS)
          </h3>
          <p className="mt-0.5 text-xs leading-5 text-muted">
            محاسبه ارزش بهای تمام‌شده کالاهایی که در یک دوره فروخته‌اید؛ با درنظرگرفتن موجودی ابتدای دوره، خریدهای جدید و موجودی پایان دوره. (این محاسبه مستقل از جدول بهای تمام‌شده هر کالا در بالا است و هزینه خرید و حمل را دوباره‌شماری نمی‌کند.)
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="ارزش موجودی کالا در ابتدای دوره">
            <Input
              dir="ltr"
              inputMode="numeric"
              value={beginningInventory}
              onChange={(e) => setBeginningInventory(groupFaDigits(e.target.value))}
              suffix="تومان"
            />
          </Field>
          <Field label="مجموع خرید کالا در طول دوره">
            <Input
              dir="ltr"
              inputMode="numeric"
              value={periodPurchases}
              onChange={(e) => setPeriodPurchases(groupFaDigits(e.target.value))}
              suffix="تومان"
            />
          </Field>
          <Field label="هزینه حمل کالاهای خریداری‌شده" hint="حمل خرید تا انبار">
            <Input
              dir="ltr"
              inputMode="numeric"
              value={purchaseFreight}
              onChange={(e) => setPurchaseFreight(groupFaDigits(e.target.value))}
              suffix="تومان"
            />
          </Field>
          <Field label="ارزش کالاهای برگشتی به تأمین‌کننده" hint="از مبلغ خرید خالص دوره کم می‌شود">
            <Input
              dir="ltr"
              inputMode="numeric"
              value={purchaseReturns}
              onChange={(e) => setPurchaseReturns(groupFaDigits(e.target.value))}
              suffix="تومان"
            />
          </Field>
          <Field label="تخفیف‌های دریافتی از خرید">
            <Input
              dir="ltr"
              inputMode="numeric"
              value={purchaseDiscounts}
              onChange={(e) => setPurchaseDiscounts(groupFaDigits(e.target.value))}
              suffix="تومان"
            />
          </Field>
          <Field label="ارزش موجودی باقی‌مانده در پایان دوره">
            <Input
              dir="ltr"
              inputMode="numeric"
              value={endingInventory}
              onChange={(e) => setEndingInventory(groupFaDigits(e.target.value))}
              suffix="تومان"
            />
          </Field>
          <Field label="مجموع فروش این دوره (اختیاری)" hint="برای محاسبه سود ناخالص دوره">
            <Input
              dir="ltr"
              inputMode="numeric"
              value={periodRevenue}
              placeholder="اختیاری"
              onChange={(e) => setPeriodRevenue(groupFaDigits(e.target.value))}
              suffix="تومان"
            />
          </Field>
        </div>

        {periodCogs.warnings.map((w, idx) => (
          <Notice key={idx} tone="warn">
            {w}
          </Notice>
        ))}

        <MetricGrid
          cols={periodCogs.grossProfit !== null ? 4 : 3}
          className={periodCogs.grossProfit === null ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'}
        >
          <Metric
            label="خرید خالص این دوره"
            value={<TomanUnitSpan text={tomanExact(periodCogs.netPurchases)} />}
            sub="خرید کالا + حمل − برگشت از خرید − تخفیف خرید"
          />
          <Metric
            label="ارزش کل کالای آماده فروش"
            value={<TomanUnitSpan text={tomanExact(periodCogs.goodsAvailableForSale)} />}
            sub="موجودی ابتدای دوره + خرید خالص"
          />
          <Metric
            label="هزینه کالاهای فروخته‌شده (COGS)"
            value={
              <TomanUnitSpan
                text={tomanExact(periodCogs.cogs)}
                className={cn('font-extrabold', periodCogs.cogs < 0 ? 'text-negative' : 'text-accent')}
              />
            }
            sub="ارزش کالای آماده فروش − ارزش موجودی پایان دوره"
          />
          {periodCogs.grossProfit !== null && (
            <Metric
              label="سود ناخالص دوره"
              value={
                <TomanUnitSpan
                  text={tomanSigned(periodCogs.grossProfit)}
                  className={cn('font-extrabold', periodCogs.grossProfit >= 0 ? 'text-positive' : 'text-negative')}
                />
              }
              sub={`حاشیه سود ناخالص: ${faPct(periodCogs.grossMarginPercent, 1)}`}
            />
          )}
        </MetricGrid>

        <Notice tone="neutral">
          ارزش موجودی ابتدای دوره و خریدهای جدید را جمع می‌کنیم و ارزش کالاهایی را که در پایان دوره هنوز فروخته نشده‌اند، از آن کم می‌کنیم. نتیجه، هزینه واقعی کالاهایی است که طی این دوره فروخته شده‌اند.
          {' '}<strong>توجه:</strong> برگشت کالا از مشتری روی تعداد قابل فروش اثر می‌گذارد، اما برگشت خرید به تأمین‌کننده مبلغ خرید خالص دوره را کاهش می‌دهد.
        </Notice>
      </Surface>
    </div>
  );
}
