/**
 * ماشین‌حساب «به‌روزرسانی قیمت محصولات» — گام هشتم در گروه کسب‌وکار.
 * - ثبت لیست کالاها با قیمت خرید اولیه، تاریخ خرید شمسی و درصد سود اختصاصی (یا سود عمومی)
 * - ثبت تغییر قیمتهای افزایش/کاهش قیمت (درصدی یا مبلغ ثابت به تومان) برای «همه کالاها» یا کالای خاص
 * - بازپخش ترتیبی رویدادها بر اساس تاریخ شمسی (رفع باگ (I+S)*EXP(T) اکسل)، رند رو به بالای قیمت فروش
 * - تمام ارقام با اعداد فارسی (toFaDigits) + ذخیرهٔ خودکار در localStorage + چیدمان PWA موبایل و دسکتاپ
 */
import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Layers,
  Plus,
  RotateCcw,
  Search,
  Tag,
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
  ALL_PRODUCTS_TARGET,
  DEFAULT_PRICE_UPDATE_GLOBAL_PROFIT_PERCENT,
  DEFAULT_PRICE_UPDATE_PRODUCTS,
  DEFAULT_PRICE_UPDATE_ROUND_STEP,
  DEFAULT_PRICE_UPDATE_RULES,
  evaluateProductPriceUpdates,
  type PriceUpdateRuleInput,
  type ProductPriceItemInput
} from '@/features/calculators/domain';
import { ResultHero } from './StatCard';
import { numOr } from './parse';

const STORAGE_KEY = 'darino_product_price_update_v1';

interface PersistedState {
  globalProfitPercent: string;
  roundStep: number;
  includeSameDayUpdates: boolean;
  products: ProductPriceItemInput[];
  rules: PriceUpdateRuleInput[];
}

function groupFaDigits(raw: string): string {
  const en = toEnDigits(raw).replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '');
  if (en === '') return '';
  return toFaDigits(Number(en).toLocaleString('en-US'));
}

function groupFaSignedDecimal(raw: string): string {
  const en = toEnDigits(raw).replace(/[٫،/]/g, '.');
  const isNeg = en.startsWith('-');
  const unsigned = en.replace(/[^\d.]/g, '');
  const parts = unsigned.split('.');
  const clean = parts.length > 1 ? `${parts[0]}.${parts.slice(1).join('')}` : unsigned;
  return toFaDigits((isNeg ? '-' : '') + clean);
}

function groupFaSignedInt(raw: string): string {
  const en = toEnDigits(raw);
  const isNeg = en.startsWith('-');
  const digits = en.replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '');
  if (digits === '') return isNeg ? '-' : '';
  return toFaDigits((isNeg ? '-' : '') + Number(digits).toLocaleString('en-US'));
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

const faPctSigned = (v: number | null, digits = 2) => {
  if (v === null || !Number.isFinite(v)) return '—';
  const rounded = Number(v.toFixed(digits));
  const absFa = toFaDigits(Math.abs(rounded).toLocaleString('en-US', { maximumFractionDigits: digits }));
  if (rounded > 0) return `+${absFa}٪`;
  if (rounded < 0) return `-${absFa}٪`;
  return '۰٪';
};

const faPct = (v: number | null, digits = 1) => {
  if (v === null || !Number.isFinite(v)) return '—';
  const rounded = Number(v.toFixed(digits));
  const absFa = toFaDigits(Math.abs(rounded).toLocaleString('en-US', { maximumFractionDigits: digits }));
  if (rounded < 0) return `-${absFa}٪`;
  return `${absFa}٪`;
};

function loadInitialState(): PersistedState {
  const fallback: PersistedState = {
    globalProfitPercent: toFaDigits(String(DEFAULT_PRICE_UPDATE_GLOBAL_PROFIT_PERCENT)),
    roundStep: DEFAULT_PRICE_UPDATE_ROUND_STEP,
    includeSameDayUpdates: true,
    products: DEFAULT_PRICE_UPDATE_PRODUCTS,
    rules: DEFAULT_PRICE_UPDATE_RULES
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    if (!Array.isArray(parsed.products) || !Array.isArray(parsed.rules)) return fallback;
    return {
      globalProfitPercent:
        typeof parsed.globalProfitPercent === 'string' ? parsed.globalProfitPercent : fallback.globalProfitPercent,
      roundStep: typeof parsed.roundStep === 'number' ? parsed.roundStep : fallback.roundStep,
      includeSameDayUpdates:
        typeof parsed.includeSameDayUpdates === 'boolean'
          ? parsed.includeSameDayUpdates
          : fallback.includeSameDayUpdates,
      products: parsed.products,
      rules: parsed.rules
    };
  } catch {
    return fallback;
  }
}

export function ProductPriceUpdateCalculator() {
  const initial = useMemo(() => loadInitialState(), []);
  const [globalProfitPercent, setGlobalProfitPercent] = useState(initial.globalProfitPercent);
  const [roundStep, setRoundStep] = useState(initial.roundStep);
  const [includeSameDayUpdates, setIncludeSameDayUpdates] = useState(initial.includeSameDayUpdates);
  const [products, setProducts] = useState<ProductPriceItemInput[]>(initial.products);
  const [rules, setRules] = useState<PriceUpdateRuleInput[]>(initial.rules);

  const [searchQuery, setSearchQuery] = useState('');
  const [showAddProductForm, setShowAddProductForm] = useState(false);
  const [showAddRuleForm, setShowAddRuleForm] = useState(false);

  // فرم افزودن کالا
  const [newProdName, setNewProdName] = useState('');
  const [newProdBuyPrice, setNewProdBuyPrice] = useState('');
  const [newProdDate, setNewProdDate] = useState('۱۴۰۵/۰۸/۰۱');
  const [newProdCustomProfit, setNewProdCustomProfit] = useState('');

  // فرم افزودن رویداد تغییر قیمت
  const [newRuleDate, setNewRuleDate] = useState('۱۴۰۵/۰۸/۱۵');
  const [newRuleTarget, setNewRuleTarget] = useState(ALL_PRODUCTS_TARGET);
  const [newRulePercent, setNewRulePercent] = useState('');
  const [newRuleFixed, setNewRuleFixed] = useState('');
  const [newRuleNote, setNewRuleNote] = useState('');

  useEffect(() => {
    try {
      const payload: PersistedState = {
        globalProfitPercent,
        roundStep,
        includeSameDayUpdates,
        products,
        rules
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // نادیده گرفتن خطای ذخیره
    }
  }, [globalProfitPercent, roundStep, includeSameDayUpdates, products, rules]);

  const summary = useMemo(
    () =>
      evaluateProductPriceUpdates(products, rules, {
        globalProfitPercent: numOr(globalProfitPercent, DEFAULT_PRICE_UPDATE_GLOBAL_PROFIT_PERCENT),
        roundStep,
        includeSameDayUpdates
      }),
    [products, rules, globalProfitPercent, roundStep, includeSameDayUpdates]
  );

  const ruleStatusById = useMemo(
    () => new Map(summary.ruleStatuses.map((s) => [s.id, s])),
    [summary.ruleStatuses]
  );

  const filteredRows = useMemo(() => {
    const q = toEnDigits(searchQuery).trim().toLowerCase();
    if (!q) return summary.rows;
    return summary.rows.filter((r) => toEnDigits(r.name).toLowerCase().includes(q));
  }, [summary.rows, searchQuery]);

  function handleAddProduct(e: React.FormEvent) {
    e.preventDefault();
    const buy = numOr(newProdBuyPrice);
    if (!newProdName.trim() || buy <= 0) return;

    const customProfit =
      newProdCustomProfit.trim() === '' ? null : numOr(newProdCustomProfit);

    setProducts((prev) => [
      ...prev,
      {
        id: `pp-${Date.now()}`,
        name: newProdName.trim(),
        baseBuyPrice: buy,
        purchaseDate: toEnDigits(newProdDate).trim(),
        customProfitPercent: customProfit
      }
    ]);
    setNewProdName('');
    setNewProdBuyPrice('');
    setNewProdCustomProfit('');
    setShowAddProductForm(false);
  }

  function handleAddRule(e: React.FormEvent) {
    e.preventDefault();
    if (!newRuleDate.trim() || !newRuleTarget.trim()) return;
    const pct = newRulePercent.trim() === '' || newRulePercent.trim() === '-' ? 0 : numOr(newRulePercent);
    const fixed = newRuleFixed.trim() === '' || newRuleFixed.trim() === '-' ? 0 : numOr(newRuleFixed);

    setRules((prev) => [
      ...prev,
      {
        id: `pu-${Date.now()}`,
        date: toEnDigits(newRuleDate).trim(),
        target: newRuleTarget.trim(),
        percentChange: pct,
        fixedChange: fixed,
        note: newRuleNote.trim() || undefined
      }
    ]);
    setNewRulePercent('');
    setNewRuleFixed('');
    setNewRuleNote('');
    setShowAddRuleForm(false);
  }

  function handleDeleteProduct(id: string) {
    setProducts((prev) => prev.filter((p) => p.id !== id));
  }

  function handleDeleteRule(id: string) {
    setRules((prev) => prev.filter((r) => r.id !== id));
  }

  function handleResetSample() {
    setGlobalProfitPercent(toFaDigits(String(DEFAULT_PRICE_UPDATE_GLOBAL_PROFIT_PERCENT)));
    setRoundStep(DEFAULT_PRICE_UPDATE_ROUND_STEP);
    setIncludeSameDayUpdates(true);
    setProducts(DEFAULT_PRICE_UPDATE_PRODUCTS);
    setRules(DEFAULT_PRICE_UPDATE_RULES);
    setSearchQuery('');
  }

  return (
    <div className="space-y-4">
      {/* نوار تنظیمات عمومی و کنترل */}
      <Surface className="space-y-3.5 border-divider/85 p-3.5 sm:p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-ink sm:text-sm">
              به‌روزرسانی قیمت محصولات (به ترتیب تاریخ)
            </p>
            <p className="mt-0.5 text-xs leading-5 text-muted">
              تغییرات قیمت عمومی («همه کالاها») یا تک‌کالا را به ترتیب تاریخ روی قیمت خرید اعمال می‌کند و قیمت فروش رندشده را نشان می‌دهد.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={handleResetSample}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden />
              بازنشانی به نمونه
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={() => setShowAddRuleForm((v) => !v)}>
              <CalendarClock className="h-3.5 w-3.5" aria-hidden />
              {showAddRuleForm ? 'بستن فرم تغییر قیمت' : 'ثبت تغییر قیمت'}
            </Button>
            <Button type="button" variant="primary" size="sm" onClick={() => setShowAddProductForm((v) => !v)}>
              <Plus className="h-3.5 w-3.5" aria-hidden />
              {showAddProductForm ? 'بستن فرم کالا' : 'افزودن کالا'}
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 border-t border-divider/60 pt-3 sm:grid-cols-3">
          <Field label="درصد سود عمومی همه کالاها">
            <Input
              dir="ltr"
              inputMode="decimal"
              value={globalProfitPercent}
              onChange={(e) => setGlobalProfitPercent(groupFaSignedDecimal(e.target.value))}
              suffix="٪"
            />
          </Field>
          <Field label="رند کردن قیمت فروش (رو به بالا)">
            <select
              aria-label="گام رند کردن قیمت فروش"
              value={roundStep}
              onChange={(e) => setRoundStep(Number(e.target.value))}
              className="h-10 w-full rounded-xl border border-divider bg-surface-2/60 px-3 text-xs font-semibold text-ink outline-none transition focus:border-accent"
            >
              <option value={1000}>رند به {toFaDigits('1,000')} تومان</option>
              <option value={5000}>رند به {toFaDigits('5,000')} تومان</option>
              <option value={10000}>رند به {toFaDigits('10,000')} تومان</option>
              <option value={50000}>رند به {toFaDigits('50,000')} تومان</option>
              <option value={100000}>رند به {toFaDigits('100,000')} تومان</option>
              <option value={1}>بدون رند کردن</option>
            </select>
          </Field>
          <Field label="تغییر هم‌روز خرید حساب شود؟">
            <select
              aria-label="قاعده تاریخ خرید"
              value={includeSameDayUpdates ? 'inclusive' : 'after'}
              onChange={(e) => setIncludeSameDayUpdates(e.target.value === 'inclusive')}
              className="h-10 w-full rounded-xl border border-divider bg-surface-2/60 px-3 text-xs font-semibold text-ink outline-none transition focus:border-accent"
            >
              <option value="inclusive">بله، همان روز هم اعمال شود</option>
              <option value="after">خیر، فقط از فردای خرید</option>
            </select>
          </Field>
        </div>
      </Surface>

      {/* فرم افزودن تغییر قیمت */}
      {showAddRuleForm && (
        <Surface className="space-y-3 border-accent/35 bg-accent/[0.03] p-4">
          <p className="text-xs font-extrabold text-ink">ثبت تغییر قیمت جدید</p>
          <form onSubmit={handleAddRule} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <Field label="تاریخ شمسی *">
                <Input
                  dir="ltr"
                  value={newRuleDate}
                  placeholder="۱۴۰۵/۰۸/۱۵"
                  onChange={(e) => setNewRuleDate(toFaDigits(e.target.value))}
                  required
                />
              </Field>
              <Field label="کالای هدف *">
                <select
                  aria-label="انتخاب کالای هدف"
                  value={newRuleTarget}
                  onChange={(e) => setNewRuleTarget(e.target.value)}
                  className="h-10 w-full rounded-xl border border-divider bg-surface-2/60 px-3 text-xs font-semibold text-ink outline-none transition focus:border-accent"
                >
                  <option value={ALL_PRODUCTS_TARGET}>{ALL_PRODUCTS_TARGET}</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.name}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="درصد تغییر (مثبت/منفی)">
                <Input
                  dir="ltr"
                  inputMode="decimal"
                  value={newRulePercent}
                  placeholder="مثلاً ۵"
                  onChange={(e) => setNewRulePercent(groupFaSignedDecimal(e.target.value))}
                  suffix="٪"
                />
              </Field>
              <Field label="مبلغ تغییر ثابت (تومان)">
                <Input
                  dir="ltr"
                  inputMode="numeric"
                  value={newRuleFixed}
                  placeholder="مثلاً ۲,۰۰۰,۰۰۰"
                  onChange={(e) => setNewRuleFixed(groupFaSignedInt(e.target.value))}
                  suffix="تومان"
                />
              </Field>
              <Field label="توضیحات">
                <Input
                  value={newRuleNote}
                  placeholder="مثلاً لیست جدید پخش"
                  onChange={(e) => setNewRuleNote(e.target.value)}
                />
              </Field>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setShowAddRuleForm(false)}>
                انصراف
              </Button>
              <Button type="submit" variant="primary" size="sm">
                ثبت تغییر قیمت
              </Button>
            </div>
          </form>
        </Surface>
      )}

      {/* فرم افزودن کالا */}
      {showAddProductForm && (
        <Surface className="space-y-3 border-accent/35 bg-accent/[0.03] p-4">
          <p className="text-xs font-extrabold text-ink">افزودن کالای جدید به لیست قیمت</p>
          <form onSubmit={handleAddProduct} className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Field label="نام کالا *">
                <Input
                  value={newProdName}
                  placeholder="مثلاً A56 256/8 مشکی"
                  onChange={(e) => setNewProdName(e.target.value)}
                  required
                />
              </Field>
              <Field label="قیمت خرید اولیه *">
                <Input
                  dir="ltr"
                  inputMode="numeric"
                  value={newProdBuyPrice}
                  placeholder="۰"
                  onChange={(e) => setNewProdBuyPrice(groupFaDigits(e.target.value))}
                  suffix="تومان"
                  required
                />
              </Field>
              <Field label="تاریخ خرید شمسی *">
                <Input
                  dir="ltr"
                  value={newProdDate}
                  placeholder="۱۴۰۵/۰۸/۰۱"
                  onChange={(e) => setNewProdDate(toFaDigits(e.target.value))}
                  required
                />
              </Field>
              <Field label="درصد سود اختصاصی (اختیاری)">
                <Input
                  dir="ltr"
                  inputMode="decimal"
                  value={newProdCustomProfit}
                  placeholder={`پیش‌فرض ${globalProfitPercent}٪`}
                  onChange={(e) => setNewProdCustomProfit(groupFaSignedDecimal(e.target.value))}
                  suffix="٪"
                />
              </Field>
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" size="sm" onClick={() => setShowAddProductForm(false)}>
                انصراف
              </Button>
              <Button type="submit" variant="primary" size="sm">
                افزودن کالا
              </Button>
            </div>
          </form>
        </Surface>
      )}

      {/* خلاصه KPI */}
      <ResultHero
        label="جمع قیمت خرید امروز همه کالاها"
        value={<span className="text-accent">{tomanExact(summary.totalTodayBuyValue)}</span>}
        sub={
          <>
            برای <span className="font-bold text-ink">{toFaDigits(summary.validProductCount)} کالا</span> (
            <span className="font-bold text-ink">{toFaDigits(summary.updatedProductCount)} کالای به‌روزشده</span> با{' '}
            <span className="font-bold text-ink">{toFaDigits(summary.validRuleCount)} تغییر قیمت معتبر</span>)
          </>
        }
      >
        <MetricGrid cols={4} className="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          <Metric
            label="جمع قیمت خرید اولیه"
            value={tomanExact(summary.totalBaseBuyValue)}
            sub="پایهٔ ثبت‌شده در لیست"
          />
          <Metric
            label="میانگین رشد قیمت خرید"
            value={
              <bdi dir="ltr" className={cn('num-ltr', summary.averageBuyChangePercent >= 0 ? 'text-warn' : 'text-positive')}>
                {faPctSigned(summary.averageBuyChangePercent, 2)}
              </bdi>
            }
            sub={`بیشترین رشد: ${faPctSigned(summary.maxBuyChangePercent, 2)}`}
          />
          <Metric
            label="جمع ارزش فروش پیشنهادی"
            value={tomanExact(summary.totalSellValue)}
            sub="پس از سود و رند به بالا"
          />
          <Metric
            label="جمع سود خالص هر دور فروش"
            value={
              <span className="num-ltr text-positive">
                <span dir="rtl" className="persian-amount inline-flex items-baseline gap-1 whitespace-nowrap">
                  <bdi dir="ltr" className="num-ltr">{tomanSigned(summary.totalProfitValue).replace(/ تومان$/, '')}</bdi>
                  {tomanSigned(summary.totalProfitValue).endsWith(' تومان') && (
                    <span className="text-[0.72em] font-medium opacity-80">تومان</span>
                  )}
                </span>
              </span>
            }
            sub="اختلاف قیمت فروش و خرید امروز"
          />
        </MetricGrid>
      </ResultHero>

      {(summary.invalidProductCount > 0 || summary.invalidRuleCount > 0) && (
        <Notice tone="warn">
          {summary.invalidRuleCount > 0 && (
            <span>
              {toFaDigits(summary.invalidRuleCount)} تغییر قیمت به دلیل تاریخ نامعتبر یا درصد غیرمجاز اعمال نشد.{' '}
            </span>
          )}
          {summary.invalidProductCount > 0 && (
            <span>{toFaDigits(summary.invalidProductCount)} ردیف کالا دارای خطای ورودی است.</span>
          )}
        </Notice>
      )}

      {/* جدول ۱: تغییرات قیمت */}
      <Surface className="space-y-3 p-4 md:p-5">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
            <CalendarClock className="h-4 w-4 text-accent" aria-hidden />
            تغییرات ثبت‌شده قیمت ({toFaDigits(rules.length)})
          </h3>
          <Badge tone="neutral">ترتیب زمانی خودکار</Badge>
        </div>

        {rules.length === 0 ? (
          <Notice tone="info">تغییر قیمتی ثبت نشده است. قیمت خرید امروز همان قیمت خرید اولیه خواهد بود.</Notice>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {rules.map((rule) => {
              const status = ruleStatusById.get(rule.id);
              const isValid = status?.isValid ?? true;
              return (
                <div
                  key={rule.id}
                  className={cn(
                    'flex items-start justify-between gap-3 rounded-xl border p-3 text-xs',
                    isValid ? 'border-divider/80 bg-surface-2/30' : 'border-negative/50 bg-negative/5'
                  )}
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={rule.target === ALL_PRODUCTS_TARGET ? 'brand' : 'neutral'}>
                        {rule.target}
                      </Badge>
                      <span className="font-bold text-ink">{toFaDigits(rule.date)}</span>
                      {isValid && (
                        <span className="text-[11px] text-muted">
                          ({toFaDigits(status?.matchedProductCount ?? 0)} کالا)
                        </span>
                      )}
                    </div>
                    <p className="font-semibold text-ink">
                      {rule.percentChange !== 0 && (
                        <bdi dir="ltr" className="num-ltr me-2 text-accent">
                          {faPctSigned(rule.percentChange, 2)}
                        </bdi>
                      )}
                      {rule.fixedChange !== 0 && (
                        <span className="num-ltr text-ink"><span dir="rtl" className="persian-amount inline-flex items-baseline gap-1 whitespace-nowrap"><bdi dir="ltr" className="num-ltr">{tomanSigned(rule.fixedChange).replace(/ تومان$/, '')}</bdi>{tomanSigned(rule.fixedChange).endsWith(' تومان') && <span className="text-[0.76em] font-medium opacity-80">تومان</span>}</span></span>
                      )}
                      {rule.percentChange === 0 && rule.fixedChange === 0 && (
                        <span className="text-muted">بدون تغییر</span>
                      )}
                    </p>
                    {rule.note && <p className="text-[11px] text-muted">{rule.note}</p>}
                    {!isValid && status?.errorReason && (
                      <p className="flex items-center gap-1 text-[11px] font-semibold text-negative">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden />
                        {status.errorReason}
                      </p>
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    title="حذف تغییر قیمت"
                    onClick={() => handleDeleteRule(rule.id)}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-negative" aria-hidden />
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </Surface>

      {/* جدول ۲: لیست کالاها و قیمت‌های به‌روزشده */}
      <Surface className="space-y-3 p-4 md:p-5">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
            <Layers className="h-4 w-4 text-accent" aria-hidden />
            لیست قیمت کالاها ({toFaDigits(filteredRows.length)})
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
                        خرید: {toFaDigits(row.purchaseDate)} · پایه: {tomanExact(row.baseBuyPrice)}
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
                        <p className="text-muted">قیمت خرید امروز</p>
                        <p className="font-bold text-ink">{tomanExact(row.todayBuyPrice)}</p>
                      </div>
                      <div>
                        <p className="text-muted">تغییر خرید ({toFaDigits(row.appliedRulesCount)} تغییر)</p>
                        <bdi dir="ltr" className="num-ltr font-semibold text-warn">
                          {faPctSigned(row.buyPriceDeltaPercent, 2)}
                        </bdi>
                      </div>
                      <div className="col-span-2 rounded-lg bg-accent/10 p-2">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-accent">قیمت فروش رندشده</span>
                          <Badge tone="neutral">
                            سود {faPct(row.effectiveProfitPercent, 1)}
                            {row.customProfitPercent !== null ? ' (اختصاصی)' : ''}
                          </Badge>
                        </div>
                        <p className="mt-1 text-sm font-extrabold text-accent">{tomanExact(row.sellPrice)}</p>
                      </div>
                      <div className="col-span-2 flex items-center justify-between">
                        <span className="text-muted">سود هر واحد:</span>
                        <span className="num-ltr font-bold text-positive"><span dir="rtl" className="persian-amount inline-flex items-baseline gap-1 whitespace-nowrap"><bdi dir="ltr" className="num-ltr">{tomanSigned(row.unitProfit).replace(/ تومان$/, '')}</bdi>{tomanSigned(row.unitProfit).endsWith(' تومان') && <span className="text-[0.76em] font-medium opacity-80">تومان</span>}</span></span>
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
                    <th className="py-2 pe-3">نام کالا و تاریخ خرید</th>
                    <th className="py-2 pe-3">قیمت خرید اولیه</th>
                    <th className="py-2 pe-3">تغییر خرید</th>
                    <th className="py-2 pe-3">قیمت خرید امروز</th>
                    <th className="py-2 pe-3">درصد سود</th>
                    <th className="py-2 pe-3">قیمت فروش رندشده</th>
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
                          تاریخ خرید: {toFaDigits(row.purchaseDate)}
                          {row.appliedRulesCount > 0 && (
                            <span className="ms-2 text-accent">
                              · {toFaDigits(row.appliedRulesCount)} تغییر اعمال‌شده
                            </span>
                          )}
                        </p>
                      </td>
                      <td className="py-2.5 pe-3 text-ink">{tomanExact(row.baseBuyPrice)}</td>
                      {!row.isValid ? (
                        <td colSpan={5} className="py-2.5 pe-3 text-negative">
                          <span className="inline-flex items-center gap-1">
                            <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
                            {row.errorReason}
                          </span>
                        </td>
                      ) : (
                        <>
                          <td className="py-2.5 pe-3">
                            <bdi
                              dir="ltr"
                              className={cn(
                                'num-ltr font-semibold',
                                row.buyPriceDelta > 0
                                  ? 'text-warn'
                                  : row.buyPriceDelta < 0
                                    ? 'text-positive'
                                    : 'text-muted'
                              )}
                            >
                              {faPctSigned(row.buyPriceDeltaPercent, 2)}
                            </bdi>
                            {row.buyPriceDelta !== 0 && (
                              <p className="mt-0.5 text-[11px] text-muted">
                                <span className="num-ltr"><span dir="rtl" className="persian-amount inline-flex items-baseline gap-1 whitespace-nowrap"><bdi dir="ltr" className="num-ltr">{tomanSigned(row.buyPriceDelta).replace(/ تومان$/, '')}</bdi>{tomanSigned(row.buyPriceDelta).endsWith(' تومان') && <span className="text-[0.76em] font-medium opacity-80">تومان</span>}</span></span>
                              </p>
                            )}
                          </td>
                          <td className="py-2.5 pe-3 font-bold text-ink">{tomanExact(row.todayBuyPrice)}</td>
                          <td className="py-2.5 pe-3">
                            <span className="inline-flex items-center gap-1 text-muted">
                              <Tag className="h-3 w-3" aria-hidden />
                              {faPct(row.effectiveProfitPercent, 1)}
                              {row.customProfitPercent !== null && (
                                <Badge tone="brand">اختصاصی</Badge>
                              )}
                            </span>
                          </td>
                          <td className="py-2.5 pe-3">
                            <span className="inline-flex items-center gap-1 font-extrabold text-accent">
                              <TrendingUp className="h-3.5 w-3.5" aria-hidden />
                              {tomanExact(row.sellPrice)}
                            </span>
                          </td>
                          <td className="py-2.5 pe-3">
                            <span className="num-ltr font-bold text-positive"><span dir="rtl" className="persian-amount inline-flex items-baseline gap-1 whitespace-nowrap"><bdi dir="ltr" className="num-ltr">{tomanSigned(row.unitProfit).replace(/ تومان$/, '')}</bdi>{tomanSigned(row.unitProfit).endsWith(' تومان') && <span className="text-[0.76em] font-medium opacity-80">تومان</span>}</span></span>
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
