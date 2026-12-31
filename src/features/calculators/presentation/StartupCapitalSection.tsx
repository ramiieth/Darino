/**
 * بخش جامع «کل سرمایه‌گذاری و هزینه راه‌اندازی کسب‌وکار» برای تب فروش سربه‌سر و بقا
 * شامل:
 *  - ۱۱ سرفصل قابل ویرایش با امکان افزودن/حذف
 *  - تفکیک ماهیت (قابل استرداد، غیرقابل‌بازیابی، سرمایه در گردش، تعهد مالی)
 *  - مقایسه تک‌تک پرداخت‌ها با دلار و طلای ۱۸ عیار (بدون نرخ فرضی برای ردیف‌های خالی)
 *  - جمع‌بندی عملکرد واقعی سرمایه‌گذاری (اختیاری)
 *  - محاسبه فروش لازم برای جبران عقب‌ماندگی سرمایه در ۱۲/۲۴/دلخواه ماه
 */
import { useMemo, useState } from 'react';
import { Landmark, Plus, Scale, Trash2, TrendingUp, Zap } from 'lucide-react';
import { Field, Input } from '@/shared/components/ui/Input';
import { Surface } from '@/shared/components/ui/GlassCard';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { Metric, MetricGrid } from '@/shared/components/ui/FinancialValue';
import { Notice } from '@/shared/components/ui/StateViews';
import { Disclosure } from '@/shared/components/ui/Disclosure';
import { SegmentedControl } from '@/shared/components/ui/SegmentedControl';
import { fmtTomanAmount, toEnDigits, toFaDigits } from '@/shared/utils/formatters';
import { cn } from '@/shared/lib/cn';
import {
  calcActualBusinessPerformance,
  calcCapitalAlternativeBenchmark,
  calcCapitalCatchUpSales,
  type CapitalItemCategory,
  type CapitalNature
} from '@/features/calculators/domain';
import { numOr } from './parse';

interface EditableCapitalRow {
  id: string;
  name: string;
  category: CapitalItemCategory;
  nature: CapitalNature;
  paidAmount: string;
  recoverableValue: string;
  paymentDate: string;
  usdRateAtPayment: string;
  goldRateAtPayment: string;
  note: string;
}

const NATURE_LABELS: Record<CapitalNature, string> = {
  recoverable_asset: 'دارایی قابل استرداد / بازیابی',
  sunk_cost: 'هزینه غیرقابل‌بازیابی',
  working_capital: 'سرمایه در گردش',
  financial_liability: 'تعهد مالی / بدهی'
};

function groupDigits(s: string): string {
  const digits = toEnDigits(s).replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '');
  return digits === '' ? '' : Number(digits).toLocaleString('en-US');
}

const toman = (v: number | null) => fmtTomanAmount(v === null ? null : Math.round(v));
function TomanAmount({
  value,
  signed = false,
  className
}: {
  value: number | null;
  signed?: boolean;
  className?: string;
}) {
  if (value === null || !Number.isFinite(value)) return <span className={className}>—</span>;
  const r = Math.round(value);
  const abs = toFaDigits(Math.abs(r).toLocaleString('en-US'));
  const sign = signed ? (r > 0 ? '+' : r < 0 ? '-' : '') : r < 0 ? '-' : '';
  return (
    <span dir="rtl" className={cn('inline-flex items-baseline gap-0.5 whitespace-nowrap tabular-nums', className)}>
      <bdi dir="ltr" className="num-ltr">{sign}{abs}</bdi>
      <span className="text-[0.76em] font-medium opacity-75">تومان</span>
    </span>
  );
}
const faNum = (v: number, digits = 2) =>
  toFaDigits(
    Number(v.toFixed(digits)).toLocaleString('en-US', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits
    })
  );

function buildInitialRows(
  deposit: string,
  inventoryCashPortion: number,
  buyUsdRate: string,
  defaultGoldBuy: string,
  decorPaid: string,
  decorRecoverable: string
): EditableCapitalRow[] {
  return [
    {
      id: 'dep',
      name: 'پول پیش یا رهن مغازه',
      category: 'deposit',
      nature: 'recoverable_asset',
      paidAmount: deposit,
      recoverableValue: deposit,
      paymentDate: '',
      usdRateAtPayment: buyUsdRate,
      goldRateAtPayment: defaultGoldBuy,
      note: 'در پایان قرارداد قابل استرداد است'
    },
    {
      id: 'inv',
      name: 'سرمایه اولیه خرید کالا (بخش نقدی)',
      category: 'inventory_initial',
      nature: 'working_capital',
      paidAmount: Math.round(inventoryCashPortion).toLocaleString('en-US'),
      recoverableValue: Math.round(inventoryCashPortion).toLocaleString('en-US'),
      paymentDate: '',
      usdRateAtPayment: buyUsdRate,
      goldRateAtPayment: defaultGoldBuy,
      note: 'سرمایه در گردش؛ هزینه ثابت ماهانه نیست'
    },
    {
      id: 'decor',
      name: 'هزینه دکوراسیون و بازسازی',
      category: 'decor',
      nature: 'recoverable_asset',
      paidAmount: decorPaid,
      recoverableValue: decorRecoverable,
      paymentDate: '',
      usdRateAtPayment: buyUsdRate,
      goldRateAtPayment: defaultGoldBuy,
      note: ''
    },
    {
      id: 'ac',
      name: 'خرید کولر و تجهیزات سرمایشی',
      category: 'ac',
      nature: 'recoverable_asset',
      paidAmount: '0',
      recoverableValue: '0',
      paymentDate: '',
      usdRateAtPayment: '',
      goldRateAtPayment: '',
      note: ''
    },
    {
      id: 'shelving',
      name: 'قفسه، میز، کامپیوتر و تجهیزات فروش',
      category: 'shelving',
      nature: 'recoverable_asset',
      paidAmount: '0',
      recoverableValue: '0',
      paymentDate: '',
      usdRateAtPayment: '',
      goldRateAtPayment: '',
      note: ''
    },
    {
      id: 'accessories',
      name: 'تجهیزات و لوازم جانبی',
      category: 'accessories',
      nature: 'recoverable_asset',
      paidAmount: '0',
      recoverableValue: '0',
      paymentDate: '',
      usdRateAtPayment: '',
      goldRateAtPayment: '',
      note: ''
    },
    {
      id: 'freight_setup',
      name: 'هزینه حمل و آماده‌سازی اولیه',
      category: 'freight_setup',
      nature: 'sunk_cost',
      paidAmount: '0',
      recoverableValue: '0',
      paymentDate: '',
      usdRateAtPayment: '',
      goldRateAtPayment: '',
      note: ''
    },
    {
      id: 'permits',
      name: 'هزینه مجوز، راه‌اندازی و سایر مخارج اولیه',
      category: 'permits_launch',
      nature: 'sunk_cost',
      paidAmount: '0',
      recoverableValue: '0',
      paymentDate: '',
      usdRateAtPayment: '',
      goldRateAtPayment: '',
      note: ''
    },
    {
      id: 'hidden',
      name: 'هزینه‌های پنهان و پیش‌بینی‌نشده',
      category: 'hidden_costs',
      nature: 'sunk_cost',
      paidAmount: '0',
      recoverableValue: '0',
      paymentDate: '',
      usdRateAtPayment: '',
      goldRateAtPayment: '',
      note: ''
    },
    {
      id: 'working',
      name: 'سرمایه در گردش اولیه (نقدینگی شروع کار)',
      category: 'working_capital',
      nature: 'working_capital',
      paidAmount: '0',
      recoverableValue: '0',
      paymentDate: '',
      usdRateAtPayment: '',
      goldRateAtPayment: '',
      note: ''
    },
    {
      id: 'other',
      name: 'سایر مبالغ پرداخت‌شده برای شروع فعالیت',
      category: 'other',
      nature: 'sunk_cost',
      paidAmount: '0',
      recoverableValue: '0',
      paymentDate: '',
      usdRateAtPayment: '',
      goldRateAtPayment: '',
      note: ''
    }
  ];
}

export interface StartupCapitalSectionProps {
  deposit: string;
  inventoryCashPortion: number;
  creditDebtTomans: number;
  buyUsdRate: string;
  currentUsdRate: string;
  onChangeCurrentUsd: (v: string) => void;
  liveUsdRate: number | null;
  goldBuyRate: string;
  onChangeGoldBuy: (v: string) => void;
  goldNowRate: string;
  onChangeGoldNow: (v: string) => void;
  decorPaid: string;
  onChangeDecorPaid: (v: string) => void;
  decorRecoverable: string;
  onChangeDecorRecoverable: (v: string) => void;
  contributionMarginRatioPercent: number;
  operatingDaysPerMonth: number;
  economicBreakEvenMonthlySales: number | null;
  forecastUsdGrowthPct?: number;
  forecastGoldGrowthPct?: number;
}

export function StartupCapitalSection({
  deposit,
  inventoryCashPortion,
  creditDebtTomans,
  buyUsdRate,
  currentUsdRate,
  onChangeCurrentUsd,
  liveUsdRate,
  goldBuyRate,
  onChangeGoldBuy,
  goldNowRate,
  onChangeGoldNow,
  decorPaid,
  onChangeDecorPaid,
  decorRecoverable,
  onChangeDecorRecoverable,
  contributionMarginRatioPercent,
  operatingDaysPerMonth,
  economicBreakEvenMonthlySales,
  forecastUsdGrowthPct,
  forecastGoldGrowthPct
}: StartupCapitalSectionProps) {
  const [rows, setRows] = useState<EditableCapitalRow[]>(() =>
    buildInitialRows(deposit, inventoryCashPortion, buyUsdRate, goldBuyRate, decorPaid, decorRecoverable)
  );
  const [extraLiabilities, setExtraLiabilities] = useState('0');
  const [syncFromMainInputs, setSyncFromMainInputs] = useState(true);

  // عملکرد واقعی سرمایه‌گذاری (اختیاری)
  const [subsequentInvestments, setSubsequentInvestments] = useState('');
  const [cashAndBank, setCashAndBank] = useState('');
  const [receivables, setReceivables] = useState('');
  const [ownerWithdrawals, setOwnerWithdrawals] = useState('');

  // فروش لازم برای جبران عقب‌ماندگی سرمایه
  const [catchUpTarget, setCatchUpTarget] = useState<'usd' | 'gold'>('usd');
  const [recoveryMonthsMode, setRecoveryMonthsMode] = useState<'12' | '24' | 'custom'>('12');
  const [customRecoveryMonths, setCustomRecoveryMonths] = useState('18');
  const [futureAssetGrowthPct, setFutureAssetGrowthPct] = useState('0');
  const [catchUpTaxEnabled, setCatchUpTaxEnabled] = useState<'no' | 'yes'>('no');
  const [catchUpTaxPct, setCatchUpTaxPct] = useState('15');

  const resolvedRows = useMemo(() => {
    return rows.map((r) => {
      if (!syncFromMainInputs) return r;
      if (r.id === 'dep') {
        return {
          ...r,
          paidAmount: deposit,
          recoverableValue: deposit,
          usdRateAtPayment: r.usdRateAtPayment || buyUsdRate,
          goldRateAtPayment: r.goldRateAtPayment || goldBuyRate
        };
      }
      if (r.id === 'inv') {
        const cashStr = Math.round(inventoryCashPortion).toLocaleString('en-US');
        return {
          ...r,
          paidAmount: cashStr,
          recoverableValue: cashStr,
          usdRateAtPayment: r.usdRateAtPayment || buyUsdRate,
          goldRateAtPayment: r.goldRateAtPayment || goldBuyRate
        };
      }
      if (r.id === 'decor') {
        return {
          ...r,
          paidAmount: decorPaid,
          recoverableValue: decorRecoverable,
          usdRateAtPayment: r.usdRateAtPayment || buyUsdRate,
          goldRateAtPayment: r.goldRateAtPayment || goldBuyRate
        };
      }
      return r;
    });
  }, [rows, syncFromMainInputs, deposit, inventoryCashPortion, buyUsdRate, goldBuyRate, decorPaid, decorRecoverable]);

  const currentUsdVal = numOr(currentUsdRate);
  const currentGoldVal = numOr(goldNowRate);
  const totalRemainingLiabilities = creditDebtTomans + numOr(extraLiabilities);

  const benchmark = useMemo(
    () =>
      calcCapitalAlternativeBenchmark({
        currentUsdRate: currentUsdVal,
        currentGold18kPricePerGram: currentGoldVal,
        totalRemainingLiabilities,
        items: resolvedRows.map((r) => ({
          id: r.id,
          name: r.name.trim() || 'قلم بدون عنوان',
          category: r.category,
          nature: r.nature,
          paidAmount: numOr(r.paidAmount),
          currentValue: numOr(r.recoverableValue),
          recoverableValue: numOr(r.recoverableValue),
          paymentDate: r.paymentDate || undefined,
          usdRateAtPayment: numOr(r.usdRateAtPayment) > 0 ? numOr(r.usdRateAtPayment) : undefined,
          gold18kPricePerGramAtPayment: numOr(r.goldRateAtPayment) > 0 ? numOr(r.goldRateAtPayment) : undefined,
          note: r.note || undefined
        }))
      }),
    [resolvedRows, currentUsdVal, currentGoldVal, totalRemainingLiabilities]
  );

  const hasCashflowInputs =
    subsequentInvestments.trim() !== '' ||
    cashAndBank.trim() !== '' ||
    receivables.trim() !== '' ||
    ownerWithdrawals.trim() !== '';

  const actualPerf = useMemo(
    () =>
      hasCashflowInputs
        ? calcActualBusinessPerformance({
            initialCapitalPaid: benchmark.totalPaidCapital,
            subsequentInvestments: numOr(subsequentInvestments),
            currentRecoverableAssets: benchmark.totalRecoverablePrincipal,
            cashAndBankBalance: numOr(cashAndBank),
            receivablesRecoverable: numOr(receivables),
            ownerWithdrawals: numOr(ownerWithdrawals),
            remainingLiabilities: totalRemainingLiabilities
          })
        : null,
    [
      hasCashflowInputs,
      benchmark.totalPaidCapital,
      benchmark.totalRecoverablePrincipal,
      subsequentInvestments,
      cashAndBank,
      receivables,
      ownerWithdrawals,
      totalRemainingLiabilities
    ]
  );

  const selectedGapToman =
    catchUpTarget === 'usd'
      ? Math.max(0, -benchmark.usdNetGapToman)
      : Math.max(0, -benchmark.goldNetGapToman);

  const recoveryMonths =
    recoveryMonthsMode === '12' ? 12 : recoveryMonthsMode === '24' ? 24 : Math.max(1, numOr(customRecoveryMonths));

  const catchUp = useMemo(
    () =>
      calcCapitalCatchUpSales({
        shortfallToman: selectedGapToman,
        recoveryMonths,
        contributionMarginRatioPercent,
        taxEnabled: catchUpTaxEnabled === 'yes',
        taxRatePercent: numOr(catchUpTaxPct),
        operatingDaysPerMonth,
        economicBreakEvenMonthlySales,
        futureAnnualAssetGrowthPercent: numOr(futureAssetGrowthPct)
      }),
    [
      selectedGapToman,
      recoveryMonths,
      contributionMarginRatioPercent,
      catchUpTaxEnabled,
      catchUpTaxPct,
      operatingDaysPerMonth,
      economicBreakEvenMonthlySales,
      futureAssetGrowthPct
    ]
  );

  const updateRow = (id: string, patch: Partial<EditableCapitalRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    if (patch.paidAmount !== undefined || patch.recoverableValue !== undefined) {
      if (id === 'decor') {
        if (patch.paidAmount !== undefined) onChangeDecorPaid(patch.paidAmount);
        if (patch.recoverableValue !== undefined) onChangeDecorRecoverable(patch.recoverableValue);
      } else if (id === 'dep' || id === 'inv') {
        setSyncFromMainInputs(false);
      }
    }
  };

  const addRow = () => {
    setRows((prev) => [
      ...prev,
      {
        id: `cap-${Date.now()}`,
        name: `هزینه یا دارایی ${toFaDigits(prev.length + 1)}`,
        category: 'other',
        nature: 'sunk_cost',
        paidAmount: '0',
        recoverableValue: '0',
        paymentDate: '',
        usdRateAtPayment: '',
        goldRateAtPayment: '',
        note: ''
      }
    ]);
  };

  const removeRow = (id: string) => {
    setRows((prev) => prev.filter((r) => r.id !== id));
  };

  return (
    <Surface className="space-y-3 rounded-2xl border border-white/80 bg-card/75 p-3 shadow-[0_1px_10px_rgba(15,23,42,0.03)] backdrop-blur-md dark:border-white/10 dark:bg-card/70 sm:space-y-4 sm:p-4 md:p-5">
      <div className="space-y-0.5">
        <h3 className="flex items-center gap-1.5 text-xs font-bold text-ink sm:text-sm">
          <Landmark className="h-4 w-4 shrink-0 text-accent" aria-hidden />
          کل سرمایه‌گذاری و هزینه راه‌اندازی کسب‌وکار
        </h3>
        <p className="text-2xs leading-5 text-muted sm:text-xs">
          پرداخت‌های شروع کار را با نرخ دلار و طلای همان روز ثبت کنید تا سرمایه قابل بازیابی، هزینه‌های مصرف‌شده و مقایسه با دلار و طلا دقیق محاسبه شود.
        </p>
      </div>

      {/* نرخ‌های مرجع امروز و پایه */}
      <div className="grid grid-cols-1 items-end gap-2.5 sm:grid-cols-2">
        <Field
          label="قیمت فعلی دلار (زنده)"
          hint="برای ارزیابی امروز؛ قابل ویرایش دستی"
          labelAside={
            liveUsdRate !== null ? (
              <button
                type="button"
                onClick={() => onChangeCurrentUsd(Math.round(liveUsdRate).toLocaleString('en-US'))}
                className="flex items-center gap-1 rounded-control px-1.5 py-0.5 text-2xs font-semibold text-accent hover:bg-accent-soft"
              >
                <Zap aria-hidden className="h-3 w-3" />
                اعمال زنده
              </button>
            ) : undefined
          }
        >
          <Input
            dir="ltr"
            inputMode="numeric"
            value={currentUsdRate}
            placeholder={liveUsdRate !== null ? `زنده: ${Math.round(liveUsdRate).toLocaleString('en-US')}` : 'نرخ روز دلار'}
            onChange={(e) => onChangeCurrentUsd(groupDigits(e.target.value))}
            suffix="تومان"
          />
        </Field>
        <Field label="قیمت فعلی طلای ۱۸ عیار (گرم)" hint="برای ارزیابی امروز؛ قابل ویرایش دستی">
          <Input
            dir="ltr"
            inputMode="numeric"
            value={goldNowRate}
            placeholder="قیمت امروز هر گرم"
            onChange={(e) => onChangeGoldNow(groupDigits(e.target.value))}
            suffix="تومان"
          />
        </Field>
        <Field label="طلای ۱۸ عیار زمان خرید (پایه)" hint="وارد کردن دستی برای اقلام اولیه">
          <Input
            dir="ltr"
            inputMode="numeric"
            value={goldBuyRate}
            placeholder="مثلاً نرخ زمان خرید"
            onChange={(e) => onChangeGoldBuy(groupDigits(e.target.value))}
            suffix="تومان"
          />
        </Field>
        <Field label="سایر بدهی‌ها و وام‌ها" hint="جدا از بدهی چکی خرید کالا">
          <Input
            dir="ltr"
            inputMode="numeric"
            value={extraLiabilities}
            onChange={(e) => setExtraLiabilities(groupDigits(e.target.value))}
            suffix="تومان"
          />
        </Field>
      </div>

      {/* تفکیک مجموع بر اساس ماهیت اقتصادی */}
      <MetricGrid cols={2} className="grid-cols-1 border-t border-divider/60 pt-3 sm:grid-cols-2">
        <Metric
          label="کل سرمایه‌گذاری اولیه"
          value={<TomanAmount value={benchmark.totalPaidCapital} />}
        />
        <Metric
          label="دارایی‌های قابل بازیابی"
          value={<TomanAmount value={benchmark.totalRecoverablePrincipal} className="text-positive" />}
        />
        <Metric
          label="هزینه‌های غیرقابل‌بازیابی"
          value={<TomanAmount value={benchmark.sunkCostsTotal} className="text-negative" />}
        />
        <Metric
          label="ارزش خالص قابل بازیابی امروز"
          value={<TomanAmount value={benchmark.netRecoverableValue} />}
          sub={
            <span>
              پس از کسر بدهی‌ها:{' '}
              <TomanAmount value={benchmark.financialLiabilitiesTotal} className="text-negative font-semibold" />
            </span>
          }
        />
      </MetricGrid>

      <div className="flex flex-wrap gap-1.5 text-2xs sm:text-xs text-muted">
        <Badge tone="neutral">
          سرمایه در گردش: <TomanAmount value={benchmark.workingCapitalTotal} />
        </Badge>
        <Badge tone="loss">
          بدهی خرید چکی: <TomanAmount value={creditDebtTomans} />
        </Badge>
        {!syncFromMainInputs && (
          <button
            type="button"
            onClick={() => setSyncFromMainInputs(true)}
            className="text-accent underline hover:opacity-80"
          >
            اتصال مجدد به ورودی‌های بالا
          </button>
        )}
      </div>

      {/* هشدار نرخ‌های تاریخی خالی */}
      {(benchmark.hasMissingUsdRates || benchmark.hasMissingGoldRates) && (
        <Notice tone="warn">
          برای برخی اقلام دارای مبلغ پرداختی، نرخ دلار یا طلای زمان پرداخت وارد نشده است؛ نرخ فرضی ساخته نمی‌شود و محاسبه معیار آن اقلام ناقص است.
        </Notice>
      )}

      {/* مقایسه تجمعی مستقل با دلار و طلا */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="space-y-1.5 rounded-xl border border-divider/80 bg-surface-2/35 p-3.5 text-xs">
          <p className="font-bold text-ink">مقایسه با دلار (مستقل)</p>
          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
            <span className="text-muted">ارزش معادل امروز در دلار</span>
            <span className="min-w-0 whitespace-nowrap font-extrabold tabular-nums text-ink">{toman(benchmark.totalUsdValueTodayToman)}</span>
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
            <span className="text-muted">اختلاف با ارزش خالص قابل بازیابی</span>
            <span
              className={cn(
                'min-w-0 font-bold',
                benchmark.usdNetGapToman < 0 ? 'text-negative' : 'text-positive'
              )}
            >
              {benchmark.usdNetGapToman < 0
                ? `${toman(Math.abs(benchmark.usdNetGapToman))} عقب‌تر از دلار`
                : benchmark.usdNetGapToman > 0
                  ? `${toman(benchmark.usdNetGapToman)} جلوتر از دلار`
                  : 'هم‌سطح با دلار'}
            </span>
          </div>
          {benchmark.usdNetGapInDollars !== null && Math.round(Math.abs(benchmark.usdNetGapToman)) > 0 && (
            <p className="text-xs leading-5 text-muted">
              معادل حدود <span className="font-semibold text-ink">{faNum(Math.abs(benchmark.usdNetGapInDollars), 2)} دلار</span> با نرخ امروز ({toman(currentUsdVal)}).
            </p>
          )}
        </div>

        <div className="space-y-1.5 rounded-xl border border-divider/80 bg-surface-2/35 p-3.5 text-xs">
          <p className="font-bold text-ink">مقایسه با طلای ۱۸ عیار (مستقل)</p>
          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
            <span className="text-muted">ارزش معادل امروز در طلا</span>
            <span className="min-w-0 whitespace-nowrap font-extrabold tabular-nums text-ink">{toman(benchmark.totalGoldValueTodayToman)}</span>
          </div>
          <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
            <span className="text-muted">اختلاف با ارزش خالص قابل بازیابی</span>
            <span
              className={cn(
                'min-w-0 font-bold',
                benchmark.goldNetGapToman < 0 ? 'text-negative' : 'text-positive'
              )}
            >
              {benchmark.goldNetGapToman < 0
                ? `${toman(Math.abs(benchmark.goldNetGapToman))} عقب‌تر از طلا`
                : benchmark.goldNetGapToman > 0
                  ? `${toman(benchmark.goldNetGapToman)} جلوتر از طلا`
                  : 'هم‌سطح با طلا'}
            </span>
          </div>
          {benchmark.goldNetGapInGrams !== null && Math.round(Math.abs(benchmark.goldNetGapToman)) > 0 && (
            <p className="text-xs leading-5 text-muted">
              معادل حدود <span className="font-semibold text-ink">{faNum(Math.abs(benchmark.goldNetGapInGrams), 2)} گرم</span> طلای ۱۸ عیار ({toman(currentGoldVal)} هر گرم).
            </p>
          )}
        </div>
      </div>

      {/* جزئیات ۱۱ سرفصل سرمایه‌گذاری */}
      <Disclosure summary={`مشاهده و ویرایش جزئیات ${toFaDigits(resolvedRows.length)} سرفصل سرمایه‌گذاری و هزینه راه‌اندازی`}>
        <div className="space-y-3 pt-2">
          <div className="flex justify-end">
            <Button type="button" variant="outline" size="sm" onClick={addRow}>
              <Plus className="h-3.5 w-3.5" aria-hidden />
              افزودن قلم جدید
            </Button>
          </div>
          <div className="space-y-2.5">
            {resolvedRows.map((row) => {
              const benchRow = benchmark.rows.find((b) => b.id === row.id);
              return (
                <div
                  key={row.id}
                  className="space-y-2 rounded-xl border border-white/80 bg-surface-2/25 p-2.5 text-xs dark:border-white/10 sm:p-3 sm:text-xs"
                >
                  <div className="space-y-1.5">
                    <Input
                      aria-label="عنوان هزینه یا سرمایه‌گذاری"
                      value={row.name}
                      onChange={(e) => updateRow(row.id, { name: e.target.value })}
                      className="h-9 w-full text-xs font-semibold sm:text-[13px]"
                      placeholder="عنوان هزینه یا سرمایه‌گذاری"
                    />
                    <div className="flex items-center gap-2">
                      <select
                        aria-label="ماهیت اقتصادی"
                        value={row.nature}
                        onChange={(e) => updateRow(row.id, { nature: e.target.value as CapitalNature })}
                        className="h-8 min-w-0 flex-1 rounded-lg border border-divider bg-card px-2 text-2xs text-ink outline-none sm:text-xs"
                      >
                        {(Object.keys(NATURE_LABELS) as CapitalNature[]).map((k) => (
                          <option key={k} value={k}>
                            {NATURE_LABELS[k]}
                          </option>
                        ))}
                      </select>
                      {rows.length > 1 && (
                        <button
                          type="button"
                          aria-label={`حذف ${row.name}`}
                          onClick={() => removeRow(row.id)}
                          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-divider/70 bg-card/80 px-2 text-2xs text-muted hover:border-negative/40 hover:bg-loss/10 hover:text-negative"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden />
                          <span>حذف</span>
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="grid grid-cols-1 items-end gap-2.5 sm:grid-cols-2">
                    <Field label="مبلغ پرداختی (تومان)">
                      <Input
                        dir="ltr"
                        inputMode="numeric"
                        value={row.paidAmount}
                        onChange={(e) => updateRow(row.id, { paidAmount: groupDigits(e.target.value) })}
                      />
                    </Field>
                    <Field label="ارزش فعلی / قابل بازیابی">
                      <Input
                        dir="ltr"
                        inputMode="numeric"
                        value={row.recoverableValue}
                        onChange={(e) => updateRow(row.id, { recoverableValue: groupDigits(e.target.value) })}
                      />
                    </Field>
                    <Field label="تاریخ پرداخت (اختیاری)">
                      <Input
                        dir="ltr"
                        placeholder="۱۴۰۴/۰۷/۰۱"
                        value={row.paymentDate}
                        onChange={(e) => updateRow(row.id, { paymentDate: e.target.value })}
                      />
                    </Field>
                    <Field label="دلار در تاریخ پرداخت">
                      <Input
                        dir="ltr"
                        inputMode="numeric"
                        placeholder="خالی = ناقص"
                        value={row.usdRateAtPayment}
                        onChange={(e) => updateRow(row.id, { usdRateAtPayment: groupDigits(e.target.value) })}
                      />
                    </Field>
                    <Field label="طلای ۱۸ در تاریخ پرداخت">
                      <Input
                        dir="ltr"
                        inputMode="numeric"
                        placeholder="خالی = ناقص"
                        value={row.goldRateAtPayment}
                        onChange={(e) => updateRow(row.id, { goldRateAtPayment: groupDigits(e.target.value) })}
                      />
                    </Field>
                  </div>
                  {benchRow && numOr(row.paidAmount) > 0 && benchRow.resolvedNature !== 'financial_liability' && (
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
                      <span>
                        معادل دلاری:{' '}
                        {benchRow.usdEquivalentBought !== null
                          ? `${faNum(benchRow.usdEquivalentBought, 2)} دلار ← ${toman(benchRow.usdValueTodayToman)}`
                          : 'نرخ دلار ثبت نشده'}
                      </span>
                      <span>
                        معادل طلا:{' '}
                        {benchRow.goldGramsBought !== null
                          ? `${faNum(benchRow.goldGramsBought, 2)} گرم ← ${toman(benchRow.goldValueTodayToman)}`
                          : 'نرخ طلا ثبت نشده'}
                      </span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </Disclosure>

      {/* عملکرد واقعی سرمایه‌گذاری (اختیاری) */}
      <Disclosure summary="عملکرد واقعی سرمایه‌گذاری (در صورت ورود جریان‌های مالی بعدی)">
        <div className="space-y-3 pt-2">
          <div className="grid grid-cols-1 items-end gap-2.5 sm:grid-cols-2">
            <Field label="سرمایه‌گذاری‌های بعدی (تومان)">
              <Input
                dir="ltr"
                inputMode="numeric"
                value={subsequentInvestments}
                placeholder="اختیاری"
                onChange={(e) => setSubsequentInvestments(groupDigits(e.target.value))}
              />
            </Field>
            <Field label="موجودی نقد و بانک فعلی">
              <Input
                dir="ltr"
                inputMode="numeric"
                value={cashAndBank}
                placeholder="اختیاری"
                onChange={(e) => setCashAndBank(groupDigits(e.target.value))}
              />
            </Field>
            <Field label="مطالبات قابل وصول">
              <Input
                dir="ltr"
                inputMode="numeric"
                value={receivables}
                placeholder="اختیاری"
                onChange={(e) => setReceivables(groupDigits(e.target.value))}
              />
            </Field>
            <Field label="برداشت‌های مالک تا امروز">
              <Input
                dir="ltr"
                inputMode="numeric"
                value={ownerWithdrawals}
                placeholder="اختیاری"
                onChange={(e) => setOwnerWithdrawals(groupDigits(e.target.value))}
              />
            </Field>
          </div>
          {actualPerf ? (
            <MetricGrid cols={3} className="grid-cols-1 sm:grid-cols-3">
              <Metric label="کل سرمایه واردشده" value={toman(actualPerf.totalCapitalPutIn)} />
              <Metric label="ارزش فعلی + برداشت‌های مالک" value={toman(actualPerf.totalValueIncludingWithdrawals)} />
              <Metric
                label="سود / زیان خالص واقعی تا امروز"
                value={
                  <TomanAmount
                    value={actualPerf.netEconomicGainLoss}
                    signed
                    className={actualPerf.isGain ? 'text-positive' : 'text-negative'}
                  />
                }
              />
            </MetricGrid>
          ) : (
            <Notice tone="info">
              این بخش فعلاً «مقایسه ارزش سرمایه‌گذاری اولیه» را نمایش می‌دهد، نه بازده واقعی کل کسب‌وکار. برای محاسبه سود/زیان واقعی، جریان‌های مالی بالا را وارد کنید.
            </Notice>
          )}
        </div>
      </Disclosure>

      {/* محاسبه فروش لازم برای جبران عقب‌ماندگی سرمایه */}
      <div className="space-y-3 border-t border-divider/70 pt-3">
        <div className="space-y-1">
          <h4 className="flex items-center gap-1.5 text-xs font-extrabold text-ink sm:text-sm">
            <Scale className="h-4 w-4 text-accent" aria-hidden />
            برای جبران عقب‌ماندگی سرمایه چقدر فروش بیشتر لازم است؟
          </h4>
          <p className="text-xs leading-5 text-muted">
            بر مبنای حاشیه مشارکت واقعی ({faNum(contributionMarginRatioPercent, 1)}٪) محاسبه می‌شود و جدا از هزینه فرصت ماهانه سربه‌سر اقتصادی است.
          </p>
        </div>

        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-muted">مبنای جبران</p>
            <SegmentedControl<'usd' | 'gold'>
              label="مبنای جبران"
              size="sm"
              fill
              value={catchUpTarget}
              onChange={setCatchUpTarget}
              options={[
                { value: 'usd', label: 'عقب‌ماندگی از دلار' },
                { value: 'gold', label: 'عقب‌ماندگی از طلا' }
              ]}
            />
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-muted">مدت جبران</p>
            <SegmentedControl<'12' | '24' | 'custom'>
              label="مدت جبران"
              size="sm"
              fill
              value={recoveryMonthsMode}
              onChange={setRecoveryMonthsMode}
              options={[
                { value: '12', label: '۱۲ ماه' },
                { value: '24', label: '۲۴ ماه' },
                { value: 'custom', label: 'دلخواه' }
              ]}
            />
          </div>
          {recoveryMonthsMode === 'custom' && (
            <Field label="تعداد ماه دلخواه">
              <Input
                dir="ltr"
                inputMode="numeric"
                value={customRecoveryMonths}
                onChange={(e) => setCustomRecoveryMonths(groupDigits(e.target.value))}
                suffix="ماه"
              />
            </Field>
          )}
          <Field
            label="رشد سالانه آینده معیار (اختیاری)"
            hint="۰ = بدون فرض رشد آینده"
            labelAside={
              (catchUpTarget === 'usd' ? forecastUsdGrowthPct : forecastGoldGrowthPct) !== undefined ? (
                <button
                  type="button"
                  onClick={() => {
                    const pct = catchUpTarget === 'usd' ? forecastUsdGrowthPct : forecastGoldGrowthPct;
                    if (pct !== undefined) setFutureAssetGrowthPct(String(Math.round(pct)));
                  }}
                  className="flex items-center gap-1 rounded-control px-1.5 py-0.5 text-2xs font-semibold text-accent hover:bg-accent-soft"
                >
                  <Zap aria-hidden className="h-3 w-3" />
                  اعمال پیش‌بینی بالا (<bdi dir="ltr" className="num-ltr">+{toFaDigits(Math.round((catchUpTarget === 'usd' ? forecastUsdGrowthPct : forecastGoldGrowthPct) ?? 0))}٪</bdi>)
                </button>
              ) : undefined
            }
          >
            <Input
              dir="ltr"
              inputMode="decimal"
              value={futureAssetGrowthPct}
              onChange={(e) => setFutureAssetGrowthPct(e.target.value)}
              suffix="٪"
            />
          </Field>
          <div className="space-y-1.5">
            <p className="text-xs font-semibold text-muted">مالیات بر سود اضافه</p>
            <div className="flex items-center gap-2">
              <SegmentedControl<'no' | 'yes'>
                label="مالیات جبران"
                size="sm"
                value={catchUpTaxEnabled}
                onChange={setCatchUpTaxEnabled}
                options={[
                  { value: 'no', label: 'خیر' },
                  { value: 'yes', label: 'بله' }
                ]}
              />
              {catchUpTaxEnabled === 'yes' && (
                <Input
                  dir="ltr"
                  inputMode="decimal"
                  value={catchUpTaxPct}
                  onChange={(e) => setCatchUpTaxPct(e.target.value)}
                  suffix="٪"
                  className="w-24"
                />
              )}
            </div>
          </div>
        </div>

        <MetricGrid cols={2} className="grid-cols-1 sm:grid-cols-2">
          <Metric
            label="مبلغ عقب‌ماندگی هدف"
            value={toman(catchUp.targetShortfallToman)}
            sub={catchUp.label}
          />
          <Metric
            label="سود خالص اضافه ماهانه لازم"
            value={toman(catchUp.requiredMonthlyNetProfit)}
          />
          <Metric
            label="فروش اضافه ماهانه لازم"
            value={
              <span className="inline-flex items-center gap-1 text-accent">
                <TrendingUp className="h-3.5 w-3.5" aria-hidden />
                {toman(catchUp.extraMonthlySales)}
              </span>
            }
            sub={`روزانه: ${toman(catchUp.extraDailySales)}`}
          />
          <Metric
            label="کل فروش ماهانه (با سربه‌سر اقتصادی)"
            value={toman(catchUp.totalMonthlySalesWithEconomicBE)}
            sub="بدون دوباره‌شماری هزینه فرصت"
          />
        </MetricGrid>
      </div>

      <Notice tone="neutral">{benchmark.separationNote}</Notice>
    </Surface>
  );
}
