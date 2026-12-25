/**
 * ماشین‌حساب «سود واقعی و قیمت‌گذاری» — همهٔ محاسبات در domain/salesProfit؛
 * این فایل فقط چیدمان ساده، شفاف و روان برای کاربر عادی (وب و PWA) است.
 */
import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BadgePercent,
  CheckCircle2,
  PackagePlus,
  Receipt,
  Store,
  Trash2,
  TrendingUp
} from 'lucide-react';
import { Surface } from '@/shared/components/ui/GlassCard';
import { Field, Input } from '@/shared/components/ui/Input';
import { Button } from '@/shared/components/ui/Button';
import { Badge } from '@/shared/components/ui/Badge';
import { SegmentedControl } from '@/shared/components/ui/SegmentedControl';
import { KeyValueList, Metric, MetricGrid } from '@/shared/components/ui/FinancialValue';
import { Notice } from '@/shared/components/ui/StateViews';
import { Disclosure } from '@/shared/components/ui/Disclosure';
import { cn } from '@/shared/lib/cn';
import { fmtTomanAmount, toEnDigits, toFaDigits } from '@/shared/utils/formatters';
import {
  calcProductPricing,
  calcSalesProfitSummary,
  type FixedCostAllocationMode,
  type ProductPricingInput,
  type TargetProfitBasis
} from '@/features/calculators/domain';
import { CalcShell, ResultHero, ResultPlaceholder } from './StatCard';
import { numOr } from './parse';

type PlanningStage = 'pre_launch' | 'active';

interface EditableProductRow {
  id: string;
  name: string;
  purchasePrice: string;
  sellingPrice: string;
}

const INITIAL_PRODUCTS: EditableProductRow[] = [
  { id: 'p1', name: 'کابل شارژ تایپ‌سی', purchasePrice: '۱۲۰٬۰۰۰', sellingPrice: '۱۶۰٬۰۰۰' },
  { id: 'p2', name: 'شارژر دیواری فست', purchasePrice: '۶۵۰٬۰۰۰', sellingPrice: '۸۵۰٬۰۰۰' },
  { id: 'p3', name: 'اسپیکر بلوتوث', purchasePrice: '۲٬۰۰۰٬۰۰۰', sellingPrice: '۲٬۸۰۰٬۰۰۰' }
];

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

const faPct = (v: number | null, digits = 1, signed = false) => {
  if (v === null || !Number.isFinite(v)) return '—';
  const rounded = Number(v.toFixed(digits));
  const absFa = toFaDigits(Math.abs(rounded).toLocaleString('en-US', { maximumFractionDigits: digits }));
  if (signed && rounded > 0) return `+${absFa}٪`;
  if (rounded < 0) return `-${absFa}٪`;
  return `${absFa}٪`;
};

function SignedToman({ value, className }: { value: number | null; className?: string }) {
  const formatted = tomanSigned(value);
  const hasUnit = formatted.endsWith(' تومان');
  const numPart = hasUnit ? formatted.replace(/ تومان$/, '') : formatted;
  return (
    <span className={cn('num-ltr', className)}>
      <span dir="rtl" className="persian-amount inline-flex items-baseline gap-1 whitespace-nowrap">
        <bdi dir="ltr" className="num-ltr">{numPart}</bdi>
        {hasUnit && <span className="text-[0.76em] font-medium opacity-80">تومان</span>}
      </span>
    </span>
  );
}

function FaTomanInput({
  value,
  onChange,
  placeholder = '۰',
  suffix = 'تومان'
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  suffix?: string;
}) {
  return (
    <Input
      dir="ltr"
      inputMode="numeric"
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(groupFaDigits(e.target.value))}
      suffix={suffix}
    />
  );
}

function FaPctInput({
  value,
  onChange,
  placeholder = '۰'
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <Input
      dir="ltr"
      inputMode="decimal"
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(groupFaDecimal(e.target.value))}
      suffix="٪"
    />
  );
}

export interface SalesProfitIncomingProduct {
  id: string;
  name: string;
  unitCost: number;
  suggestedPrice?: number;
}

export interface SalesProfitToBreakEvenPayload {
  monthlyFixedCosts: number;
  grossMarginPercent: number;
  monthlyRevenue: number;
  averageOrderValue: number;
}

export function SalesProfitCalculator({
  incomingProduct,
  onSendToBreakEven
}: {
  incomingProduct?: SalesProfitIncomingProduct | null;
  onSendToBreakEven?: (payload: SalesProfitToBreakEvenPayload) => void;
} = {}) {
  const [stage, setStage] = useState<PlanningStage>('pre_launch');

  // فروش و خرید ماهانه
  const [revenue, setRevenue] = useState('۹۰۰٬۰۰۰٬۰۰۰');
  const [cogs, setCogs] = useState('۶۹۰٬۰۰۰٬۰۰۰');
  const [orders, setOrders] = useState('۶۵۰');
  const [inflationPct, setInflationPct] = useState('۰');

  // هزینه‌های ثابت ماهانه
  const [rent, setRent] = useState('۲۵٬۰۰۰٬۰۰۰');
  const [ads, setAds] = useState('۲۰٬۰۰۰٬۰۰۰');
  const [utilities, setUtilities] = useState('۳٬۰۰۰٬۰۰۰');
  const [staffSalary, setStaffSalary] = useState('۴۰٬۰۰۰٬۰۰۰');
  const [ownerSalary, setOwnerSalary] = useState('۳۰٬۰۰۰٬۰۰۰');
  const [freight, setFreight] = useState('۵٬۰۰۰٬۰۰۰');
  const [internet, setInternet] = useState('۲٬۰۰۰٬۰۰۰');
  const [otherFixed, setOtherFixed] = useState('');

  // هزینه‌های متغیر هر فروش و درصدی
  const [packaging, setPackaging] = useState('۱۵٬۰۰۰');
  const [shipping, setShipping] = useState('۲۵٬۰۰۰');
  const [otherPerOrder, setOtherPerOrder] = useState('');
  const [gatewayPct, setGatewayPct] = useState('۱');
  const [commissionPct, setCommissionPct] = useState('۰');
  const [returnsPct, setReturnsPct] = useState('۱');
  const [otherSalesPct, setOtherSalesPct] = useState('');

  // مالیات، سود هدف و روش تقسیم هزینه‌های ثابت
  const [taxEnabled, setTaxEnabled] = useState<'yes' | 'no'>('yes');
  const [taxRatePct, setTaxRatePct] = useState('۱۵');
  const [targetProfitPct, setTargetProfitPct] = useState('۱۰');
  const [targetBasis, setTargetBasis] = useState<TargetProfitBasis>('after_tax');
  const [roundingStep, setRoundingStep] = useState('۱۰٬۰۰۰');
  const [allocationMode, setAllocationMode] = useState<FixedCostAllocationMode>('percent_of_sale');

  // جدول کالاها
  const [products, setProducts] = useState<EditableProductRow[]>(INITIAL_PRODUCTS);
  const [appliedProductKey, setAppliedProductKey] = useState<string | null>(null);

  if (incomingProduct && incomingProduct.id !== appliedProductKey) {
    setAppliedProductKey(incomingProduct.id);
    setProducts((prev) => [
      {
        id: `in-${incomingProduct.id}`,
        name: incomingProduct.name,
        purchasePrice: groupFaDigits(String(Math.round(incomingProduct.unitCost))),
        sellingPrice: incomingProduct.suggestedPrice
          ? groupFaDigits(String(Math.round(incomingProduct.suggestedPrice)))
          : ''
      },
      ...prev
    ]);
  }

  const monthlyFixedCosts =
    numOr(rent) +
    numOr(ads) +
    numOr(utilities) +
    numOr(staffSalary) +
    numOr(ownerSalary) +
    numOr(freight) +
    numOr(internet) +
    numOr(otherFixed);

  const perOrderVariableCost = numOr(packaging) + numOr(shipping) + numOr(otherPerOrder);
  const variableSalesPercent =
    numOr(gatewayPct) + numOr(commissionPct) + numOr(returnsPct) + numOr(otherSalesPct);

  const calcInput = useMemo(
    () => ({
      monthlyFixedCosts,
      monthlyRevenue: numOr(revenue),
      monthlyCogs: numOr(cogs),
      monthlyOrders: numOr(orders),
      perOrderVariableCost,
      variableSalesPercent,
      taxEnabled: taxEnabled === 'yes',
      taxRatePercent: numOr(taxRatePct),
      targetProfitPercent: numOr(targetProfitPct),
      targetProfitBasis: targetBasis,
      priceRoundingStep: Math.max(1, numOr(roundingStep)),
      allocationMode,
      replacementInflationPercent: numOr(inflationPct)
    }),
    [
      monthlyFixedCosts,
      revenue,
      cogs,
      orders,
      perOrderVariableCost,
      variableSalesPercent,
      taxEnabled,
      taxRatePct,
      targetProfitPct,
      targetBasis,
      roundingStep,
      allocationMode,
      inflationPct
    ]
  );

  const summary = useMemo(() => calcSalesProfitSummary(calcInput), [calcInput]);

  const productResults = useMemo(() => {
    if (!summary) return [];
    return products.map((row) => {
      const item: ProductPricingInput = {
        id: row.id,
        name: row.name.trim() || 'کالای بدون نام',
        purchasePrice: numOr(row.purchasePrice),
        sellingPrice: numOr(row.sellingPrice) > 0 ? numOr(row.sellingPrice) : null
      };
      return { row, res: calcProductPricing(item, calcInput, summary) };
    });
  }, [products, calcInput, summary]);

  const updateProduct = (id: string, patch: Partial<EditableProductRow>) => {
    setProducts((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  };

  const addProduct = () => {
    setProducts((prev) => [
      ...prev,
      { id: `p-${Date.now()}`, name: `کالای ${toFaDigits(prev.length + 1)}`, purchasePrice: '', sellingPrice: '' }
    ]);
  };

  const removeProduct = (id: string) => {
    setProducts((prev) => prev.filter((p) => p.id !== id));
  };

  const isPreLaunch = stage === 'pre_launch';

  const top = (
    <Surface className="flex flex-col gap-3 border-divider/85 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4">
      <div className="min-w-0">
        <p className="text-xs font-extrabold text-ink sm:text-sm">
          سود ماهانه و قیمت مناسب فروش کالاها
        </p>
        <p className="mt-0.5 text-xs leading-5 text-muted">
          {isPreLaunch
            ? 'اگر هنوز کسب‌وکار خود را شروع نکرده‌اید، فروش و هزینه‌های پیش‌بینی‌شده ماهانه را وارد کنید تا سود احتمالی و قیمت مناسب فروش هر کالا مشخص شود.'
            : 'فروش و هزینه‌های ماهانه خود را وارد کنید تا سود خالص کسب‌وکار و قیمت فروش پیشنهادی هر کالا محاسبه شود.'}
        </p>
      </div>
      <SegmentedControl<PlanningStage>
        label="حالت کاری"
        size="sm"
        value={stage}
        onChange={setStage}
        options={[
          { value: 'pre_launch', label: 'پیش از راه‌اندازی کسب‌وکار' },
          { value: 'active', label: 'کسب‌وکار فعال' }
        ]}
      />
    </Surface>
  );

  const inputs = (
    <>
      {/* ۱. فروش و هزینه خرید کالا در ماه */}
      <div className="space-y-3">
        <p className="text-xs font-extrabold text-ink">
          ۱. فروش و هزینه خرید کالا در ماه
        </p>
        <Field label={isPreLaunch ? 'فروش پیش‌بینی‌شده ماهانه' : 'مجموع فروش ماهانه'}>
          <FaTomanInput value={revenue} onChange={setRevenue} />
        </Field>
        <Field
          label="هزینه خرید کالاهایی که در این ماه فروخته می‌شوند"
          hint="فقط بهای کالاهای فروخته‌شده در همین ماه، نه کل خرید انبار."
        >
          <FaTomanInput value={cogs} onChange={setCogs} />
        </Field>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="تعداد سفارش در ماه">
            <FaTomanInput value={orders} onChange={setOrders} suffix="عدد" />
          </Field>
          <Field label="افزایش احتمالی قیمت خرید کالا در خرید بعدی" hint="اختیاری · ۰ یعنی بدون تغییر">
            <FaPctInput value={inflationPct} onChange={setInflationPct} />
          </Field>
        </div>
      </div>

      {/* ۲. هزینه‌های ثابت و ماهانه کسب‌وکار */}
      <div className="space-y-3 border-t border-divider/70 pt-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-extrabold text-ink">۲. هزینه‌های ثابت و ماهانه کسب‌وکار</p>
          <Badge tone="neutral">{fmtTomanAmount(monthlyFixedCosts)}</Badge>
        </div>
        <p className="text-[11px] leading-5 text-muted">
          هزینه‌هایی را وارد کنید که مستقل از تعداد فروش، در طول ماه پرداخت می‌کنید.
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="اجاره مغازه">
            <FaTomanInput value={rent} onChange={setRent} />
          </Field>
          <Field label="تبلیغات">
            <FaTomanInput value={ads} onChange={setAds} />
          </Field>
          <Field label="حقوق کارکنان">
            <FaTomanInput value={staffSalary} onChange={setStaffSalary} />
          </Field>
          <Field
            label="دستمزد پرداختی صاحب کسب‌وکار"
            hint="فقط حقوق واقعی ماهانه؛ اگر در تب «فروش سربه‌سر و بقا» هم محاسبه می‌کنید، آنجا تیک «قبلاً ثبت شده» را بزنید تا دو بار شمرده نشود."
          >
            <FaTomanInput value={ownerSalary} onChange={setOwnerSalary} />
          </Field>
        </div>
        <Disclosure summary="سایر هزینه‌های ثابت و ماهانه (قبوض، حمل بار ورودی، اینترنت…)">
          <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
            <Field label="آب، برق و گاز">
              <FaTomanInput value={utilities} onChange={setUtilities} />
            </Field>
            <Field label="حمل خرید کالا تا انبار" hint="جدا از هزینه ارسال به مشتری">
              <FaTomanInput value={freight} onChange={setFreight} />
            </Field>
            <Field label="اینترنت و تلفن">
              <FaTomanInput value={internet} onChange={setInternet} />
            </Field>
            <Field label="سایر هزینه‌های ثابت ماهانه">
              <FaTomanInput value={otherFixed} onChange={setOtherFixed} />
            </Field>
          </div>
        </Disclosure>
      </div>

      {/* ۳. هزینه‌های هر سفارش و هزینه‌های فروش */}
      <div className="space-y-3 border-t border-divider/70 pt-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-extrabold text-ink">۳. هزینه‌های هر سفارش و هزینه‌های فروش</p>
          <Badge tone="neutral">
            {toFaDigits(perOrderVariableCost.toLocaleString('en-US'))} + {faPct(variableSalesPercent, 1)}
          </Badge>
        </div>
        <p className="text-[11px] leading-5 text-muted">
          این هزینه‌ها با تعداد سفارش یا مبلغ فروش تغییر می‌کنند.
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="هزینه بسته‌بندی هر سفارش">
            <FaTomanInput value={packaging} onChange={setPackaging} />
          </Field>
          <Field label="هزینه ارسال کالا به مشتری" hint="جدا از هزینه حمل خرید تا انبار">
            <FaTomanInput value={shipping} onChange={setShipping} />
          </Field>
          <Field label="کارمزد درگاه یا کارتخوان">
            <FaPctInput value={gatewayPct} onChange={setGatewayPct} />
          </Field>
          <Field label="درصد مرجوعی و خرابی کالا">
            <FaPctInput value={returnsPct} onChange={setReturnsPct} />
          </Field>
        </div>
        <Disclosure summary="کمیسیون سایت و واسطه و سایر هزینه‌های متغیر فروش">
          <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
            <Field label="کمیسیون سایت و واسطه">
              <FaPctInput value={commissionPct} onChange={setCommissionPct} />
            </Field>
            <Field label="سایر هزینه‌های درصدی فروش">
              <FaPctInput value={otherSalesPct} onChange={setOtherSalesPct} />
            </Field>
            <Field label="سایر هزینه‌های متغیر هر سفارش">
              <FaTomanInput value={otherPerOrder} onChange={setOtherPerOrder} />
            </Field>
          </div>
        </Disclosure>
      </div>

      {/* ۴. مالیات و سود موردنظر شما */}
      <div className="space-y-3 border-t border-divider/70 pt-4">
        <p className="text-xs font-extrabold text-ink">۴. مالیات و سود موردنظر شما</p>
        <div className="space-y-2">
          <p className="text-xs font-semibold text-muted">آیا سود کسب‌وکار مشمول مالیات است؟</p>
          <SegmentedControl<'yes' | 'no'>
            label="مالیات بر سود"
            size="sm"
            fill
            value={taxEnabled}
            onChange={setTaxEnabled}
            options={[
              { value: 'yes', label: 'بله (مالیات بر سود)' },
              { value: 'no', label: 'خیر' }
            ]}
          />
          <p className="text-[11px] text-muted">این نرخ روی «سود کسب‌وکار» محاسبه می‌شود، نه روی مبلغ کل فروش.</p>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {taxEnabled === 'yes' && (
            <Field label="نرخ مالیات بر سود">
              <FaPctInput value={taxRatePct} onChange={setTaxRatePct} />
            </Field>
          )}
          <Field label="درصد سود موردنظر نسبت به هزینه واقعی کالا">
            <FaPctInput value={targetProfitPct} onChange={setTargetProfitPct} />
          </Field>
          <Field label="نحوه گرد کردن قیمت فروش">
            <FaTomanInput value={roundingStep} onChange={setRoundingStep} />
          </Field>
        </div>
        {taxEnabled === 'yes' && (
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-muted">مبنای تعیین سود هدف</p>
            <SegmentedControl<TargetProfitBasis>
              label="مبنای تعیین سود هدف"
              size="sm"
              fill
              value={targetBasis}
              onChange={setTargetBasis}
              options={[
                { value: 'after_tax', label: 'سود هدف پس از مالیات' },
                { value: 'before_tax', label: 'سود هدف پیش از مالیات' }
              ]}
            />
          </div>
        )}
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-muted">هزینه‌های ثابت چگونه بین کالاها تقسیم شوند؟</p>
          <SegmentedControl<FixedCostAllocationMode>
            label="روش تقسیم هزینه‌های ثابت"
            size="sm"
            fill
            value={allocationMode}
            onChange={setAllocationMode}
            options={[
              { value: 'percent_of_sale', label: 'به نسبت مبلغ فروش' },
              { value: 'per_order', label: 'سهم یکسان برای هر سفارش' }
            ]}
          />
          <p className="text-[11px] leading-5 text-muted">
            {allocationMode === 'percent_of_sale'
              ? 'هر کالا به‌اندازه سهم خود از فروش کل، بخشی از هزینه‌های ثابت را پوشش می‌دهد.'
              : 'هزینه‌های ثابت به‌طور مساوی بین سفارش‌های ماهانه تقسیم می‌شوند.'}
          </p>
        </div>
      </div>
    </>
  );

  if (!summary) {
    return (
      <CalcShell top={top} inputs={inputs}>
        <ResultPlaceholder>فروش ماهانه و هزینه خرید کالاهای فروخته‌شده را وارد کنید تا سود خالص و قیمت پیشنهادی کالاها محاسبه شود.</ResultPlaceholder>
      </CalcShell>
    );
  }

  const netPositive = summary.netProfit >= 0;
  const heroTitle = isPreLaunch
    ? `سود خالص پیش‌بینی‌شده ماهانه${taxEnabled === 'yes' ? ' پس از مالیات' : ''}`
    : `سود خالص ماهانه${taxEnabled === 'yes' ? ' پس از مالیات' : ''}`;

  return (
    <CalcShell top={top} inputs={inputs}>
      {/* نتیجه اول: سود خالص ماهانه چقدر است؟ */}
      <ResultHero
        label={heroTitle}
        value={
          <SignedToman
            value={summary.netProfit}
            className={netPositive ? 'text-positive' : 'text-negative'}
          />
        }
        sub={
          <>
            {taxEnabled === 'yes' ? 'پس از کسر همه هزینه‌ها و مالیات · ' : 'پس از کسر همه هزینه‌ها · '}
            حاشیه سود خالص:{' '}
            <bdi dir="ltr" className={cn('num-ltr font-bold', netPositive ? 'text-positive' : 'text-negative')}>
              {faPct(summary.netMarginOnSalesPercent, 2, true)}
            </bdi>
            {' · '}
            سود خالص نسبت به مجموع هزینه‌ها:{' '}
            <bdi dir="ltr" className="num-ltr font-bold text-ink">
              {faPct(summary.returnOnCostPercent, 2, true)}
            </bdi>
          </>
        }
      >
        <div className="mb-3 space-y-1 text-[11px] leading-5 text-muted">
          <p>حاشیه سود خالص یعنی از هر ۱۰۰ تومان فروش، چند تومان پس از پرداخت هزینه‌ها{taxEnabled === 'yes' ? ' و مالیات' : ''} برای شما باقی می‌ماند.</p>
          <p>سود نسبت به مجموع هزینه‌ها نشان می‌دهد در برابر هزینه‌ای که انجام داده‌اید، چه میزان سود به دست آمده است.</p>
        </div>

        {/* نتیجه دوم: حداقل فروش ماهانه برای پوشش هزینه‌ها + شاخص‌های کلیدی */}
        <MetricGrid cols={3} className="grid-cols-1 sm:grid-cols-3">
          <Metric
            label="حداقل فروش ماهانه برای پوشش هزینه‌ها"
            value={<span className="text-ink">{fmtTomanAmount(summary.monthlyBreakEvenSales)}</span>}
            sub={`سهم هزینه ثابت از هر ۱۰۰ تومان فروش: ${toFaDigits(summary.fixedSharePer100Tomans.toFixed(1))} تومان`}
          />
          <Metric
            label="افزایش قیمت فروش نسبت به قیمت خرید"
            value={<bdi dir="ltr" className="num-ltr">{faPct(summary.currentMarkupPercent, 1)}</bdi>}
            sub={`حاشیه سود ناخالص از مبلغ فروش: ${faPct(summary.currentGrossMarginPercent, 1)}`}
          />
          <Metric
            label="برای رسیدن به سود هدف، قیمت را چقدر افزایش بدهم؟"
            value={
              <bdi dir="ltr" className="num-ltr text-accent">
                {summary.requiredMarkupPercent !== null ? faPct(summary.requiredMarkupPercent, 1) : 'ناممکن'}
              </bdi>
            }
            sub={`نسبت به قیمت خرید (برای سود هدف ${faPct(numOr(targetProfitPct), 0)})`}
          />
        </MetricGrid>
        <p className="mt-2.5 text-[11px] leading-5 text-muted">
          «افزایش قیمت نسبت به خرید» و «حاشیه سود ناخالص از فروش» یکسان نیستند؛ اولی درصد اضافه‌شده روی بهای خرید را نشان می‌دهد و دومی سهم سود ناخالص از مبلغ فروش را. همچنین درصد لازم برای رسیدن به سود هدف را نباید با حاشیه سود خالص اشتباه گرفت.
        </p>
      </ResultHero>

      {summary.fixedCostAllocationWarning && (
        <Notice tone="warn">{summary.fixedCostAllocationWarning}</Notice>
      )}
      {onSendToBreakEven && (
        <div className="flex justify-end">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              onSendToBreakEven({
                monthlyFixedCosts: summary.monthlyFixedCosts,
                grossMarginPercent: summary.currentGrossMarginPercent ?? 0,
                monthlyRevenue: numOr(revenue),
                averageOrderValue: numOr(orders) > 0 ? numOr(revenue) / numOr(orders) : 0
              })
            }
          >
            ارسال اطلاعات به تب «فروش سربه‌سر و بقا»
          </Button>
        </div>
      )}

      {/* ریز محاسبات فروش و هزینه‌های ماهانه */}
      <Surface className="space-y-3 p-4 md:p-5">
        <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
          <Receipt className="h-4 w-4 text-accent" aria-hidden />
          ریز محاسبات فروش و هزینه‌های ماهانه
        </h3>
        <KeyValueList
          dense
          rows={[
            { label: 'مجموع فروش ماهانه', value: tomanExact(numOr(revenue)) },
            {
              label: numOr(inflationPct) > 0 ? 'هزینه خرید کالاهای فروخته‌شده (با لحاظ افزایش قیمت بعدی)' : 'هزینه خرید کالاهای فروخته‌شده',
              value: tomanExact(summary.effectiveCogs)
            },
            { label: 'مجموع هزینه‌های ثابت ماهانه', value: tomanExact(summary.monthlyFixedCosts) },
            {
              label: `هزینه بسته‌بندی و ارسال سفارش‌ها (${toFaDigits(numOr(orders).toLocaleString('en-US'))} سفارش)`,
              value: tomanExact(summary.totalVariablePerOrderCosts)
            },
            {
              label: `مجموع کارمزدها و هزینه‌های وابسته به فروش (${faPct(variableSalesPercent, 1)})`,
              value: tomanExact(summary.totalVariablePercentCosts)
            },
            {
              label: 'سود قبل از مالیات',
              value: (
                <SignedToman
                  value={summary.preTaxProfit}
                  className={summary.preTaxProfit >= 0 ? 'text-positive' : 'text-negative'}
                />
              )
            },
            ...(taxEnabled === 'yes'
              ? [{ label: `مالیات بر سود (${faPct(numOr(taxRatePct), 0)})`, value: tomanExact(summary.taxAmount) }]
              : []),
            {
              label: taxEnabled === 'yes' ? 'سود خالص پس از مالیات' : 'سود خالص ماهانه',
              value: (
                <SignedToman
                  value={summary.netProfit}
                  className={netPositive ? 'text-positive' : 'text-negative'}
                />
              ),
              emphasis: true
            }
          ]}
        />
        <Notice tone="neutral">
          در روش تقسیم بر اساس مبلغ فروش، از هر ۱۰۰ تومان فروش حدود {toFaDigits(summary.fixedSharePer100Tomans.toFixed(1))} تومان برای پوشش هزینه‌های ثابت در نظر گرفته می‌شود.
          {numOr(orders) > 0 && (
            <> در روش تقسیم مساوی، با {toFaDigits(numOr(orders).toLocaleString('en-US'))} سفارش ماهانه، سهم هر سفارش حدود {tomanExact(summary.fixedCostPerOrder)} است.</>
          )}
          {' '}در روش تقسیم مساوی، برای کالاهای ارزان‌قیمت این سهم ممکن است بخش بزرگی از قیمت فروش باشد؛ بنابراین بهتر است نتیجه هر دو روش را مقایسه کنید.
        </Notice>
      </Surface>

      {/* نتیجه سوم: سود و قیمت فروش پیشنهادی هر کالا */}
      <Surface className="space-y-4 p-4 md:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
              <BadgePercent className="h-4 w-4 text-accent" aria-hidden />
              سود و قیمت فروش پیشنهادی هر کالا
            </h3>
            <p className="mt-0.5 text-xs leading-5 text-muted">
              قیمت خرید و قیمت فروش فعلی هر کالا را وارد کنید تا هزینه واقعی، سود یا زیان هر واحد و قیمت پیشنهادی فروش نقدی مشخص شود.
            </p>
          </div>
          <Button size="sm" variant="outline" icon={<PackagePlus className="h-3.5 w-3.5" />} onClick={addProduct}>
            افزودن کالا
          </Button>
        </div>

        <Notice tone="info">
          <strong>تفاوت دو ستون:</strong> «سود خالص هر واحد» مربوط به <strong>قیمت فروش فعلی</strong> شماست، اما «قیمت فروش پیشنهادی (نقدی)» قیمتی است که برای رسیدن به <strong>سود هدف ({faPct(numOr(targetProfitPct), 0)})</strong> با احتساب هزینه کالا، هزینه‌های عملیاتی{taxEnabled === 'yes' ? ' و مالیات' : ''} پیشنهاد می‌شود.
        </Notice>

        {/* نمای موبایل و PWA */}
        <ul className="space-y-3 md:hidden">
          {productResults.map(({ row, res }, idx) => (
            <li key={row.id} className="space-y-3 rounded-xl border border-divider/85 bg-surface-2/35 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-card text-xs font-bold text-muted ring-1 ring-divider/70">
                  {toFaDigits(idx + 1)}
                </span>
                <Input
                  aria-label="نام کالا"
                  value={row.name}
                  placeholder="نام کالا"
                  onChange={(e) => updateProduct(row.id, { name: e.target.value })}
                  className="flex-1"
                />
                {products.length > 1 && (
                  <button
                    type="button"
                    aria-label={`حذف ${row.name}`}
                    onClick={() => removeProduct(row.id)}
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-loss/10 hover:text-negative"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <Field label="قیمت خرید هر واحد (تومان)">
                  <FaTomanInput
                    value={row.purchasePrice}
                    onChange={(v) => updateProduct(row.id, { purchasePrice: v })}
                    suffix=""
                  />
                </Field>
                <Field label="قیمت فروش فعلی (تومان)">
                  <FaTomanInput
                    value={row.sellingPrice}
                    onChange={(v) => updateProduct(row.id, { sellingPrice: v })}
                    placeholder="خالی = فقط قیمت پیشنهادی"
                    suffix=""
                  />
                </Field>
              </div>

              {res && (
                <div className="space-y-2 rounded-lg border border-divider/70 bg-card p-2.5 text-xs">
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div className="min-w-0">
                      <p className="text-[10px] text-muted">هزینه واقعی هر واحد</p>
                      <p className="mt-0.5 break-words font-bold text-ink">{tomanExact(res.totalCost)}</p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] text-muted">سود خالص هر واحد (فروش فعلی)</p>
                      <p className={cn('mt-0.5 break-words font-bold', (res.netProfit ?? 0) >= 0 ? 'text-positive' : 'text-negative')}>
                        <SignedToman value={res.netProfit} />
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-divider/60 pt-2">
                    <div className="min-w-0">
                      <p className="text-[10px] text-muted">قیمت فروش پیشنهادی (نقدی · سود هدف)</p>
                      <p className="mt-0.5 break-words font-extrabold text-accent">
                        {res.suggestedPriceRounded !== null ? tomanExact(res.suggestedPriceRounded) : 'ناممکن'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[10px] text-muted">افزایش روی خرید:</span>
                      <span className="font-bold text-ink">{faPct(res.suggestedMarkupPercent, 0)}</span>
                      {res.status === 'loss' && <Badge tone="loss">زیان‌ده</Badge>}
                      {res.status === 'low_profit' && <Badge tone="warn">سود کم</Badge>}
                      {res.status === 'good' && <Badge tone="gain">سود مناسب</Badge>}
                    </div>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>

        {/* نمای دسکتاپ */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-divider text-right text-[11px] font-bold text-muted">
                <th className="py-2 pe-2">#</th>
                <th className="py-2 pe-2">نام کالا</th>
                <th className="py-2 pe-2">قیمت خرید هر واحد</th>
                <th className="py-2 pe-2">قیمت فروش فعلی</th>
                <th className="py-2 pe-2">هزینه واقعی هر واحد</th>
                <th className="py-2 pe-2">سود خالص هر واحد</th>
                <th className="py-2 pe-2">وضعیت فروش</th>
                <th className="py-2 pe-2">قیمت فروش پیشنهادی</th>
                <th className="py-2 pe-2">درصد افزایش نسبت به خرید</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {productResults.map(({ row, res }, idx) => (
                <tr key={row.id} className="align-middle hover:bg-surface-2/30">
                  <td className="py-2.5 pe-2 font-bold text-muted">{toFaDigits(idx + 1)}</td>
                  <td className="min-w-[130px] py-2.5 pe-2">
                    <Input
                      aria-label="نام کالا"
                      value={row.name}
                      onChange={(e) => updateProduct(row.id, { name: e.target.value })}
                    />
                  </td>
                  <td className="min-w-[115px] py-2.5 pe-2">
                    <FaTomanInput
                      value={row.purchasePrice}
                      onChange={(v) => updateProduct(row.id, { purchasePrice: v })}
                      suffix=""
                    />
                  </td>
                  <td className="min-w-[115px] py-2.5 pe-2">
                    <FaTomanInput
                      value={row.sellingPrice}
                      onChange={(v) => updateProduct(row.id, { sellingPrice: v })}
                      placeholder="—"
                      suffix=""
                    />
                  </td>
                  <td className="whitespace-nowrap py-2.5 pe-2 font-semibold text-ink">
                    {res ? tomanExact(res.totalCost) : '—'}
                  </td>
                  <td className="whitespace-nowrap py-2.5 pe-2 font-bold">
                    {res && res.netProfit !== null ? (
                      <SignedToman
                        value={res.netProfit}
                        className={res.netProfit >= 0 ? 'text-positive' : 'text-negative'}
                      />
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="whitespace-nowrap py-2.5 pe-2">
                    {res?.status === 'loss' && (
                      <Badge tone="loss">
                        <AlertTriangle className="h-3 w-3" aria-hidden /> زیان‌ده
                      </Badge>
                    )}
                    {res?.status === 'low_profit' && <Badge tone="warn">سود کم</Badge>}
                    {res?.status === 'good' && (
                      <Badge tone="gain">
                        <CheckCircle2 className="h-3 w-3" aria-hidden /> سود مناسب
                      </Badge>
                    )}
                    {!res?.status && '—'}
                  </td>
                  <td className="whitespace-nowrap py-2.5 pe-2 font-extrabold text-accent">
                    {res?.suggestedPriceRounded !== null && res?.suggestedPriceRounded !== undefined
                      ? tomanExact(res.suggestedPriceRounded)
                      : '—'}
                  </td>
                  <td className="whitespace-nowrap py-2.5 pe-2 font-bold text-ink">
                    {res ? faPct(res.suggestedMarkupPercent, 0) : '—'}
                  </td>
                  <td className="py-2.5 text-end">
                    {products.length > 1 && (
                      <button
                        type="button"
                        aria-label={`حذف ${row.name}`}
                        onClick={() => removeProduct(row.id)}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-loss/10 hover:text-negative"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <p className="text-[11px] text-muted">
          سود خالص هر کالا پس از تخصیص هزینه‌های مربوط{taxEnabled === 'yes' ? ' و محاسبه مالیات بر سود' : ''} نمایش داده می‌شود. قیمت پیشنهادی برای فروش نقدی است و طبق گام انتخابی شما به بالا گرد می‌شود.
        </p>
      </Surface>

      <p className="flex items-center gap-1.5 text-xs text-muted">
        <Store className="h-3.5 w-3.5" aria-hidden />
        <TrendingUp className="h-3.5 w-3.5" aria-hidden />
        محاسبات با دقت مالی انجام می‌شوند و اعداد به شکل فارسی نمایش داده می‌شوند. برای بررسی هزینه رهن مغازه، افت ارزش پول و مقایسه سرمایه اولیه با دلار و طلا، به تب «فروش سربه‌سر و بقا» مراجعه کنید.
      </p>
    </CalcShell>
  );
}
