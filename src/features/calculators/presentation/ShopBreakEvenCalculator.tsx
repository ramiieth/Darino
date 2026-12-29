/**
 * ماشین‌حساب «فروش سربه‌سر و بقا» — همهٔ محاسبات در domain/shopBreakEven و domain/businessEconomics؛
 * این فایل فقط نمایش ساده، روان و بدون اصطلاحات پیچیده برای کاربر عادی است.
 */
import { useMemo, useState, type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Landmark, PackageCheck, Siren, Store, TrendingUp, Zap } from 'lucide-react';
import { Field, Input } from '@/shared/components/ui/Input';
import { Surface } from '@/shared/components/ui/GlassCard';
import { KeyValueList, Metric, MetricGrid } from '@/shared/components/ui/FinancialValue';
import { Notice } from '@/shared/components/ui/StateViews';
import { SegmentedControl } from '@/shared/components/ui/SegmentedControl';
import { Badge, StatusDot } from '@/shared/components/ui/Badge';
import { Disclosure } from '@/shared/components/ui/Disclosure';
import { useUsdRate } from '@/shared/store/usdtStore';
import { fmtRelativeAge, fmtTomanAmount, fmtUSD, toEnDigits, toFaDigits } from '@/shared/utils/formatters';
import { cn } from '@/shared/lib/cn';
import {
  buildExecutiveEconomicSummary,
  calcInventoryPreservation,
  calcShopBreakEven,
  calcThreeTierBreakEven,
  DEFAULT_CURRENT_USD_RATE,
  DEFAULT_LAST_YEAR_USD_RATE,
  DEFAULT_OPERATING_DAYS_PER_MONTH,
  DEFAULT_OWNER_LABOR_MONTHLY,
  evaluateBreakEvenStatus,
  marginToMarkupPercent,
  presetTargetRate,
  SHOP_FX_PRESETS
} from '@/features/calculators/domain';
import { CalcShell, ResultPlaceholder } from './StatCard';
import { ExecutiveVerdictCard } from './ExecutiveVerdictCard';
import { StartupCapitalSection } from './StartupCapitalSection';
import { ReplacementInventorySection } from './ReplacementInventorySection';
import { numOr } from './parse';

type CreditRatio = '0' | '30' | '50' | '100' | 'custom';

const CREDIT_OPTIONS: { value: CreditRatio; label: string; hint: string }[] = [
  { value: '0', label: 'همه نقد', hint: 'کل خرید به‌صورت نقدی است و بدهی چکی ندارید.' },
  { value: '30', label: '۷۰ / ۳۰', hint: '۷۰٪ خرید نقدی و ۳۰٪ با چک انجام می‌شود.' },
  { value: '50', label: '۵۰ / ۵۰', hint: 'نصف خرید نقدی و نصف آن با چک انجام می‌شود.' },
  { value: '100', label: 'همه چک', hint: 'کل خرید به‌صورت چکی انجام می‌شود.' },
  { value: 'custom', label: 'دلخواه', hint: 'درصد خرید چکی را خودتان مشخص کنید.' }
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
    <Surface className={cn('space-y-3 p-3 sm:space-y-4 sm:p-4 md:p-5', tone === 'danger' && 'ring-1 ring-negative/30')}>
      <div className="space-y-0.5">
        <h3 className="flex items-center gap-1.5 text-xs font-bold text-ink sm:text-sm [&_svg]:h-4 [&_svg]:w-4">
          <span className={tone === 'danger' ? 'text-negative' : 'text-accent'}>{icon}</span>
          {title}
        </h3>
        {subtitle && <p className="text-[11px] leading-5 text-muted sm:text-xs">{subtitle}</p>}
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
  const [inventory, setInventory] = useState('3,000,000,000');
  const [buyRate, setBuyRate] = useState('108,800');
  const [deposit, setDeposit] = useState('2,000,000,000');
  const [rent, setRent] = useState('200,000,000');
  const [opex, setOpex] = useState('25,000,000');
  const [targetRate, setTargetRate] = useState(() => presetTargetRate(108_800, 110).toLocaleString('en-US'));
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

  // بنچمارک سرمایه و حفظ موجودی با دلار و طلا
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

  const effectiveCreditRatio =
    credit === 'custom'
      ? Math.max(0, Math.min(100, numOr(customCreditPct)))
      : Number(credit);
  const cashSharePct = 100 - effectiveCreditRatio;
  const inventoryCashPortion = (numOr(inventory) * cashSharePct) / 100;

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
        creditRatioPercent: effectiveCreditRatio,
        annualCreditCostPercent: numOr(creditCost),
        actualMonthlySales: numOr(actualSales)
      }),
    [inventory, buy, deposit, rent, opex, targetRate, margin, effectiveCreditRatio, creditCost, actualSales]
  );

  const fmtRate = (r: number) => Math.round(r).toLocaleString('en-US');
  const liveTone = live.kind === 'live' ? 'gain' : live.kind === 'stale' ? 'warn' : 'loss';
  const liveBadge = (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-field bg-surface-2 px-3.5 py-2.5">
      <span className="text-xs font-semibold text-muted">نرخ زنده تتر در برنامه</span>
      <span className="flex items-center gap-2">
        <span className="whitespace-nowrap text-sm font-bold tabular-nums text-ink">{live.rate !== null ? toman(live.rate) : '—'}</span>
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
      <Field label="سرمایه اولیه خرید کالا" hint="سرمایه در گردش؛ هزینه ثابت ماهانه نیست.">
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
        <p className="text-xs font-semibold text-muted">روش پرداخت سرمایه اولیه کالا (نقدی یا چکی)</p>
        <SegmentedControl<CreditRatio>
          label="روش خرید کالا"
          fill
          size="sm"
          value={credit}
          onChange={setCredit}
          options={CREDIT_OPTIONS.map(({ value, label }) => ({ value, label }))}
        />
        <p className="text-xs text-muted">
          {CREDIT_OPTIONS.find((o) => o.value === credit)!.hint}
          {effectiveCreditRatio > 0 && ` (${toFaDigits(cashSharePct)}٪ نقد / ${toFaDigits(effectiveCreditRatio)}٪ چک)`}
        </p>
        {credit === 'custom' && (
          <Field label="درصد خرید چکی (۰ تا ۱۰۰)" hint="مابقی به‌صورت نقدی در سرمایه در گردش ثبت می‌شود">
            <Input dir="ltr" inputMode="decimal" value={customCreditPct} onChange={(e) => setCustomCreditPct(e.target.value)} suffix="٪" />
          </Field>
        )}
        {effectiveCreditRatio > 0 && (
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

  const preservation = calcInventoryPreservation({
    initialInventoryTomans: numOr(inventory),
    usdRateAtBuy: buy || DEFAULT_LAST_YEAR_USD_RATE,
    currentUsdRate: numOr(targetRate) || DEFAULT_CURRENT_USD_RATE,
    gold18kPriceAtBuy: numOr(benchGoldBuy),
    currentGold18kPrice: numOr(benchGoldNow)
  });

  const executiveSummary = buildExecutiveEconomicSummary({
    actualMonthlySales: numOr(actualSales),
    threeTier,
    status: beStatus
  });

  const daysFa = toFaDigits(threeTier.operatingDaysPerMonth);
  const statusTone =
    beStatus.kind === 'economic_profit' || beStatus.kind === 'at_economic_be'
      ? 'gain'
      : beStatus.kind === 'cash_loss'
        ? 'loss'
        : 'warn';

  return (
    <CalcShell inputs={inputs}>
      <ExecutiveVerdictCard summary={executiveSummary} actualMonthlySales={numOr(actualSales)} />

      {/* بخش ۱: حداقل فروش لازم برای ضرر نکردن (سه سطح سربه‌سر) */}
      <ResultCard
        icon={<TrendingUp aria-hidden />}
        title="حداقل فروش لازم برای ضرر نکردن"
        subtitle="در این قسمت می‌بینید برای پوشش هزینه‌های نقدی، حسابداری و اقتصادی، حداقل چقدر باید ماهانه و روزانه فروش داشته باشید."
      >
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2">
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

        <Disclosure summary="تنظیمات تکمیلی (دستمزد پرداختی مالک، کارمزد فروش و هزینه فرصت ماهانه سرمایه)">
          <div className="space-y-3 pt-2">
            <label className="flex cursor-pointer items-center gap-2 text-xs text-muted">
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
          <div className="flex min-w-0 flex-col justify-between gap-2.5 overflow-hidden rounded-2xl border border-white/80 bg-surface-2/35 p-3 dark:border-white/10 sm:p-3.5">
            <div className="space-y-0.5">
              <p className="text-xs font-extrabold text-ink">۱. سربه‌سر نقدی (بقا)</p>
              <p className="text-[10.5px] leading-4 text-muted">پوشش هزینه‌های نقدی و جاری مغازه</p>
            </div>
            <div className="space-y-2 border-t border-divider/60 pt-2.5">
              <div>
                <span className="block text-[10px] text-muted">فروش ماهانه لازم</span>
                <span className="mt-0.5 block whitespace-nowrap text-[13px] font-extrabold tabular-nums text-ink">
                  {toman(threeTier.cash.monthlyRequiredSales)}
                </span>
              </div>
              <div>
                <span className="block text-[10px] text-muted">فروش روزانه لازم</span>
                <span className="mt-0.5 block whitespace-nowrap text-xs font-bold tabular-nums text-ink">
                  {toman(threeTier.cash.dailyRequiredSales)}
                </span>
              </div>
              {threeTier.cash.dailyRequiredOrders !== null && (
                <div>
                  <span className="block text-[10px] text-muted">سفارش روزانه لازم</span>
                  <span className="mt-0.5 block text-xs font-semibold tabular-nums text-ink">
                    {toFaDigits(threeTier.cash.dailyRequiredOrders.toFixed(1))} سفارش
                  </span>
                </div>
              )}
              <div className="border-t border-divider/50 pt-1.5 text-[10px] leading-4 text-muted">
                <p>{formatGapText(beStatus.gapToCash)}</p>
                <p className="text-subtle">مبنا: {daysFa} روز فعالیت</p>
              </div>
            </div>
          </div>

          {/* سطح ۲: حسابداری */}
          <div className="flex min-w-0 flex-col justify-between gap-2.5 overflow-hidden rounded-2xl border border-white/80 bg-surface-2/35 p-3 dark:border-white/10 sm:p-3.5">
            <div className="space-y-0.5">
              <p className="text-xs font-extrabold text-ink">۲. سربه‌سر حسابداری</p>
              <p className="text-[10.5px] leading-4 text-muted">هزینه‌های جاری + استهلاک دکور و تجهیزات</p>
            </div>
            <div className="space-y-2 border-t border-divider/60 pt-2.5">
              <div>
                <span className="block text-[10px] text-muted">فروش ماهانه لازم</span>
                <span className="mt-0.5 block whitespace-nowrap text-[13px] font-extrabold tabular-nums text-ink">
                  {toman(threeTier.accounting.monthlyRequiredSales)}
                </span>
              </div>
              <div>
                <span className="block text-[10px] text-muted">فروش روزانه لازم</span>
                <span className="mt-0.5 block whitespace-nowrap text-xs font-bold tabular-nums text-ink">
                  {toman(threeTier.accounting.dailyRequiredSales)}
                </span>
              </div>
              {threeTier.accounting.dailyRequiredOrders !== null && (
                <div>
                  <span className="block text-[10px] text-muted">سفارش روزانه لازم</span>
                  <span className="mt-0.5 block text-xs font-semibold tabular-nums text-ink">
                    {toFaDigits(threeTier.accounting.dailyRequiredOrders.toFixed(1))} سفارش
                  </span>
                </div>
              )}
              <div>
                <span className="block text-[10px] text-muted">استهلاک ماهانه</span>
                <span className="mt-0.5 block whitespace-nowrap text-xs font-semibold tabular-nums text-ink">
                  {toman(numOr(monthlyDep))}
                </span>
              </div>
              <p className="border-t border-divider/50 pt-1.5 text-[10px] leading-4 text-muted">
                {formatGapText(beStatus.gapToAccounting)}
              </p>
            </div>
          </div>

          {/* سطح ۳: اقتصادی */}
          <div className="flex min-w-0 flex-col justify-between gap-2.5 overflow-hidden rounded-2xl border border-accent/35 bg-accent/[0.04] p-3 sm:p-3.5">
            <div className="space-y-0.5">
              <p className="text-xs font-extrabold text-accent">۳. سربه‌سر اقتصادی</p>
              <p className="text-[10.5px] leading-4 text-muted">با احتساب ارزش کار مالک و هزینه فرصت</p>
            </div>
            <div className="space-y-2 border-t border-accent/20 pt-2.5">
              <div>
                <span className="block text-[10px] text-muted">فروش ماهانه لازم</span>
                <span className="mt-0.5 block whitespace-nowrap text-[13px] font-extrabold tabular-nums text-accent">
                  {toman(threeTier.economic.monthlyRequiredSales)}
                </span>
              </div>
              <div>
                <span className="block text-[10px] text-muted">فروش روزانه لازم</span>
                <span className="mt-0.5 block whitespace-nowrap text-xs font-bold tabular-nums text-ink">
                  {toman(threeTier.economic.dailyRequiredSales)}
                </span>
              </div>
              {threeTier.economic.dailyRequiredOrders !== null && (
                <div>
                  <span className="block text-[10px] text-muted">سفارش روزانه لازم</span>
                  <span className="mt-0.5 block text-xs font-semibold tabular-nums text-ink">
                    {toFaDigits(threeTier.economic.dailyRequiredOrders.toFixed(1))} سفارش
                  </span>
                </div>
              )}
              <div>
                <span className="block text-[10px] text-muted">ارزش کار مالک (افزوده)</span>
                <span className="mt-0.5 block whitespace-nowrap text-xs font-semibold tabular-nums text-ink">
                  {toman(threeTier.effectiveOwnerLaborMonthly)}
                </span>
              </div>
              {threeTier.effectiveCapitalOpportunityMonthly > 0 && (
                <div>
                  <span className="block text-[10px] text-muted">هزینه فرصت سرمایه</span>
                  <span className="mt-0.5 block whitespace-nowrap text-xs font-semibold tabular-nums text-ink">
                    {toman(threeTier.effectiveCapitalOpportunityMonthly)}
                  </span>
                </div>
              )}
              <p className="border-t border-accent/15 pt-1.5 text-[10px] leading-4 text-muted">
                {formatGapText(beStatus.gapToEconomic)}
              </p>
            </div>
          </div>
        </div>

        {/* نردبان ۵ مرحله‌ای وضعیت کل کسب‌وکار */}
        <div className="space-y-3 rounded-xl border border-divider/80 bg-surface-2/35 p-3.5 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-ink">
                وضعیت کل کسب‌وکار با فروش فعلی ({toman(numOr(actualSales))})
              </p>
              <p className="mt-0.5 text-[11px] text-muted">{beStatus.description}</p>
            </div>
            <Badge tone={statusTone}>
              {statusTone === 'gain' ? (
                <CheckCircle2 className="h-3 w-3" aria-hidden />
              ) : (
                <AlertTriangle className="h-3 w-3" aria-hidden />
              )}
              {beStatus.label}
            </Badge>
          </div>

          <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3" aria-label="پله‌های وضعیت کل کسب‌وکار">
            {[
              {
                key: 'cash_loss',
                title: 'زیان نقدی',
                range: `کمتر از ${toman(threeTier.cash.monthlyRequiredSales)}`,
                desc: 'هزینه‌های روزمره و خرید مجدد کالا پوشش داده نمی‌شوند.',
                active: beStatus.kind === 'cash_loss',
                tone: 'loss' as const
              },
              {
                key: 'cash_be',
                title: 'سربه‌سر نقدی',
                range: `کف: ${toman(threeTier.cash.monthlyRequiredSales)}`,
                desc: 'هزینه‌های نقدی پوشش داده می‌شوند.',
                active: beStatus.kind === 'at_cash_be' || beStatus.kind === 'cash_surplus_accounting_loss',
                tone: 'warn' as const
              },
              {
                key: 'accounting_be',
                title: 'سربه‌سر حسابداری',
                range: `کف: ${toman(threeTier.accounting.monthlyRequiredSales)}`,
                desc: 'استهلاک هم پوشش داده می‌شود.',
                active: beStatus.kind === 'at_accounting_be' || beStatus.kind === 'accounting_profit_economic_loss',
                tone: 'warn' as const
              },
              {
                key: 'economic_be',
                title: 'سربه‌سر اقتصادی',
                range: `کف: ${toman(threeTier.economic.monthlyRequiredSales)}`,
                desc: 'هزینه فرصت سرمایه و ارزش کار مالک نیز پوشش داده می‌شود.',
                active: beStatus.kind === 'at_economic_be',
                tone: 'neutral' as const
              },
              {
                key: 'economic_profit',
                title: 'سود اقتصادی',
                range: `بالاتر از ${toman(threeTier.economic.monthlyRequiredSales)}`,
                desc: 'مازاد فروش باید پس از کسر هزینه‌های متغیر، به سود اقتصادی مثبت تبدیل شود.',
                active: beStatus.kind === 'economic_profit',
                tone: 'gain' as const
              }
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
                    'flex min-w-0 flex-col justify-between gap-1.5 rounded-lg border p-2.5 text-[11px] transition-colors',
                    step.active ? activeClasses : 'border-divider/70 bg-card/70 opacity-85'
                  )}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-1">
                      <span className={cn('font-extrabold', step.active ? 'text-ink' : 'text-muted')}>{step.title}</span>
                      {step.active && (
                        <span className="rounded bg-card/90 px-1.5 py-0.5 text-[10px] font-bold text-ink ring-1 ring-divider/70">
                          فعلی
                        </span>
                      )}
                    </div>
                    <p className="text-[10px] leading-4 text-muted">{step.desc}</p>
                  </div>
                  <p className="border-t border-divider/50 pt-1 text-[10px] font-semibold text-ink">{step.range}</p>
                </li>
              );
            })}
          </ol>

          <p className="border-t border-divider/60 pt-2 text-[11px] leading-5 text-muted">
            سرمایه اولیه یک‌بار به‌صورت تجمیعی تحلیل می‌شود؛ پول پیش، موجودی کالا و تجهیزات هزینه ماهانه نیستند و عقب‌ماندگی تاریخی سرمایه نسبت به دلار و طلا جدا از هزینه فرصت ماهانه سرمایه محاسبه می‌شود.
          </p>
        </div>
      </ResultCard>

      {/* بخش ۲: کل سرمایه‌گذاری و هزینه راه‌اندازی + مقایسه دلار/طلا + جبران عقب‌ماندگی */}
      <StartupCapitalSection
        deposit={deposit}
        inventoryCashPortion={inventoryCashPortion}
        creditDebtTomans={r.creditDebtTomans}
        buyUsdRate={buyRate}
        currentUsdRate={benchCurrentUsd}
        onChangeCurrentUsd={setBenchCurrentUsd}
        liveUsdRate={live.rate}
        goldBuyRate={benchGoldBuy}
        onChangeGoldBuy={setBenchGoldBuy}
        goldNowRate={benchGoldNow}
        onChangeGoldNow={setBenchGoldNow}
        decorPaid={benchDecorPaid}
        onChangeDecorPaid={setBenchDecorPaid}
        decorRecoverable={benchDecorRecoverable}
        onChangeDecorRecoverable={setBenchDecorRecoverable}
        contributionMarginRatioPercent={threeTier.contributionMarginRatioPercent}
        operatingDaysPerMonth={threeTier.operatingDaysPerMonth}
        economicBreakEvenMonthlySales={threeTier.economic.monthlyRequiredSales}
      />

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
              { label: 'مانده بدهی خرید چکی', value: <span className="whitespace-nowrap tabular-nums">{toman(r.creditDebtTomans)}</span> },
              {
                label: 'بازده خالص خرید چکی پس از کسر کارمزد',
                hint: 'تفاوت رشد دلار با کارمزد خرید چکی',
                value: faPct(r.netCreditShieldRate * 100)
              },
              {
                label: 'مبلغی که تاکنون از طریق خرید چکی جبران شده',
                value: <span className="whitespace-nowrap tabular-nums text-positive">{toman(r.creditShieldTomans)}</span>
              },
              {
                label: 'مبلغ باقی‌مانده برای جبران از طریق سود فروش',
                value: <span className="whitespace-nowrap text-negative">{toman(r.uncoveredDepositLossTomans)}</span>,
                emphasis: true
              }
            ]}
          />
        </div>
        {effectiveCreditRatio > 0 && r.netCreditShieldRate === 0 && (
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
          <Metric size="lg" label="فروش ماهانه موردنیاز" value={<span className="whitespace-nowrap">{toman(r.breakEvenMonthlySales)}</span>} />
          <Metric size="lg" label="فروش روزانه موردنیاز" value={<span className="whitespace-nowrap">{toman(r.breakEvenDailySales)}</span>} sub="بر اساس ۳۰ روز" />
          <Metric label="سود ناخالص ماهانه موردنیاز" value={<span className="whitespace-nowrap">{toman(r.requiredMonthlyGrossProfit)}</span>} />
          <Metric label="هزینه ماهانه مغازه" value={<span className="whitespace-nowrap text-negative">{toman(r.monthlyFixedCosts)}</span>} />
        </MetricGrid>
        <KeyValueList
          dense
          rows={[
            {
              label: 'مازاد لازم برای جبران افت پول پیش',
              value: <span className="whitespace-nowrap text-negative">{toman(r.requiredMonthlyNetProfit)}</span>,
              emphasis: true
            },
            { label: 'مجموع اجاره و هزینه‌های یک سال', value: <span className="whitespace-nowrap text-negative">{toman(r.annualFixedCosts)}</span> },
            {
              label: 'گردش موجودی در سال',
              value: r.requiredAnnualTurnover === null ? '—' : `${toFaDigits(r.requiredAnnualTurnover.toFixed(2))} بار`
            }
          ]}
        />
        {r.breakEvenMonthlySales === null && <Notice tone="warn">درصد سود ناخالص روی فروش باید بیشتر از صفر باشد.</Notice>}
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
          </div>
        )}
      </ResultCard>

      {/* بخش تجمیعی: آیا پول فروش برای خرید مجدد کالا کافی است؟ */}
      <ReplacementInventorySection />

      {/* بخش ۶: حفظ موجودی کالا (دلار + طلای ۱۸ عیار) */}
      <ResultCard
        icon={<PackageCheck aria-hidden />}
        title="حفظ موجودی کالا؛ چقدر باید برای خرید مجدد کنار بگذارم؟"
        subtitle="محاسبه مبلغی که باید از فروش کالا کنار گذاشته شود تا بتوانید همان تعداد و مقدار کالای اولیه را با قیمت روز دوباره تهیه کنید."
      >
        <KeyValueList
          dense
          rows={[
            { label: '۱. ارزش اولیه موجودی کالا', value: toman(preservation.initialInventoryTomans) },
            {
              label: '۲. ارزش دلاری موجودی در روز خرید',
              hint: `بر اساس نرخ دلار زمان خرید (${toman(buy)})`,
              value: fmtUSD(preservation.usdAtBuy ?? 0)
            },
            {
              label: '۳. ارزش معادل امروز بر اساس دلار',
              hint: `بر اساس نرخ دلار پایان دوره (${toman(numOr(targetRate))})`,
              value: toman(preservation.usdReplacementTodayTomans),
              emphasis: true
            },
            {
              label: '۴. ارزش اولیه بر اساس طلای ۱۸ عیار',
              hint: `بر اساس قیمت خرید هر گرم (${toman(numOr(benchGoldBuy))})`,
              value: preservation.goldGramsAtBuy !== null ? `${faNum(preservation.goldGramsAtBuy, 2)} گرم` : 'نرخ طلا ثبت نشده'
            },
            {
              label: '۵. ارزش معادل امروز بر اساس طلای ۱۸ عیار',
              hint: `بر اساس قیمت امروز هر گرم (${toman(numOr(benchGoldNow))})`,
              value: preservation.goldReplacementTodayTomans !== null ? toman(preservation.goldReplacementTodayTomans) : '—'
            },
            {
              label: '۶. اختلاف ارزش جایگزینی با قیمت اولیه (مبنای دلار)',
              value: toman(preservation.usdReplacementGapTomans)
            }
          ]}
        />

        <div className="space-y-1.5 rounded-xl border border-divider/80 bg-surface-2/35 p-3.5 text-xs leading-6">
          <p className="font-bold text-ink">نحوه استفاده از درآمد فروش</p>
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
          این مبلغ سود شما نیست؛ بخشی از درآمد فروش است که برای خرید مجدد کالا و حفظ موجودی باید کنار گذاشته شود.
        </Notice>
      </ResultCard>

      <p className="flex items-center gap-1.5 text-xs text-muted">
        <Store aria-hidden className="h-3.5 w-3.5" />
        مجموع سرمایه اولیه (موجودی کالا + پول پیش) به دلار زمان خرید: {fmtUSD(r.totalInitialUSD)}
      </p>
    </CalcShell>
  );
}
