/**
 * ماشین‌حساب «قیمت‌گذاری اسنپ‌پی و فروش اعتباری چندکالایی (BNPL)» — گام پنجم در گروه کسب‌وکار.
 * - محاسبهٔ هم‌زمان قیمت نقدی معمولی، قیمت نقدی با تعدیل خواب انبار و قیمت پیشنهادی اسنپ‌پی
 * - نمایش سود/زیان واقعی در حالت فروش با قیمت نقد معمولی روی اسنپ‌پی
 * - تمام ارقام با اعداد فارسی (toFaDigits) + ذخیرهٔ خودکار در localStorage + چیدمان PWA موبایل و دسکتاپ
 */
import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  CreditCard,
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
import { SegmentedControl } from '@/shared/components/ui/SegmentedControl';
import { Metric, MetricGrid } from '@/shared/components/ui/FinancialValue';
import { Notice } from '@/shared/components/ui/StateViews';
import { cn } from '@/shared/lib/cn';
import { toEnDigits, toFaDigits } from '@/shared/utils/formatters';
import {
  DEFAULT_SNAPP_PAY_PRODUCTS,
  DEFAULT_SNAPP_PAY_SETTINGS,
  evaluateSnappPayPricing,
  LEFTOVER_STOCK_LABELS,
  type LeftoverStockLevel,
  type SnappPayProductInput
} from '@/features/calculators/domain';
import { ResultHero } from './StatCard';
import { numOr } from './parse';

const STORAGE_KEY = 'darino_snapp_pay_v1';

interface PersistedSnappPayState {
  defaultFeePct: string;
  annualInflationPct: string;
  settlementDelayDays: string;
  defaultRestockDays: string;
  leftoverStockLevel: LeftoverStockLevel;
  defaultProfitPct: string;
  roundStep: number;
  products: SnappPayProductInput[];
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

function loadInitialState(): PersistedSnappPayState {
  const fallback: PersistedSnappPayState = {
    defaultFeePct: toFaDigits(String(DEFAULT_SNAPP_PAY_SETTINGS.defaultFeePercent)),
    annualInflationPct: toFaDigits(String(DEFAULT_SNAPP_PAY_SETTINGS.annualInflationPercent)),
    settlementDelayDays: toFaDigits(String(DEFAULT_SNAPP_PAY_SETTINGS.settlementDelayDays)),
    defaultRestockDays: toFaDigits(String(DEFAULT_SNAPP_PAY_SETTINGS.defaultRestockDays)),
    leftoverStockLevel: DEFAULT_SNAPP_PAY_SETTINGS.leftoverStockLevel,
    defaultProfitPct: toFaDigits(String(DEFAULT_SNAPP_PAY_SETTINGS.defaultProfitPercent)),
    roundStep: DEFAULT_SNAPP_PAY_SETTINGS.roundStep,
    products: DEFAULT_SNAPP_PAY_PRODUCTS
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedSnappPayState>;
    if (!Array.isArray(parsed.products)) return fallback;
    return {
      defaultFeePct: typeof parsed.defaultFeePct === 'string' ? parsed.defaultFeePct : fallback.defaultFeePct,
      annualInflationPct:
        typeof parsed.annualInflationPct === 'string' ? parsed.annualInflationPct : fallback.annualInflationPct,
      settlementDelayDays:
        typeof parsed.settlementDelayDays === 'string' ? parsed.settlementDelayDays : fallback.settlementDelayDays,
      defaultRestockDays:
        typeof parsed.defaultRestockDays === 'string' ? parsed.defaultRestockDays : fallback.defaultRestockDays,
      leftoverStockLevel: parsed.leftoverStockLevel ?? fallback.leftoverStockLevel,
      defaultProfitPct:
        typeof parsed.defaultProfitPct === 'string' ? parsed.defaultProfitPct : fallback.defaultProfitPct,
      roundStep: typeof parsed.roundStep === 'number' ? parsed.roundStep : fallback.roundStep,
      products: parsed.products
    };
  } catch {
    return fallback;
  }
}

export function SnappPayCalculator() {
  const initial = useMemo(() => loadInitialState(), []);
  const [defaultFeePct, setDefaultFeePct] = useState(initial.defaultFeePct);
  const [annualInflationPct, setAnnualInflationPct] = useState(initial.annualInflationPct);
  const [settlementDelayDays, setSettlementDelayDays] = useState(initial.settlementDelayDays);
  const [defaultRestockDays, setDefaultRestockDays] = useState(initial.defaultRestockDays);
  const [leftoverStockLevel, setLeftoverStockLevel] = useState<LeftoverStockLevel>(initial.leftoverStockLevel);
  const [defaultProfitPct, setDefaultProfitPct] = useState(initial.defaultProfitPct);
  const [roundStep, setRoundStep] = useState<number>(initial.roundStep);
  const [products, setProducts] = useState<SnappPayProductInput[]>(initial.products);

  const [searchQuery, setSearchQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);

  // فرم افزودن کالا
  const [newName, setNewName] = useState('');
  const [newBuyPrice, setNewBuyPrice] = useState('');
  const [newProfitPct, setNewProfitPct] = useState('');
  const [newFeePct, setNewFeePct] = useState('');
  const [newRestockDays, setNewRestockDays] = useState('');

  useEffect(() => {
    try {
      const payload: PersistedSnappPayState = {
        defaultFeePct,
        annualInflationPct,
        settlementDelayDays,
        defaultRestockDays,
        leftoverStockLevel,
        defaultProfitPct,
        roundStep,
        products
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // نادیده گرفتن خطای ذخیره
    }
  }, [
    defaultFeePct,
    annualInflationPct,
    settlementDelayDays,
    defaultRestockDays,
    leftoverStockLevel,
    defaultProfitPct,
    roundStep,
    products
  ]);

  const result = useMemo(
    () =>
      evaluateSnappPayPricing(
        {
          defaultFeePercent: numOr(defaultFeePct),
          annualInflationPercent: numOr(annualInflationPct),
          settlementDelayDays: numOr(settlementDelayDays),
          defaultRestockDays: numOr(defaultRestockDays),
          leftoverStockLevel,
          defaultProfitPercent: numOr(defaultProfitPct),
          roundStep
        },
        products
      ),
    [
      defaultFeePct,
      annualInflationPct,
      settlementDelayDays,
      defaultRestockDays,
      leftoverStockLevel,
      defaultProfitPct,
      roundStep,
      products
    ]
  );

  const filteredRows = useMemo(() => {
    const q = toEnDigits(searchQuery).trim().toLowerCase();
    if (!q) return result.rows;
    return result.rows.filter((r) => r.name.toLowerCase().includes(q));
  }, [result.rows, searchQuery]);

  function handleAddProduct(e: React.FormEvent) {
    e.preventDefault();
    const buy = numOr(newBuyPrice);
    if (!newName.trim() || buy <= 0) return;
    const profit = newProfitPct.trim() === '' ? null : numOr(newProfitPct);
    const fee = newFeePct.trim() === '' ? null : numOr(newFeePct);
    const restock = newRestockDays.trim() === '' ? null : numOr(newRestockDays);

    setProducts((prev) => [
      ...prev,
      {
        id: `sp-${Date.now()}`,
        name: newName.trim(),
        buyPrice: buy,
        profitPercent: profit,
        feePercent: fee,
        restockDays: restock
      }
    ]);
    setNewName('');
    setNewBuyPrice('');
    setNewProfitPct('');
    setNewFeePct('');
    setNewRestockDays('');
    setShowAddForm(false);
  }

  function handleDeleteProduct(id: string) {
    setProducts((prev) => prev.filter((p) => p.id !== id));
  }

  function handleResetSample() {
    setDefaultFeePct(toFaDigits(String(DEFAULT_SNAPP_PAY_SETTINGS.defaultFeePercent)));
    setAnnualInflationPct(toFaDigits(String(DEFAULT_SNAPP_PAY_SETTINGS.annualInflationPercent)));
    setSettlementDelayDays(toFaDigits(String(DEFAULT_SNAPP_PAY_SETTINGS.settlementDelayDays)));
    setDefaultRestockDays(toFaDigits(String(DEFAULT_SNAPP_PAY_SETTINGS.defaultRestockDays)));
    setLeftoverStockLevel(DEFAULT_SNAPP_PAY_SETTINGS.leftoverStockLevel);
    setDefaultProfitPct(toFaDigits(String(DEFAULT_SNAPP_PAY_SETTINGS.defaultProfitPercent)));
    setRoundStep(DEFAULT_SNAPP_PAY_SETTINGS.roundStep);
    setProducts(DEFAULT_SNAPP_PAY_PRODUCTS);
    setSearchQuery('');
  }

  return (
    <div className="space-y-4">
      {/* نوار معرفی و تنظیمات سراسری */}
      <Surface className="space-y-4 border-divider/85 p-3.5 sm:p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-ink sm:text-sm">
              قیمت‌گذاری اسنپ‌پی (با حساب کارمزد، ماندن در انبار و تأخیر واریز)
            </p>
            <p className="mt-0.5 text-xs leading-5 text-muted">
              قیمت پیشنهادی اسنپ‌پی را طوری حساب می‌کند که هم کارمزد صنفی اسنپ‌پی، هم خواب کالا در انبار و هم تاخیر واریز وجه پوشش داده شود.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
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

        <div className="grid grid-cols-1 gap-3 border-t border-divider/60 pt-3 sm:grid-cols-3 lg:grid-cols-6">
          <Field label="کارمزد اسنپ‌پی صنف">
            <Input
              dir="ltr"
              inputMode="decimal"
              value={defaultFeePct}
              onChange={(e) => setDefaultFeePct(groupFaDecimal(e.target.value))}
              suffix="٪"
            />
          </Field>
          <Field label="تورم سالانه">
            <Input
              dir="ltr"
              inputMode="decimal"
              value={annualInflationPct}
              onChange={(e) => setAnnualInflationPct(groupFaDecimal(e.target.value))}
              suffix="٪"
            />
          </Field>
          <Field label="تسویه اسنپ‌پی بعد از">
            <Input
              dir="ltr"
              inputMode="numeric"
              value={settlementDelayDays}
              onChange={(e) => setSettlementDelayDays(groupFaDigits(e.target.value))}
              suffix="روز"
            />
          </Field>
          <Field label="هر چند روز بار جدید می‌آوری؟">
            <Input
              dir="ltr"
              inputMode="numeric"
              value={defaultRestockDays}
              onChange={(e) => setDefaultRestockDays(groupFaDigits(e.target.value))}
              suffix="روز"
            />
          </Field>
          <Field label="سود دلخواه پیش‌فرض">
            <Input
              dir="ltr"
              inputMode="decimal"
              value={defaultProfitPct}
              onChange={(e) => setDefaultProfitPct(groupFaDecimal(e.target.value))}
              suffix="٪"
            />
          </Field>
          <Field label="گام رند کردن قیمت">
            <select
              value={roundStep}
              onChange={(e) => setRoundStep(Number(e.target.value))}
              className="h-10 w-full rounded-xl border border-divider bg-surface-2/60 px-3 text-xs font-semibold text-ink outline-none transition focus:border-accent"
            >
              <option value={1000}>{toFaDigits('1,000')} تومان</option>
              <option value={5000}>{toFaDigits('5,000')} تومان</option>
              <option value={10000}>{toFaDigits('10,000')} تومان</option>
              <option value={50000}>{toFaDigits('50,000')} تومان</option>
              <option value={100000}>{toFaDigits('100,000')} تومان</option>
              <option value={1}>بدون رند کردن</option>
            </select>
          </Field>
        </div>

        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-muted">وقتی بار جدید می‌رسد، معمولاً چقدر از موجودی قبلی هنوز در انبار مانده؟</p>
          <SegmentedControl<LeftoverStockLevel>
            label="موجودی باقیمانده هنگام خرید جدید"
            size="sm"
            fill
            value={leftoverStockLevel}
            onChange={setLeftoverStockLevel}
            options={(Object.keys(LEFTOVER_STOCK_LABELS) as LeftoverStockLevel[]).map((k) => ({
              value: k,
              label: LEFTOVER_STOCK_LABELS[k]
            }))}
          />
        </div>
      </Surface>

      {result.settingsError && <Notice tone="error">{result.settingsError}</Notice>}

      {/* فرم افزودن کالا */}
      {showAddForm && (
        <Surface className="space-y-3 border-accent/35 bg-accent/[0.03] p-4">
          <p className="text-xs font-extrabold text-ink">افزودن کالای جدید به جدول قیمت‌گذاری اسنپ‌پی</p>
          <form onSubmit={handleAddProduct} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <Field label="نام کالا *">
                <Input
                  value={newName}
                  placeholder="مثلاً ساعت هوشمند"
                  onChange={(e) => setNewName(e.target.value)}
                  required
                />
              </Field>
              <Field label="قیمت خرید *">
                <Input
                  dir="ltr"
                  inputMode="numeric"
                  value={newBuyPrice}
                  placeholder="۰"
                  onChange={(e) => setNewBuyPrice(groupFaDigits(e.target.value))}
                  suffix="تومان"
                  required
                />
              </Field>
              <Field label="سود اختصاصی (اختیاری)" hint={`خالی = ${defaultProfitPct || '۰'}٪`}>
                <Input
                  dir="ltr"
                  inputMode="decimal"
                  value={newProfitPct}
                  placeholder={defaultProfitPct}
                  onChange={(e) => setNewProfitPct(groupFaDecimal(e.target.value))}
                  suffix="٪"
                />
              </Field>
              <Field label="کارمزد اختصاصی (اختیاری)" hint={`خالی = ${defaultFeePct || '۰'}٪`}>
                <Input
                  dir="ltr"
                  inputMode="decimal"
                  value={newFeePct}
                  placeholder={defaultFeePct}
                  onChange={(e) => setNewFeePct(groupFaDecimal(e.target.value))}
                  suffix="٪"
                />
              </Field>
              <Field label="دوره خرید کالا (اختیاری)" hint={`خالی = ${defaultRestockDays || '۰'} روز`}>
                <Input
                  dir="ltr"
                  inputMode="numeric"
                  value={newRestockDays}
                  placeholder={defaultRestockDays}
                  onChange={(e) => setNewRestockDays(groupFaDigits(e.target.value))}
                  suffix="روز"
                />
              </Field>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setShowAddForm(false)}>
                انصراف
              </Button>
              <Button type="submit" variant="primary" size="sm">
                افزودن به لیست
              </Button>
            </div>
          </form>
        </Surface>
      )}

      {/* کارت‌های KPI بالا */}
      <ResultHero
        label="شاخص‌های کلیدی قیمت‌گذاری اسنپ‌پی"
        value={
          <span className="text-accent">
            {result.averageMarkupPercent !== null ? `${faPct(result.averageMarkupPercent, 1)} بیشتر از نقد` : '—'}
          </span>
        }
        sub={
          <>
            میانگین گران‌تر بودن قیمت اسنپ‌پی نسبت به قیمت نقدی معمولی در{' '}
            <span className="font-bold text-ink">{toFaDigits(result.rows.length)} کالا</span>
          </>
        }
      >
        <MetricGrid cols={4} className="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          <Metric
            label="تورم ماهانه"
            value={<bdi dir="ltr" className="num-ltr">{faPct(result.monthlyInflationPercent, 2)}</bdi>}
            sub={`از تورم سالانهٔ ${faPct(numOr(annualInflationPct), 0)}`}
          />
          <Metric
            label="میانگین ماندن کالا در انبار"
            value={`${toFaDigits(result.roundedDefaultHoldingDays)} روز`}
            sub={`دقیق: ${toFaDigits(result.defaultHoldingDays.toFixed(1))} روز · فروش مجدد: ${
              result.inventoryTurnoverPerMonth !== null ? toFaDigits(result.inventoryTurnoverPerMonth.toFixed(2)) : '—'
            } بار/ماه`}
          />
          <Metric
            label="زمان واریز پول از اسنپ‌پی"
            value={`${toFaDigits(result.settlementMonths.toFixed(2))} ماه`}
            sub={`معادل ${toFaDigits(numOr(settlementDelayDays))} روز`}
          />
          <Metric
            label="خطر فروش با قیمت نقد در اسنپ‌پی"
            value={
              <span className={result.lossIfSoldAtCashCount > 0 ? 'text-negative' : 'text-positive'}>
                {toFaDigits(result.lossIfSoldAtCashCount)} از {toFaDigits(result.rows.length)} کالا زیان‌ده
              </span>
            }
            sub="در صورت ثبت قیمت نقد روی اسنپ‌پی"
          />
        </MetricGrid>
      </ResultHero>

      {result.lossIfSoldAtCashCount > 0 && (
        <Notice tone="warn">
          اگر {toFaDigits(result.lossIfSoldAtCashCount)} کالای زیان‌ده را با همان قیمت نقدی معمولی در اسنپ‌پی بفروشید، پس از کسر کارمزد و تاخیر تسویه عملاً به پول روز خرید ضرر می‌کنید.
        </Notice>
      )}

      {/* جدول کالاها */}
      <Surface className="space-y-3 p-4 md:p-5">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
            <CreditCard className="h-4 w-4 text-accent" aria-hidden />
            جدول قیمت‌گذاری کالاها ({toFaDigits(filteredRows.length)})
          </h3>
          <div className="relative sm:w-64">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" aria-hidden />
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
                        خرید: {tomanExact(row.buyPrice)} · سود {faPct(row.appliedProfitPercent, 0)} · کارمزد{' '}
                        {faPct(row.appliedFeePercent, 0)} · خواب {toFaDigits(row.averageHoldingDays.toFixed(1))} روز
                      </p>
                    </div>
                    <Button type="button" variant="outline" size="sm" onClick={() => handleDeleteProduct(row.id)}>
                      <Trash2 className="h-3.5 w-3.5 text-negative" aria-hidden />
                    </Button>
                  </div>

                  {!row.isValid ? (
                    <Notice tone="error">{row.errorReason}</Notice>
                  ) : (
                    <div className="grid grid-cols-2 gap-2 border-t border-divider/50 pt-2 text-[11px]">
                      <div>
                        <p className="text-muted">قیمت نقد معمولی</p>
                        <p className="font-bold text-ink">{tomanExact(row.ordinaryCashPrice)}</p>
                      </div>
                      <div>
                        <p className="text-muted">قیمت نقد (با تورم انبار)</p>
                        <p className="font-bold text-ink">{tomanExact(row.inflationAdjustedCashPrice)}</p>
                      </div>
                      <div className="col-span-2 rounded-lg bg-accent/10 p-2">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-accent">قیمت پیشنهادی اسنپ‌پی</span>
                          <Badge tone="neutral">+{faPct(row.markupOverOrdinaryCashPercent, 1)} از نقد</Badge>
                        </div>
                        <p className="mt-1 text-sm font-extrabold text-accent">
                          {tomanExact(row.suggestedSnappPayPrice)}
                        </p>
                      </div>
                      <div>
                        <p className="text-muted">فروش با نقد در اسنپ‌پی</p>
                        <span className={cn(
                            'num-ltr font-bold',
                            row.realProfitIfSoldAtOrdinaryCash >= 0 ? 'text-positive' : 'text-negative'
                          )}><span dir="rtl" className="persian-amount inline-flex items-baseline gap-1 whitespace-nowrap"><bdi dir="ltr" className="num-ltr">{tomanSigned(row.realProfitIfSoldAtOrdinaryCash).replace(/ تومان$/, '')}</bdi>{tomanSigned(row.realProfitIfSoldAtOrdinaryCash).endsWith(' تومان') && <span className="text-[0.76em] font-medium opacity-80">تومان</span>}</span></span>
                      </div>
                      <div>
                        <p className="text-muted">سود واقعی با قیمت پیشنهادی</p>
                        <span className="num-ltr font-bold text-positive"><span dir="rtl" className="persian-amount inline-flex items-baseline gap-1 whitespace-nowrap"><bdi dir="ltr" className="num-ltr">{tomanSigned(row.realProfitAtSuggestedPrice).replace(/ تومان$/, '')}</bdi>{tomanSigned(row.realProfitAtSuggestedPrice).endsWith(' تومان') && <span className="text-[0.76em] font-medium opacity-80">تومان</span>}</span></span>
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
                    <th className="py-2 pe-3">کالا و مشخصات</th>
                    <th className="py-2 pe-3">قیمت نقد معمولی</th>
                    <th className="py-2 pe-3">نقد (با تورم انبار)</th>
                    <th className="py-2 pe-3">قیمت پیشنهادی اسنپ‌پی</th>
                    <th className="py-2 pe-3">سود واقعی با قیمت نقد</th>
                    <th className="py-2 pe-3">سود واقعی با قیمت پیشنهادی</th>
                    <th className="py-2 pe-3">گران‌تر از نقد</th>
                    <th className="py-2">حذف</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider/60">
                  {filteredRows.map((row) => (
                    <tr key={row.id} className="hover:bg-surface-2/30">
                      <td className="py-2.5 pe-3">
                        <p className="font-bold text-ink">{row.name}</p>
                        <p className="mt-0.5 text-[11px] text-muted">
                          خرید: {tomanExact(row.buyPrice)} · سود {faPct(row.appliedProfitPercent, 0)} · کارمزد{' '}
                          {faPct(row.appliedFeePercent, 0)} · خواب {toFaDigits(row.averageHoldingDays.toFixed(1))} روز
                        </p>
                      </td>
                      {!row.isValid ? (
                        <td colSpan={6} className="py-2.5 pe-3 text-negative">
                          <span className="inline-flex items-center gap-1">
                            <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
                            {row.errorReason}
                          </span>
                        </td>
                      ) : (
                        <>
                          <td className="py-2.5 pe-3 font-semibold text-ink">{tomanExact(row.ordinaryCashPrice)}</td>
                          <td className="py-2.5 pe-3 text-muted">{tomanExact(row.inflationAdjustedCashPrice)}</td>
                          <td className="py-2.5 pe-3">
                            <span className="inline-flex items-center gap-1 font-extrabold text-accent">
                              <TrendingUp className="h-3.5 w-3.5" aria-hidden />
                              {tomanExact(row.suggestedSnappPayPrice)}
                            </span>
                          </td>
                          <td className="py-2.5 pe-3">
                            <span className={cn(
                                'num-ltr font-bold',
                                row.realProfitIfSoldAtOrdinaryCash >= 0 ? 'text-positive' : 'text-negative'
                              )}><span dir="rtl" className="persian-amount inline-flex items-baseline gap-1 whitespace-nowrap"><bdi dir="ltr" className="num-ltr">{tomanSigned(row.realProfitIfSoldAtOrdinaryCash).replace(/ تومان$/, '')}</bdi>{tomanSigned(row.realProfitIfSoldAtOrdinaryCash).endsWith(' تومان') && <span className="text-[0.76em] font-medium opacity-80">تومان</span>}</span></span>
                          </td>
                          <td className="py-2.5 pe-3">
                            <span className="num-ltr font-bold text-positive"><span dir="rtl" className="persian-amount inline-flex items-baseline gap-1 whitespace-nowrap"><bdi dir="ltr" className="num-ltr">{tomanSigned(row.realProfitAtSuggestedPrice).replace(/ تومان$/, '')}</bdi>{tomanSigned(row.realProfitAtSuggestedPrice).endsWith(' تومان') && <span className="text-[0.76em] font-medium opacity-80">تومان</span>}</span></span>
                          </td>
                          <td className="py-2.5 pe-3">
                            <Badge tone="neutral">
                              <Boxes className="h-3 w-3" aria-hidden />
                              {faPct(row.markupOverOrdinaryCashPercent, 1)}
                            </Badge>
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
    </div>
  );
}
