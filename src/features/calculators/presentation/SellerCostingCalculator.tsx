/**
 * ماشین‌حساب «بهای تمام‌شدهٔ واقعی کالا و COGS فروشنده» — گام ششم در گروه کسب‌وکار.
 * - بخش ۱: محاسبهٔ بهای تمام‌شدهٔ هر واحد کالا (با احتساب تعداد برگشتی، هزینه حمل، سایر هزینه‌ها و تخفیف خرید) و حداقل قیمت فروش رندشده
 * - بخش ۲: صورت هزینه کل کالاهای فروخته‌شده در یک ماه یا سال (COGS)
 * - تمام ارقام با اعداد فارسی (toFaDigits) + ذخیرهٔ خودکار در localStorage + چیدمان PWA موبایل و دسکتاپ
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

  // بخش دوم: COGS دوره‌ای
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
      {/* نوار معرفی و دکمه‌های کنترل */}
      <Surface className="space-y-3.5 border-divider/85 p-3.5 sm:p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-ink sm:text-sm">
              بهای تمام‌شده کالا و هزینه کالای فروخته‌شده (COGS)
            </p>
            <p className="mt-0.5 text-xs leading-5 text-muted">
              هزینه واقعی هر عدد کالا (پس از کسر برگشتی و پخش کردن هزینه حمل و جانبی) و حداقل قیمت فروش رندشده را حساب می‌کند.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="گام رند کردن قیمت فروش"
              value={roundStep}
              onChange={(e) => setRoundStep(Number(e.target.value))}
              className="h-9 rounded-xl border border-divider bg-surface-2/60 px-3 text-xs font-semibold text-ink outline-none transition focus:border-accent"
            >
              <option value={1000}>رند به {toFaDigits('1,000')} تومان</option>
              <option value={5000}>رند به {toFaDigits('5,000')} تومان</option>
              <option value={10000}>رند به {toFaDigits('10,000')} تومان</option>
              <option value={50000}>رند به {toFaDigits('50,000')} تومان</option>
              <option value={1}>بدون رند کردن</option>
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
      </Surface>

      {/* فرم افزودن کالا */}
      {showAddForm && (
        <Surface className="space-y-3 border-accent/35 bg-accent/[0.03] p-4">
          <p className="text-xs font-extrabold text-ink">ثبت سفارش یا کالای جدید</p>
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
              <Field label="قیمت خرید هر واحد *">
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
              <Field label="تعداد برگشتی">
                <Input
                  dir="ltr"
                  inputMode="numeric"
                  value={newReturnedQty}
                  onChange={(e) => setNewReturnedQty(groupFaDigits(e.target.value))}
                  suffix="عدد"
                />
              </Field>
              <Field label="هزینه حمل ورودی (کل سفارش)" hint="جدا از ارسال به مشتری">
                <Input
                  dir="ltr"
                  inputMode="numeric"
                  value={newShippingCost}
                  onChange={(e) => setNewShippingCost(groupFaDigits(e.target.value))}
                  suffix="تومان"
                />
              </Field>
              <Field label="سایر هزینه‌ها (کل سفارش)">
                <Input
                  dir="ltr"
                  inputMode="numeric"
                  value={newOtherCosts}
                  onChange={(e) => setNewOtherCosts(groupFaDigits(e.target.value))}
                  suffix="تومان"
                />
              </Field>
              <Field label="تخفیف خرید (کل سفارش)">
                <Input
                  dir="ltr"
                  inputMode="numeric"
                  value={newPurchaseDiscount}
                  onChange={(e) => setNewPurchaseDiscount(groupFaDigits(e.target.value))}
                  suffix="تومان"
                />
              </Field>
              <Field label="سود دلخواه">
                <Input
                  dir="ltr"
                  inputMode="decimal"
                  value={newProfitPct}
                  onChange={(e) => setNewProfitPct(groupFaDecimal(e.target.value))}
                  suffix="٪"
                />
              </Field>
              <Field label="بهای جایگزینی روز (اختیاری)" hint="اگر وارد شود مبنای قیمت‌گذاری می‌شود">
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

      {/* خلاصه KPI بخش ۱ */}
      <ResultHero
        label="جمع هزینه واقعی همه سفارش‌ها"
        value={<span className="text-accent">{tomanExact(summary.totalLandedCost)}</span>}
        sub={
          <>
            برای{' '}
            <span className="font-bold text-ink">{toFaDigits(summary.totalNetUnits.toLocaleString('en-US'))} عدد</span>{' '}
            کالای خالص مانده در{' '}
            <span className="font-bold text-ink">{toFaDigits(summary.validCount)} ردیف معتبر</span>
          </>
        }
      >
        <MetricGrid cols={4} className="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          <Metric
            label="جمع خرید خالص (بدون هزینه‌ها)"
            value={tomanExact(summary.totalNetPurchaseCost)}
            sub="پس از کسر تعداد برگشتی"
          />
          <Metric
            label="جمع حمل و هزینه‌های جانبی"
            value={tomanExact(summary.totalShippingAndOther)}
            sub={`تخفیف کل: ${tomanExact(summary.totalDiscounts)}`}
          />
          <Metric
            label="ارزش کل در حداقل قیمت فروش"
            value={tomanExact(summary.totalRevenueAtMinPrice)}
            sub="در صورت فروش کل موجودی"
          />
          <Metric
            label="سود کل پیش‌بینی‌شده"
            value={
              <span className="num-ltr text-positive"><span dir="rtl" className="persian-amount inline-flex items-baseline gap-1 whitespace-nowrap"><bdi dir="ltr" className="num-ltr">{tomanSigned(summary.totalProfitAtMinPrice).replace(/ تومان$/, '')}</bdi>{tomanSigned(summary.totalProfitAtMinPrice).endsWith(' تومان') && <span className="text-[0.76em] font-medium opacity-80">تومان</span>}</span></span>
            }
            sub="اختلاف ارزش فروش و هزینه واقعی"
          />
        </MetricGrid>
      </ResultHero>

      {summary.invalidCount > 0 && (
        <Notice tone="warn">
          {toFaDigits(summary.invalidCount)} ردیف به دلیل خطای ورودی (مثلاً برگشتی بیشتر از خرید یا تخفیف بیش‌ازحد) در جمع کل لحاظ نشده است.
        </Notice>
      )}

      {/* جدول بخش ۱: هزینه واقعی هر واحد */}
      <Surface className="space-y-3 p-4 md:p-5">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
            <PackageCheck className="h-4 w-4 text-accent" aria-hidden />
            جدول هزینه واقعی هر واحد کالا (بهای تمام‌شده) ({toFaDigits(filteredRows.length)})
          </h3>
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
                        خرید واحد: {tomanExact(row.unitBuyPrice)} · خرید: {toFaDigits(row.purchasedQty)} · برگشتی:{' '}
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
                    <div className="grid grid-cols-2 gap-2 border-t border-divider/50 pt-2 text-[10px]">
                      <div className="min-w-0">
                        <p className="text-muted">هزینه واقعی هر واحد</p>
                        <p className="whitespace-nowrap font-bold text-ink">{tomanExact(row.roundedUnitCost)}</p>
                      </div>
                      <div className="min-w-0">
                        <p className="text-muted">حمل و جانبی / تخفیف</p>
                        <p className="whitespace-nowrap font-semibold text-muted">+{tomanExact(row.shippingCost + row.otherCosts)}</p>
                        {row.purchaseDiscount > 0 && (
                          <p className="whitespace-nowrap text-[10px] text-positive">−{tomanExact(row.purchaseDiscount)}</p>
                        )}
                      </div>
                      <div className="col-span-2 rounded-lg bg-accent/10 p-2">
                        <div className="flex flex-wrap items-center justify-between gap-1">
                          <span className="font-bold text-accent">حداقل قیمت فروش</span>
                          <div className="flex flex-wrap gap-1">
                            {row.costBasisUsed === 'replacement' && <Badge tone="warn">مبنا: جایگزینی</Badge>}
                            <Badge tone="neutral">سود واقعی {faPct(row.actualMarkupPercent, 1)}</Badge>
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
                        <p className="text-muted">سود هر واحد</p>
                        <span className="num-ltr font-bold text-positive"><span dir="rtl" className="persian-amount inline-flex items-baseline gap-1 whitespace-nowrap"><bdi dir="ltr" className="num-ltr">{tomanSigned(row.unitProfitAtMinPrice).replace(/ تومان$/, '')}</bdi>{tomanSigned(row.unitProfitAtMinPrice).endsWith(' تومان') && <span className="text-[0.76em] font-medium opacity-80">تومان</span>}</span></span>
                      </div>
                      <div>
                        <p className="text-muted">سود کل سفارش</p>
                        <span className="num-ltr font-bold text-positive"><span dir="rtl" className="persian-amount inline-flex items-baseline gap-1 whitespace-nowrap"><bdi dir="ltr" className="num-ltr">{tomanSigned(row.totalProfitAtMinPrice).replace(/ تومان$/, '')}</bdi>{tomanSigned(row.totalProfitAtMinPrice).endsWith(' تومان') && <span className="text-[0.76em] font-medium opacity-80">تومان</span>}</span></span>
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
                    <th className="py-2 pe-3">کالا و تعداد</th>
                    <th className="py-2 pe-3">قیمت خرید واحد</th>
                    <th className="py-2 pe-3">حمل + جانبی − تخفیف</th>
                    <th className="py-2 pe-3">هزینه واقعی واحد</th>
                    <th className="py-2 pe-3">سود دلخواه</th>
                    <th className="py-2 pe-3">حداقل قیمت فروش</th>
                    <th className="py-2 pe-3">سود هر واحد</th>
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
                        +{tomanExact(row.shippingCost + row.otherCosts)}
                        {row.purchaseDiscount > 0 ? ` / −${tomanExact(row.purchaseDiscount)}` : ''}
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
                            <span className="num-ltr font-bold text-positive"><span dir="rtl" className="persian-amount inline-flex items-baseline gap-1 whitespace-nowrap"><bdi dir="ltr" className="num-ltr">{tomanSigned(row.unitProfitAtMinPrice).replace(/ تومان$/, '')}</bdi>{tomanSigned(row.unitProfitAtMinPrice).endsWith(' تومان') && <span className="text-[0.76em] font-medium opacity-80">تومان</span>}</span></span>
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
      </Surface>

      {/* بخش دوم: هزینه کل کالاهای فروخته‌شده در یک دوره (COGS) */}
      <Surface className="space-y-4 border-divider/85 p-4 md:p-5">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
            <Calculator className="h-4 w-4 text-accent" aria-hidden />
            هزینه کل کالاهای فروخته‌شده در یک ماه یا سال (COGS)
          </h3>
          <p className="mt-0.5 text-xs text-muted">
            موجودی اول دوره + خرید خالص − موجودی پایان دوره = هزینه کل کالاهای فروخته‌شده در دوره.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="موجودی کالای اول دوره">
            <Input
              dir="ltr"
              inputMode="numeric"
              value={beginningInventory}
              onChange={(e) => setBeginningInventory(groupFaDigits(e.target.value))}
              suffix="تومان"
            />
          </Field>
          <Field label="خرید طی دوره">
            <Input
              dir="ltr"
              inputMode="numeric"
              value={periodPurchases}
              onChange={(e) => setPeriodPurchases(groupFaDigits(e.target.value))}
              suffix="تومان"
            />
          </Field>
          <Field label="هزینه حمل خرید">
            <Input
              dir="ltr"
              inputMode="numeric"
              value={purchaseFreight}
              onChange={(e) => setPurchaseFreight(groupFaDigits(e.target.value))}
              suffix="تومان"
            />
          </Field>
          <Field label="برگشت از خرید">
            <Input
              dir="ltr"
              inputMode="numeric"
              value={purchaseReturns}
              onChange={(e) => setPurchaseReturns(groupFaDigits(e.target.value))}
              suffix="تومان"
            />
          </Field>
          <Field label="تخفیفات خرید">
            <Input
              dir="ltr"
              inputMode="numeric"
              value={purchaseDiscounts}
              onChange={(e) => setPurchaseDiscounts(groupFaDigits(e.target.value))}
              suffix="تومان"
            />
          </Field>
          <Field label="موجودی کالای پایان دوره">
            <Input
              dir="ltr"
              inputMode="numeric"
              value={endingInventory}
              onChange={(e) => setEndingInventory(groupFaDigits(e.target.value))}
              suffix="تومان"
            />
          </Field>
          <Field label="فروش کل دوره (اختیاری)" hint="برای محاسبهٔ سود ناخالص دوره">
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

        <MetricGrid cols={periodCogs.grossProfit !== null ? 4 : 3} className={periodCogs.grossProfit === null ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4'}>
          <Metric
            label="خرید خالص دوره"
            value={<span className="num-ltr"><span dir="rtl" className="persian-amount inline-flex items-baseline gap-1 whitespace-nowrap"><bdi dir="ltr" className="num-ltr">{tomanExact(periodCogs.netPurchases).replace(/ تومان$/, '')}</bdi>{tomanExact(periodCogs.netPurchases).endsWith(' تومان') && <span className="text-[0.76em] font-medium opacity-80">تومان</span>}</span></span>}
            sub="خرید + حمل − برگشت − تخفیف"
          />
          <Metric
            label="کالای آماده برای فروش"
            value={<span className="num-ltr"><span dir="rtl" className="persian-amount inline-flex items-baseline gap-1 whitespace-nowrap"><bdi dir="ltr" className="num-ltr">{tomanExact(periodCogs.goodsAvailableForSale).replace(/ تومان$/, '')}</bdi>{tomanExact(periodCogs.goodsAvailableForSale).endsWith(' تومان') && <span className="text-[0.76em] font-medium opacity-80">تومان</span>}</span></span>}
            sub="موجودی اول دوره + خرید خالص"
          />
          <Metric
            label="هزینه کالاهای فروخته‌شده (COGS)"
            value={
              <span className={cn('num-ltr font-extrabold', periodCogs.cogs < 0 ? 'text-negative' : 'text-accent')}><span dir="rtl" className="persian-amount inline-flex items-baseline gap-1 whitespace-nowrap"><bdi dir="ltr" className="num-ltr">{tomanExact(periodCogs.cogs).replace(/ تومان$/, '')}</bdi>{tomanExact(periodCogs.cogs).endsWith(' تومان') && <span className="text-[0.76em] font-medium opacity-80">تومان</span>}</span></span>
            }
            sub="آماده برای فروش − موجودی پایان دوره"
          />
          {periodCogs.grossProfit !== null && (
            <Metric
              label="سود ناخالص دوره"
              value={
                <span className={cn(
                    'num-ltr font-extrabold',
                    periodCogs.grossProfit >= 0 ? 'text-positive' : 'text-negative'
                  )}><span dir="rtl" className="persian-amount inline-flex items-baseline gap-1 whitespace-nowrap"><bdi dir="ltr" className="num-ltr">{tomanSigned(periodCogs.grossProfit).replace(/ تومان$/, '')}</bdi>{tomanSigned(periodCogs.grossProfit).endsWith(' تومان') && <span className="text-[0.76em] font-medium opacity-80">تومان</span>}</span></span>
              }
              sub={`حاشیه سود ناخالص: ${faPct(periodCogs.grossMarginPercent, 1)}`}
            />
          )}
        </MetricGrid>
      </Surface>
    </div>
  );
}
