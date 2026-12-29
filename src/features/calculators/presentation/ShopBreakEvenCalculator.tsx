/**
 * ماشین‌حساب «فروش سربه‌سر و بقا» — بازطراحی حرفه‌ای با دو تب مستقل:
 *  - تب «داشبورد و نتایج»: کارت جمع‌بندی اجرایی، سه سطح سربه‌سر، نردبان وضعیت، سرمایه اولیه و بهای جایگزینی
 *  - تب «ورودی‌ها و محاسبات»: نرخ‌های زنده دلار و طلا (بدون عدد فرضی)، ویرایش دستی قیمت خرید،
 *    و انتخاب خودکار رشد آینده دلار فقط با کلیک روی درصدها
 */
import { useMemo, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  Landmark,
  PackageCheck,
  Siren,
  Store,
  TrendingUp,
  Zap
} from 'lucide-react';
import { Field, Input } from '@/shared/components/ui/Input';
import { Surface } from '@/shared/components/ui/GlassCard';
import { KeyValueList, Metric, MetricGrid } from '@/shared/components/ui/FinancialValue';
import { Notice } from '@/shared/components/ui/StateViews';
import { SegmentedControl } from '@/shared/components/ui/SegmentedControl';
import { Badge, StatusDot } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { Disclosure } from '@/shared/components/ui/Disclosure';
import { useUsdRate } from '@/shared/store/usdtStore';
import { useGold } from '@/features/intel/data/intelApi';
import { median } from '@/features/intel/domain/gold';
import { fmtRelativeAge, fmtTomanAmount, fmtUSD, toEnDigits, toFaDigits } from '@/shared/utils/formatters';
import { cn } from '@/shared/lib/cn';
import {
  buildExecutiveEconomicSummary,
  calcInventoryPreservation,
  calcShopBreakEven,
  calcThreeTierBreakEven,
  DEFAULT_OPERATING_DAYS_PER_MONTH,
  DEFAULT_OWNER_LABOR_MONTHLY,
  evaluateBreakEvenStatus,
  marginToMarkupPercent,
  presetTargetRate
} from '@/features/calculators/domain';
import { ResultPlaceholder } from './StatCard';
import { ExecutiveVerdictCard } from './ExecutiveVerdictCard';
import { StartupCapitalSection } from './StartupCapitalSection';
import { ReplacementInventorySection } from './ReplacementInventorySection';
import { numOr } from './parse';

type ViewTab = 'dashboard' | 'inputs';
type CreditRatio = '0' | '30' | '50' | '100' | 'custom';

const GROWTH_PERCENT_OPTIONS = [0, 10, 20, 30, 50, 70, 100, 110] as const;

const CREDIT_OPTIONS: { value: CreditRatio; label: string; hint: string }[] = [
  { value: '0', label: 'همه نقد', hint: 'کل خرید به‌صورت نقدی است و بدهی چکی ندارید.' },
  { value: '30', label: '۷۰ / ۳۰', hint: '۷۰٪ خرید نقدی و ۳۰٪ با چک انجام می‌شود.' },
  { value: '50', label: '۵۰ / ۵۰', hint: 'نصف خرید نقدی و نصف آن با چک انجام می‌شود.' },
  { value: '100', label: 'همه چک', hint: 'کل خرید به‌صورت چکی انجام می‌شود.' },
  { value: 'custom', label: 'دلخواه', hint: 'درصد خرید چکی را خودتان مشخص کنید.' }
];

const HAIRLINE =
  'rounded-2xl border border-white/80 bg-card/75 shadow-[0_1px_10px_rgba(15,23,42,0.03)] backdrop-blur-md dark:border-white/10 dark:bg-card/70';

function groupDigits(s: string): string {
  const digits = toEnDigits(s).replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '');
  return digits === '' ? '' : Number(digits).toLocaleString('en-US');
}

function TomanInput({
  value,
  onChange,
  suffix = 'تومان',
  placeholder
}: {
  value: string;
  onChange: (v: string) => void;
  suffix?: string;
  placeholder?: string;
}) {
  return (
    <Input
      dir="ltr"
      inputMode="numeric"
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(groupDigits(e.target.value))}
      suffix={suffix}
    />
  );
}

const toman = (v: number | null) => fmtTomanAmount(v === null ? null : Math.round(v));
const faPct = (v: number, digits = 1) => `${toFaDigits(Number(v.toFixed(digits)).toLocaleString('en-US'))}٪`;
const faNum = (v: number, digits = 2) =>
  toFaDigits(Number(v.toFixed(digits)).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits }));

function ApplyLiveButton({ rate, label = 'اعمال نرخ زنده', onApply }: { rate: number | null; label?: string; onApply: (r: number) => void }) {
  return (
    <button
      type="button"
      disabled={rate === null}
      onClick={() => rate !== null && onApply(rate)}
      className="flex items-center gap-1 rounded-control px-1.5 py-0.5 text-[10px] font-semibold text-accent hover:bg-accent-soft disabled:opacity-40"
    >
      <Zap aria-hidden className="h-3 w-3" />
      {label}
    </button>
  );
}

function ResultCard({
  icon,
  title,
  subtitle,
  children,
  tone
}: {
  icon: ReactNode;
  title: string;
  subtitle?: string;
  children: ReactNode;
  tone?: 'danger';
}) {
  return (
    <Surface className={cn('space-y-3 p-3 sm:space-y-4 sm:p-4 md:p-5', HAIRLINE, tone === 'danger' && 'ring-1 ring-negative/30')}>
      <div className="space-y-0.5">
        <h3 className="flex items-center gap-1.5 text-xs font-bold text-ink sm:text-sm [&_svg]:h-4 [&_svg]:w-4">
          <span className={tone === 'danger' ? 'text-negative' : 'text-accent'}>{icon}</span>
          {title}
        </h3>
        {subtitle && <p className="text-[10.5px] leading-5 text-muted sm:text-xs">{subtitle}</p>}
      </div>
      {children}
    </Surface>
  );
}

function formatGapText(gap: number | null): string {
  if (gap === null) return '—';
  const abs = Math.abs(Math.round(gap));
  if (abs === 0) return 'دقیقاً روی خط سربه‌سر';
  return gap > 0 ? `${toman(abs)} بالاتر از حداقل` : `${toman(abs)} پایین‌تر از حداقل`;
}

export interface BreakEvenHandoff {
  monthlyFixedCosts?: number;
  grossMarginPercent?: number;
  monthlyRevenue?: number;
  averageOrderValue?: number;
}

export function ShopBreakEvenCalculator({ incoming }: { incoming?: BreakEvenHandoff | null } = {}) {
  const live = useUsdRate();
  const goldQuery = useGold();

  const liveGold18k = useMemo(() => {
    const d = goldQuery.data;
    if (!d) return null;
    if (d.bazaar && d.bazaar > 0) return Math.round(d.bazaar);
    const mids = d.rows.map((r) => (r.buy + r.sell) / 2).filter((v) => v > 0);
    const m = median(mids);
    return m && m > 0 ? Math.round(m) : null;
  }, [goldQuery.data]);

  // تب‌بندی مستقل برای جلوگیری از شلوغی در PWA و وب
  const [viewTab, setViewTab] = useState<ViewTab>('dashboard');

  // ورودی‌های کسب‌وکار (بدون هیچ نرخ فرضی برای دلار/طلای خرید)
  const [inventory, setInventory] = useState('3,000,000,000');
  const [buyRate, setBuyRate] = useState(''); // کاربر دستی وارد می‌کند یا نرخ زنده را می‌زند
  const [growthPct, setGrowthPct] = useState<number>(20); // انتخاب خودکار فقط با کلیک روی درصد
  const [deposit, setDeposit] = useState('2,000,000,000');
  const [rent, setRent] = useState('200,000,000');
  const [opex, setOpex] = useState('25,000,000');
  const [margin, setMargin] = useState('30');
  const [credit, setCredit] = useState<CreditRatio>('0');
  const [customCreditPct, setCustomCreditPct] = useState('30');
  const [creditCost, setCreditCost] = useState('42');
  const [actualSales, setActualSales] = useState('800,000,000');

  // سطوح سه‌گانه سربه‌سر
  const [monthlyDep, setMonthlyDep] = useState('10,000,000');
  const [ownerLabor, setOwnerLabor] = useState(DEFAULT_OWNER_LABOR_MONTHLY.toLocaleString('en-US'));
  const [ownerPaidInFixed, setOwnerPaidInFixed] = useState('0');
  const [ownerIncluded, setOwnerIncluded] = useState(false);
  const [depositOppMonthly, setDepositOppMonthly] = useState('0');
  const [equipmentOppMonthly, setEquipmentOppMonthly] = useState('0');
  const [inventoryOppMonthly, setInventoryOppMonthly] = useState('0');
  const [variableSalesPct, setVariableSalesPct] = useState('0');
  const [operatingDays, setOperatingDays] = useState(String(DEFAULT_OPERATING_DAYS_PER_MONTH));
  const [avgOrderVal, setAvgOrderVal] = useState('');

  // بنچمارک سرمایه و حفظ موجودی با دلار و طلا (نرخ زنده خودکار، قابل ویرایش دستی)
  const [benchCurrentUsdOverride, setBenchCurrentUsdOverride] = useState('');
  const [benchDecorPaid, setBenchDecorPaid] = useState('200,000,000');
  const [benchDecorRecoverable, setBenchDecorRecoverable] = useState('60,000,000');
  const [benchGoldBuy, setBenchGoldBuy] = useState(''); // بدون عدد ثابت ۶,۰۰۰,۰۰۰
  const [benchGoldNowOverride, setBenchGoldNowOverride] = useState(''); // بدون عدد ثابت ۱۲,۰۰۰,۰۰۰
  const [appliedIncomingKey, setAppliedIncomingKey] = useState<string | null>(null);

  if (incoming) {
    const key = `${incoming.monthlyFixedCosts ?? ''}-${incoming.grossMarginPercent ?? ''}-${incoming.monthlyRevenue ?? ''}`;
    if (key !== appliedIncomingKey) {
      setAppliedIncomingKey(key);
      if (incoming.monthlyFixedCosts && incoming.monthlyFixedCosts > 0) {
        setRent(Math.round(incoming.monthlyFixedCosts).toLocaleString('en-US'));
        setOpex('0');
      }
      if (incoming.grossMarginPercent && incoming.grossMarginPercent > 0) {
        setMargin(String(Number(incoming.grossMarginPercent.toFixed(1))));
      }
      if (incoming.monthlyRevenue && incoming.monthlyRevenue > 0) {
        setActualSales(Math.round(incoming.monthlyRevenue).toLocaleString('en-US'));
      }
      if (incoming.averageOrderValue && incoming.averageOrderValue > 0) {
        setAvgOrderVal(Math.round(incoming.averageOrderValue).toLocaleString('en-US'));
      }
    }
  }

  const fmtRate = (r: number) => Math.round(r).toLocaleString('en-US');

  // نرخ‌های مؤثر: اگر کاربر دستی وارد نکرده باشد، از نرخ زنده برنامه استفاده می‌شود
  const effectiveCurrentUsd = numOr(benchCurrentUsdOverride) > 0 ? numOr(benchCurrentUsdOverride) : (live.rate ?? 0);
  const effectiveCurrentGold = numOr(benchGoldNowOverride) > 0 ? numOr(benchGoldNowOverride) : (liveGold18k ?? 0);

  // نرخ خرید دلار مبنا: ورودی دستی کاربر یا (اگر خالی بود) نرخ زنده تا محاسبات بلافاصله نمایش داده شوند
  const buyUsdManual = numOr(buyRate);
  const effectiveBuyUsd = buyUsdManual > 0 ? buyUsdManual : effectiveCurrentUsd;
  const usingLiveAsBuyUsd = buyUsdManual <= 0 && effectiveCurrentUsd > 0;

  // نرخ پایان دوره کاملاً خودکار از درصد انتخابی کاربر
  const effectiveTargetRate = effectiveBuyUsd > 0 ? presetTargetRate(effectiveBuyUsd, growthPct) : 0;

  const effectiveCreditRatio =
    credit === 'custom' ? Math.max(0, Math.min(100, numOr(customCreditPct))) : Number(credit);
  const cashSharePct = 100 - effectiveCreditRatio;
  const inventoryCashPortion = (numOr(inventory) * cashSharePct) / 100;

  const result = useMemo(
    () =>
      calcShopBreakEven({
        initialInventoryTomans: numOr(inventory),
        buyExchangeRate: effectiveBuyUsd,
        depositTomans: numOr(deposit),
        monthlyRentTomans: numOr(rent),
        monthlyOpexTomans: numOr(opex),
        targetExchangeRate: effectiveTargetRate,
        grossMarginPercent: numOr(margin),
        creditRatioPercent: effectiveCreditRatio,
        annualCreditCostPercent: numOr(creditCost),
        actualMonthlySales: numOr(actualSales)
      }),
    [inventory, effectiveBuyUsd, deposit, rent, opex, effectiveTargetRate, margin, effectiveCreditRatio, creditCost, actualSales]
  );

  const threeTier = calcThreeTierBreakEven({
    monthlyCashFixedCosts: numOr(rent) + numOr(opex),
    monthlyDepreciation: numOr(monthlyDep),
    ownerLaborOpportunityMonthly: numOr(ownerLabor),
    ownerSalaryAlreadyIncludedInFixed: ownerIncluded,
    ownerSalaryPaidInFixed: numOr(ownerPaidInFixed),
    depositOpportunityMonthly: numOr(depositOppMonthly),
    equipmentOpportunityMonthly: numOr(equipmentOppMonthly),
    inventoryOpportunityMonthly: numOr(inventoryOppMonthly),
    grossMarginPercent: numOr(margin),
    variableSalesPercent: numOr(variableSalesPct),
    operatingDaysPerMonth: numOr(operatingDays) || DEFAULT_OPERATING_DAYS_PER_MONTH,
    averageOrderValue: numOr(avgOrderVal)
  });

  const beStatus = evaluateBreakEvenStatus(
    numOr(actualSales),
    threeTier.cash.monthlyRequiredSales,
    threeTier.accounting.monthlyRequiredSales,
    threeTier.economic.monthlyRequiredSales
  );

  const executiveSummary = buildExecutiveEconomicSummary({
    actualMonthlySales: numOr(actualSales),
    threeTier,
    status: beStatus
  });

  const preservation = calcInventoryPreservation({
    initialInventoryTomans: numOr(inventory),
    usdRateAtBuy: effectiveBuyUsd,
    currentUsdRate: effectiveTargetRate,
    gold18kPriceAtBuy: numOr(benchGoldBuy),
    currentGold18kPrice: effectiveCurrentGold
  });

  const liveTone = live.kind === 'live' ? 'gain' : live.kind === 'stale' ? 'warn' : 'loss';
  const liveRatesBar = (
    <div className={cn('grid grid-cols-1 gap-2 p-2.5 sm:grid-cols-2 sm:p-3', HAIRLINE)}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[10.5px] font-semibold text-muted sm:text-xs">دلار / تتر زنده</span>
        <span className="flex items-center gap-1.5">
          <span className="whitespace-nowrap text-xs font-extrabold tabular-nums text-ink sm:text-sm">
            {live.rate !== null ? toman(live.rate) : '—'}
          </span>
          <StatusDot
            tone={liveTone}
            pulse={live.kind === 'live'}
            label={live.kind === 'live' ? 'زنده' : live.kind === 'stale' ? fmtRelativeAge(live.fetchedAt) : 'نامشخص'}
          />
        </span>
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-divider/50 pt-2 sm:border-s sm:border-t-0 sm:ps-3 sm:pt-0">
        <span className="text-[10.5px] font-semibold text-muted sm:text-xs">طلای ۱۸ عیار زنده (گرم)</span>
        <span className="flex items-center gap-1.5">
          <span className="whitespace-nowrap text-xs font-extrabold tabular-nums text-ink sm:text-sm">
            {liveGold18k !== null ? toman(liveGold18k) : goldQuery.isLoading ? 'در حال دریافت...' : '—'}
          </span>
          {liveGold18k !== null && <StatusDot tone="gain" pulse label="زنده" />}
        </span>
      </div>
    </div>
  );

  const markupEq = marginToMarkupPercent(numOr(margin));
  const daysFa = toFaDigits(threeTier.operatingDaysPerMonth);
  const statusTone =
    beStatus.kind === 'economic_profit' || beStatus.kind === 'at_economic_be'
      ? 'gain'
      : beStatus.kind === 'cash_loss'
        ? 'loss'
        : 'warn';

  const tabSwitcher = (
    <div className={cn('p-1.5', HAIRLINE)}>
      <SegmentedControl<ViewTab>
        label="بخش‌های تحلیل فروش سربه‌سر"
        fill
        size="sm"
        value={viewTab}
        onChange={setViewTab}
        options={[
          { value: 'dashboard', label: 'داشبورد و نتایج' },
          { value: 'inputs', label: 'ورودی‌ها و محاسبات' }
        ]}
      />
    </div>
  );

  const inputsView = (
    <div className="space-y-3 sm:space-y-4">
      <ResultCard
        icon={<Store aria-hidden />}
        title="سرمایه اولیه و نرخ‌های خرید"
        subtitle="قیمت دلار و طلا به‌صورت زنده از بازار خوانده می‌شوند؛ برای محاسبه دقیق نسبت به زمان خرید، نرخ خرید خودتان را دستی وارد کنید."
      >
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2">
          <Field label="سرمایه اولیه خرید کالا" hint="سرمایه در گردش؛ هزینه ثابت ماهانه نیست.">
            <TomanInput value={inventory} onChange={setInventory} />
          </Field>
          <Field label="ودیعه / پول پیش مغازه" hint="پول قابل استرداد در پایان قرارداد">
            <TomanInput value={deposit} onChange={setDeposit} />
          </Field>
          <Field
            label="قیمت دلار در زمان خرید کالا"
            hint={usingLiveAsBuyUsd ? 'خالی است؛ فعلاً با نرخ زنده محاسبه می‌شود.' : 'مبنای تبدیل موجودی اولیه به دلار'}
            labelAside={<ApplyLiveButton rate={live.rate} label="اعمال زنده" onApply={(r) => setBuyRate(fmtRate(r))} />}
          >
            <TomanInput
              value={buyRate}
              placeholder={live.rate !== null ? `زنده: ${fmtRate(live.rate)}` : 'وارد کردن دستی'}
              onChange={setBuyRate}
            />
          </Field>
          <Field
            label="قیمت طلای ۱۸ عیار در زمان خرید (گرم)"
            hint="برای مقایسه با طلا؛ خالی = بدون مقایسه"
            labelAside={<ApplyLiveButton rate={liveGold18k} label="اعمال زنده" onApply={(r) => setBenchGoldBuy(fmtRate(r))} />}
          >
            <TomanInput
              value={benchGoldBuy}
              placeholder={liveGold18k !== null ? `زنده: ${fmtRate(liveGold18k)}` : 'وارد کردن دستی'}
              onChange={setBenchGoldBuy}
            />
          </Field>
        </div>

        <div className="space-y-2 rounded-xl border border-white/80 bg-surface-2/35 p-3 dark:border-white/10">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold text-ink sm:text-xs">پیش‌بینی رشد آینده دلار (فقط انتخاب درصد)</p>
              <p className="text-[10px] text-muted">نرخ پایان دوره به‌صورت خودکار از درصد انتخابی محاسبه می‌شود.</p>
            </div>
            <span className="whitespace-nowrap rounded-lg bg-accent/10 px-2 py-1 text-[11px] font-extrabold tabular-nums text-accent sm:text-xs">
              {effectiveTargetRate > 0 ? toman(effectiveTargetRate) : '—'}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="سناریوهای رشد دلار">
            {GROWTH_PERCENT_OPTIONS.map((p) => {
              const active = growthPct === p;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => setGrowthPct(p)}
                  className={cn(
                    'h-8 rounded-lg border px-2.5 text-[11px] font-bold transition-colors',
                    active
                      ? 'border-accent bg-accent text-white shadow-sm'
                      : 'border-white/80 bg-card text-muted hover:border-accent/40 hover:text-ink dark:border-white/10'
                  )}
                >
                  {p === 0 ? '۰٪ (ثابت)' : `+${toFaDigits(p)}٪`}
                </button>
              );
            })}
          </div>
        </div>
      </ResultCard>

      <ResultCard
        icon={<TrendingUp aria-hidden />}
        title="هزینه‌های ماهانه، فروش و سود ناخالص"
        subtitle="برای محاسبه سه سطح سربه‌سر نقدی، حسابداری و اقتصادی."
      >
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2">
          <Field label="اجاره ماهانه" hint="مبلغ ثابت ماهانه">
            <TomanInput value={rent} onChange={setRent} />
          </Field>
          <Field label="سایر هزینه‌های جاری ماهانه" hint="قبض، حقوق، اینترنت، مالیات">
            <TomanInput value={opex} onChange={setOpex} />
          </Field>
          <Field
            label="درصد سود ناخالص روی قیمت فروش"
            hint={markupEq !== null ? `معادل ${faPct(markupEq, 1)} افزایش روی قیمت خرید` : 'قبل از کسر هزینه‌ها'}
          >
            <Input dir="ltr" inputMode="decimal" value={margin} onChange={(e) => setMargin(e.target.value)} suffix="٪" />
          </Field>
          <Field label="فروش واقعی فعلی در ماه" hint="برای مقایسه با فروش موردنیاز">
            <TomanInput value={actualSales} onChange={setActualSales} />
          </Field>
          <Field label="استهلاک ماهانه دکور و تجهیزات" hint="تومان در ماه">
            <TomanInput value={monthlyDep} onChange={setMonthlyDep} />
          </Field>
          <Field label="ارزش کار صاحب مغازه" hint="تومان در ماه">
            <TomanInput value={ownerLabor} onChange={setOwnerLabor} />
          </Field>
          <Field label="روزهای فعالیت در ماه" hint="برای محاسبه فروش روزانه">
            <Input
              dir="ltr"
              inputMode="numeric"
              value={operatingDays}
              onChange={(e) => setOperatingDays(groupDigits(e.target.value))}
              suffix="روز"
            />
          </Field>
          <Field label="میانگین هر سفارش (اختیاری)" hint="تومان — برای تعداد سفارش">
            <TomanInput value={avgOrderVal} onChange={setAvgOrderVal} />
          </Field>
        </div>

        <div className="space-y-2 border-t border-divider/60 pt-3">
          <p className="text-[11px] font-semibold text-muted sm:text-xs">روش پرداخت سرمایه اولیه کالا (نقدی یا چکی)</p>
          <SegmentedControl<CreditRatio>
            label="روش خرید کالا"
            fill
            size="sm"
            value={credit}
            onChange={setCredit}
            options={CREDIT_OPTIONS.map(({ value, label }) => ({ value, label }))}
          />
          <p className="text-[10.5px] text-muted">
            {CREDIT_OPTIONS.find((o) => o.value === credit)!.hint}
            {effectiveCreditRatio > 0 && ` (${toFaDigits(cashSharePct)}٪ نقد / ${toFaDigits(effectiveCreditRatio)}٪ چک)`}
          </p>
          {credit === 'custom' && (
            <Field label="درصد خرید چکی (۰ تا ۱۰۰)" hint="مابقی به‌صورت نقدی ثبت می‌شود">
              <Input dir="ltr" inputMode="decimal" value={customCreditPct} onChange={(e) => setCustomCreditPct(e.target.value)} suffix="٪" />
            </Field>
          )}
          {effectiveCreditRatio > 0 && (
            <Field label="کارمزد سالانه خرید چکی" hint="تفاوت نقد و چک در سال">
              <Input dir="ltr" inputMode="decimal" value={creditCost} onChange={(e) => setCreditCost(e.target.value)} suffix="٪" />
            </Field>
          )}
        </div>

        <Disclosure summary="تنظیمات تکمیلی (دستمزد پرداختی مالک، کارمزد فروش و هزینه فرصت ماهانه سرمایه)">
          <div className="space-y-3 pt-2">
            <label className="flex cursor-pointer items-center gap-2 text-[11px] text-muted sm:text-xs">
              <input
                type="checkbox"
                checked={ownerIncluded}
                onChange={(e) => setOwnerIncluded(e.target.checked)}
                className="h-4 w-4 rounded border-divider accent-accent"
              />
              کل دستمزد صاحب مغازه قبلاً در هزینه‌های جاری ثبت شده است
            </label>
            <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2">
              {!ownerIncluded && (
                <Field label="حقوق واقعی پرداختی مالک" hint="فقط مابه‌التفاوت اضافه می‌شود">
                  <TomanInput value={ownerPaidInFixed} onChange={setOwnerPaidInFixed} />
                </Field>
              )}
              <Field label="کارمزد و متغیر فروش (٪)" hint="درگاه، کمیسیون، مرجوعی">
                <Input dir="ltr" inputMode="decimal" value={variableSalesPct} onChange={(e) => setVariableSalesPct(e.target.value)} suffix="٪" />
              </Field>
              <Field label="هزینه فرصت پول پیش (ماه)" hint="اختیاری">
                <TomanInput value={depositOppMonthly} onChange={setDepositOppMonthly} />
              </Field>
              <Field label="هزینه فرصت تجهیزات (ماه)" hint="اختیاری">
                <TomanInput value={equipmentOppMonthly} onChange={setEquipmentOppMonthly} />
              </Field>
              <Field label="هزینه فرصت موجودی (ماه)" hint="اختیاری">
                <TomanInput value={inventoryOppMonthly} onChange={setInventoryOppMonthly} />
              </Field>
            </div>
          </div>
        </Disclosure>
      </ResultCard>

      <Button type="button" variant="primary" className="w-full" onClick={() => setViewTab('dashboard')}>
        <BarChart3 className="h-4 w-4" aria-hidden />
        مشاهده داشبورد و نتایج محاسبات
      </Button>
    </div>
  );

  const dashboardView = !result ? (
    <ResultPlaceholder>
      <div className="space-y-3">
        <p className="text-xs leading-6 sm:text-sm">برای مشاهده داشبورد، ابتدا نرخ دلار را در تب «ورودی‌ها و محاسبات» وارد کنید یا منتظر دریافت نرخ زنده بمانید.</p>
        <Button type="button" variant="outline" size="sm" onClick={() => setViewTab('inputs')}>
          رفتن به ورودی‌ها و محاسبات
        </Button>
      </div>
    </ResultPlaceholder>
  ) : (() => {
    const r = result;
    const s = r.stress;
    const marginPct = Math.max(0, Math.min(100, numOr(margin)));
    const restockSharePct = Math.max(0, 100 - marginPct);
    const restockAmountFromActualSales = (numOr(actualSales) * restockSharePct) / 100;
    const grossProfitFromActualSales = s.actualMonthlyGrossProfit;
    const operatingGap = grossProfitFromActualSales - r.monthlyFixedCosts;

    return (
      <div className="space-y-3 sm:space-y-4">
        <ExecutiveVerdictCard summary={executiveSummary} actualMonthlySales={numOr(actualSales)} />

        {usingLiveAsBuyUsd && (
          <Notice tone="info">
            نرخ دلار خرید هنوز دستی وارد نشده است؛ فعلاً نرخ زنده ({toman(effectiveBuyUsd)}) مبنا قرار گرفته. برای تغییر، به تب «ورودی‌ها و محاسبات» بروید.
          </Notice>
        )}

        {/* بخش ۱: سه سطح سربه‌سر */}
        <ResultCard
          icon={<TrendingUp aria-hidden />}
          title="حداقل فروش لازم برای ضرر نکردن"
          subtitle={`بر مبنای ${daysFa} روز فعالیت در ماه`}
        >
          {threeTier.ownerLaborDoubleCountPrevented && (
            <Notice tone="info">
              {ownerIncluded
                ? 'کل دستمزد صاحب مغازه در هزینه‌های جاری ثبت شده است؛ بنابراین دوباره محاسبه نمی‌شود.'
                : `حقوق پرداختی مالک (${toman(numOr(ownerPaidInFixed))}) کسر شد و فقط مابه‌التفاوت (${toman(threeTier.effectiveOwnerLaborMonthly)}) به سطح اقتصادی اضافه شد.`}
            </Notice>
          )}
          {threeTier.tierOrderWarning && <Notice tone="warn">{threeTier.tierOrderWarning}</Notice>}
          {threeTier.warning && <Notice tone="warn">{threeTier.warning}</Notice>}

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {/* سطح ۱: نقدی */}
            <div className="flex min-w-0 flex-col justify-between gap-2 overflow-hidden rounded-2xl border border-white/80 bg-surface-2/35 p-3 dark:border-white/10">
              <div className="space-y-0.5">
                <p className="text-[11px] font-extrabold text-ink sm:text-xs">۱. سربه‌سر نقدی (بقا)</p>
                <p className="text-[10px] leading-4 text-muted">هزینه‌های نقدی و جاری</p>
              </div>
              <div className="space-y-1.5 border-t border-divider/60 pt-2">
                <div>
                  <span className="block text-[9.5px] text-muted">ماهانه</span>
                  <span className="block whitespace-nowrap text-xs font-extrabold tabular-nums text-ink sm:text-[13px]">
                    {toman(threeTier.cash.monthlyRequiredSales)}
                  </span>
                </div>
                <div>
                  <span className="block text-[9.5px] text-muted">روزانه</span>
                  <span className="block whitespace-nowrap text-[11px] font-bold tabular-nums text-ink sm:text-xs">
                    {toman(threeTier.cash.dailyRequiredSales)}
                  </span>
                </div>
                <p className="border-t border-divider/50 pt-1 text-[9.5px] leading-4 text-muted">{formatGapText(beStatus.gapToCash)}</p>
              </div>
            </div>

            {/* سطح ۲: حسابداری */}
            <div className="flex min-w-0 flex-col justify-between gap-2 overflow-hidden rounded-2xl border border-white/80 bg-surface-2/35 p-3 dark:border-white/10">
              <div className="space-y-0.5">
                <p className="text-[11px] font-extrabold text-ink sm:text-xs">۲. سربه‌سر حسابداری</p>
                <p className="text-[10px] leading-4 text-muted">جاری + استهلاک تجهیزات</p>
              </div>
              <div className="space-y-1.5 border-t border-divider/60 pt-2">
                <div>
                  <span className="block text-[9.5px] text-muted">ماهانه</span>
                  <span className="block whitespace-nowrap text-xs font-extrabold tabular-nums text-ink sm:text-[13px]">
                    {toman(threeTier.accounting.monthlyRequiredSales)}
                  </span>
                </div>
                <div>
                  <span className="block text-[9.5px] text-muted">روزانه</span>
                  <span className="block whitespace-nowrap text-[11px] font-bold tabular-nums text-ink sm:text-xs">
                    {toman(threeTier.accounting.dailyRequiredSales)}
                  </span>
                </div>
                <p className="border-t border-divider/50 pt-1 text-[9.5px] leading-4 text-muted">{formatGapText(beStatus.gapToAccounting)}</p>
              </div>
            </div>

            {/* سطح ۳: اقتصادی */}
            <div className="flex min-w-0 flex-col justify-between gap-2 overflow-hidden rounded-2xl border border-accent/35 bg-accent/[0.04] p-3">
              <div className="space-y-0.5">
                <p className="text-[11px] font-extrabold text-accent sm:text-xs">۳. سربه‌سر اقتصادی</p>
                <p className="text-[10px] leading-4 text-muted">ارزش کار مالک و هزینه فرصت</p>
              </div>
              <div className="space-y-1.5 border-t border-accent/20 pt-2">
                <div>
                  <span className="block text-[9.5px] text-muted">ماهانه</span>
                  <span className="block whitespace-nowrap text-xs font-extrabold tabular-nums text-accent sm:text-[13px]">
                    {toman(threeTier.economic.monthlyRequiredSales)}
                  </span>
                </div>
                <div>
                  <span className="block text-[9.5px] text-muted">روزانه</span>
                  <span className="block whitespace-nowrap text-[11px] font-bold tabular-nums text-ink sm:text-xs">
                    {toman(threeTier.economic.dailyRequiredSales)}
                  </span>
                </div>
                <p className="border-t border-accent/15 pt-1 text-[9.5px] leading-4 text-muted">{formatGapText(beStatus.gapToEconomic)}</p>
              </div>
            </div>
          </div>

          {/* نردبان ۵ مرحله‌ای وضعیت کل کسب‌وکار */}
          <div className="space-y-2.5 rounded-xl border border-white/80 bg-surface-2/35 p-3 dark:border-white/10">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-extrabold text-ink sm:text-xs">
                  وضعیت فعلی با فروش {toman(numOr(actualSales))}
                </p>
                <p className="text-[10px] text-muted">{beStatus.description}</p>
              </div>
              <Badge tone={statusTone}>
                {statusTone === 'gain' ? <CheckCircle2 className="h-3 w-3" aria-hidden /> : <AlertTriangle className="h-3 w-3" aria-hidden />}
                {beStatus.label}
              </Badge>
            </div>
            <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3" aria-label="پله‌های وضعیت کل کسب‌وکار">
              {[
                { key: 'cash_loss', title: 'زیان نقدی', range: `کمتر از ${toman(threeTier.cash.monthlyRequiredSales)}`, desc: 'هزینه‌های روزمره پوشش داده نمی‌شوند.', active: beStatus.kind === 'cash_loss', tone: 'loss' as const },
                { key: 'cash_be', title: 'سربه‌سر نقدی', range: `کف: ${toman(threeTier.cash.monthlyRequiredSales)}`, desc: 'هزینه‌های نقدی پوشش داده می‌شوند.', active: beStatus.kind === 'at_cash_be' || beStatus.kind === 'cash_surplus_accounting_loss', tone: 'warn' as const },
                { key: 'accounting_be', title: 'سربه‌سر حسابداری', range: `کف: ${toman(threeTier.accounting.monthlyRequiredSales)}`, desc: 'استهلاک هم پوشش داده می‌شود.', active: beStatus.kind === 'at_accounting_be' || beStatus.kind === 'accounting_profit_economic_loss', tone: 'warn' as const },
                { key: 'economic_be', title: 'سربه‌سر اقتصادی', range: `کف: ${toman(threeTier.economic.monthlyRequiredSales)}`, desc: 'هزینه فرصت و ارزش کار مالک پوشش داده می‌شوند.', active: beStatus.kind === 'at_economic_be', tone: 'neutral' as const },
                { key: 'economic_profit', title: 'سود اقتصادی', range: `بالاتر از ${toman(threeTier.economic.monthlyRequiredSales)}`, desc: 'مازاد فروش به سود اقتصادی تبدیل می‌شود.', active: beStatus.kind === 'economic_profit', tone: 'gain' as const }
              ].map((step) => {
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
                      'flex min-w-0 flex-col justify-between gap-1 rounded-lg border p-2 text-[10px] transition-colors',
                      step.active ? activeClasses : 'border-divider/70 bg-card/70 opacity-85'
                    )}
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center justify-between gap-1">
                        <span className={cn('font-extrabold', step.active ? 'text-ink' : 'text-muted')}>{step.title}</span>
                        {step.active && <span className="rounded bg-card/90 px-1.5 py-0.5 text-[9px] font-bold text-ink ring-1 ring-divider/70">فعلی</span>}
                      </div>
                      <p className="text-[9.5px] leading-4 text-muted">{step.desc}</p>
                    </div>
                    <p className="border-t border-divider/50 pt-1 text-[9.5px] font-semibold tabular-nums text-ink">{step.range}</p>
                  </li>
                );
              })}
            </ol>
          </div>
        </ResultCard>

        {/* بخش ۲: کل سرمایه‌گذاری و هزینه راه‌اندازی */}
        <StartupCapitalSection
          deposit={deposit}
          inventoryCashPortion={inventoryCashPortion}
          creditDebtTomans={r.creditDebtTomans}
          buyUsdRate={buyRate || (effectiveBuyUsd > 0 ? fmtRate(effectiveBuyUsd) : '')}
          currentUsdRate={benchCurrentUsdOverride || (live.rate !== null ? fmtRate(live.rate) : '')}
          onChangeCurrentUsd={setBenchCurrentUsdOverride}
          liveUsdRate={live.rate}
          goldBuyRate={benchGoldBuy}
          onChangeGoldBuy={setBenchGoldBuy}
          goldNowRate={benchGoldNowOverride || (liveGold18k !== null ? fmtRate(liveGold18k) : '')}
          onChangeGoldNow={setBenchGoldNowOverride}
          decorPaid={benchDecorPaid}
          onChangeDecorPaid={setBenchDecorPaid}
          decorRecoverable={benchDecorRecoverable}
          onChangeDecorRecoverable={setBenchDecorRecoverable}
          contributionMarginRatioPercent={threeTier.contributionMarginRatioPercent}
          operatingDaysPerMonth={threeTier.operatingDaysPerMonth}
          economicBreakEvenMonthlySales={threeTier.economic.monthlyRequiredSales}
        />

        {/* بخش ۳: افت ارزش پول پیش و خرید چکی */}
        <ResultCard
          icon={<Landmark aria-hidden />}
          title="افت ارزش پول پیش و خرید چکی"
          subtitle={`سناریوی رشد دلار: +${toFaDigits(growthPct)}٪ (نرخ هدف: ${toman(effectiveTargetRate)})`}
        >
          <MetricGrid cols={3} className="grid-cols-1 sm:grid-cols-3">
            <Metric label="پول پیش به دلار (زمان خرید)" value={fmtUSD(r.depositUSD)} sub={`دلار ${toman(effectiveBuyUsd)}`} />
            <Metric label="ارزش دلاری در پایان دوره" value={fmtUSD(r.depositEndUSD)} sub={`دلار ${toman(effectiveTargetRate)}`} />
            <Metric
              label="افت ارزش نسبت به دلار"
              value={<span className="text-negative">{fmtUSD(r.depositLossUSD)}</span>}
              sub={toman(r.depositLossTomans)}
            />
          </MetricGrid>
          <KeyValueList
            dense
            rows={[
              { label: 'مانده بدهی خرید چکی', value: <span className="whitespace-nowrap tabular-nums">{toman(r.creditDebtTomans)}</span> },
              { label: 'بازده خالص خرید چکی', value: faPct(r.netCreditShieldRate * 100) },
              { label: 'جبران‌شده با خرید چکی', value: <span className="whitespace-nowrap tabular-nums text-positive">{toman(r.creditShieldTomans)}</span> },
              { label: 'باقی‌مانده برای جبران از فروش', value: <span className="whitespace-nowrap tabular-nums text-negative">{toman(r.uncoveredDepositLossTomans)}</span>, emphasis: true }
            ]}
          />
        </ResultCard>

        {/* بخش ۴: وضعیت فعلی با فروش امروز */}
        <ResultCard
          icon={<Siren aria-hidden />}
          title="وضعیت کسب‌وکار با فروش فعلی"
          tone={s.meetsBreakEven ? undefined : 'danger'}
        >
          <MetricGrid cols={3} className="grid-cols-1 sm:grid-cols-3">
            <Metric label="فروش واقعی ماهانه" value={toman(numOr(actualSales))} sub={`سود ناخالص: ${toman(s.actualMonthlyGrossProfit)}`} />
            <Metric label="کل هزینه ماهانه" value={<span className="text-negative">{toman(r.monthlyFixedCosts)}</span>} sub="اجاره + جاری" />
            <Metric label="فروش لازم برای جبران" value={toman(r.breakEvenMonthlySales)} sub={`روزانه: ${toman(r.breakEvenDailySales)}`} />
          </MetricGrid>
          {s.meetsBreakEven ? (
            <Notice tone="success" title="فروش فعلی کافی است">
              سود ناخالص فعلی هم هزینه‌های ماهانه و هم سهم ماهانه جبران افت ارزش پول پیش را پوشش می‌دهد.
            </Notice>
          ) : (
            <div role="alert" className="space-y-1.5 rounded-xl border border-negative/30 bg-negative/8 p-3 text-[11px] leading-5 text-ink sm:text-xs">
              <p className="flex items-center gap-1.5 font-bold text-negative">
                <AlertTriangle aria-hidden className="h-3.5 w-3.5" />
                {operatingGap < 0 ? `کسری عملیاتی ماهانه: ${toman(Math.abs(operatingGap))}` : `مازاد عملیاتی: ${toman(operatingGap)} (ناکافی برای افت پول پیش)`}
              </p>
              <p className="text-muted">
                فاصله سود ناخالص فعلی تا هدف: <span className="font-bold text-negative">{toman(s.monthlyShortfallTomans)}</span> در ماه ({fmtUSD(s.monthlyShortfallUSD)}).
              </p>
              {s.chequeRisk && (
                <p className="font-semibold text-negative">هشدار چک: {toman(r.creditDebtTomans)} مانده بدهی چکی دارید.</p>
              )}
            </div>
          )}
        </ResultCard>

        {/* بخش ۵: بهای جایگزینی کالا */}
        <ReplacementInventorySection />

        {/* بخش ۶: حفظ موجودی کالا */}
        <ResultCard icon={<PackageCheck aria-hidden />} title="حفظ موجودی کالا (مقایسه با دلار و طلا)">
          <KeyValueList
            dense
            rows={[
              { label: 'ارزش اولیه موجودی کالا', value: toman(preservation.initialInventoryTomans) },
              { label: 'معادل امروز بر اساس دلار', value: toman(preservation.usdReplacementTodayTomans), emphasis: true },
              {
                label: 'معادل امروز بر اساس طلای ۱۸ عیار',
                value: preservation.goldReplacementTodayTomans !== null ? toman(preservation.goldReplacementTodayTomans) : 'نرخ طلای خرید ثبت نشده'
              }
            ]}
          />
          <p className="rounded-xl border border-white/80 bg-surface-2/35 p-2.5 text-[10.5px] leading-5 text-muted dark:border-white/10 sm:text-xs">
            با فروش واقعی فعلی ({toman(numOr(actualSales))})، حدود{' '}
            <span className="font-bold text-ink">{toman(restockAmountFromActualSales)}</span> باید برای خرید مجدد کالا کنار گذاشته شود و{' '}
            <span className="font-bold text-ink">{toman(grossProfitFromActualSales)}</span> برای هزینه‌ها و سود می‌ماند.
          </p>
        </ResultCard>
      </div>
    );
  })();

  return (
    <div className="space-y-3 sm:space-y-4">
      {liveRatesBar}
      {tabSwitcher}
      {viewTab === 'dashboard' ? dashboardView : inputsView}
    </div>
  );
}
