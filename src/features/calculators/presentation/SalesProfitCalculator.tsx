/**
 * ماشین‌حساب «سود واقعی فروش و قیمت‌گذاری کالا» — مکمل «سنجش بقا و فروش سربه‌سر» در گروه کسب‌وکار.
 * تمام ارقام با اعداد فارسی و چیدمان بهینه برای وب و نسخه PWA نمایش داده می‌شوند.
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

  // مالیات، سود هدف و روش سرشکن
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
          {isPreLaunch ? 'حالت پیش از راه‌اندازی (برآورد ماه اول)' : 'حالت کسب‌وکار فعال (عملکرد ماه جاری)'}
        </p>
        <p className="mt-0.5 text-xs leading-5 text-muted">
          {isPreLaunch
            ? 'اگر هنوز مغازه یا فروشگاه را شروع نکرده‌اید، فروش و تعداد سفارش هدف ماهانه را بنویسید تا سود واقعی و قیمت تک‌تک کالاها دربیاید.'
            : 'اعداد فروش و خرید واقعی این ماه را وارد کنید تا سود واقعی پس از همهٔ هزینه‌ها و مالیات مشخص شود.'}
        </p>
      </div>
      <SegmentedControl<PlanningStage>
        label="مرحله کسب‌وکار"
        size="sm"
        value={stage}
        onChange={setStage}
        options={[
          { value: 'pre_launch', label: 'پیش از راه‌اندازی' },
          { value: 'active', label: 'کسب‌وکار فعال' }
        ]}
      />
    </Surface>
  );

  const inputs = (
    <>
      {/* ۱. فروش و خرید ماهانه */}
      <div className="space-y-3">
        <p className="text-xs font-extrabold text-ink">
          ۱. {isPreLaunch ? 'برآورد فروش و خرید ماهانه' : 'فروش و خرید این ماه'}
        </p>
        <Field label={isPreLaunch ? 'فروش پیش‌بینی‌شدهٔ ماه (درآمد)' : 'فروش کل ماه (درآمد)'}>
          <FaTomanInput value={revenue} onChange={setRevenue} />
        </Field>
        <Field label={isPreLaunch ? 'بهای خرید جنس‌هایی که می‌فروشید' : 'قیمت خرید جنس‌هایی که فروختید'}>
          <FaTomanInput value={cogs} onChange={setCogs} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="تعداد سفارش ماه">
            <FaTomanInput value={orders} onChange={setOrders} suffix="عدد" />
          </Field>
          <Field label="تورم خرید بعدی جنس" hint="اختیاری · ۰ = همان قیمت قدیم">
            <FaPctInput value={inflationPct} onChange={setInflationPct} />
          </Field>
        </div>
      </div>

      {/* ۲. هزینه‌های ثابت ماهانه */}
      <div className="space-y-3 border-t border-divider/70 pt-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-extrabold text-ink">۲. هزینه‌های ثابت ماهانه</p>
          <Badge tone="neutral">{fmtTomanAmount(monthlyFixedCosts)}</Badge>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="اجاره">
            <FaTomanInput value={rent} onChange={setRent} />
          </Field>
          <Field label="تبلیغات">
            <FaTomanInput value={ads} onChange={setAds} />
          </Field>
          <Field label="حقوق کارکنان">
            <FaTomanInput value={staffSalary} onChange={setStaffSalary} />
          </Field>
          <Field label="دستمزد خودتان">
            <FaTomanInput value={ownerSalary} onChange={setOwnerSalary} />
          </Field>
        </div>
        <Disclosure summary="سایر هزینه‌های ثابت (آب و برق، حمل بار، اینترنت…)">
          <div className="grid grid-cols-2 gap-3 pt-1">
            <Field label="آب، برق و گاز">
              <FaTomanInput value={utilities} onChange={setUtilities} />
            </Field>
            <Field label="حمل بار ورودی (خرید عمده)" hint="جدا از ارسال به مشتری">
              <FaTomanInput value={freight} onChange={setFreight} />
            </Field>
            <Field label="اینترنت و تلفن">
              <FaTomanInput value={internet} onChange={setInternet} />
            </Field>
            <Field label="هزینهٔ ثابت دیگر">
              <FaTomanInput value={otherFixed} onChange={setOtherFixed} />
            </Field>
          </div>
        </Disclosure>
      </div>

      {/* ۳. هزینه‌های متغیر هر فروش و درصدی */}
      <div className="space-y-3 border-t border-divider/70 pt-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-extrabold text-ink">۳. هزینه‌های هر سفارش و کارمزدها</p>
          <Badge tone="neutral">
            {toFaDigits(perOrderVariableCost.toLocaleString('en-US'))} + {faPct(variableSalesPercent, 1)}
          </Badge>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="بسته‌بندی هر سفارش">
            <FaTomanInput value={packaging} onChange={setPackaging} />
          </Field>
          <Field label="ارسال به مشتری (خروجی)">
            <FaTomanInput value={shipping} onChange={setShipping} />
          </Field>
          <Field label="کارمزد درگاه / کارتخوان">
            <FaPctInput value={gatewayPct} onChange={setGatewayPct} />
          </Field>
          <Field label="مرجوعی و خرابی">
            <FaPctInput value={returnsPct} onChange={setReturnsPct} />
          </Field>
        </div>
        <Disclosure summary="کمیسیون سایت، واسطه و هزینه‌های متغیر دیگر">
          <div className="grid grid-cols-2 gap-3 pt-1">
            <Field label="کمیسیون سایت / واسطه">
              <FaPctInput value={commissionPct} onChange={setCommissionPct} />
            </Field>
            <Field label="سایر درصدی از فروش">
              <FaPctInput value={otherSalesPct} onChange={setOtherSalesPct} />
            </Field>
            <Field label="هزینهٔ متغیر دیگر هر سفارش">
              <FaTomanInput value={otherPerOrder} onChange={setOtherPerOrder} />
            </Field>
          </div>
        </Disclosure>
      </div>

      {/* ۴. مالیات و سود هدف */}
      <div className="space-y-3 border-t border-divider/70 pt-4">
        <p className="text-xs font-extrabold text-ink">۴. مالیات، سود هدف و قیمت‌گذاری</p>
        <div className="space-y-2">
          <p className="text-xs font-semibold text-muted">مالیات بر سود دارید؟</p>
          <SegmentedControl<'yes' | 'no'>
            label="مالیات بر سود"
            size="sm"
            fill
            value={taxEnabled}
            onChange={setTaxEnabled}
            options={[
              { value: 'yes', label: 'بله (اعمال مالیات)' },
              { value: 'no', label: 'خیر' }
            ]}
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          {taxEnabled === 'yes' && (
            <Field label="درصد مالیات بر سود">
              <FaPctInput value={taxRatePct} onChange={setTaxRatePct} />
            </Field>
          )}
          <Field label="سود دلخواه (روی هزینه واقعی)">
            <FaPctInput value={targetProfitPct} onChange={setTargetProfitPct} />
          </Field>
          <Field label="رند قیمت فروش به">
            <FaTomanInput value={roundingStep} onChange={setRoundingStep} />
          </Field>
        </div>
        {taxEnabled === 'yes' && (
          <SegmentedControl<TargetProfitBasis>
            label="مبنای سود هدف"
            size="sm"
            fill
            value={targetBasis}
            onChange={setTargetBasis}
            options={[
              { value: 'after_tax', label: 'سود هدف بعد از مالیات' },
              { value: 'before_tax', label: 'سود هدف قبل از مالیات' }
            ]}
          />
        )}
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-muted">چطور اجاره و هزینه‌های ثابت روی کالاها پخش شود؟</p>
          <SegmentedControl<FixedCostAllocationMode>
            label="روش تقسیم هزینه ثابت"
            size="sm"
            fill
            value={allocationMode}
            onChange={setAllocationMode}
            options={[
              { value: 'percent_of_sale', label: 'درصدی از قیمت فروش' },
              { value: 'per_order', label: 'سهم برابر برای هر سفارش' }
            ]}
          />
        </div>
      </div>
    </>
  );

  if (!summary) {
    return (
      <CalcShell top={top} inputs={inputs}>
        <ResultPlaceholder>فروش کل ماه و بهای خرید جنس‌ها را وارد کنید تا سود واقعی و قیمت کالاها محاسبه شود.</ResultPlaceholder>
      </CalcShell>
    );
  }

  const netPositive = summary.netProfit >= 0;

  return (
    <CalcShell top={top} inputs={inputs}>
      {/* کارت هیرو نتیجه */}
      <ResultHero
        label={`سود خالص ${isPreLaunch ? 'برآوردی ماه' : 'این ماه'}${taxEnabled === 'yes' ? ' (بعد از مالیات)' : ''}`}
        value={
          <span className={cn('num-ltr', netPositive ? 'text-positive' : 'text-negative')}><span dir="rtl" className="persian-amount inline-flex items-baseline gap-1 whitespace-nowrap"><bdi dir="ltr" className="num-ltr">{tomanSigned(summary.netProfit).replace(/ تومان$/, '')}</bdi>{tomanSigned(summary.netProfit).endsWith(' تومان') && <span className="text-[0.76em] font-medium opacity-80">تومان</span>}</span></span>
        }
        sub={
          <>
            حاشیه سود روی فروش:{' '}
            <bdi dir="ltr" className={cn('num-ltr font-bold', netPositive ? 'text-positive' : 'text-negative')}>
              {faPct(summary.netMarginOnSalesPercent, 2, true)}
            </bdi>
            {' · '}
            سود نسبت به کل هزینه‌ها:{' '}
            <bdi dir="ltr" className="num-ltr font-bold text-ink">
              {faPct(summary.returnOnCostPercent, 2, true)}
            </bdi>
          </>
        }
      >
        <MetricGrid cols={3} className="grid-cols-1 sm:grid-cols-3">
          <Metric
            label="درصد فعلی روی خرید (مارکاپ)"
            value={<bdi dir="ltr" className="num-ltr">{faPct(summary.currentMarkupPercent, 1)}</bdi>}
            sub={`معادل حاشیه سود ناخالص روی فروش: ${faPct(summary.currentGrossMarginPercent, 1)}`}
          />
          <Metric
            label={`برای ${faPct(numOr(targetProfitPct), 0)} سود روی خرید بکش`}
            value={
              <bdi dir="ltr" className="num-ltr text-accent">
                {summary.requiredMarkupPercent !== null ? faPct(summary.requiredMarkupPercent, 1) : 'ناممکن'}
              </bdi>
            }
            sub="میانگین سبد فعلی با تمام هزینه‌ها"
          />
          <Metric
            label="حداقل فروش ماهانه (بدون سود و ضرر)"
            value={fmtTomanAmount(summary.monthlyBreakEvenSales)}
            sub={`سهم هزینهٔ ثابت: ${faPct(summary.fixedSharePer100Tomans, 1)} از فروش`}
          />
        </MetricGrid>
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
            ارسال مفروضات به «۱. فروش سربه‌سر و بقا»
          </Button>
        </div>
      )}
      {/* کالبدشکافی سود و هزینه‌های ماه */}
      <Surface className="space-y-3 p-4 md:p-5">
        <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
          <Receipt className="h-4 w-4 text-accent" aria-hidden />
          جمع‌بندی فروش، هزینه‌ها و مالیات ماه
        </h3>
        <KeyValueList
          dense
          rows={[
            { label: 'فروش کل ماه', value: tomanExact(numOr(revenue)) },
            {
              label: numOr(inflationPct) > 0 ? 'بهای خرید تعدیل‌شده با تورم' : 'بهای خرید جنس‌های فروخته‌شده',
              value: tomanExact(summary.effectiveCogs)
            },
            { label: 'جمع هزینه‌های ثابت ماهانه', value: tomanExact(summary.monthlyFixedCosts) },
            {
              label: `هزینه‌های هر سفارش (${toFaDigits(numOr(orders).toLocaleString('en-US'))} سفارش)`,
              value: tomanExact(summary.totalVariablePerOrderCosts)
            },
            {
              label: `هزینه‌های درصدی از فروش (${faPct(variableSalesPercent, 1)})`,
              value: tomanExact(summary.totalVariablePercentCosts)
            },
            {
              label: 'سود قبل از مالیات',
              value: (
                <span className={cn('num-ltr', summary.preTaxProfit >= 0 ? 'text-positive' : 'text-negative')}><span dir="rtl" className="persian-amount inline-flex items-baseline gap-1 whitespace-nowrap"><bdi dir="ltr" className="num-ltr">{tomanSigned(summary.preTaxProfit).replace(/ تومان$/, '')}</bdi>{tomanSigned(summary.preTaxProfit).endsWith(' تومان') && <span className="text-[0.76em] font-medium opacity-80">تومان</span>}</span></span>
              )
            },
            ...(taxEnabled === 'yes'
              ? [{ label: `مالیات بر سود (${faPct(numOr(taxRatePct), 0)})`, value: tomanExact(summary.taxAmount) }]
              : []),
            {
              label: 'سود خالص نهایی',
              value: (
                <span className={cn('num-ltr', netPositive ? 'text-positive' : 'text-negative')}><span dir="rtl" className="persian-amount inline-flex items-baseline gap-1 whitespace-nowrap"><bdi dir="ltr" className="num-ltr">{tomanSigned(summary.netProfit).replace(/ تومان$/, '')}</bdi>{tomanSigned(summary.netProfit).endsWith(' تومان') && <span className="text-[0.76em] font-medium opacity-80">تومان</span>}</span></span>
              ),
              emphasis: true
            }
          ]}
        />
        {allocationMode === 'percent_of_sale' && (
          <Notice tone="neutral">
            در مدل «درصدی از قیمت فروش»، از هر ۱۰۰ تومان فروش، {toFaDigits(summary.fixedSharePer100Tomans.toFixed(1))} تومان سهم هزینه‌های ثابت است. برای کالاهای ارزان‌قیمت، بررسی حالت «سهم برابر هر سفارش» ({tomanExact(summary.fixedCostPerOrder)} برای هر سفارش) از ضرر پنهان جلوگیری می‌کند.
          </Notice>
        )}
      </Surface>

      {/* جدول و کارت‌های قیمت‌گذاری تک‌کالا */}
      <Surface className="space-y-4 p-4 md:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
              <BadgePercent className="h-4 w-4 text-accent" aria-hidden />
              سود واقعی و قیمت پیشنهادی هر کالا
            </h3>
            <p className="mt-0.5 text-xs text-muted">
              قیمت خرید و فروش هر کالا را وارد کنید تا هزینه واقعی هر کالا، سود خالص و قیمت پیشنهادی رندشده محاسبه شود.
            </p>
          </div>
          <Button size="sm" variant="outline" icon={<PackagePlus className="h-3.5 w-3.5" />} onClick={addProduct}>
            افزودن کالا
          </Button>
        </div>

        {/* نمای موبایل و PWA (کارت‌ها بدون اسکرول افقی) */}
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

              <div className="grid grid-cols-2 gap-2.5">
                <Field label="قیمت خرید (تومان)">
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
                    placeholder="خالی = فقط پیشنهاد"
                    suffix=""
                  />
                </Field>
              </div>

              {res && (
                <div className="grid grid-cols-2 gap-2 rounded-lg border border-divider/70 bg-card p-2.5 text-xs">
                  <div className="min-w-0">
                    <p className="text-[10px] text-muted">هزینه واقعی کالا</p>
                    <p className="mt-0.5 break-words font-bold text-ink">{tomanExact(res.totalCost)}</p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] text-muted">سود واقعی هر فروش</p>
                    <p className={cn('mt-0.5 break-words font-bold', (res.netProfit ?? 0) >= 0 ? 'text-positive' : 'text-negative')}>
                      <span className="num-ltr"><span dir="rtl" className="persian-amount inline-flex items-baseline gap-1 whitespace-nowrap"><bdi dir="ltr" className="num-ltr">{tomanSigned(res.netProfit).replace(/ تومان$/, '')}</bdi>{tomanSigned(res.netProfit).endsWith(' تومان') && <span className="text-[0.76em] font-medium opacity-80">تومان</span>}</span></span>
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] text-muted">قیمت پیشنهادی</p>
                    <p className="mt-0.5 break-words font-extrabold text-accent">
                      {res.suggestedPriceRounded !== null ? tomanExact(res.suggestedPriceRounded) : 'ناممکن'}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <p className="text-[10px] text-muted">روی خرید بکش / وضعیت</p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1">
                      <span className="font-bold text-ink">{faPct(res.suggestedMarkupPercent, 0)}</span>
                      {res.status === 'loss' && <Badge tone="loss">ضرر</Badge>}
                      {res.status === 'low_profit' && <Badge tone="warn">سود کم</Badge>}
                      {res.status === 'good' && <Badge tone="gain">خوب</Badge>}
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
                <th className="py-2 pe-2">خرید (تومان)</th>
                <th className="py-2 pe-2">فروش فعلی (تومان)</th>
                <th className="py-2 pe-2">هزینه واقعی</th>
                <th className="py-2 pe-2">سود واقعی</th>
                <th className="py-2 pe-2">وضعیت</th>
                <th className="py-2 pe-2">قیمت پیشنهادی</th>
                <th className="py-2 pe-2">روی خرید</th>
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
                      <span className={cn('num-ltr', res.netProfit >= 0 ? 'text-positive' : 'text-negative')}><span dir="rtl" className="persian-amount inline-flex items-baseline gap-1 whitespace-nowrap"><bdi dir="ltr" className="num-ltr">{tomanSigned(res.netProfit).replace(/ تومان$/, '')}</bdi>{tomanSigned(res.netProfit).endsWith(' تومان') && <span className="text-[0.76em] font-medium opacity-80">تومان</span>}</span></span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="whitespace-nowrap py-2.5 pe-2">
                    {res?.status === 'loss' && (
                      <Badge tone="loss">
                        <AlertTriangle className="h-3 w-3" aria-hidden /> ضرر
                      </Badge>
                    )}
                    {res?.status === 'low_profit' && <Badge tone="warn">سود کم</Badge>}
                    {res?.status === 'good' && (
                      <Badge tone="gain">
                        <CheckCircle2 className="h-3 w-3" aria-hidden /> خوب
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
      </Surface>

      <p className="flex items-center gap-1.5 text-xs text-muted">
        <Store className="h-3.5 w-3.5" aria-hidden />
        <TrendingUp className="h-3.5 w-3.5" aria-hidden />
        تمام اعداد این ماشین‌حساب با دقت فارسی محاسبه شده‌اند؛ برای سنجش رهن و تورم دلار از تب «۱. فروش سربه‌سر و بقا» استفاده کنید.
      </p>
    </CalcShell>
  );
}
