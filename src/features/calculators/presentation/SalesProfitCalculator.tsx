/**
 * ماشین‌حساب «سود واقعی و قیمت‌گذاری» — هماهنگ با منطق سه‌سطحی تب «فروش سربه‌سر و بقا»
 * شامل سود سه‌سطحی ماهانه و قیمت‌گذاری چهارسطحی هر کالا (کف نقدی، حسابداری، اقتصادی، پیشنهادی).
 */
import { Fragment, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BadgePercent,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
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
  type PricingCostBasis,
  type ProductPriceLadderStatus,
  type ProductPricingInput,
  type ProductTierStatus,
  type TargetProfitBase,
  type TargetProfitBasis
} from '@/features/calculators/domain';
import { CalcShell, ResultHero, ResultPlaceholder } from './StatCard';
import { numOr } from './parse';

type PlanningStage = 'pre_launch' | 'active';

interface EditableProductRow {
  id: string;
  name: string;
  purchasePrice: string;
  replacementPrice: string;
  replacementEstimatePercent: string;
  sellingPrice: string;
  pricingBasis: PricingCostBasis;
  quantityTotal: string;
  quantitySold: string;
  purchaseDate: string;
  replacementPriceDate: string;
  supplierName: string;
  restockFreightPerUnit: string;
  restockMiscPerUnit: string;
}

const emptyExtraFields = {
  replacementEstimatePercent: '',
  quantityTotal: '',
  quantitySold: '',
  purchaseDate: '',
  replacementPriceDate: '',
  supplierName: '',
  restockFreightPerUnit: '',
  restockMiscPerUnit: ''
};

const INITIAL_PRODUCTS: EditableProductRow[] = [
  { id: 'p1', name: 'کابل شارژ تایپ‌سی', purchasePrice: '۱۲۰٬۰۰۰', replacementPrice: '', sellingPrice: '۱۶۰٬۰۰۰', pricingBasis: 'historical', ...emptyExtraFields },
  { id: 'p2', name: 'شارژر دیواری فست', purchasePrice: '۶۵۰٬۰۰۰', replacementPrice: '', sellingPrice: '۸۵۰٬۰۰۰', pricingBasis: 'historical', ...emptyExtraFields },
  { id: 'p3', name: 'اسپیکر بلوتوث', purchasePrice: '۲٬۰۰۰٬۰۰۰', replacementPrice: '', sellingPrice: '۲٬۸۰۰٬۰۰۰', pricingBasis: 'historical', ...emptyExtraFields }
];

const TIER_STATUS_META: Record<ProductTierStatus, { label: string; tone: 'loss' | 'warn' | 'gain' | 'neutral' }> = {
  cash_loss: { label: 'زیان نقدی', tone: 'loss' },
  cash_surplus_accounting_loss: { label: 'مازاد نقدی، زیان حسابداری', tone: 'warn' },
  accounting_profit_economic_loss: { label: 'سود حسابداری، زیر اقتصادی', tone: 'warn' },
  at_economic_be: { label: 'سربه‌سر اقتصادی', tone: 'neutral' },
  economic_profit: { label: 'سود اقتصادی', tone: 'gain' }
};

const PRICE_LADDER_STATUS_META: Record<ProductPriceLadderStatus, { label: string; tone: 'loss' | 'warn' | 'gain' | 'neutral' }> = {
  below_preservation: { label: 'زیر قیمت حفظ موجودی', tone: 'loss' },
  at_preservation: { label: 'فقط حفظ موجودی (زیر سربه‌سر نقدی)', tone: 'warn' },
  cash_be: { label: 'سربه‌سر نقدی', tone: 'warn' },
  accounting_be: { label: 'سربه‌سر حسابداری', tone: 'warn' },
  economic_be: { label: 'سربه‌سر اقتصادی', tone: 'neutral' },
  economic_profit: { label: 'سود اقتصادی', tone: 'gain' }
};

const REPLACEMENT_BASIS_LABEL: Record<string, string> = {
  manual_supplier: 'قیمت واقعی تأمین‌کننده',
  fx_or_inflation_estimate: 'تخمین ارزی/تورمی',
  historical: 'قیمت خرید اولیه'
};

function ProductPriceLadder({
  preservationPrice,
  cashFloor,
  accountingFloor,
  economicFloor,
  ladderStatus
}: {
  preservationPrice: number;
  cashFloor: number | null;
  accountingFloor: number | null;
  economicFloor: number | null;
  ladderStatus: ProductPriceLadderStatus | null;
}) {
  const steps = [
    {
      key: 'below_preservation',
      title: 'کمتر از قیمت حفظ موجودی',
      desc: 'حتی پول خرید مجدد کالا تأمین نمی‌شود',
      value: `کمتر از ${tomanExact(preservationPrice)}`,
      active: ladderStatus === 'below_preservation',
      tone: 'loss' as const
    },
    {
      key: 'at_preservation',
      title: 'قیمت حفظ موجودی',
      desc: 'فقط امکان خرید مجدد همان کالا وجود دارد',
      value: tomanExact(preservationPrice),
      active: ladderStatus === 'at_preservation',
      tone: 'warn' as const
    },
    {
      key: 'cash_be',
      title: 'سربه‌سر نقدی',
      desc: 'هزینه‌های نقدی هم پوشش داده می‌شوند',
      value: tomanExact(cashFloor),
      active: ladderStatus === 'cash_be',
      tone: 'warn' as const
    },
    {
      key: 'accounting_be',
      title: 'سربه‌سر حسابداری',
      desc: 'استهلاک و هزینه‌های حسابداری نیز پوشش داده می‌شوند',
      value: tomanExact(accountingFloor),
      active: ladderStatus === 'accounting_be',
      tone: 'warn' as const
    },
    {
      key: 'economic_be',
      title: 'سربه‌سر اقتصادی',
      desc: 'ارزش کار مالک و هزینه فرصت سرمایه نیز پوشش داده می‌شوند',
      value: tomanExact(economicFloor),
      active: ladderStatus === 'economic_be',
      tone: 'neutral' as const
    },
    {
      key: 'economic_profit',
      title: 'بالاتر از سربه‌سر اقتصادی',
      desc: 'کسب‌وکار سود اقتصادی ایجاد می‌کند',
      value: economicFloor !== null ? `بالاتر از ${tomanExact(economicFloor)}` : '—',
      active: ladderStatus === 'economic_profit',
      tone: 'gain' as const
    }
  ];

  return (
    <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3" aria-label="نردبان ۶ مرحله‌ای قیمت کالا">
      {steps.map((step) => {
        const activeClasses =
          step.tone === 'loss'
            ? 'border-negative/50 bg-negative/10 ring-1 ring-negative/25'
            : step.tone === 'gain'
              ? 'border-positive/50 bg-positive/10 ring-1 ring-positive/25'
              : step.tone === 'neutral'
                ? 'border-accent/50 bg-accent/10 ring-1 ring-accent/25'
                : 'border-amber-500/50 bg-amber-500/10 ring-1 ring-amber-500/25';
        return (
          <li
            key={step.key}
            className={cn(
              'flex min-w-0 flex-col justify-between gap-1 rounded-md border px-2 py-1.5 text-[11px]',
              step.active ? activeClasses : 'border-divider/70 bg-card/70 opacity-85'
            )}
          >
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className={cn('leading-4', step.active ? 'font-bold text-ink' : 'text-muted')}>{step.title}</span>
                {step.active && (
                  <span className="rounded bg-card px-1 py-0.5 text-[10px] font-bold text-ink ring-1 ring-divider/70">
                    فعلی
                  </span>
                )}
              </div>
              <p className="text-[10px] leading-4 text-muted">{step.desc}</p>
            </div>
            <span className="border-t border-divider/40 pt-1 text-[10px] font-semibold text-ink">{step.value}</span>
          </li>
        );
      })}
    </ol>
  );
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

  // هزینه‌های ثابت نقدی ماهانه
  const [rent, setRent] = useState('۲۵٬۰۰۰٬۰۰۰');
  const [ads, setAds] = useState('۲۰٬۰۰۰٬۰۰۰');
  const [utilities, setUtilities] = useState('۳٬۰۰۰٬۰۰۰');
  const [staffSalary, setStaffSalary] = useState('۴۰٬۰۰۰٬۰۰۰');
  const [ownerSalary, setOwnerSalary] = useState('۳۰٬۰۰۰٬۰۰۰');
  const [freight, setFreight] = useState('۵٬۰۰۰٬۰۰۰');
  const [internet, setInternet] = useState('۲٬۰۰۰٬۰۰۰');
  const [otherFixed, setOtherFixed] = useState('');

  // هزینه‌های غیرنقدی و اقتصادی (هماهنگ با تب اول)
  const [monthlyDepreciation, setMonthlyDepreciation] = useState('۰');
  const [ownerLaborOpportunity, setOwnerLaborOpportunity] = useState('۰');
  const [depositOppMonthly, setDepositOppMonthly] = useState('۰');
  const [equipmentOppMonthly, setEquipmentOppMonthly] = useState('۰');
  const [inventoryOppMonthly, setInventoryOppMonthly] = useState('۰');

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
  const [targetProfitOn, setTargetProfitOn] = useState<TargetProfitBase>('cost');
  const [roundingStep, setRoundingStep] = useState('۱۰٬۰۰۰');
  const [allocationMode, setAllocationMode] = useState<FixedCostAllocationMode>('percent_of_sale');

  // جدول کالاها
  const [products, setProducts] = useState<EditableProductRow[]>(INITIAL_PRODUCTS);
  const [expandedProductId, setExpandedProductId] = useState<string | null>(null);
  const [appliedProductKey, setAppliedProductKey] = useState<string | null>(null);

  if (incomingProduct && incomingProduct.id !== appliedProductKey) {
    setAppliedProductKey(incomingProduct.id);
    setProducts((prev) => [
      {
        id: `in-${incomingProduct.id}`,
        name: incomingProduct.name,
        purchasePrice: groupFaDigits(String(Math.round(incomingProduct.unitCost))),
        replacementPrice: '',
        sellingPrice: incomingProduct.suggestedPrice
          ? groupFaDigits(String(Math.round(incomingProduct.suggestedPrice)))
          : '',
        pricingBasis: 'historical',
        ...emptyExtraFields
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
      targetProfitOn,
      priceRoundingStep: Math.max(1, numOr(roundingStep)),
      allocationMode,
      replacementInflationPercent: numOr(inflationPct),
      monthlyDepreciation: numOr(monthlyDepreciation),
      ownerLaborOpportunityMonthly: numOr(ownerLaborOpportunity),
      ownerSalaryPaidInFixed: numOr(ownerSalary),
      depositOpportunityMonthly: numOr(depositOppMonthly),
      equipmentOpportunityMonthly: numOr(equipmentOppMonthly),
      inventoryOpportunityMonthly: numOr(inventoryOppMonthly)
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
      targetProfitOn,
      roundingStep,
      allocationMode,
      inflationPct,
      monthlyDepreciation,
      ownerLaborOpportunity,
      ownerSalary,
      depositOppMonthly,
      equipmentOppMonthly,
      inventoryOppMonthly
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
        replacementPrice: numOr(row.replacementPrice) > 0 ? numOr(row.replacementPrice) : null,
        replacementEstimatePercent:
          row.replacementEstimatePercent.trim() !== '' ? numOr(row.replacementEstimatePercent) : null,
        pricingBasis: row.pricingBasis,
        sellingPrice: numOr(row.sellingPrice) > 0 ? numOr(row.sellingPrice) : null,
        quantityTotal: numOr(row.quantityTotal) > 0 ? numOr(row.quantityTotal) : null,
        expectedMonthlyUnits: numOr(row.quantitySold) > 0 ? numOr(row.quantitySold) : null,
        purchaseDate: row.purchaseDate.trim() || undefined,
        replacementPriceDate: row.replacementPriceDate.trim() || undefined,
        supplierName: row.supplierName.trim() || undefined,
        restockFreightPerUnit: numOr(row.restockFreightPerUnit) > 0 ? numOr(row.restockFreightPerUnit) : 0,
        restockMiscPerUnit: numOr(row.restockMiscPerUnit) > 0 ? numOr(row.restockMiscPerUnit) : 0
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
      {
        id: `p-${Date.now()}`,
        name: `کالای ${toFaDigits(prev.length + 1)}`,
        purchasePrice: '',
        replacementPrice: '',
        sellingPrice: '',
        pricingBasis: 'historical',
        ...emptyExtraFields
      }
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
          سود و قیمت فروش هر کالا؛ از زیان تا سود اقتصادی
        </p>
        <p className="mt-0.5 text-xs leading-5 text-muted">
          {isPreLaunch
            ? 'فروش و هزینه‌های پیش‌بینی‌شده ماهانه را وارد کنید تا سود نقدی، حسابداری و اقتصادی و چهار سطح قیمت هر کالا محاسبه شود.'
            : 'فروش و هزینه‌های ماهانه خود را وارد کنید تا مشخص شود هر کالا در چه قیمتی زیان‌ده، سربه‌سر یا سودآور اقتصادی است.'}
        </p>
      </div>
      <SegmentedControl<PlanningStage>
        label="حالت کاری"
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
      {/* ۱. فروش و هزینه خرید کالا در ماه */}
      <div className="space-y-3">
        <p className="text-xs font-extrabold text-ink">۱. فروش و هزینه خرید کالا در ماه</p>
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
          <Field label="افزایش احتمالی قیمت خرید بعدی" hint="اختیاری · ۰ یعنی بدون تغییر">
            <FaPctInput value={inflationPct} onChange={setInflationPct} />
          </Field>
        </div>
      </div>

      {/* ۲. هزینه‌های ثابت نقدی ماهانه */}
      <div className="space-y-3 border-t border-divider/70 pt-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-extrabold text-ink">۲. هزینه‌های ثابت نقدی ماهانه</p>
          <Badge tone="neutral">{fmtTomanAmount(monthlyFixedCosts)}</Badge>
        </div>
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
            label="دستمزد واقعی پرداختی مالک"
            hint="در محاسبه اقتصادی، فقط مابه‌التفاوت با ارزش اقتصادی کار اضافه می‌شود."
          >
            <FaTomanInput value={ownerSalary} onChange={setOwnerSalary} />
          </Field>
        </div>
        <Disclosure summary="سایر هزینه‌های ثابت (قبوض، حمل ورودی، اینترنت…)">
          <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
            <Field label="آب، برق و گاز">
              <FaTomanInput value={utilities} onChange={setUtilities} />
            </Field>
            <Field label="حمل خرید کالا تا انبار" hint="جدا از ارسال به مشتری">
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

      {/* ۳. استهلاک، ارزش کار مالک و هزینه فرصت سرمایه */}
      <div className="space-y-3 border-t border-divider/70 pt-4">
        <p className="text-xs font-extrabold text-ink">۳. استهلاک و هزینه‌های اقتصادی ماهانه</p>
        <p className="text-[11px] leading-5 text-muted">
          هماهنگ با تب «فروش سربه‌سر و بقا»؛ برای محاسبه دقیق کف قیمت حسابداری و اقتصادی هر کالا.
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="استهلاک ماهانه دکور و تجهیزات">
            <FaTomanInput value={monthlyDepreciation} onChange={setMonthlyDepreciation} />
          </Field>
          <Field label="ارزش اقتصادی کار مالک در ماه" hint="اگر صفر باشد، مابه‌التفاوتی اضافه نمی‌شود">
            <FaTomanInput value={ownerLaborOpportunity} onChange={setOwnerLaborOpportunity} />
          </Field>
        </div>
        <Disclosure summary="هزینه فرصت ماهانه سرمایه (پول پیش، تجهیزات، موجودی)">
          <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-3">
            <Field label="پول پیش">
              <FaTomanInput value={depositOppMonthly} onChange={setDepositOppMonthly} />
            </Field>
            <Field label="تجهیزات و دکور">
              <FaTomanInput value={equipmentOppMonthly} onChange={setEquipmentOppMonthly} />
            </Field>
            <Field label="موجودی کالا">
              <FaTomanInput value={inventoryOppMonthly} onChange={setInventoryOppMonthly} />
            </Field>
          </div>
        </Disclosure>
      </div>

      {/* ۴. هزینه‌های هر سفارش و هزینه‌های فروش */}
      <div className="space-y-3 border-t border-divider/70 pt-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-extrabold text-ink">۴. هزینه‌های هر سفارش و فروش</p>
          <Badge tone="neutral">
            {toFaDigits(perOrderVariableCost.toLocaleString('en-US'))} + {faPct(variableSalesPercent, 1)}
          </Badge>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="بسته‌بندی هر سفارش">
            <FaTomanInput value={packaging} onChange={setPackaging} />
          </Field>
          <Field label="ارسال کالا به مشتری" hint="جدا از حمل ورودی">
            <FaTomanInput value={shipping} onChange={setShipping} />
          </Field>
          <Field label="کارمزد درگاه یا کارتخوان">
            <FaPctInput value={gatewayPct} onChange={setGatewayPct} />
          </Field>
          <Field label="مرجوعی و خرابی کالا">
            <FaPctInput value={returnsPct} onChange={setReturnsPct} />
          </Field>
        </div>
        <Disclosure summary="کمیسیون واسطه و سایر هزینه‌های متغیر فروش">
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

      {/* ۵. مالیات، سود هدف و روش تخصیص */}
      <div className="space-y-3 border-t border-divider/70 pt-4">
        <p className="text-xs font-extrabold text-ink">۵. مالیات، سود هدف و روش تقسیم هزینه‌ها</p>
        <div className="space-y-2">
          <SegmentedControl<'yes' | 'no'>
            label="مالیات بر سود"
            size="sm"
            fill
            value={taxEnabled}
            onChange={setTaxEnabled}
            options={[
              { value: 'yes', label: 'مشمول مالیات بر سود' },
              { value: 'no', label: 'بدون مالیات' }
            ]}
          />
          <p className="text-[11px] text-muted">مالیات فقط روی سود مشمول مالیات حساب می‌شود، نه روی کل فروش.</p>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {taxEnabled === 'yes' && (
            <Field label="نرخ مالیات بر سود">
              <FaPctInput value={taxRatePct} onChange={setTaxRatePct} />
            </Field>
          )}
          <Field label="درصد سود هدف">
            <FaPctInput value={targetProfitPct} onChange={setTargetProfitPct} />
          </Field>
          <Field label="نحوه گرد کردن قیمت فروش">
            <FaTomanInput value={roundingStep} onChange={setRoundingStep} />
          </Field>
        </div>
        <div className="space-y-1.5">
          <p className="text-xs font-semibold text-muted">نسبت سود هدف بر مبنای</p>
          <SegmentedControl<TargetProfitBase>
            label="مبنای نسبی سود هدف"
            size="sm"
            fill
            value={targetProfitOn}
            onChange={setTargetProfitOn}
            options={[
              { value: 'cost', label: 'بهای تمام‌شده' },
              { value: 'sales', label: 'مبلغ فروش' }
            ]}
          />
        </div>
        {taxEnabled === 'yes' && (
          <SegmentedControl<TargetProfitBasis>
            label="مبنای مالیاتی سود هدف"
            size="sm"
            fill
            value={targetBasis}
            onChange={setTargetBasis}
            options={[
              { value: 'after_tax', label: 'پس از مالیات' },
              { value: 'before_tax', label: 'پیش از مالیات' }
            ]}
          />
        )}
        <SegmentedControl<FixedCostAllocationMode>
          label="روش تقسیم هزینه‌های ثابت"
          size="sm"
          fill
          value={allocationMode}
          onChange={setAllocationMode}
          options={[
            { value: 'percent_of_sale', label: 'به نسبت مبلغ فروش' },
            { value: 'per_order', label: 'سهم یکسان هر سفارش' }
          ]}
        />
      </div>
    </>
  );

  if (!summary) {
    return (
      <CalcShell top={top} inputs={inputs}>
        <ResultPlaceholder>فروش ماهانه و هزینه خرید کالاهای فروخته‌شده را وارد کنید تا سود سه‌سطحی و قیمت چهارسطحی کالاها محاسبه شود.</ResultPlaceholder>
      </CalcShell>
    );
  }

  const netPositive = summary.netProfit >= 0;

  return (
    <CalcShell top={top} inputs={inputs}>
      {/* نتیجه اول: سود سه‌سطحی ماهانه */}
      <ResultHero
        label={`سود خالص نقدی ماهانه${taxEnabled === 'yes' ? ' پس از مالیات' : ''}`}
        value={
          <SignedToman
            value={summary.netProfit}
            className={netPositive ? 'text-positive' : 'text-negative'}
          />
        }
        sub={
          <>
            حاشیه سود خالص نقدی:{' '}
            <bdi dir="ltr" className={cn('num-ltr font-bold', netPositive ? 'text-positive' : 'text-negative')}>
              {faPct(summary.netMarginOnSalesPercent, 2, true)}
            </bdi>
            {' · '}
            بازده روی کل هزینه‌های نقدی:{' '}
            <bdi dir="ltr" className="num-ltr font-bold text-ink">
              {faPct(summary.returnOnCostPercent, 2, true)}
            </bdi>
          </>
        }
      >
        <MetricGrid cols={3} className="grid-cols-1 sm:grid-cols-3">
          <Metric
            label="۱. سود و سربه‌سر نقدی"
            value={<SignedToman value={summary.cashNetProfit} className={summary.cashNetProfit >= 0 ? 'text-positive' : 'text-negative'} />}
            sub={`سربه‌سر نقدی: ${fmtTomanAmount(summary.cashBreakEvenSales)}`}
          />
          <Metric
            label="۲. سود و سربه‌سر حسابداری"
            value={<SignedToman value={summary.accountingNetProfit} className={summary.accountingNetProfit >= 0 ? 'text-positive' : 'text-negative'} />}
            sub={`سربه‌سر حسابداری: ${fmtTomanAmount(summary.accountingBreakEvenSales)}`}
          />
          <Metric
            label="۳. سود و سربه‌سر اقتصادی"
            value={<SignedToman value={summary.economicNetProfit} className={summary.economicNetProfit >= 0 ? 'text-positive' : 'text-negative'} />}
            sub={`سربه‌سر اقتصادی: ${fmtTomanAmount(summary.economicBreakEvenSales)}`}
          />
        </MetricGrid>
        {summary.effectiveOwnerLaborAddOn > 0 && (
          <p className="mt-2 text-[11px] text-muted">
            مابه‌التفاوت ارزش کار مالک افزوده‌شده به سطح اقتصادی: {tomanExact(summary.effectiveOwnerLaborAddOn)} (حقوق پرداختی در هزینه‌های ثابت دوباره شمرده نشده است).
          </p>
        )}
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

      {/* ریز محاسبات ماهانه */}
      <Surface className="space-y-2.5 p-3 sm:p-4 md:p-5">
        <h3 className="flex items-center gap-1.5 text-xs font-bold text-ink sm:text-sm">
          <Receipt className="h-4 w-4 shrink-0 text-accent" aria-hidden />
          ریز فروش و هزینه‌های ماهانه
        </h3>
        <KeyValueList
          dense
          rows={[
            { label: 'مجموع فروش ماهانه', value: <span className="whitespace-nowrap font-bold text-positive">{tomanExact(numOr(revenue))}</span> },
            { label: 'بهای کالاهای فروخته‌شده', value: <span className="whitespace-nowrap font-semibold text-negative">{tomanExact(summary.effectiveCogs)}</span> },
            { label: 'هزینه‌های ثابت نقدی', value: <span className="whitespace-nowrap font-semibold text-negative">{tomanExact(summary.monthlyFixedCosts)}</span> },
            {
              label: `بسته‌بندی و ارسال (${toFaDigits(numOr(orders).toLocaleString('en-US'))} سفارش)`,
              value: <span className="whitespace-nowrap font-semibold text-negative">{tomanExact(summary.totalVariablePerOrderCosts)}</span>
            },
            {
              label: `کارمزد و متغیر فروش (${faPct(variableSalesPercent, 1)})`,
              value: <span className="whitespace-nowrap font-semibold text-negative">{tomanExact(summary.totalVariablePercentCosts)}</span>
            },
            ...(taxEnabled === 'yes'
              ? [{ label: `مالیات بر سود (${faPct(numOr(taxRatePct), 0)})`, value: <span className="whitespace-nowrap font-semibold text-negative">{tomanExact(summary.taxAmount)}</span> }]
              : []),
            {
              label: 'استهلاک ماهانه',
              value: <span className="whitespace-nowrap font-semibold text-negative">{tomanExact(summary.monthlyDepreciation)}</span>
            },
            {
              label: 'ارزش کار مالک + هزینه فرصت سرمایه',
              value: <span className="whitespace-nowrap font-semibold text-negative">{tomanExact(summary.effectiveOwnerLaborAddOn + summary.totalOpportunityCostMonthly)}</span>
            },
            {
              label: 'سود اقتصادی ماهانه',
              value: (
                <SignedToman
                  value={summary.economicNetProfit}
                  className={summary.economicNetProfit >= 0 ? 'text-positive' : 'text-negative'}
                />
              ),
              emphasis: true
            }
          ]}
        />
      </Surface>

      {/* نتیجه سوم: حفظ موجودی و چهار سطح قیمت هر کالا */}
      <Surface className="space-y-4 p-4 md:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
              <BadgePercent className="h-4 w-4 text-accent" aria-hidden />
              قیمت حفظ موجودی و چهار سطح قیمت هر کالا
            </h3>
            <p className="mt-0.5 text-xs leading-5 text-muted">
              قیمت حفظ موجودی فقط هزینه خرید مجدد کالا را پوشش می‌دهد و جدا از سربه‌سر نقدی، حسابداری، اقتصادی و قیمت پیشنهادی سود هدف نمایش داده می‌شود.
            </p>
          </div>
          <Button size="sm" variant="outline" icon={<PackagePlus className="h-3.5 w-3.5" />} onClick={addProduct}>
            افزودن کالا
          </Button>
        </div>

        {/* نمای موبایل و PWA */}
        <ul className="space-y-3 md:hidden">
          {productResults.map(({ row, res }, idx) => {
            const ladderMeta = res?.priceLadderStatus ? PRICE_LADDER_STATUS_META[res.priceLadderStatus] : null;
            const isOpen = expandedProductId === row.id;
            return (
              <li key={row.id} className="space-y-2.5 rounded-xl border border-divider/85 bg-surface-2/35 p-3.5">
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

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <Field label="خرید تاریخی">
                    <FaTomanInput value={row.purchasePrice} onChange={(v) => updateProduct(row.id, { purchasePrice: v })} suffix="" />
                  </Field>
                  <Field label="قیمت جایگزینی امروز" hint="قیمت واقعی تأمین‌کننده اولویت دارد">
                    <FaTomanInput value={row.replacementPrice} onChange={(v) => updateProduct(row.id, { replacementPrice: v })} placeholder="خودکار" suffix="" />
                  </Field>
                  <Field label="فروش فعلی">
                    <FaTomanInput value={row.sellingPrice} onChange={(v) => updateProduct(row.id, { sellingPrice: v })} placeholder="اختیاری" suffix="" />
                  </Field>
                </div>

                <SegmentedControl<PricingCostBasis>
                  label="مبنای قیمت‌گذاری کالا"
                  size="sm"
                  fill
                  value={row.pricingBasis}
                  onChange={(v) => updateProduct(row.id, { pricingBasis: v })}
                  options={[
                    { value: 'historical', label: 'مبنا: خرید تاریخی' },
                    { value: 'replacement', label: 'مبنا: جایگزینی روز' }
                  ]}
                />

                {res && (
                  <div className="space-y-2 rounded-lg border border-divider/70 bg-card p-2.5 text-[11px]">
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                        <span className="text-muted">قیمت لازم برای حفظ موجودی</span>
                        <span className="font-bold text-ink">{tomanExact(res.inventoryPreservationPrice)}</span>
                      </div>
                      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                        <span className="text-muted">قیمت لازم برای سربه‌سر نقدی</span>
                        <span className="font-bold text-ink">{tomanExact(res.cashFloorPrice)}</span>
                      </div>
                      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                        <span className="text-muted">قیمت لازم برای سربه‌سر حسابداری</span>
                        <span className="font-bold text-ink">{tomanExact(res.accountingFloorPrice)}</span>
                      </div>
                      <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                        <span className="text-muted">قیمت لازم برای سربه‌سر اقتصادی</span>
                        <span className="font-bold text-ink">{tomanExact(res.economicFloorPrice)}</span>
                      </div>
                      <div className="flex flex-wrap items-baseline justify-between gap-x-2 sm:col-span-2">
                        <span className="text-muted">قیمت پیشنهادی برای کسب سود</span>
                        <span className="font-extrabold text-accent">{tomanExact(res.suggestedPriceRounded)}</span>
                      </div>
                    </div>

                    {res.hasPaperProfitButShortfall && (
                      <Notice tone="warn">
                        ممکن است یک کالا را با قیمت بالاتری نسبت به خرید اولیه فروخته باشید و روی کاغذ سود کرده باشید؛ اما اگر قیمت خرید مجدد آن افزایش یافته باشد، پول دریافتی برای خرید همان تعداد کالا کافی نباشد.
                      </Notice>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-divider/60 pt-2">
                      {ladderMeta ? (
                        <Badge tone={ladderMeta.tone}>
                          {ladderMeta.tone === 'gain' ? <CheckCircle2 className="h-3 w-3" aria-hidden /> : <AlertTriangle className="h-3 w-3" aria-hidden />}
                          {ladderMeta.label}
                        </Badge>
                      ) : <span />}
                      <button
                        type="button"
                        onClick={() => setExpandedProductId(isOpen ? null : row.id)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-accent"
                      >
                        {isOpen ? 'بستن جزئیات' : 'جزئیات جایگزینی و نردبان'}
                        {isOpen ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                      </button>
                    </div>

                    {isOpen && (
                      <div className="space-y-2.5 border-t border-divider/60 pt-2 text-[11px]">
                        <ProductPriceLadder
                          preservationPrice={res.inventoryPreservationPrice}
                          cashFloor={res.cashFloorPrice}
                          accountingFloor={res.accountingFloorPrice}
                          economicFloor={res.economicFloorPrice}
                          ladderStatus={res.priceLadderStatus}
                        />

                        <div className="grid grid-cols-1 gap-2 rounded-lg border border-divider/60 bg-surface-2/35 p-2 sm:grid-cols-2">
                          <Field label="تعداد کل موجودی">
                            <FaTomanInput value={row.quantityTotal} onChange={(v) => updateProduct(row.id, { quantityTotal: v })} suffix="عدد" />
                          </Field>
                          <Field label="تعداد فروخته‌شده">
                            <FaTomanInput value={row.quantitySold} onChange={(v) => updateProduct(row.id, { quantitySold: v })} suffix="عدد" />
                          </Field>
                          <Field label="حمل و خرید مجدد هر واحد">
                            <FaTomanInput value={row.restockFreightPerUnit} onChange={(v) => updateProduct(row.id, { restockFreightPerUnit: v })} suffix="" />
                          </Field>
                          <Field label="هزینه‌های جانبی تأمین">
                            <FaTomanInput value={row.restockMiscPerUnit} onChange={(v) => updateProduct(row.id, { restockMiscPerUnit: v })} suffix="" />
                          </Field>
                          <Field label="تخمین افزایش قیمت (٪)">
                            <FaPctInput value={row.replacementEstimatePercent} onChange={(v) => updateProduct(row.id, { replacementEstimatePercent: v })} />
                          </Field>
                          <Field label="نام تأمین‌کننده (اختیاری)">
                            <Input value={row.supplierName} placeholder="منبع قیمت" onChange={(e) => updateProduct(row.id, { supplierName: e.target.value })} />
                          </Field>
                          <Field label="تاریخ خرید">
                            <Input value={row.purchaseDate} placeholder="مثلاً ۱۴۰۴/۰۷/۰۱" onChange={(e) => updateProduct(row.id, { purchaseDate: e.target.value })} />
                          </Field>
                          <Field label="تاریخ قیمت جایگزینی">
                            <Input value={row.replacementPriceDate} placeholder="مثلاً ۱۴۰۴/۱۰/۰۱" onChange={(e) => updateProduct(row.id, { replacementPriceDate: e.target.value })} />
                          </Field>
                        </div>

                        <div className="space-y-1 border-t border-divider/50 pt-2">
                          <div className="flex flex-wrap justify-between gap-x-2">
                            <span className="text-muted">سود بر اساس قیمت خرید اولیه (هر واحد)</span>
                            <SignedToman value={res.historicalUnitGrossProfit} className={(res.historicalUnitGrossProfit ?? 0) >= 0 ? 'text-positive' : 'text-negative'} />
                          </div>
                          <div className="flex flex-wrap justify-between gap-x-2">
                            <span className="text-muted">سود بر اساس قیمت خرید مجدد امروز (هر واحد)</span>
                            <SignedToman value={res.replacementUnitGrossProfit} className={(res.replacementUnitGrossProfit ?? 0) >= 0 ? 'text-positive' : 'text-negative'} />
                          </div>
                          <div className="flex flex-wrap justify-between gap-x-2">
                            <span className="text-muted">کسری/مازاد پول برای جایگزینی یک واحد</span>
                            <SignedToman value={res.restockUnitGap} className={(res.restockUnitGap ?? 0) >= 0 ? 'text-positive' : 'text-negative'} />
                          </div>
                          {res.soldUnitsCount !== null && (
                            <>
                              <div className="flex flex-wrap justify-between gap-x-2 border-t border-divider/40 pt-1">
                                <span className="text-muted">پول لازم برای خرید مجدد ({toFaDigits(res.soldUnitsCount)} عدد)</span>
                                <span className="font-bold text-ink">{tomanExact(res.totalRestockNeeded)}</span>
                              </div>
                              <div className="flex flex-wrap justify-between gap-x-2">
                                <span className="text-muted">کسری/مازاد کل جایگزینی</span>
                                <SignedToman value={res.totalRestockGap} className={(res.totalRestockGap ?? 0) >= 0 ? 'text-positive' : 'text-negative'} />
                              </div>
                            </>
                          )}
                          <div className="flex flex-wrap justify-between gap-x-2 text-[10px] text-muted">
                            <span>مبنای قیمت جایگزینی</span>
                            <span>{REPLACEMENT_BASIS_LABEL[res.replacementBasisUsed]}</span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        {/* نمای دسکتاپ */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-divider text-right text-[11px] font-bold text-muted">
                <th className="py-2 pe-2">کالا</th>
                <th className="py-2 pe-2">خرید تاریخی</th>
                <th className="py-2 pe-2">فروش فعلی</th>
                <th className="py-2 pe-2">حفظ موجودی</th>
                <th className="py-2 pe-2">کف نقدی</th>
                <th className="py-2 pe-2">کف حسابداری</th>
                <th className="py-2 pe-2">کف اقتصادی</th>
                <th className="py-2 pe-2">پیشنهادی</th>
                <th className="py-2 pe-2">وضعیت</th>
                <th className="py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {productResults.map(({ row, res }) => {
                const ladderMeta = res?.priceLadderStatus ? PRICE_LADDER_STATUS_META[res.priceLadderStatus] : null;
                const isOpen = expandedProductId === row.id;
                return (
                  <Fragment key={row.id}>
                    <tr className="align-middle hover:bg-surface-2/30">
                      <td className="min-w-[140px] py-2.5 pe-2">
                        <Input
                          aria-label="نام کالا"
                          value={row.name}
                          onChange={(e) => updateProduct(row.id, { name: e.target.value })}
                        />
                      </td>
                      <td className="min-w-[105px] py-2.5 pe-2">
                        <FaTomanInput value={row.purchasePrice} onChange={(v) => updateProduct(row.id, { purchasePrice: v })} suffix="" />
                      </td>
                      <td className="min-w-[105px] py-2.5 pe-2">
                        <FaTomanInput value={row.sellingPrice} onChange={(v) => updateProduct(row.id, { sellingPrice: v })} placeholder="—" suffix="" />
                      </td>
                      <td className="whitespace-nowrap py-2.5 pe-2 font-semibold text-amber-700 dark:text-amber-400">
                        {res ? tomanExact(res.inventoryPreservationPrice) : '—'}
                      </td>
                      <td className="whitespace-nowrap py-2.5 pe-2 font-semibold text-ink">{res ? tomanExact(res.cashFloorPrice) : '—'}</td>
                      <td className="whitespace-nowrap py-2.5 pe-2 font-semibold text-ink">{res ? tomanExact(res.accountingFloorPrice) : '—'}</td>
                      <td className="whitespace-nowrap py-2.5 pe-2 font-semibold text-ink">{res ? tomanExact(res.economicFloorPrice) : '—'}</td>
                      <td className="whitespace-nowrap py-2.5 pe-2 font-extrabold text-accent">{res ? tomanExact(res.suggestedPriceRounded) : '—'}</td>
                      <td className="whitespace-nowrap py-2.5 pe-2">
                        {ladderMeta ? <Badge tone={ladderMeta.tone}>{ladderMeta.label}</Badge> : '—'}
                      </td>
                      <td className="whitespace-nowrap py-2.5 text-end">
                        <button
                          type="button"
                          onClick={() => setExpandedProductId(isOpen ? null : row.id)}
                          className="me-1 inline-flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-accent"
                          title="جزئیات جایگزینی و نردبان قیمت"
                        >
                          {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                        </button>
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
                    {isOpen && res && (
                      <tr key={`${row.id}-details`} className="bg-surface-2/25">
                        <td colSpan={10} className="space-y-3 p-3 text-[11px]">
                          <ProductPriceLadder
                            preservationPrice={res.inventoryPreservationPrice}
                            cashFloor={res.cashFloorPrice}
                            accountingFloor={res.accountingFloorPrice}
                            economicFloor={res.economicFloorPrice}
                            ladderStatus={res.priceLadderStatus}
                          />

                          {res.hasPaperProfitButShortfall && (
                            <Notice tone="warn">
                              ممکن است یک کالا را با قیمت بالاتری نسبت به خرید اولیه فروخته باشید و روی کاغذ سود کرده باشید؛ اما اگر قیمت خرید مجدد آن افزایش یافته باشد، پول دریافتی برای خرید همان تعداد کالا کافی نباشد. در این حالت بخشی از سرمایه شما صرف جبران افزایش قیمت شده و موجودی مغازه کاهش پیدا می‌کند.
                            </Notice>
                          )}

                          <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2">
                            <div>
                              <span className="block text-muted">سود خرید اولیه (هر واحد)</span>
                              <SignedToman value={res.historicalUnitGrossProfit} className={(res.historicalUnitGrossProfit ?? 0) >= 0 ? 'font-bold text-positive' : 'font-bold text-negative'} />
                            </div>
                            <div>
                              <span className="block text-muted">سود/زیان خرید مجدد امروز (هر واحد)</span>
                              <SignedToman value={res.replacementUnitGrossProfit} className={(res.replacementUnitGrossProfit ?? 0) >= 0 ? 'font-bold text-positive' : 'font-bold text-negative'} />
                            </div>
                            <div>
                              <span className="block text-muted">پول لازم برای خرید مجدد یک واحد</span>
                              <span className="font-bold text-ink">{tomanExact(res.inventoryPreservationPrice)}</span>
                            </div>
                            <div>
                              <span className="block text-muted">کسری/مازاد جایگزینی یک واحد</span>
                              <SignedToman value={res.restockUnitGap} className={(res.restockUnitGap ?? 0) >= 0 ? 'font-bold text-positive' : 'font-bold text-negative'} />
                            </div>
                          </div>

                          {res.soldUnitsCount !== null && (
                            <div className="grid grid-cols-1 items-end gap-3 rounded-lg border border-divider/60 bg-card/60 p-2.5 sm:grid-cols-2">
                              <div>
                                <span className="block text-muted">فروش کل ({toFaDigits(res.soldUnitsCount)} عدد)</span>
                                <span className="font-semibold text-ink">{tomanExact(res.totalSoldRevenue)}</span>
                              </div>
                              <div>
                                <span className="block text-muted">سود کل تاریخی</span>
                                <SignedToman value={res.totalHistoricalGrossProfit} className={(res.totalHistoricalGrossProfit ?? 0) >= 0 ? 'font-bold text-positive' : 'font-bold text-negative'} />
                              </div>
                              <div>
                                <span className="block text-muted">پول لازم برای خرید مجدد کل</span>
                                <span className="font-bold text-ink">{tomanExact(res.totalRestockNeeded)}</span>
                              </div>
                              <div>
                                <span className="block text-muted">کسری/مازاد کل جایگزینی</span>
                                <SignedToman value={res.totalRestockGap} className={(res.totalRestockGap ?? 0) >= 0 ? 'font-bold text-positive' : 'font-bold text-negative'} />
                              </div>
                            </div>
                          )}

                          <div className="grid grid-cols-1 gap-2.5 border-t border-divider/50 pt-2.5 sm:grid-cols-2">
                            <Field label="قیمت جایگزینی امروز" hint={REPLACEMENT_BASIS_LABEL[res.replacementBasisUsed]}>
                              <FaTomanInput value={row.replacementPrice} onChange={(v) => updateProduct(row.id, { replacementPrice: v })} placeholder="خودکار" suffix="" />
                            </Field>
                            <Field label="درصد تخمین افزایش (٪)">
                              <FaPctInput value={row.replacementEstimatePercent} onChange={(v) => updateProduct(row.id, { replacementEstimatePercent: v })} />
                            </Field>
                            <Field label="تعداد کل موجودی / فروخته‌شده">
                              <div className="flex gap-1.5">
                                <FaTomanInput value={row.quantityTotal} onChange={(v) => updateProduct(row.id, { quantityTotal: v })} placeholder="کل" suffix="" />
                                <FaTomanInput value={row.quantitySold} onChange={(v) => updateProduct(row.id, { quantitySold: v })} placeholder="فروش" suffix="" />
                              </div>
                            </Field>
                            <Field label="مبنای قیمت‌گذاری">
                              <select
                                value={row.pricingBasis}
                                onChange={(e) => updateProduct(row.id, { pricingBasis: e.target.value as PricingCostBasis })}
                                className="h-9 w-full rounded-lg border border-divider bg-card px-2 text-[11px]"
                              >
                                <option value="historical">خرید تاریخی</option>
                                <option value="replacement">جایگزینی روز</option>
                              </select>
                            </Field>
                            <Field label="حمل خرید مجدد هر واحد">
                              <FaTomanInput value={row.restockFreightPerUnit} onChange={(v) => updateProduct(row.id, { restockFreightPerUnit: v })} suffix="" />
                            </Field>
                            <Field label="هزینه جانبی تأمین">
                              <FaTomanInput value={row.restockMiscPerUnit} onChange={(v) => updateProduct(row.id, { restockMiscPerUnit: v })} suffix="" />
                            </Field>
                            <Field label="تأمین‌کننده / منبع قیمت">
                              <Input value={row.supplierName} placeholder="اختیاری" onChange={(e) => updateProduct(row.id, { supplierName: e.target.value })} />
                            </Field>
                            <Field label="تاریخ خرید / قیمت جدید">
                              <div className="flex gap-1.5">
                                <Input value={row.purchaseDate} placeholder="خرید" onChange={(e) => updateProduct(row.id, { purchaseDate: e.target.value })} />
                                <Input value={row.replacementPriceDate} placeholder="جدید" onChange={(e) => updateProduct(row.id, { replacementPriceDate: e.target.value })} />
                              </div>
                            </Field>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </Surface>

      <p className="flex items-center gap-1.5 text-xs text-muted">
        <Store className="h-3.5 w-3.5" aria-hidden />
        <TrendingUp className="h-3.5 w-3.5" aria-hidden />
        دو تب «فروش سربه‌سر و بقا» و «سود واقعی و قیمت‌گذاری» مستقل هستند، اما در صورت وارد کردن مفروضات یکسان، تعاریف نقدی، حسابداری و اقتصادی آن‌ها دقیقاً سازگار است.
      </p>
    </CalcShell>
  );
}
