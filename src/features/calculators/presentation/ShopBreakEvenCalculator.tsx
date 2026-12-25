/**
 * ماشین‌حساب «فروش سربه‌سر و بقا» — همهٔ محاسبات در domain/shopBreakEven و domain/businessEconomics؛
 * این فایل فقط نمایش ساده، روان و بدون اصطلاحات پیچیده برای کاربر عادی است.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { AlertTriangle, Landmark, PackageCheck, Siren, Store, TrendingUp, Zap } from 'lucide-react';
import { Field, Input } from '@/shared/components/ui/Input';
import { Surface } from '@/shared/components/ui/GlassCard';
import { KeyValueList, Metric, MetricGrid } from '@/shared/components/ui/FinancialValue';
import { Notice } from '@/shared/components/ui/StateViews';
import { SegmentedControl } from '@/shared/components/ui/SegmentedControl';
import { StatusDot } from '@/shared/components/ui/Badge';
import { useUsdRate } from '@/shared/store/usdtStore';
import { fmtRelativeAge, fmtTomanAmount, fmtUSD, toEnDigits, toFaDigits } from '@/shared/utils/formatters';
import { cn } from '@/shared/lib/cn';
import {
  calcCapitalAlternativeBenchmark,
  calcShopBreakEven,
  calcThreeTierBreakEven,
  DEFAULT_CURRENT_USD_RATE,
  DEFAULT_LAST_YEAR_USD_RATE,
  DEFAULT_OPERATING_DAYS_PER_MONTH,
  DEFAULT_OWNER_LABOR_MONTHLY,
  marginToMarkupPercent,
  presetTargetRate,
  SHOP_FX_PRESETS
} from '@/features/calculators/domain';
import { CalcShell, ResultPlaceholder } from './StatCard';
import { numOr } from './parse';

type CreditRatio = '0' | '30' | '50';

const CREDIT_OPTIONS: { value: CreditRatio; label: string; hint: string }[] = [
  { value: '0', label: 'همه نقد', hint: 'کل خرید به‌صورت نقدی است و بدهی چکی ندارید.' },
  { value: '30', label: '۷۰ نقد / ۳۰ چک', hint: '۷۰٪ خرید نقدی و ۳۰٪ با چک انجام می‌شود.' },
  { value: '50', label: '۵۰ / ۵۰', hint: 'نصف خرید نقدی و نصف آن با چک انجام می‌شود.' }
];

/** «3000000000» → «3,000,000,000» (ارقام فارسی/لاتین را می‌پذیرد) */
function groupDigits(s: string): string {
  const digits = toEnDigits(s).replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '');
  return digits === '' ? '' : Number(digits).toLocaleString('en-US');
}

function TomanInput({ value, onChange, suffix = 'تومان' }: { value: string; onChange: (v: string) => void; suffix?: string }) {
  return <Input dir="ltr" inputMode="numeric" value={value} onChange={(e) => onChange(groupDigits(e.target.value))} suffix={suffix} />;
}

const toman = (v: number | null) => fmtTomanAmount(v === null ? null : Math.round(v));
const faPct = (v: number, digits = 1) => `${toFaDigits(Number(v.toFixed(digits)).toLocaleString('en-US'))}٪`;
const faNum = (v: number, digits = 2) =>
  toFaDigits(Number(v.toFixed(digits)).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits }));

function ApplyLiveButton({ rate, onApply }: { rate: number | null; onApply: (r: number) => void }) {
  return (
    <button
      type="button"
      disabled={rate === null}
      onClick={() => rate !== null && onApply(rate)}
      className="flex items-center gap-1 rounded-control px-1.5 py-0.5 text-2xs font-semibold text-accent hover:bg-accent-soft disabled:opacity-40"
    >
      <Zap aria-hidden className="h-3 w-3" />
      اعمال نرخ زنده دلار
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
    <Surface className={cn('space-y-4 p-4 md:p-5', tone === 'danger' && 'ring-1 ring-negative/30')}>
      <div className="space-y-1">
        <h3 className="flex items-center gap-2 text-sm font-bold text-ink [&_svg]:h-4 [&_svg]:w-4">
          <span className={tone === 'danger' ? 'text-negative' : 'text-accent'}>{icon}</span>
          {title}
        </h3>
        {subtitle && <p className="text-xs leading-6 text-muted">{subtitle}</p>}
      </div>
      {children}
    </Surface>
  );
}

function GapBadgeText({
  gapToman,
  assetLabel
}: {
  gapToman: number;
  assetLabel: 'دلار' | 'طلا';
}) {
  const absToman = Math.abs(gapToman);
  if (Math.round(absToman) === 0) {
    return <span className="font-semibold text-ink">هم‌سطح با {assetLabel}</span>;
  }
  if (gapToman < 0) {
    return (
      <span className="font-semibold text-negative">
        {toman(absToman)} عقب‌تر از {assetLabel}
      </span>
    );
  }
  return (
    <span className="font-semibold text-positive">
      {toman(absToman)} جلوتر از {assetLabel}
    </span>
  );
}

export interface BreakEvenHandoff {
  monthlyFixedCosts?: number;
  grossMarginPercent?: number;
  monthlyRevenue?: number;
  averageOrderValue?: number;
}

export function ShopBreakEvenCalculator({ incoming }: { incoming?: BreakEvenHandoff | null } = {}) {
  const live = useUsdRate();
  const [inventory, setInventory] = useState('3,000,000,000');
  const [buyRate, setBuyRate] = useState('108,800');
  const [deposit, setDeposit] = useState('2,000,000,000');
  const [rent, setRent] = useState('200,000,000');
  const [opex, setOpex] = useState('25,000,000');
  const [targetRate, setTargetRate] = useState(() => presetTargetRate(108_800, 110).toLocaleString('en-US'));
  const [margin, setMargin] = useState('30');
  const [credit, setCredit] = useState<CreditRatio>('30');
  const [creditCost, setCreditCost] = useState('42');
  const [actualSales, setActualSales] = useState('800,000,000');
  const [monthlyDep, setMonthlyDep] = useState('10,000,000');
  const [ownerLabor, setOwnerLabor] = useState(DEFAULT_OWNER_LABOR_MONTHLY.toLocaleString('en-US'));
  const [ownerIncluded, setOwnerIncluded] = useState(false);
  const [operatingDays, setOperatingDays] = useState(String(DEFAULT_OPERATING_DAYS_PER_MONTH));
  const [avgOrderVal, setAvgOrderVal] = useState('');
  const [benchLastUsd, setBenchLastUsd] = useState(DEFAULT_LAST_YEAR_USD_RATE.toLocaleString('en-US'));
  const [benchCurrentUsd, setBenchCurrentUsd] = useState(DEFAULT_CURRENT_USD_RATE.toLocaleString('en-US'));
  const [benchDecorPaid, setBenchDecorPaid] = useState('200,000,000');
  const [benchDecorRecoverable, setBenchDecorRecoverable] = useState('60,000,000');
  const [benchGoldBuy, setBenchGoldBuy] = useState('6,000,000');
  const [benchGoldNow, setBenchGoldNow] = useState('12,000,000');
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

  const buy = numOr(buyRate);
  const result = useMemo(
    () =>
      calcShopBreakEven({
        initialInventoryTomans: numOr(inventory),
        buyExchangeRate: buy,
        depositTomans: numOr(deposit),
        monthlyRentTomans: numOr(rent),
        monthlyOpexTomans: numOr(opex),
        targetExchangeRate: numOr(targetRate),
        grossMarginPercent: numOr(margin),
        creditRatioPercent: Number(credit),
        annualCreditCostPercent: numOr(creditCost),
        actualMonthlySales: numOr(actualSales)
      }),
    [inventory, buy, deposit, rent, opex, targetRate, margin, credit, creditCost, actualSales]
  );

  const fmtRate = (r: number) => Math.round(r).toLocaleString('en-US');
  const liveTone = live.kind === 'live' ? 'gain' : live.kind === 'stale' ? 'warn' : 'loss';
  const liveBadge = (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-field bg-surface-2 px-3.5 py-2.5">
      <span className="text-xs font-semibold text-muted">نرخ زنده تتر در برنامه</span>
      <span className="flex items-center gap-2">
        <span className="text-sm font-bold text-ink">{live.rate !== null ? toman(live.rate) : '—'}</span>
        <StatusDot
          tone={liveTone}
          pulse={live.kind === 'live'}
          label={live.kind === 'live' ? 'زنده' : live.kind === 'stale' ? `قدیمی · ${fmtRelativeAge(live.fetchedAt)}` : 'نامشخص'}
        />
      </span>
    </div>
  );

  const chip = 'h-8 rounded-control border border-divider-strong bg-card px-3 text-xs font-semibold text-muted hover:border-subtle hover:text-ink disabled:opacity-40 coarse:h-9';
  const markupEq = marginToMarkupPercent(numOr(margin));

  const inputs = (
    <>
      {liveBadge}
      <Field label="سرمایه اولیه خرید کالا" hint="مبلغی که برای خرید موجودی اولیه پرداخت کرده‌اید.">
        <TomanInput value={inventory} onChange={setInventory} />
      </Field>
      <Field
        label="قیمت دلار در زمان خرید کالا"
        hint="برای تبدیل موجودی اولیه به دلار مبنا"
        labelAside={<ApplyLiveButton rate={live.rate} onApply={(r) => setBuyRate(fmtRate(r))} />}
      >
        <TomanInput value={buyRate} onChange={setBuyRate} />
      </Field>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="ودیعه / پول پیش مغازه" hint="پول قابل استرداد در پایان قرارداد">
          <TomanInput value={deposit} onChange={setDeposit} />
        </Field>
        <Field label="اجاره ماهانه" hint="مبلغ ثابت ماهانه">
          <TomanInput value={rent} onChange={setRent} />
        </Field>
      </div>
      <Field label="سایر هزینه‌های جاری ماهانه" hint="قبض‌ها، حقوق پرسنل، اینترنت، مالیات و هزینه‌های روزمره">
        <TomanInput value={opex} onChange={setOpex} />
      </Field>
      <div>
        <Field
          label="قیمت دلار پیش‌بینی‌شده در پایان دوره"
          hint="برای برآورد هزینه خرید مجدد کالا و افت ارزش پول پیش"
          labelAside={<ApplyLiveButton rate={live.rate} onApply={(r) => setTargetRate(fmtRate(r))} />}
        >
          <TomanInput value={targetRate} onChange={setTargetRate} />
        </Field>
        <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="سناریوهای رشد دلار">
          {SHOP_FX_PRESETS.map((p) => (
            <button key={p} type="button" disabled={buy <= 0} className={chip} onClick={() => setTargetRate(fmtRate(presetTargetRate(buy, p)))}>
              +{toFaDigits(p)}٪ رشد
            </button>
          ))}
          <button type="button" disabled={live.rate === null} className={cn(chip, 'flex items-center gap-1')} onClick={() => live.rate !== null && setTargetRate(fmtRate(live.rate))}>
            <Zap aria-hidden className="h-3 w-3" />
            نرخ زنده دلار
          </button>
        </div>
        {result && (
          <p className="mt-1.5 text-xs text-muted">
            تغییر دلار نسبت به زمان خرید: <span className="font-semibold text-ink">{faPct(result.fxGrowthPercent)}</span>
          </p>
        )}
      </div>
      <Field
        label="درصد سود ناخالص روی قیمت فروش"
        hint={
          markupEq !== null
            ? `یعنی از هر ۱۰۰ تومان فروش، ${toFaDigits(Number(numOr(margin).toFixed(1)))} تومان آن سود قبل از هزینه‌هاست (معادل ${faPct(markupEq, 1)} افزایش روی قیمت خرید).`
            : 'درصدی از مبلغ فروش که قبل از پرداخت هزینه‌ها به‌عنوان سود می‌ماند.'
        }
      >
        <Input dir="ltr" inputMode="decimal" value={margin} onChange={(e) => setMargin(e.target.value)} suffix="٪" />
      </Field>
      <div className="space-y-2">
        <p className="text-xs font-semibold text-muted">روش خرید کالا (نقدی یا چکی)</p>
        <SegmentedControl<CreditRatio>
          label="روش خرید کالا"
          fill
          size="sm"
          value={credit}
          onChange={setCredit}
          options={CREDIT_OPTIONS.map(({ value, label }) => ({ value, label }))}
        />
        <p className="text-xs text-muted">{CREDIT_OPTIONS.find((o) => o.value === credit)!.hint}</p>
        {credit !== '0' && (
          <Field label="کارمزد سالانه خرید چکی (تفاوت نقد و چک)" hint="درصدی که به‌ازای خرید چکی در طول سال بیشتر پرداخت می‌کنید">
            <Input dir="ltr" inputMode="decimal" value={creditCost} onChange={(e) => setCreditCost(e.target.value)} suffix="٪" />
          </Field>
        )}
      </div>
      <Field label="فروش واقعی فعلی در ماه" hint="برای مقایسه وضعیت امروز مغازه با فروش موردنیاز">
        <TomanInput value={actualSales} onChange={setActualSales} />
      </Field>
    </>
  );

  if (!result) {
    return (
      <CalcShell inputs={inputs}>
        <ResultPlaceholder>برای شروع محاسبه، قیمت دلار زمان خرید و قیمت دلار پایان دوره را وارد کنید.</ResultPlaceholder>
      </CalcShell>
    );
  }

  const r = result;
  const s = r.stress;
  const marginPct = Math.max(0, Math.min(100, numOr(margin)));
  const restockSharePct = Math.max(0, 100 - marginPct);
  const restockAmountFromActualSales = (numOr(actualSales) * restockSharePct) / 100;
  const grossProfitFromActualSales = s.actualMonthlyGrossProfit;
  const operatingGap = grossProfitFromActualSales - r.monthlyFixedCosts;

  const threeTier = calcThreeTierBreakEven({
    monthlyCashFixedCosts: numOr(rent) + numOr(opex),
    monthlyDepreciation: numOr(monthlyDep),
    ownerLaborOpportunityMonthly: numOr(ownerLabor),
    ownerSalaryAlreadyIncludedInFixed: ownerIncluded,
    grossMarginPercent: numOr(margin),
    operatingDaysPerMonth: numOr(operatingDays) || DEFAULT_OPERATING_DAYS_PER_MONTH,
    averageOrderValue: numOr(avgOrderVal)
  });

  const currentUsdVal = numOr(benchCurrentUsd) || DEFAULT_CURRENT_USD_RATE;
  const currentGoldVal = numOr(benchGoldNow);
  const benchmark = calcCapitalAlternativeBenchmark({
    currentUsdRate: currentUsdVal,
    currentGold18kPricePerGram: currentGoldVal,
    items: [
      {
        id: 'dep',
        name: 'ودیعه / پول پیش مغازه',
        category: 'deposit',
        paidAmount: numOr(deposit),
        currentValue: numOr(deposit),
        recoverableValue: numOr(deposit),
        usdRateAtPayment: numOr(benchLastUsd) || DEFAULT_LAST_YEAR_USD_RATE,
        gold18kPricePerGramAtPayment: numOr(benchGoldBuy)
      },
      {
        id: 'decor',
        name: 'دکور، کولر و تجهیزات',
        category: 'decor',
        paidAmount: numOr(benchDecorPaid),
        currentValue: numOr(benchDecorRecoverable),
        recoverableValue: numOr(benchDecorRecoverable),
        usdRateAtPayment: numOr(benchLastUsd) || DEFAULT_LAST_YEAR_USD_RATE,
        gold18kPricePerGramAtPayment: numOr(benchGoldBuy)
      }
    ]
  });

  const usdGapInDollars = currentUsdVal > 0 ? Math.abs(benchmark.usdNetGapToman) / currentUsdVal : null;
  const goldGapInGrams = currentGoldVal > 0 ? Math.abs(benchmark.goldNetGapToman) / currentGoldVal : null;
  const daysFa = toFaDigits(threeTier.operatingDaysPerMonth);

  return (
    <CalcShell inputs={inputs}>
      {/* بخش ۱: حداقل فروش لازم برای ضرر نکردن (سه سطح سربه‌سر) */}
      <ResultCard
        icon={<TrendingUp aria-hidden />}
        title="حداقل فروش لازم برای ضرر نکردن"
        subtitle="در این قسمت می‌بینید برای پوشش هزینه‌ها، حداقل چقدر باید ماهانه و روزانه فروش داشته باشید."
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label="استهلاک ماهانه دکور و تجهیزات" hint="تومان در ماه">
            <TomanInput value={monthlyDep} onChange={setMonthlyDep} />
          </Field>
          <Field label="ارزش کار صاحب مغازه در ماه" hint="تومان در ماه">
            <TomanInput value={ownerLabor} onChange={setOwnerLabor} />
          </Field>
          <Field label="تعداد روزهای فعالیت در ماه" hint="برای محاسبه فروش روزانه">
            <Input
              dir="ltr"
              inputMode="numeric"
              value={operatingDays}
              onChange={(e) => setOperatingDays(groupDigits(e.target.value))}
              suffix="روز"
            />
          </Field>
          <Field label="میانگین مبلغ هر سفارش (اختیاری)" hint="تومان — برای برآورد تعداد فروش">
            <TomanInput value={avgOrderVal} onChange={setAvgOrderVal} />
          </Field>
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-xs text-muted">
          <input
            type="checkbox"
            checked={ownerIncluded}
            onChange={(e) => setOwnerIncluded(e.target.checked)}
            className="h-4 w-4 rounded border-divider accent-accent"
          />
          دستمزد صاحب مغازه قبلاً در هزینه‌های جاری ثبت شده است
        </label>

        {threeTier.ownerLaborDoubleCountPrevented && (
          <Notice tone="info">دستمزد صاحب مغازه قبلاً در هزینه‌های جاری ثبت شده است؛ بنابراین دوباره محاسبه نمی‌شود.</Notice>
        )}
        {threeTier.warning && <Notice tone="warn">{threeTier.warning}</Notice>}

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {/* سطح ۱: نقدی */}
          <div className="space-y-2.5 rounded-xl border border-divider/80 bg-surface-2/35 p-3.5">
            <div>
              <p className="text-xs font-extrabold text-ink">۱. سربه‌سر نقدی (بقا)</p>
              <p className="mt-0.5 text-[11px] leading-5 text-muted">حداقل فروش برای پرداخت هزینه‌های نقدی و جاری مغازه.</p>
            </div>
            <div className="space-y-1.5 border-t border-divider/60 pt-2.5 text-[11px] sm:text-xs">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                <span className="text-muted">فروش ماهانه لازم</span>
                <span className="min-w-0 font-bold text-ink">{toman(threeTier.cash.monthlyRequiredSales)}</span>
              </div>
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                <span className="text-muted">فروش روزانه لازم</span>
                <span className="min-w-0 font-semibold text-ink">{toman(threeTier.cash.dailyRequiredSales)}</span>
              </div>
              <p className="text-[10px] text-subtle">بر اساس {daysFa} روز فعالیت در ماه</p>
              {threeTier.cash.monthlyRequiredOrders !== null && (
                <p className="text-[10px] text-muted">
                  حدود {toFaDigits(Math.ceil(threeTier.cash.monthlyRequiredOrders).toLocaleString('en-US'))} سفارش در ماه
                </p>
              )}
            </div>
          </div>

          {/* سطح ۲: حسابداری */}
          <div className="space-y-2.5 rounded-xl border border-divider/80 bg-surface-2/35 p-3.5">
            <div>
              <p className="text-xs font-extrabold text-ink">۲. سربه‌سر حسابداری</p>
              <p className="mt-0.5 text-[11px] leading-5 text-muted">حداقل فروش با احتساب هزینه‌های جاری و استهلاک دکور و تجهیزات.</p>
            </div>
            <div className="space-y-1.5 border-t border-divider/60 pt-2.5 text-[11px] sm:text-xs">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                <span className="text-muted">فروش ماهانه لازم</span>
                <span className="min-w-0 font-bold text-ink">{toman(threeTier.accounting.monthlyRequiredSales)}</span>
              </div>
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                <span className="text-muted">فروش روزانه لازم</span>
                <span className="min-w-0 font-semibold text-ink">{toman(threeTier.accounting.dailyRequiredSales)}</span>
              </div>
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-[11px]">
                <span className="text-muted">استهلاک ماهانه</span>
                <span className="min-w-0 font-semibold text-ink">{toman(numOr(monthlyDep))}</span>
              </div>
              <p className="text-[10px] text-subtle">بر اساس {daysFa} روز فعالیت در ماه</p>
            </div>
          </div>

          {/* سطح ۳: اقتصادی */}
          <div className="space-y-2.5 rounded-xl border border-accent/35 bg-accent/[0.04] p-3.5">
            <div>
              <p className="text-xs font-extrabold text-accent">۳. سربه‌سر اقتصادی</p>
              <p className="mt-0.5 text-[11px] leading-5 text-muted">حداقل فروش با احتساب هزینه‌های جاری، استهلاک و ارزش کار صاحب مغازه.</p>
            </div>
            <div className="space-y-1.5 border-t border-accent/20 pt-2.5 text-[11px] sm:text-xs">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                <span className="text-muted">فروش ماهانه لازم</span>
                <span className="min-w-0 font-extrabold text-accent">{toman(threeTier.economic.monthlyRequiredSales)}</span>
              </div>
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                <span className="text-muted">فروش روزانه لازم</span>
                <span className="min-w-0 font-semibold text-ink">{toman(threeTier.economic.dailyRequiredSales)}</span>
              </div>
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-[11px]">
                <span className="text-muted">ارزش کار صاحب مغازه</span>
                <span className="min-w-0 font-semibold text-ink">{toman(threeTier.effectiveOwnerLaborMonthly)}</span>
              </div>
              <p className="text-[10px] text-subtle">بر اساس {daysFa} روز فعالیت در ماه</p>
            </div>
          </div>
        </div>

        <p className="text-[11px] text-muted">
          این اعداد «مبلغ فروش موردنیاز» هستند، نه سود. با تغییر تعداد روزهای فعالیت، فروش روزانه به‌صورت خودکار به‌روز می‌شود.
        </p>
      </ResultCard>

      {/* بخش ۲: مقایسه سرمایه اولیه با دلار و طلا */}
      <ResultCard
        icon={<Landmark aria-hidden />}
        title="مقایسه سرمایه اولیه با دلار و طلا"
        subtitle="اگر پولی را که برای رهن، دکور و تجهیزات هزینه کردید، به‌جای راه‌اندازی مغازه در دلار یا طلای ۱۸ عیار سرمایه‌گذاری می‌کردید، امروز چقدر ارزش داشت؟"
      >
        <div className="space-y-3">
          <div>
            <p className="mb-2 text-[11px] font-bold text-ink">نرخ‌های زمان سرمایه‌گذاری</p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <Field label="قیمت دلار در زمان پرداخت" hint="تومان">
                <TomanInput value={benchLastUsd} onChange={setBenchLastUsd} />
              </Field>
              <Field label="قیمت طلای ۱۸ عیار در زمان پرداخت (هر گرم)" hint="تومان">
                <TomanInput value={benchGoldBuy} onChange={setBenchGoldBuy} />
              </Field>
            </div>
          </div>

          <div>
            <p className="mb-2 text-[11px] font-bold text-ink">قیمت‌های امروز</p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <Field
                label="قیمت فعلی دلار"
                hint="تومان"
                labelAside={<ApplyLiveButton rate={live.rate} onApply={(val) => setBenchCurrentUsd(fmtRate(val))} />}
              >
                <TomanInput value={benchCurrentUsd} onChange={setBenchCurrentUsd} />
              </Field>
              <Field label="قیمت فعلی طلای ۱۸ عیار (هر گرم)" hint="تومان">
                <TomanInput value={benchGoldNow} onChange={setBenchGoldNow} />
              </Field>
            </div>
          </div>

          <div>
            <p className="mb-2 text-[11px] font-bold text-ink">سرمایه‌گذاری در مغازه</p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <Field label="هزینه خرید دکور و تجهیزات" hint="تومان">
                <TomanInput value={benchDecorPaid} onChange={setBenchDecorPaid} />
              </Field>
              <Field label="ارزش فعلی قابل بازیابی دکور و تجهیزات" hint="تومان — مبلغی که در صورت جمع کردن مغازه برمی‌گردد">
                <TomanInput value={benchDecorRecoverable} onChange={setBenchDecorRecoverable} />
              </Field>
            </div>
          </div>
        </div>

        <MetricGrid cols={2} className="grid-cols-1 sm:grid-cols-2 border-t border-divider/60 pt-3">
          <Metric
            label="ارزش فعلی سرمایه قابل بازیابی"
            value={toman(benchmark.totalRecoverablePrincipal)}
            sub="شامل ودیعه قابل استرداد و ارزش فعلی تجهیزات."
          />
          <Metric
            label="هزینه‌ای که قابل بازیابی نیست"
            value={toman(benchmark.unrecoverableSunkCost)}
            sub="تفاوت هزینه پرداخت‌شده دکور و تجهیزات با ارزش فعلی آن‌ها."
          />
        </MetricGrid>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="space-y-1.5 rounded-xl border border-divider/80 bg-surface-2/35 p-3.5 text-[11px] sm:text-xs">
            <p className="font-bold text-ink">اگر سرمایه را دلار می‌خریدید:</p>
            <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
              <span className="text-muted">ارزش امروز</span>
              <span className="min-w-0 font-extrabold text-ink">{toman(benchmark.totalUsdValueTodayToman)}</span>
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-1">
              <span className="text-muted">اختلاف با سرمایه قابل بازیابی</span>
              <GapBadgeText gapToman={benchmark.usdNetGapToman} assetLabel="دلار" />
            </div>
            {usdGapInDollars !== null && Math.round(Math.abs(benchmark.usdNetGapToman)) > 0 && (
              <p className="text-[11px] leading-5 text-muted">
                معادل حدود <span className="font-semibold text-ink">{faNum(usdGapInDollars, 2)} دلار</span> با نرخ امروز ({toman(currentUsdVal)}).
              </p>
            )}
          </div>

          <div className="space-y-1.5 rounded-xl border border-divider/80 bg-surface-2/35 p-3.5 text-[11px] sm:text-xs">
            <p className="font-bold text-ink">اگر سرمایه را طلای ۱۸ عیار می‌خریدید:</p>
            <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
              <span className="text-muted">ارزش امروز</span>
              <span className="min-w-0 font-extrabold text-ink">{toman(benchmark.totalGoldValueTodayToman)}</span>
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-1">
              <span className="text-muted">اختلاف با سرمایه قابل بازیابی</span>
              <GapBadgeText gapToman={benchmark.goldNetGapToman} assetLabel="طلا" />
            </div>
            {goldGapInGrams !== null && Math.round(Math.abs(benchmark.goldNetGapToman)) > 0 && (
              <p className="text-[11px] leading-5 text-muted">
                معادل حدود <span className="font-semibold text-ink">{faNum(goldGapInGrams, 2)} گرم</span> طلای ۱۸ عیار با قیمت امروز ({toman(currentGoldVal)} برای هر گرم).
              </p>
            )}
          </div>
        </div>

        <Notice tone="neutral">
          این مقایسه فقط ارزش سرمایه اولیه را در برابر دلار و طلا نشان می‌دهد و کاملاً جدا از محاسبه سه سطح حداقل فروش ماهانه در بخش بالاست.
        </Notice>
      </ResultCard>

      {/* بخش ۳: افت ارزش پول پیش و جبران آن با خرید چکی */}
      <ResultCard
        icon={<Landmark aria-hidden />}
        title="افت ارزش پول پیش و جبران آن با خرید چکی"
        subtitle="بررسی کاهش ارزش دلاری پول پیش و میزان جبرانی که از طریق خرید چکی به دست آمده است."
      >
        <MetricGrid cols={3} className="grid-cols-1 sm:grid-cols-3">
          <Metric label="ارزش پول پیش به دلار در روز قرارداد" value={fmtUSD(r.depositUSD)} sub={`بر اساس دلار ${toman(buy)}`} />
          <Metric label="ارزش همان پول پیش به دلار در پایان دوره" value={fmtUSD(r.depositEndUSD)} sub={`بر اساس دلار ${toman(numOr(targetRate))}`} />
          <Metric
            label="کاهش ارزش پول پیش نسبت به دلار"
            value={<span className="text-negative">{fmtUSD(r.depositLossUSD)}</span>}
            sub={`معادل تومانی: ${toman(r.depositLossTomans)} (با نرخ ${toman(numOr(targetRate))})`}
          />
        </MetricGrid>

        <div className="border-t border-divider/60 pt-3">
          <p className="mb-1 text-xs font-bold text-ink">وضعیت خرید چکی</p>
          <KeyValueList
            dense
            rows={[
              { label: 'مانده بدهی خرید چکی', value: toman(r.creditDebtTomans) },
              {
                label: 'بازده خالص خرید چکی پس از کسر کارمزد',
                hint: 'تفاوت رشد دلار با کارمزد خرید چکی',
                value: faPct(r.netCreditShieldRate * 100)
              },
              {
                label: 'مبلغی که تاکنون از طریق خرید چکی جبران شده',
                value: <span className="text-positive">{toman(r.creditShieldTomans)}</span>
              },
              {
                label: 'مبلغ باقی‌مانده برای جبران از طریق سود فروش',
                value: <span className="whitespace-nowrap text-negative">{toman(r.uncoveredDepositLossTomans)}</span>,
                emphasis: true
              }
            ]}
          />
        </div>
        {credit !== '0' && r.netCreditShieldRate === 0 && (
          <Notice tone="warn">کارمزد خرید چکی از رشد دلار بیشتر است؛ بنابراین در این شرایط، خرید چکی کمکی به جبران افت ارزش پول پیش نمی‌کند.</Notice>
        )}
      </ResultCard>

      {/* بخش ۴: چقدر باید بفروشم تا افت ارزش پول پیش جبران شود؟ */}
      <ResultCard
        icon={<TrendingUp aria-hidden />}
        title="چقدر باید بفروشم تا افت ارزش پول پیش جبران شود؟"
        subtitle="فروش موردنیاز برای پوشش هزینه‌های سالانه مغازه و ایجاد سود کافی جهت جبران کاهش ارزش دلاری پول پیش."
      >
        <MetricGrid cols={2} className="grid-cols-1 sm:grid-cols-2">
          <Metric size="lg" label="فروش ماهانه موردنیاز" value={toman(r.breakEvenMonthlySales)} />
          <Metric size="lg" label="فروش روزانه موردنیاز" value={toman(r.breakEvenDailySales)} sub="بر اساس ۳۰ روز" />
          <Metric label="سود ناخالص ماهانه موردنیاز" value={toman(r.requiredMonthlyGrossProfit)} sub="سود قبل از کسر اجاره و سایر هزینه‌ها." />
          <Metric label="هزینه ماهانه مغازه" value={toman(r.monthlyFixedCosts)} sub="مجموع اجاره و هزینه‌های جاری ماهانه." />
        </MetricGrid>
        <KeyValueList
          dense
          rows={[
            {
              label: 'مبلغ باقی‌مانده پس از پرداخت هزینه‌ها',
              hint: 'این مبلغ باید برای جبران افت ارزش دلاری پول پیش باقی بماند.',
              value: toman(r.requiredMonthlyNetProfit),
              emphasis: true
            },
            { label: 'مجموع اجاره و هزینه‌های یک سال', value: toman(r.annualFixedCosts) },
            {
              label: 'تعداد دفعات گردش موجودی در سال',
              hint:
                r.requiredAnnualTurnover === null
                  ? undefined
                  : `موجودی کالا طی یک سال تقریباً ${toFaDigits(r.requiredAnnualTurnover.toFixed(2))} بار فروخته و جایگزین می‌شود.`,
              value: r.requiredAnnualTurnover === null ? '—' : `${toFaDigits(r.requiredAnnualTurnover.toFixed(2))} بار`
            }
          ]}
        />
        {r.breakEvenMonthlySales === null && <Notice tone="warn">درصد سود ناخالص روی فروش باید بیشتر از صفر باشد.</Notice>}
        <p className="text-[11px] text-muted">
          این بخش با سه سطح حداقل فروش در بالای صفحه متفاوت است؛ اینجا هدف، جبران افت ارزش دلاری پول پیش است، نه فقط پوشش هزینه‌های جاری.
        </p>
      </ResultCard>

      {/* بخش ۵: وضعیت کسب‌وکار با فروش فعلی */}
      <ResultCard
        icon={<Siren aria-hidden />}
        title="وضعیت کسب‌وکار با فروش فعلی"
        subtitle="ببینید فروش فعلی شما چقدر با فروش موردنیاز فاصله دارد."
        tone={s.meetsBreakEven ? undefined : 'danger'}
      >
        <MetricGrid cols={3} className="grid-cols-1 sm:grid-cols-3">
          <Metric label="فروش واقعی ماهانه" value={toman(numOr(actualSales))} sub={`سود ناخالص فعلی: ${toman(s.actualMonthlyGrossProfit)}`} />
          <Metric label="کل هزینه ماهانه" value={toman(r.monthlyFixedCosts)} sub="اجاره و هزینه‌های جاری" />
          <Metric label="فروش ماهانه موردنیاز" value={toman(r.breakEvenMonthlySales)} sub={`سود ناخالص موردنیاز: ${toman(r.requiredMonthlyGrossProfit)}`} />
        </MetricGrid>

        {s.meetsBreakEven ? (
          <Notice tone="success" title="فروش فعلی کافی است">
            سود ناخالص فعلی هم هزینه‌های ماهانه مغازه و هم سهم ماهانه جبران افت ارزش پول پیش را پوشش می‌دهد.
          </Notice>
        ) : (
          <div role="alert" className="space-y-2.5 rounded-field border border-negative/30 bg-negative/8 p-4 text-xs leading-6 text-ink sm:text-sm">
            <p className="flex items-center gap-2 font-bold text-negative">
              <AlertTriangle aria-hidden className="h-4 w-4" />
              نتیجه وضعیت فعلی
            </p>
            <ul className="list-disc space-y-1.5 pe-5 ps-1">
              {operatingGap < 0 ? (
                <li>
                  سود ناخالص <span className="font-bold">{toman(grossProfitFromActualSales)}</span>، هزینه ماهانه{' '}
                  <span className="font-bold">{toman(r.monthlyFixedCosts)}</span> را پوشش نمی‌دهد؛ مغازه هر ماه{' '}
                  <span className="font-bold text-negative">{toman(Math.abs(operatingGap))}</span> کسری عملیاتی دارد.
                </li>
              ) : (
                <li>
                  سود ناخالص فعلی هزینه‌های ماهانه را پوشش می‌دهد و{' '}
                  <span className="font-bold text-positive">{toman(operatingGap)}</span> مازاد می‌ماند، اما این مقدار برای جبران افت ارزش پول پیش کافی نیست.
                </li>
              )}
              {r.requiredMonthlyNetProfit > 0 && (
                <li>
                  برای جبران افت ارزش دلاری پول پیش نیز باید ماهانه <span className="font-bold">{toman(r.requiredMonthlyNetProfit)}</span> مازاد سود ایجاد شود.
                </li>
              )}
              <li>
                مجموع فاصله سود ناخالص فعلی تا هدف موردنیاز، حدود <span className="font-bold text-negative">{toman(s.monthlyShortfallTomans)}</span> در ماه است
                (معادل <span className="font-bold">{fmtUSD(s.monthlyShortfallUSD)}</span> بر اساس دلار پایان دوره به نرخ {toman(numOr(targetRate))}).
              </li>
              {s.chequeRisk && (
                <li>
                  <span className="font-bold">هشدار سررسید چک:</span> <span className="font-bold">{toman(r.creditDebtTomans)}</span> مانده بدهی خرید چکی دارید، در حالی که فروش فعلی به حد موردنیاز نمی‌رسد و ممکن است برای پرداخت چک‌ها با فشار نقدینگی روبه‌رو شوید.
                </li>
              )}
            </ul>
            <p className="pt-1 font-medium text-ink">
              در نتیجه، فروش فعلی برای پوشش هزینه‌های مغازه و جبران افت ارزش پول پیش کافی نیست.
            </p>
          </div>
        )}
      </ResultCard>

      {/* بخش ۷: حفظ موجودی کالا؛ چقدر باید برای خرید مجدد کنار بگذارم؟ */}
      <ResultCard
        icon={<PackageCheck aria-hidden />}
        title="حفظ موجودی کالا؛ چقدر باید برای خرید مجدد کنار بگذارم؟"
        subtitle="محاسبه مبلغی که باید از فروش کالا کنار گذاشته شود تا بتوانید همان تعداد و مقدار کالای اولیه را با قیمت روز دوباره تهیه کنید."
      >
        <KeyValueList
          dense
          rows={[
            { label: '۱. ارزش اولیه موجودی کالا', value: toman(numOr(inventory)) },
            {
              label: '۲. ارزش دلاری موجودی در زمان خرید',
              hint: `بر اساس نرخ دلار زمان خرید (${toman(buy)})`,
              value: fmtUSD(r.inventoryUSD)
            },
            {
              label: '۳. ارزش امروز برای خرید مجدد همان مقدار کالا',
              hint: `بر اساس نرخ دلار پایان دوره (${toman(numOr(targetRate))})`,
              value: toman(r.replacementCostTomans),
              emphasis: true
            },
            {
              label: '۴. مبلغ اضافه موردنیاز برای حفظ موجودی',
              hint: 'اختلاف ارزش جایگزینی امروز با ارزش اولیه موجودی',
              value: toman(r.nominalInventoryGap)
            }
          ]}
        />

        <div className="space-y-1.5 rounded-xl border border-divider/80 bg-surface-2/35 p-3.5 text-xs leading-6">
          <p className="font-bold text-ink">۵. نحوه استفاده از درآمد فروش</p>
          <p className="text-muted">
            بر اساس درصد سود ناخالص فعلی ({faPct(marginPct, 1)})، از هر <span className="font-semibold text-ink">۱۰۰ تومان</span> فروش، حدود{' '}
            <span className="font-semibold text-ink">{toFaDigits(Number(restockSharePct.toFixed(1)))} تومان</span> باید برای خرید مجدد کالا کنار گذاشته شود و حدود{' '}
            <span className="font-semibold text-ink">{toFaDigits(Number(marginPct.toFixed(1)))} تومان</span> برای پوشش هزینه‌ها و ایجاد سود باقی می‌ماند.
          </p>
          <p className="text-muted">
            با فروش واقعی فعلی ({toman(numOr(actualSales))})، سهم کنارگذاشتن برای خرید مجدد ماهانه حدود{' '}
            <span className="font-semibold text-ink">{toman(restockAmountFromActualSales)}</span> و مبلغ باقی‌مانده برای هزینه‌ها و سود حدود{' '}
            <span className="font-semibold text-ink">{toman(grossProfitFromActualSales)}</span> است.
          </p>
        </div>

        <Notice tone="neutral">
          برای اینکه بتوانید از تورم عقب نمانید و همان تعداد و مقدار کالای اولیه را دوباره تهیه کنید، باید ارزش موجودی مغازه متناسب با قیمت جایگزینی امروز افزایش پیدا کند.
          {' '}این افزایش ارزش، سود شما نیست؛ مبلغی است که برای حفظ موجودی و ادامه فعالیت باید دوباره در خرید کالا سرمایه‌گذاری شود.
          {' '}اگر این مبلغ را به‌عنوان سود برداشت یا خرج کنید، ممکن است هنگام خرید مجدد نتوانید همان مقدار کالا را تهیه کنید و موجودی مغازه به‌تدریج کاهش پیدا کند.
        </Notice>
      </ResultCard>

      <p className="flex items-center gap-1.5 text-xs text-muted">
        <Store aria-hidden className="h-3.5 w-3.5" />
        مجموع سرمایه اولیه (موجودی کالا + پول پیش) به دلار زمان خرید: {fmtUSD(r.totalInitialUSD)}
      </p>
    </CalcShell>
  );
}
