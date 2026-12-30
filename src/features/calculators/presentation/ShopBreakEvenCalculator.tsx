/**
 * ماشین‌حساب «سربه‌سر، بقا و پیش‌بینی سال آینده کسب‌وکار» — نسخه وب و PWA
 * جریان شفاف بالا به پایین:
 *   ۱. ورود اطلاعات کسب‌وکار + پیش‌بینی نرخ دلار و طلای سال آینده
 *   ۲. دریافت کامل نتایج، سه سطح سربه‌سر، تحلیل سال آینده دلار/طلا و بخش‌های تخصصی
 */
import { useMemo, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Coins,
  DollarSign,
  Layers,
  PackageCheck,
  SlidersHorizontal,
  Store,
  TrendingUp,
  Zap
} from 'lucide-react';
import { Field, Input } from '@/shared/components/ui/Input';
import { Surface } from '@/shared/components/ui/GlassCard';
import { KeyValueList } from '@/shared/components/ui/FinancialValue';
import { Notice } from '@/shared/components/ui/StateViews';
import { SegmentedControl } from '@/shared/components/ui/SegmentedControl';
import { Badge, StatusDot } from '@/shared/components/ui/Badge';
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
  presetTargetRate,
  type InventoryReplacementSummary
} from '@/features/calculators/domain';
import { ResultPlaceholder } from './StatCard';
import { ExecutiveVerdictCard, type ReplacementBreakEvenTier } from './ExecutiveVerdictCard';
import { StartupCapitalSection } from './StartupCapitalSection';
import { ReplacementInventorySection } from './ReplacementInventorySection';
import { numOr } from './parse';

type CreditRatio = '0' | '30' | '50' | '100' | 'custom';

const GROWTH_PERCENT_OPTIONS = [20, 30, 50, 70, 100, 125, 150, 175, 200] as const;

const CREDIT_OPTIONS: { value: CreditRatio; label: string }[] = [
  { value: '0', label: 'نقد' },
  { value: '30', label: '۷۰ / ۳۰' },
  { value: '50', label: '۵۰ / ۵۰' },
  { value: '100', label: 'چکی' },
  { value: 'custom', label: 'دلخواه' }
];

const CARD_CLASS =
  'rounded-2xl border border-white/85 bg-card/90 shadow-[0_1px_12px_rgba(15,23,42,0.04)] dark:border-white/10 dark:bg-card/80';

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
const faNum = (v: number, digits = 1) =>
  toFaDigits(Number(v.toFixed(digits)).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits }));

function TomanSpan({ value, className }: { value: number | null; className?: string }) {
  if (value === null || !Number.isFinite(value)) return <span className={className}>—</span>;
  const r = Math.round(value);
  const abs = toFaDigits(Math.abs(r).toLocaleString('en-US'));
  const sign = r < 0 ? '-' : '';
  return (
    <span dir="rtl" className={cn('inline-flex max-w-full flex-wrap items-baseline gap-1 tabular-nums', className)}>
      <bdi dir="ltr" className="num-ltr">{sign}{abs}</bdi>
      <span className="text-[0.76em] font-medium opacity-75">تومان</span>
    </span>
  );
}

function ApplyLiveButton({ rate, onApply }: { rate: number | null; onApply: (r: number) => void }) {
  return (
    <button
      type="button"
      disabled={rate === null}
      onClick={() => rate !== null && onApply(rate)}
      className="inline-flex shrink-0 items-center gap-1 rounded-control px-1.5 py-0.5 text-2xs font-semibold text-accent hover:bg-accent-soft disabled:opacity-40"
    >
      <Zap aria-hidden className="h-3 w-3" />
      نرخ زنده
    </button>
  );
}

function SectionHeading({
  step,
  title,
  icon
}: {
  step: string;
  title: string;
  icon: ReactNode;
}) {
  return (
    <div className="flex items-center gap-2.5 px-0.5">
      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-accent/12 text-xs font-extrabold text-accent">
        {step}
      </span>
      <h2 className="flex min-w-0 items-center gap-1.5 text-sm font-extrabold text-ink sm:text-base [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0 [&_svg]:text-accent">
        {icon}
        <span className="min-w-0 break-words">{title}</span>
      </h2>
    </div>
  );
}

function PanelCard({
  icon,
  title,
  aside,
  children,
  tone
}: {
  icon: ReactNode;
  title: string;
  aside?: ReactNode;
  children: ReactNode;
  tone?: 'danger';
}) {
  return (
    <Surface className={cn('min-w-0 space-y-3.5 p-3.5 sm:p-5', CARD_CLASS, tone === 'danger' && 'ring-1 ring-negative/30')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex min-w-0 items-center gap-2 text-sm font-extrabold text-ink [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0">
          <span className={tone === 'danger' ? 'text-negative' : 'text-accent'}>{icon}</span>
          <span className="min-w-0 break-words leading-snug">{title}</span>
        </h3>
        {aside}
      </div>
      {children}
    </Surface>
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
  const goldQuery = useGold();

  const liveGold18k = useMemo(() => {
    const d = goldQuery.data;
    if (!d) return null;
    if (d.bazaar && d.bazaar > 0) return Math.round(d.bazaar);
    const mids = d.rows.map((r) => (r.buy + r.sell) / 2).filter((v) => v > 0);
    const m = median(mids);
    return m && m > 0 ? Math.round(m) : null;
  }, [goldQuery.data]);

  // گام ۱: ورودی‌های اصلی کسب‌وکار
  const [inventory, setInventory] = useState('3,000,000,000');
  const [deposit, setDeposit] = useState('2,000,000,000');
  const [rent, setRent] = useState('200,000,000');
  const [opex, setOpex] = useState('25,000,000');
  const [margin, setMargin] = useState('30');
  const [actualSales, setActualSales] = useState('800,000,000');

  // نرخ خرید و پیش‌بینی سال آینده (دلار و طلا)
  const [buyRate, setBuyRate] = useState('');
  const [usdGrowthPct, setUsdGrowthPct] = useState<number>(30);
  const [customNextYearUsd, setCustomNextYearUsd] = useState('');

  const [benchGoldBuy, setBenchGoldBuy] = useState('');
  const [goldGrowthPct, setGoldGrowthPct] = useState<number>(30);
  const [customNextYearGold, setCustomNextYearGold] = useState('');

  // روش پرداخت خرید کالا
  const [credit, setCredit] = useState<CreditRatio>('0');
  const [customCreditPct, setCustomCreditPct] = useState('30');
  const [creditCost, setCreditCost] = useState('42');

  // تنظیمات تکمیلی (بسته به‌صورت پیش‌فرض)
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

  // بنچمارک سرمایه‌گذاری اولیه
  const [benchCurrentUsdOverride, setBenchCurrentUsdOverride] = useState('');
  const [benchGoldNowOverride, setBenchGoldNowOverride] = useState('');
  const [benchDecorPaid, setBenchDecorPaid] = useState('200,000,000');
  const [benchDecorRecoverable, setBenchDecorRecoverable] = useState('60,000,000');
  const [replacementSummary, setReplacementSummary] = useState<InventoryReplacementSummary | null>(null);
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

  // نرخ‌های مؤثر امروز و خرید
  const effectiveCurrentUsd = numOr(benchCurrentUsdOverride) > 0 ? numOr(benchCurrentUsdOverride) : (live.rate ?? 0);
  const effectiveCurrentGold = numOr(benchGoldNowOverride) > 0 ? numOr(benchGoldNowOverride) : (liveGold18k ?? 0);

  const effectiveBuyUsd = numOr(buyRate) > 0 ? numOr(buyRate) : effectiveCurrentUsd;
  const effectiveBuyGold = numOr(benchGoldBuy) > 0 ? numOr(benchGoldBuy) : effectiveCurrentGold;

  // نرخ‌های پیش‌بینی‌شده سال آینده (دلار و طلا)
  const nextYearUsdRate =
    numOr(customNextYearUsd) > 0
      ? numOr(customNextYearUsd)
      : effectiveBuyUsd > 0
        ? presetTargetRate(effectiveBuyUsd, usdGrowthPct)
        : 0;

  const nextYearGoldRate =
    numOr(customNextYearGold) > 0
      ? numOr(customNextYearGold)
      : effectiveBuyGold > 0
        ? presetTargetRate(effectiveBuyGold, goldGrowthPct)
        : 0;

  const effectiveUsdGrowthLabel =
    effectiveBuyUsd > 0 && nextYearUsdRate > 0
      ? ((nextYearUsdRate - effectiveBuyUsd) / effectiveBuyUsd) * 100
      : usdGrowthPct;

  const effectiveGoldGrowthLabel =
    effectiveBuyGold > 0 && nextYearGoldRate > 0
      ? ((nextYearGoldRate - effectiveBuyGold) / effectiveBuyGold) * 100
      : goldGrowthPct;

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
        targetExchangeRate: nextYearUsdRate,
        grossMarginPercent: numOr(margin),
        creditRatioPercent: effectiveCreditRatio,
        annualCreditCostPercent: numOr(creditCost),
        actualMonthlySales: numOr(actualSales)
      }),
    [inventory, effectiveBuyUsd, deposit, rent, opex, nextYearUsdRate, margin, effectiveCreditRatio, creditCost, actualSales]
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
    currentUsdRate: nextYearUsdRate,
    gold18kPriceAtBuy: effectiveBuyGold,
    currentGold18kPrice: nextYearGoldRate
  });

  // محاسبه پیش‌بینی طلای سال آینده برای کل سرمایه (کالا + پول پیش)
  const totalBaseCapital = numOr(inventory) + numOr(deposit);
  const capitalGoldGrams = effectiveBuyGold > 0 ? totalBaseCapital / effectiveBuyGold : null;
  const capitalGoldNextYearTomans = capitalGoldGrams !== null && nextYearGoldRate > 0 ? capitalGoldGrams * nextYearGoldRate : null;
  const goldCapitalGapTomans =
    capitalGoldNextYearTomans !== null ? Math.max(0, capitalGoldNextYearTomans - totalBaseCapital) : null;
  const goldMonthlyProfitNeeded = goldCapitalGapTomans !== null ? goldCapitalGapTomans / 12 : null;

  // محاسبه پله ۴: سربه‌سر اقتصادی + خرید مجدد کالا (بدون دوباره‌شماری)
  const cmRatio = threeTier.contributionMarginRatioPercent / 100;
  const opDays = threeTier.operatingDaysPerMonth || DEFAULT_OPERATING_DAYS_PER_MONTH;
  const macroAnnualInventoryGap =
    preservation.usdReplacementTodayTomans !== null
      ? Math.max(0, preservation.usdReplacementTodayTomans - numOr(inventory))
      : 0;
  const hasItemReplacement = replacementSummary !== null && replacementSummary.items.length > 0;
  const monthlyRestockShortfall = hasItemReplacement
    ? Math.max(0, -replacementSummary.totalRestockCapitalGap)
    : macroAnnualInventoryGap / 12;
  const extraSalesForRestock = cmRatio > 0 ? monthlyRestockShortfall / cmRatio : null;
  const economicWithReplacementMonthly =
    threeTier.economic.monthlyRequiredSales !== null && extraSalesForRestock !== null
      ? threeTier.economic.monthlyRequiredSales + extraSalesForRestock
      : threeTier.economic.monthlyRequiredSales;
  const economicWithReplacementDaily =
    economicWithReplacementMonthly !== null ? economicWithReplacementMonthly / opDays : null;

  const replacementTier: ReplacementBreakEvenTier = {
    monthlyRequiredSales: economicWithReplacementMonthly,
    dailyRequiredSales: economicWithReplacementDaily,
    monthlyRestockShortfall,
    sourceLabel: hasItemReplacement
      ? 'بر اساس کسری واقعی ثبت‌شده در بخش خرید مجدد کالا'
      : 'برآورد ماهانه بر اساس پیش‌بینی دلار سال آینده',
    isItemBased: hasItemReplacement
  };

  // فروش ماهانه لازم برای هم‌پایی با طلای سال آینده (روی سربه‌سر اقتصادی)
  const goldNextYearMonthlySales =
    threeTier.economic.monthlyRequiredSales !== null && goldMonthlyProfitNeeded !== null && cmRatio > 0
      ? threeTier.economic.monthlyRequiredSales + goldMonthlyProfitNeeded / cmRatio
      : null;
  const goldNextYearDailySales = goldNextYearMonthlySales !== null ? goldNextYearMonthlySales / opDays : null;

  const liveTone = live.kind === 'live' ? 'gain' : live.kind === 'stale' ? 'warn' : 'loss';
  const markupEq = marginToMarkupPercent(numOr(margin));

  return (
    <div className="space-y-5">
      {/* نوار نرخ‌های زنده بازار */}
      <div className={cn('grid grid-cols-1 gap-2.5 p-3 sm:grid-cols-2 sm:p-3.5', CARD_CLASS)}>
        <div className="flex min-w-0 items-center justify-between gap-2">
          <span className="text-xs font-semibold text-muted">دلار / تتر زنده</span>
          <span className="flex shrink-0 items-center gap-2">
            <TomanSpan value={live.rate} className="text-sm font-extrabold text-ink" />
            <StatusDot
              tone={liveTone}
              pulse={live.kind === 'live'}
              label={live.kind === 'live' ? 'زنده' : live.kind === 'stale' ? fmtRelativeAge(live.fetchedAt) : 'نامشخص'}
            />
          </span>
        </div>
        <div className="flex min-w-0 items-center justify-between gap-2 border-t border-divider/60 pt-2.5 sm:border-s sm:border-t-0 sm:ps-3.5 sm:pt-0">
          <span className="text-xs font-semibold text-muted">طلای ۱۸ عیار زنده (گرم)</span>
          <span className="flex shrink-0 items-center gap-2">
            <TomanSpan value={liveGold18k} className="text-sm font-extrabold text-ink" />
            {liveGold18k !== null && <StatusDot tone="gain" pulse label="زنده" />}
          </span>
        </div>
      </div>

      {/* ================= گام ۱: ورود داده‌های کسب‌وکار ================= */}
      <div className="space-y-3">
        <SectionHeading step="۱" title="داده‌های کسب‌وکار و پیش‌بینی سال آینده" icon={<Store aria-hidden />} />

        <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
          {/* کارت ۱: سرمایه، هزینه‌ها و فروش */}
          <PanelCard icon={<Store aria-hidden />} title="سرمایه، فروش و هزینه‌های ماهانه">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="سرمایه اولیه خرید کالا">
                <TomanInput value={inventory} onChange={setInventory} />
              </Field>
              <Field label="ودیعه / پول پیش مغازه">
                <TomanInput value={deposit} onChange={setDeposit} />
              </Field>
              <Field label="اجاره ماهانه">
                <TomanInput value={rent} onChange={setRent} />
              </Field>
              <Field label="سایر هزینه‌های جاری ماهانه">
                <TomanInput value={opex} onChange={setOpex} />
              </Field>
              <Field label="فروش فعلی ماهانه">
                <TomanInput value={actualSales} onChange={setActualSales} />
              </Field>
              <Field
                label="درصد سود ناخالص فروش"
                labelAside={
                  markupEq !== null ? (
                    <span className="text-2xs font-medium text-subtle">روی خرید: {faPct(markupEq, 0)}</span>
                  ) : undefined
                }
              >
                <Input dir="ltr" inputMode="decimal" value={margin} onChange={(e) => setMargin(e.target.value)} suffix="٪" />
              </Field>
            </div>

            <div className="space-y-2 border-t border-divider/60 pt-3">
              <p className="text-xs font-semibold text-muted">روش پرداخت خرید کالا</p>
              <SegmentedControl<CreditRatio>
                label="روش خرید کالا"
                fill
                size="sm"
                value={credit}
                onChange={setCredit}
                options={CREDIT_OPTIONS}
              />
              {credit === 'custom' && (
                <Field label="درصد خرید چکی (۰ تا ۱۰۰)">
                  <Input dir="ltr" inputMode="decimal" value={customCreditPct} onChange={(e) => setCustomCreditPct(e.target.value)} suffix="٪" />
                </Field>
              )}
              {effectiveCreditRatio > 0 && (
                <Field label="کارمزد سالانه خرید چکی">
                  <Input dir="ltr" inputMode="decimal" value={creditCost} onChange={(e) => setCreditCost(e.target.value)} suffix="٪" />
                </Field>
              )}
            </div>
          </PanelCard>

          {/* کارت ۲: نرخ خرید و پیش‌بینی دلار و طلا سال آینده */}
          <PanelCard icon={<TrendingUp aria-hidden />} title="پیش‌بینی نرخ دلار و طلا (سال آینده)">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field
                label="دلار زمان خرید (مبنا)"
                labelAside={<ApplyLiveButton rate={live.rate} onApply={(r) => setBuyRate(fmtRate(r))} />}
              >
                <TomanInput
                  value={buyRate}
                  placeholder={live.rate !== null ? fmtRate(live.rate) : 'نرخ دلار'}
                  onChange={setBuyRate}
                />
              </Field>
              <Field
                label="طلای ۱۸ زمان خرید (گرم)"
                labelAside={<ApplyLiveButton rate={liveGold18k} onApply={(r) => setBenchGoldBuy(fmtRate(r))} />}
              >
                <TomanInput
                  value={benchGoldBuy}
                  placeholder={liveGold18k !== null ? fmtRate(liveGold18k) : 'نرخ طلا'}
                  onChange={setBenchGoldBuy}
                />
              </Field>
            </div>

            {/* پیش‌بینی دلار سال آینده */}
            <div className="space-y-2 rounded-xl border border-divider/70 bg-surface-2/40 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-bold text-ink">
                  <DollarSign className="h-3.5 w-3.5 text-accent" aria-hidden />
                  دلار سال آینده
                </span>
                <span className="rounded-lg bg-accent/12 px-2 py-0.5 text-xs font-extrabold text-accent">
                  <TomanSpan value={nextYearUsdRate || null} />
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="درصد رشد دلار سال آینده">
                {GROWTH_PERCENT_OPTIONS.map((p) => {
                  const active = customNextYearUsd === '' && usdGrowthPct === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => {
                        setCustomNextYearUsd('');
                        setUsdGrowthPct(p);
                      }}
                      className={cn(
                        'h-8 rounded-lg border px-2 text-xs font-bold transition-colors',
                        active
                          ? 'border-accent bg-accent text-on-accent shadow-sm'
                          : 'border-divider/80 bg-card text-muted hover:border-accent/40 hover:text-ink'
                      )}
                    >
                      +{toFaDigits(p)}٪
                    </button>
                  );
                })}
              </div>
              <Input
                dir="ltr"
                inputMode="numeric"
                value={customNextYearUsd}
                placeholder="یا وارد کردن نرخ دلخواه دلار سال آینده..."
                onChange={(e) => setCustomNextYearUsd(groupDigits(e.target.value))}
                suffix="تومان"
                className="h-9 text-xs"
              />
            </div>

            {/* پیش‌بینی طلای ۱۸ عیار سال آینده */}
            <div className="space-y-2 rounded-xl border border-gold/30 bg-gold/[0.05] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-xs font-bold text-ink">
                  <Coins className="h-3.5 w-3.5 text-gold-text" aria-hidden />
                  طلای ۱۸ عیار سال آینده (گرم)
                </span>
                <span className="rounded-lg bg-gold/15 px-2 py-0.5 text-xs font-extrabold text-gold-text">
                  <TomanSpan value={nextYearGoldRate || null} />
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="درصد رشد طلا سال آینده">
                {GROWTH_PERCENT_OPTIONS.map((p) => {
                  const active = customNextYearGold === '' && goldGrowthPct === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => {
                        setCustomNextYearGold('');
                        setGoldGrowthPct(p);
                      }}
                      className={cn(
                        'h-8 rounded-lg border px-2 text-xs font-bold transition-colors',
                        active
                          ? 'border-gold bg-gold text-white shadow-sm'
                          : 'border-divider/80 bg-card text-muted hover:border-gold/50 hover:text-ink'
                      )}
                    >
                      +{toFaDigits(p)}٪
                    </button>
                  );
                })}
              </div>
              <Input
                dir="ltr"
                inputMode="numeric"
                value={customNextYearGold}
                placeholder="یا وارد کردن نرخ دلخواه طلای سال آینده..."
                onChange={(e) => setCustomNextYearGold(groupDigits(e.target.value))}
                suffix="تومان"
                className="h-9 text-xs"
              />
            </div>
          </PanelCard>
        </div>

        {/* تنظیمات پیشرفته (جمع‌شونده تا فرم اصلی شلوغ نشود) */}
        <Surface className={cn('px-3.5 py-2 sm:px-5', CARD_CLASS)}>
          <Disclosure summary="تنظیمات تکمیلی (استهلاک، ارزش کار مالک، روزهای کاری و هزینه فرصت)">
            <div className="space-y-3 pt-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="استهلاک ماهانه دکور">
                  <TomanInput value={monthlyDep} onChange={setMonthlyDep} />
                </Field>
                <Field label="ارزش کار مالک (ماهانه)">
                  <TomanInput value={ownerLabor} onChange={setOwnerLabor} />
                </Field>
                <Field label="روزهای کاری در ماه">
                  <Input dir="ltr" inputMode="numeric" value={operatingDays} onChange={(e) => setOperatingDays(groupDigits(e.target.value))} suffix="روز" />
                </Field>
                <Field label="میانگین هر سفارش">
                  <TomanInput value={avgOrderVal} onChange={setAvgOrderVal} placeholder="اختیاری" />
                </Field>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-xs text-muted">
                <input
                  type="checkbox"
                  checked={ownerIncluded}
                  onChange={(e) => setOwnerIncluded(e.target.checked)}
                  className="h-4 w-4 rounded border-divider accent-accent"
                />
                حقوق مالک در هزینه‌های جاری ماهانه لحاظ شده است
              </label>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {!ownerIncluded && (
                  <Field label="حقوق پرداختی مالک">
                    <TomanInput value={ownerPaidInFixed} onChange={setOwnerPaidInFixed} />
                  </Field>
                )}
                <Field label="کارمزد متغیر فروش (٪)">
                  <Input dir="ltr" inputMode="decimal" value={variableSalesPct} onChange={(e) => setVariableSalesPct(e.target.value)} suffix="٪" />
                </Field>
                <Field label="هزینه فرصت پول پیش (ماه)">
                  <TomanInput value={depositOppMonthly} onChange={setDepositOppMonthly} />
                </Field>
                <Field label="هزینه فرصت تجهیزات (ماه)">
                  <TomanInput value={equipmentOppMonthly} onChange={setEquipmentOppMonthly} />
                </Field>
                <Field label="هزینه فرصت موجودی (ماه)">
                  <TomanInput value={inventoryOppMonthly} onChange={setInventoryOppMonthly} />
                </Field>
              </div>
            </div>
          </Disclosure>
        </Surface>
      </div>

      {/* ================= گام ۲: نتایج و تحلیل کامل ================= */}
      <div className="space-y-3.5">
        <SectionHeading step="۲" title="نتایج تحلیل و پیش‌بینی سال آینده" icon={<SlidersHorizontal aria-hidden />} />

        {!result ? (
          <ResultPlaceholder>
            <p className="text-sm leading-6">برای نمایش نتایج، نرخ دلار زمان خرید را وارد کنید یا منتظر دریافت نرخ زنده بمانید.</p>
          </ResultPlaceholder>
        ) : (() => {
          const r = result;
          const s = r.stress;
          const marginPct = Math.max(0, Math.min(100, numOr(margin)));
          const restockAmount = (numOr(actualSales) * Math.max(0, 100 - marginPct)) / 100;
          const operatingGap = s.actualMonthlyGrossProfit - r.monthlyFixedCosts;

          const actualSalesVal = numOr(actualSales);
          const usdAnnualTotalGap = Math.max(0, r.depositLossTomans - r.creditShieldTomans + macroAnnualInventoryGap);
          const usdNextYearFullMonthly =
            threeTier.economic.monthlyRequiredSales !== null && cmRatio > 0
              ? threeTier.economic.monthlyRequiredSales + usdAnnualTotalGap / 12 / cmRatio
              : r.breakEvenMonthlySales;
          const usdNextYearFullDaily = usdNextYearFullMonthly !== null ? usdNextYearFullMonthly / opDays : null;

          const scenarioRows = [
            {
              key: 'current',
              badge: 'فعلی',
              title: 'وضعیت فعلی مغازه',
              desc: `فروش واقعی فعلی شما با سود ناخالص ${faPct(marginPct, 0)}`,
              monthly: actualSalesVal,
              daily: actualSalesVal / opDays,
              isCurrent: true,
              accent: 'neutral' as const
            },
            {
              key: 'cash',
              badge: 'پله ۱',
              title: 'سربه‌سر نقدی',
              desc: 'فقط پوشش اجاره و هزینه‌های جاری ماهانه (بدون استهلاک و دستمزد مالک)',
              monthly: threeTier.cash.monthlyRequiredSales,
              daily: threeTier.cash.dailyRequiredSales,
              isCurrent: false,
              accent: 'default' as const
            },
            {
              key: 'accounting',
              badge: 'پله ۲',
              title: 'سربه‌سر حسابداری',
              desc: 'پوشش هزینه‌های جاری + استهلاک ماهانه دکور و تجهیزات',
              monthly: threeTier.accounting.monthlyRequiredSales,
              daily: threeTier.accounting.dailyRequiredSales,
              isCurrent: false,
              accent: 'default' as const
            },
            {
              key: 'economic',
              badge: 'پله ۳',
              title: 'سربه‌سر اقتصادی',
              desc: 'پوشش کامل هزینه‌ها + ارزش کار مالک و هزینه فرصت سرمایه',
              monthly: threeTier.economic.monthlyRequiredSales,
              daily: threeTier.economic.dailyRequiredSales,
              isCurrent: false,
              accent: 'accent' as const
            },
            {
              key: 'economic_replacement',
              badge: 'پله ۴ · امن',
              title: 'سربه‌سر اقتصادی + خرید مجدد کالا',
              desc: hasItemReplacement
                ? 'حفظ واقعی موجودی قفسه با کسری ثبت‌شده در بخش خرید مجدد کالا'
                : 'حفظ واقعی موجودی قفسه با برآورد تورم خرید مجدد دلار سال آینده',
              monthly: economicWithReplacementMonthly,
              daily: economicWithReplacementDaily,
              isCurrent: false,
              accent: 'gold' as const
            },
            {
              key: 'usd_next_year',
              badge: `دلار ${effectiveUsdGrowthLabel >= 0 ? `+${faPct(effectiveUsdGrowthLabel, 0)}` : faPct(effectiveUsdGrowthLabel, 0)}`,
              title: 'هم‌پای دلار سال آینده',
              desc: `سربه‌سر اقتصادی + حفظ قدرت خرید کالا و پول پیش با دلار ${toman(nextYearUsdRate)}`,
              monthly: usdNextYearFullMonthly,
              daily: usdNextYearFullDaily,
              isCurrent: false,
              accent: 'accent' as const
            },
            {
              key: 'gold_next_year',
              badge: `طلا ${effectiveGoldGrowthLabel >= 0 ? `+${faPct(effectiveGoldGrowthLabel, 0)}` : faPct(effectiveGoldGrowthLabel, 0)}`,
              title: 'هم‌پای طلای ۱۸ عیار سال آینده',
              desc: `سربه‌سر اقتصادی + حفظ ارزش طلایی کل سرمایه با طلای ${toman(nextYearGoldRate)}`,
              monthly: goldNextYearMonthlySales,
              daily: goldNextYearDailySales,
              isCurrent: false,
              accent: 'gold' as const
            }
          ];

          return (
            <div className="space-y-3.5">
              {/* کارت ۱: جمع‌بندی اجرایی و ۴ پله سربه‌سر همراه با خرید مجدد */}
              <ExecutiveVerdictCard
                summary={executiveSummary}
                actualMonthlySales={actualSalesVal}
                replacementTier={replacementTier}
              />

              {/* کارت ۲: تجمیع یک‌جای تمام سناریوها با توضیح مختصر (وب: جدول، PWA: کارت‌های منظم) */}
              <PanelCard
                icon={<Layers aria-hidden />}
                title="تجمیع نهایی سناریوها در یک نگاه"
                aside={
                  <Badge tone="neutral">
                    {toFaDigits(scenarioRows.length)} سناریو
                  </Badge>
                }
              >
                {/* نسخه وب / دسکتاپ */}
                <div className="hidden overflow-x-auto rounded-xl border border-divider/75 md:block">
                  <table className="w-full border-collapse text-right text-xs">
                    <thead>
                      <tr className="border-b border-divider/75 bg-surface-2/60 text-muted">
                        <th className="px-3 py-2.5 font-bold">سناریو و توضیح</th>
                        <th className="px-3 py-2.5 font-bold">فروش ماهانه لازم</th>
                        <th className="px-3 py-2.5 font-bold">فروش روزانه</th>
                        <th className="px-3 py-2.5 font-bold">اختلاف با فروش فعلی</th>
                        <th className="px-3 py-2.5 font-bold">وضعیت</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-divider/60">
                      {scenarioRows.map((row) => {
                        const diff = row.monthly !== null ? actualSalesVal - row.monthly : null;
                        const met = diff !== null && diff >= 0;
                        return (
                          <tr
                            key={row.key}
                            className={cn(
                              'transition-colors',
                              row.key === 'economic_replacement'
                                ? 'bg-gold/[0.06]'
                                : row.isCurrent
                                  ? 'bg-accent/[0.04]'
                                  : 'bg-card/50 hover:bg-surface-2/40'
                            )}
                          >
                            <td className="px-3 py-2.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={cn(
                                    'rounded-md px-1.5 py-0.5 text-2xs font-extrabold',
                                    row.accent === 'gold'
                                      ? 'bg-gold/15 text-gold-text'
                                      : row.accent === 'accent'
                                        ? 'bg-accent/12 text-accent'
                                        : 'bg-surface-2 text-muted ring-1 ring-divider/70'
                                  )}
                                >
                                  {row.badge}
                                </span>
                                <span className="font-extrabold text-ink">{row.title}</span>
                              </div>
                              <p className="mt-0.5 text-2xs leading-4.5 text-muted">{row.desc}</p>
                            </td>
                            <td className="whitespace-nowrap px-3 py-2.5 font-extrabold text-ink">
                              <TomanSpan value={row.monthly} />
                            </td>
                            <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-muted">
                              <TomanSpan value={row.daily} />
                            </td>
                            <td className="whitespace-nowrap px-3 py-2.5 font-bold">
                              {row.isCurrent ? (
                                <span className="text-muted">مبنای مقایسه</span>
                              ) : diff === null ? (
                                <span className="text-muted">—</span>
                              ) : met ? (
                                <span className="text-positive">
                                  +<TomanSpan value={diff} />
                                </span>
                              ) : (
                                <span className="text-negative">
                                  -<TomanSpan value={Math.abs(diff)} />
                                </span>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-3 py-2.5">
                              {row.isCurrent ? (
                                <Badge tone="neutral">فروش فعلی</Badge>
                              ) : diff === null ? (
                                <span className="text-muted">—</span>
                              ) : met ? (
                                <Badge tone="gain">
                                  <CheckCircle2 className="h-3 w-3" aria-hidden />
                                  تأمین شده
                                </Badge>
                              ) : (
                                <Badge tone="loss">
                                  <AlertTriangle className="h-3 w-3" aria-hidden />
                                  کسری فروش
                                </Badge>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* نسخه موبایل و PWA */}
                <div className="space-y-2 md:hidden">
                  {scenarioRows.map((row) => {
                    const diff = row.monthly !== null ? actualSalesVal - row.monthly : null;
                    const met = diff !== null && diff >= 0;
                    return (
                      <div
                        key={row.key}
                        className={cn(
                          'space-y-2 rounded-xl border p-3',
                          row.key === 'economic_replacement'
                            ? 'border-gold/40 bg-gold/[0.06]'
                            : row.isCurrent
                              ? 'border-accent/35 bg-accent/[0.04]'
                              : 'border-divider/75 bg-surface-2/35'
                        )}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                            <span
                              className={cn(
                                'rounded-md px-1.5 py-0.5 text-2xs font-extrabold',
                                row.accent === 'gold'
                                  ? 'bg-gold/15 text-gold-text'
                                  : row.accent === 'accent'
                                    ? 'bg-accent/12 text-accent'
                                    : 'bg-card text-muted ring-1 ring-divider/70'
                              )}
                            >
                              {row.badge}
                            </span>
                            <span className="text-xs font-extrabold text-ink">{row.title}</span>
                          </div>
                          {!row.isCurrent && diff !== null && (
                            <Badge tone={met ? 'gain' : 'loss'} className="shrink-0">
                              {met ? 'تأمین شده' : 'کسری فروش'}
                            </Badge>
                          )}
                        </div>
                        <p className="text-2xs leading-4.5 text-muted">{row.desc}</p>
                        <div className="grid grid-cols-2 gap-2 border-t border-divider/55 pt-2 text-xs">
                          <div className="min-w-0">
                            <p className="text-2xs text-muted">فروش ماهانه</p>
                            <p className="font-extrabold text-ink">
                              <TomanSpan value={row.monthly} />
                            </p>
                          </div>
                          <div className="min-w-0">
                            <p className="text-2xs text-muted">
                              {row.isCurrent ? 'فروش روزانه' : 'اختلاف با فعلی'}
                            </p>
                            {row.isCurrent ? (
                              <p className="font-bold text-ink">
                                <TomanSpan value={row.daily} />
                              </p>
                            ) : diff === null ? (
                              <p className="text-muted">—</p>
                            ) : (
                              <p className={cn('font-extrabold', met ? 'text-positive' : 'text-negative')}>
                                {met ? '+' : '-'}
                                <TomanSpan value={Math.abs(diff)} />
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </PanelCard>

              {/* کارت ۳: تحلیل پیش‌بینی دلار و طلا سال آینده */}
              <PanelCard
                icon={<TrendingUp aria-hidden />}
                title="تأثیر پیش‌بینی دلار و طلای سال آینده روی کسب‌وکار"
                aside={
                  <Badge tone={s.meetsBreakEven ? 'gain' : 'loss'}>
                    {s.meetsBreakEven ? (
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                    ) : (
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
                    )}
                    {s.meetsBreakEven ? 'فروش فعلی کافی است' : 'نیاز به افزایش فروش'}
                  </Badge>
                }
              >
                <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                  {/* ستون دلار سال آینده */}
                  <div className="min-w-0 space-y-2.5 rounded-xl border border-accent/25 bg-accent/[0.03] p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-divider/60 pb-2">
                      <span className="flex items-center gap-1.5 text-xs font-extrabold text-accent">
                        <DollarSign className="h-4 w-4 shrink-0" aria-hidden />
                        سناریوی دلار سال آینده
                      </span>
                      <Badge tone="brand">
                        {effectiveUsdGrowthLabel >= 0 ? `+${faPct(effectiveUsdGrowthLabel, 0)}` : faPct(effectiveUsdGrowthLabel, 0)}
                      </Badge>
                    </div>
                    <KeyValueList
                      dense
                      rows={[
                        { label: 'نرخ دلار سال آینده', value: <TomanSpan value={nextYearUsdRate} className="text-accent" />, emphasis: true },
                        { label: 'ارزش دلاری پول پیش (امروز)', value: fmtUSD(r.depositUSD) },
                        { label: 'ارزش دلاری پول پیش (سال آینده)', value: fmtUSD(r.depositEndUSD) },
                        { label: 'افت قدرت خرید پول پیش', value: <TomanSpan value={r.depositLossTomans} className="text-negative" /> },
                        { label: 'جایگزینی موجودی کالا با دلار هدف', value: <TomanSpan value={preservation.usdReplacementTodayTomans} /> },
                        ...(r.creditDebtTomans > 0
                          ? [{ label: 'جبران‌شده با خرید چکی', value: <TomanSpan value={r.creditShieldTomans} className="text-positive" /> }]
                          : []),
                        {
                          label: 'حداقل فروش ماهانه (با جبران پول پیش)',
                          value: <TomanSpan value={r.breakEvenMonthlySales} className="text-ink" />,
                          emphasis: true
                        }
                      ]}
                    />
                  </div>

                  {/* ستون طلای ۱۸ عیار سال آینده */}
                  <div className="min-w-0 space-y-2.5 rounded-xl border border-gold/30 bg-gold/[0.04] p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-divider/60 pb-2">
                      <span className="flex items-center gap-1.5 text-xs font-extrabold text-gold-text">
                        <Coins className="h-4 w-4 shrink-0" aria-hidden />
                        سناریوی طلای ۱۸ عیار سال آینده
                      </span>
                      <Badge tone="gold">
                        {effectiveGoldGrowthLabel >= 0 ? `+${faPct(effectiveGoldGrowthLabel, 0)}` : faPct(effectiveGoldGrowthLabel, 0)}
                      </Badge>
                    </div>
                    <KeyValueList
                      dense
                      rows={[
                        { label: 'نرخ هر گرم طلای ۱۸ سال آینده', value: <TomanSpan value={nextYearGoldRate || null} className="text-gold-text" />, emphasis: true },
                        {
                          label: 'معادل طلای کل سرمایه (کالا + پیش)',
                          value: capitalGoldGrams !== null ? `${faNum(capitalGoldGrams, 1)} گرم` : '—'
                        },
                        {
                          label: 'ارزش تومانی معادل طلا سال آینده',
                          value: <TomanSpan value={capitalGoldNextYearTomans} />
                        },
                        {
                          label: 'جایگزینی موجودی کالا بر پایه طلا',
                          value: <TomanSpan value={preservation.goldReplacementTodayTomans} />
                        },
                        {
                          label: 'رشد لازم برای هم‌پایی با طلا',
                          value: <TomanSpan value={goldCapitalGapTomans} className="text-negative" />
                        },
                        {
                          label: 'سود ماهانه اضافه برای حفظ ارزش طلایی',
                          value: <TomanSpan value={goldMonthlyProfitNeeded} className="text-gold-text" />
                        },
                        {
                          label: 'حداقل فروش ماهانه (هم‌پای طلا)',
                          value: <TomanSpan value={goldNextYearMonthlySales} className="text-ink" />,
                          emphasis: true
                        }
                      ]}
                    />
                  </div>
                </div>

                {!s.meetsBreakEven && (
                  <Notice tone="warn" title={operatingGap < 0 ? `کسری عملیاتی ماهانه: ${toman(Math.abs(operatingGap))}` : 'فروش فعلی برای پوشش افت ارزش پول پیش کافی نیست'}>
                    فاصله سود ناخالص فعلی تا هدف سال آینده: <strong>{toman(s.monthlyShortfallTomans)}</strong> در ماه ({fmtUSD(s.monthlyShortfallUSD)}).
                    {s.chequeRisk && ` مانده بدهی چکی شما ${toman(r.creditDebtTomans)} است.`}
                  </Notice>
                )}
              </PanelCard>

              {/* کارت ۳: جریان نقدی فروش فعلی و سهم خرید مجدد */}
              <PanelCard icon={<PackageCheck aria-hidden />} title="تفکیک فروش فعلی و خرید مجدد کالا">
                <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
                  <div className="min-w-0 rounded-xl border border-divider/70 bg-surface-2/40 p-3">
                    <p className="text-xs font-semibold text-muted">فروش ماهانه فعلی</p>
                    <p className="mt-1 text-sm font-extrabold text-ink"><TomanSpan value={numOr(actualSales)} /></p>
                  </div>
                  <div className="min-w-0 rounded-xl border border-divider/70 bg-surface-2/40 p-3">
                    <p className="text-xs font-semibold text-muted">سهم خرید مجدد کالا</p>
                    <p className="mt-1 text-sm font-extrabold text-ink"><TomanSpan value={restockAmount} /></p>
                  </div>
                  <div className="min-w-0 rounded-xl border border-divider/70 bg-surface-2/40 p-3">
                    <p className="text-xs font-semibold text-muted">سود ناخالص ماهانه</p>
                    <p className="mt-1 text-sm font-extrabold text-positive"><TomanSpan value={s.actualMonthlyGrossProfit} /></p>
                  </div>
                  <div className="min-w-0 rounded-xl border border-divider/70 bg-surface-2/40 p-3">
                    <p className="text-xs font-semibold text-muted">کل هزینه ثابت ماهانه</p>
                    <p className="mt-1 text-sm font-extrabold text-negative"><TomanSpan value={r.monthlyFixedCosts} /></p>
                  </div>
                </div>

                {/* پله‌های وضعیت ۵ مرحله‌ای (فشرده و تمیز) */}
                <ol className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5" aria-label="پله‌های وضعیت کسب‌وکار">
                  {[
                    { key: 'cash_loss', title: 'زیان نقدی', range: `< ${toman(threeTier.cash.monthlyRequiredSales)}`, active: beStatus.kind === 'cash_loss', tone: 'loss' as const },
                    { key: 'cash_be', title: 'سربه‌سر نقدی', range: toman(threeTier.cash.monthlyRequiredSales), active: beStatus.kind === 'at_cash_be' || beStatus.kind === 'cash_surplus_accounting_loss', tone: 'warn' as const },
                    { key: 'accounting_be', title: 'سربه‌سر حسابداری', range: toman(threeTier.accounting.monthlyRequiredSales), active: beStatus.kind === 'at_accounting_be' || beStatus.kind === 'accounting_profit_economic_loss', tone: 'warn' as const },
                    { key: 'economic_be', title: 'سربه‌سر اقتصادی', range: toman(threeTier.economic.monthlyRequiredSales), active: beStatus.kind === 'at_economic_be', tone: 'neutral' as const },
                    { key: 'economic_profit', title: 'سود اقتصادی', range: `> ${toman(threeTier.economic.monthlyRequiredSales)}`, active: beStatus.kind === 'economic_profit', tone: 'gain' as const }
                  ].map((step) => {
                    const activeCls =
                      step.tone === 'loss'
                        ? 'border-negative/50 bg-negative/10 text-negative'
                        : step.tone === 'gain'
                          ? 'border-positive/50 bg-positive/10 text-positive'
                          : step.tone === 'neutral'
                            ? 'border-accent/50 bg-accent/10 text-accent'
                            : 'border-amber-500/50 bg-amber-500/10 text-amber-700 dark:text-amber-300';
                    return (
                      <li
                        key={step.key}
                        className={cn(
                          'flex min-w-0 flex-col justify-between gap-1 rounded-xl border p-2.5 text-xs',
                          step.active ? activeCls : 'border-divider/70 bg-card/70 text-muted opacity-80'
                        )}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="min-w-0 break-words font-bold leading-snug">{step.title}</span>
                          {step.active && <span className="shrink-0 rounded bg-card px-1.5 py-0.5 text-2xs font-extrabold text-ink ring-1 ring-divider">فعلی</span>}
                        </div>
                        <span className="truncate text-2xs font-semibold tabular-nums opacity-90">{step.range}</span>
                      </li>
                    );
                  })}
                </ol>
              </PanelCard>

              {/* بخش‌های تخصصی قابل باز کردن برای جلوگیری از شلوغی */}
              <Surface className={cn('px-3.5 py-2 sm:px-5', CARD_CLASS)}>
                <Disclosure summary="تفکیک سرمایه اولیه، دکور و جبران عقب‌ماندگی (دلار و طلا)">
                  <div className="pt-3">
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
                      forecastUsdGrowthPct={effectiveUsdGrowthLabel}
                      forecastGoldGrowthPct={effectiveGoldGrowthLabel}
                    />
                  </div>
                </Disclosure>
              </Surface>

              <Surface className={cn('px-3.5 py-2 sm:px-5', CARD_CLASS)}>
                <Disclosure summary="بررسی بهای جایگزینی و خرید مجدد به‌تفکیک هر کالا (تغذیه مستقیم پله ۴)">
                  <div className="pt-3">
                    <ReplacementInventorySection onSummaryChange={setReplacementSummary} />
                  </div>
                </Disclosure>
              </Surface>
            </div>
          );
        })()}
      </div>
    </div>
  );
}
