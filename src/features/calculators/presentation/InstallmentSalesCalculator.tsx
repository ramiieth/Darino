/**
 * ماشین‌حساب «فروش قسطی و فروش اعتباری (اسنپ‌پی / BNPL)» — گام سوم در گروه کسب‌وکار.
 * تمام ارقام با اعداد فارسی و چیدمان بهینه برای وب و نسخه PWA نمایش داده می‌شوند.
 */
import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CreditCard,
  ListOrdered,
  TrendingDown,
  Wallet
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
  calcBnplPricing,
  calcInstallmentPlan,
  type DownPaymentMode,
  type InstallmentRoundStep
} from '@/features/calculators/domain';
import { CalcShell, ResultHero, ResultPlaceholder } from './StatCard';
import { numOr } from './parse';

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
  placeholder = '۰',
  suffix = '٪'
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  suffix?: string;
}) {
  return (
    <Input
      dir="ltr"
      inputMode="decimal"
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(groupFaDecimal(e.target.value))}
      suffix={suffix}
    />
  );
}

export interface InstallmentIncomingCost {
  id: string;
  name: string;
  unitCost: number;
}

export interface InstallmentToLedgerPayload {
  description: string;
  invoiceAmount: number;
  paidAmount: number;
  followUpDate?: string;
}

export function InstallmentSalesCalculator({
  incomingCost,
  onSendToCreditLedger
}: {
  incomingCost?: InstallmentIncomingCost | null;
  onSendToCreditLedger?: (payload: InstallmentToLedgerPayload) => void;
} = {}) {
  // اطلاعات فروش قسطی
  const [costPrice, setCostPrice] = useState('۲۰٬۰۰۰٬۰۰۰');
  const [productLabel, setProductLabel] = useState('');
  const [appliedIncomingId, setAppliedIncomingId] = useState<string | null>(null);
  if (incomingCost && incomingCost.id !== appliedIncomingId) {
    setAppliedIncomingId(incomingCost.id);
    setCostPrice(groupFaDigits(String(Math.round(incomingCost.unitCost))));
    setProductLabel(incomingCost.name);
  }
  const [targetProfitPct, setTargetProfitPct] = useState('۲۰');
  const [downMode, setDownMode] = useState<DownPaymentMode>('percent');
  const [downValue, setDownValue] = useState('۳۰');
  const [installmentCount, setInstallmentCount] = useState('۱۲');
  const [annualInflationPct, setAnnualInflationPct] = useState('۸۰');
  const [firstDateJalali, setFirstDateJalali] = useState('۱۴۰۵/۰۹/۱۵');

  // تنظیمات پیشرفته (رفع خطاهای اکسل)
  const [delayMonths, setDelayMonths] = useState('۱');
  const [extraRiskPct, setExtraRiskPct] = useState('۰');
  const [defaultProbPct, setDefaultProbPct] = useState('۰');
  const [recoveryRatePct, setRecoveryRatePct] = useState('۰');
  const [roundStep, setRoundStep] = useState<InstallmentRoundStep>('auto');

  // اسنپ‌پی و فروش اعتباری (BNPL)
  const [bnplFeePct, setBnplFeePct] = useState('۷');
  const [bnplDelayDays, setBnplDelayDays] = useState('۳۰');

  const plan = useMemo(
    () =>
      calcInstallmentPlan({
        costPrice: numOr(costPrice),
        targetProfitPercent: numOr(targetProfitPct),
        downPaymentMode: downMode,
        downPaymentValue: numOr(downValue),
        installmentCount: Math.max(1, Math.min(60, numOr(installmentCount) || 1)),
        annualInflationPercent: numOr(annualInflationPct),
        extraRiskAnnualPercent: numOr(extraRiskPct),
        defaultProbabilityPercent: numOr(defaultProbPct),
        recoveryRatePercent: numOr(recoveryRatePct),
        firstInstallmentDelayMonths: Math.max(0, numOr(delayMonths)),
        firstInstallmentJalali: firstDateJalali,
        roundStep
      }),
    [
      costPrice,
      targetProfitPct,
      downMode,
      downValue,
      installmentCount,
      annualInflationPct,
      extraRiskPct,
      defaultProbPct,
      recoveryRatePct,
      delayMonths,
      firstDateJalali,
      roundStep
    ]
  );

  const bnpl = useMemo(() => {
    if (!plan) return null;
    return calcBnplPricing({
      cashPriceWithProfit: plan.cashPriceWithProfit,
      annualDiscountPercent: plan.effectiveAnnualDiscountPercent,
      platformFeePercent: numOr(bnplFeePct),
      settlementDelayDays: numOr(bnplDelayDays),
      roundStep
    });
  }, [plan, bnplFeePct, bnplDelayDays, roundStep]);

  const top = (
    <Surface className="flex flex-col gap-2 border-divider/85 p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4">
      <div className="min-w-0">
        <p className="text-xs font-extrabold text-ink sm:text-sm">قیمت‌گذاری فروش قسطی و اعتباری (با تعدیل تورم)</p>
        <p className="mt-0.5 text-xs leading-5 text-muted">
          مبلغ هر قسط و قیمت ثبت در پلتفرم‌های اعتباری را طوری حساب می‌کند که تورم و تاخیر تسویه، سود واقعی شما را به پول امروز نسوزاند.
        </p>
      </div>
      <Badge tone="neutral" className="self-start sm:self-center">
        حساب دقیق تورم و سال کبیسه
      </Badge>
    </Surface>
  );

  const inputs = (
    <>
      {/* ۱. اطلاعات محصول و فروش قسطی */}
      <div className="space-y-3">
        <p className="text-xs font-extrabold text-ink">۱. قیمت کالا و شرایط قسطی</p>
        <Field label="قیمت محصول (خرید یا تمام‌شده)">
          <FaTomanInput value={costPrice} onChange={setCostPrice} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="سود نقدی دلخواه">
            <FaPctInput value={targetProfitPct} onChange={setTargetProfitPct} />
          </Field>
          <Field label="تعداد قسط (۱ تا ۶۰)">
            <FaTomanInput value={installmentCount} onChange={setInstallmentCount} suffix="ماه" />
          </Field>
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-muted">پیش‌پرداخت</p>
          <SegmentedControl<DownPaymentMode>
            label="نحوه ورود پیش‌پرداخت"
            size="sm"
            fill
            value={downMode}
            onChange={(m) => {
              setDownMode(m);
              setDownValue(m === 'percent' ? '۳۰' : '۷٬۲۰۰٬۰۰۰');
            }}
            options={[
              { value: 'percent', label: 'درصد از قیمت نقد (٪)' },
              { value: 'amount', label: 'مبلغ ثابت (تومان)' }
            ]}
          />
          {downMode === 'percent' ? (
            <FaPctInput value={downValue} onChange={setDownValue} />
          ) : (
            <FaTomanInput value={downValue} onChange={setDownValue} />
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="تورم سالانه (حدودی)">
            <FaPctInput value={annualInflationPct} onChange={setAnnualInflationPct} />
          </Field>
          <Field label="تاریخ اولین قسط" hint="اختیاری · ۱۴۰۵/۰۹/۱۵">
            <Input
              dir="ltr"
              value={firstDateJalali}
              placeholder="۱۴۰۵/۰۹/۱۵"
              onChange={(e) => setFirstDateJalali(toFaDigits(e.target.value))}
            />
          </Field>
        </div>
      </div>

      {/* ۲. تنظیمات بیشتر (فاصله قسط اول، درصد احتیاط، رند کردن) */}
      <div className="border-t border-divider/70 pt-3">
        <Disclosure summary="تنظیمات بیشتر (فاصله قسط اول، درصد احتیاط، رند کردن)">
          <div className="space-y-3 pt-1">
            <div className="grid grid-cols-2 gap-3">
              <Field label="فاصله تا اولین قسط" hint="۱ = یک ماه بعد، ۰ = هم‌زمان">
                <FaTomanInput value={delayMonths} onChange={setDelayMonths} suffix="ماه" />
              </Field>
              <Field label="درصد احتیاط (هزینه مالی)" hint="درصد سالانه">
                <FaPctInput value={extraRiskPct} onChange={setExtraRiskPct} />
              </Field>
              <Field label="احتمال نکول سالانه (PD)" hint="اختیاری · ۰ تا ۱۰۰٪">
                <FaPctInput value={defaultProbPct} onChange={setDefaultProbPct} />
              </Field>
              <Field label="نرخ بازیابی مطالبات" hint="اختیاری · ۰ تا ۱۰۰٪">
                <FaPctInput value={recoveryRatePct} onChange={setRecoveryRatePct} />
              </Field>
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-muted">رند کردن مبلغ قسط رو به بالا</p>
              <SegmentedControl<string>
                label="گام رند کردن"
                size="sm"
                fill
                value={String(roundStep)}
                onChange={(v) => setRoundStep(v === 'auto' ? 'auto' : (Number(v) as InstallmentRoundStep))}
                options={[
                  { value: 'auto', label: 'خودکار' },
                  { value: '1000', label: '۱ هزار' },
                  { value: '10000', label: '۱۰ هزار' },
                  { value: '100000', label: '۱۰۰ هزار' },
                  { value: '0', label: 'دقیق' }
                ]}
              />
            </div>
          </div>
        </Disclosure>
      </div>

      {/* ۳. اسنپ‌پی و فروش اعتباری */}
      <div className="space-y-3 border-t border-divider/70 pt-4">
        <p className="flex items-center gap-1.5 text-xs font-extrabold text-ink">
          <CreditCard className="h-3.5 w-3.5 text-accent" aria-hidden />
          ۲. فروش با اسنپ‌پی و پلتفرم‌های اعتباری
        </p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="کارمزد پلتفرم">
            <FaPctInput value={bnplFeePct} onChange={setBnplFeePct} />
          </Field>
          <Field label="تسویه بعد از">
            <FaTomanInput value={bnplDelayDays} onChange={setBnplDelayDays} suffix="روز" />
          </Field>
        </div>
      </div>
    </>
  );

  if (!plan) {
    return (
      <CalcShell top={top} inputs={inputs}>
        <ResultPlaceholder>قیمت خرید محصول و تعداد اقساط را وارد کنید تا مبلغ قسط و سود واقعی محاسبه شود.</ResultPlaceholder>
      </CalcShell>
    );
  }

  const realProfitPositive = plan.realProfitToday >= 0;
  const zeroInterestLoss = plan.zeroInterestRealProfitToday < 0;

  return (
    <CalcShell top={top} inputs={inputs}>
      {/* کارت هیرو مبلغ قسط */}
      <ResultHero
        label={`مبلغ هر قسط (${toFaDigits(plan.schedule.length)} ماه)`}
        value={<span className="text-accent">{tomanExact(plan.roundedMonthlyInstallment)}</span>}
        sub={
          <>
            قیمت نقدی با سود:{' '}
            <span className="font-bold text-ink">{tomanExact(plan.cashPriceWithProfit)}</span>
            {' · '}
            پیش‌پرداخت ({faPct(plan.downPaymentPercentOfCash, 0)}):{' '}
            <span className="font-bold text-ink">{tomanExact(plan.downPaymentAmount)}</span>
          </>
        }
      >
        <MetricGrid cols={4} className="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          <Metric
            label="جمع کل دریافتی"
            value={fmtTomanAmount(plan.totalNominalReceived)}
            sub={`مقدار خام قسط: ${tomanExact(plan.rawMonthlyInstallment)}`}
          />
          <Metric
            label="گران‌تر از نقد"
            value={<bdi dir="ltr" className="num-ltr text-accent">{faPct(plan.markupOverCashPercent, 1)}</bdi>}
            sub={
              plan.effectiveMonthlyIrrPercent !== null
                ? `بهره واقعی: ${faPct(plan.effectiveMonthlyIrrPercent, 2)} ماهانه روی مانده بدهی`
                : undefined
            }
          />
          <Metric
            label="سود واقعی (به پول امروز)"
            value={
              <span className={cn('num-ltr', realProfitPositive ? 'text-positive' : 'text-negative')}><span dir="rtl" className="persian-amount inline-flex items-baseline gap-1 whitespace-nowrap"><bdi dir="ltr" className="num-ltr">{tomanSigned(plan.realProfitToday).replace(/ تومان$/, '')}</bdi>{tomanSigned(plan.realProfitToday).endsWith(' تومان') && <span className="text-[0.76em] font-medium opacity-80">تومان</span>}</span></span>
            }
            sub={`بازده واقعی: ${faPct(plan.realProfitOnCostPercent, 1, true)} روی خرید`}
          />
          <Metric
            label="افت ماهانه ارزش پول (تنزیل)"
            value={<bdi dir="ltr" className="num-ltr">{faPct(plan.monthlyDiscountRatePercent, 2)}</bdi>}
            sub={
              plan.expectedCreditLossAnnualPercent > 0
                ? `سالانه: ${faPct(plan.effectiveAnnualDiscountPercent, 1)} · زیان اعتباری: ${faPct(plan.expectedCreditLossAnnualPercent, 1)}`
                : `معادل سالانه: ${faPct(plan.effectiveAnnualDiscountPercent, 1)}`
            }
          />
        </MetricGrid>
      </ResultHero>

      {onSendToCreditLedger && (
        <div className="flex justify-end">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              onSendToCreditLedger({
                description: productLabel
                  ? `فروش قسطی ${productLabel}`
                  : `فروش قسطی (${toFaDigits(plan.schedule.length)} قسط)`,
                invoiceAmount: plan.totalNominalReceived,
                paidAmount: plan.downPaymentAmount,
                followUpDate: plan.schedule[0]?.jalaliDate ?? undefined
              })
            }
          >
            ارسال پیش‌نویس به «۴. دفتر نسیه و چک»
          </Button>
        </div>
      )}

      {/* مقایسه: فروش قسطی بی‌کارمزد به همان قیمت نقد */}
      <Surface className="space-y-3 p-4 md:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
            <TrendingDown className={cn('h-4 w-4', zeroInterestLoss ? 'text-negative' : 'text-amber-500')} aria-hidden />
            اگر با همان قیمت نقد قسطی بفروشی (بدون کارمزد)
          </h3>
          {zeroInterestLoss ? (
            <Badge tone="loss">
              <AlertTriangle className="h-3 w-3" aria-hidden /> زیان واقعی به اصل سرمایه
            </Badge>
          ) : (
            <Badge tone="warn">کاهش قدرت خرید سود</Badge>
          )}
        </div>
        <KeyValueList
          dense
          rows={[
            { label: 'هر قسط (بدون کارمزد)', value: tomanExact(plan.zeroInterestMonthlyInstallment) },
            { label: 'ارزش فعلی کل دریافتی (به پول امروز)', value: tomanExact(plan.zeroInterestPresentValue) },
            {
              label: 'سود یا ضرر واقعی به پول امروز',
              value: (
                <span className={cn('num-ltr font-bold', plan.zeroInterestRealProfitToday >= 0 ? 'text-positive' : 'text-negative')}><span dir="rtl" className="persian-amount inline-flex items-baseline gap-1 whitespace-nowrap"><bdi dir="ltr" className="num-ltr">{tomanSigned(plan.zeroInterestRealProfitToday).replace(/ تومان$/, '')}</bdi>{tomanSigned(plan.zeroInterestRealProfitToday).endsWith(' تومان') && <span className="text-[0.76em] font-medium opacity-80">تومان</span>}</span></span>
              ),
              emphasis: true
            }
          ]}
        />
        {zeroInterestLoss && (
          <Notice tone="warn">
            با وجود {faPct(numOr(targetProfitPct), 0)} سود اولیه روی فاکتور، به‌خاطر تورم {faPct(plan.effectiveAnnualDiscountPercent, 0)}، فروش قسطی با قیمت نقد نه‌تنها سود شما را می‌خورد بلکه {tomanExact(Math.abs(plan.zeroInterestRealProfitToday))} از اصل پول‌تان را هم کم می‌کند.
          </Notice>
        )}
      </Surface>

      {/* کارت اسنپ‌پی و فروش اعتباری */}
      {bnpl && (
        <Surface className="space-y-3 p-4 md:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
              <Wallet className="h-4 w-4 text-accent" aria-hidden />
              قیمت ثبت در اسنپ‌پی و پلتفرم‌های اعتباری
            </h3>
            <Badge tone="neutral">
              کارمزد {faPct(numOr(bnplFeePct), 1)} · تسویه {toFaDigits(numOr(bnplDelayDays))} روزه
            </Badge>
          </div>
          <MetricGrid cols={3} className="grid-cols-1 sm:grid-cols-3">
            <Metric
              label="قیمتی که باید ثبت کنی"
              value={<span className="text-accent">{tomanExact(bnpl.suggestedListingPrice)}</span>}
              sub={`${faPct(bnpl.markupOverCashPercent, 1)} بیشتر از قیمت نقد`}
            />
            <Metric
              label="کارمزد کسرشده توسط پلتفرم"
              value={tomanExact(bnpl.platformFeeAmount)}
              sub={`واریزی اسمی: ${tomanExact(bnpl.netSettlementNominal)}`}
            />
            <Metric
              label="ارزش واقعی واریزی به پول امروز"
              value={tomanExact(bnpl.netSettlementPresentValue)}
              sub={`هدف نقدی: ${tomanExact(plan.cashPriceWithProfit)}`}
            />
          </MetricGrid>
        </Surface>
      )}

      {/* جدول سررسید اقساط */}
      <Surface className="space-y-3 p-4 md:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
            <ListOrdered className="h-4 w-4 text-accent" aria-hidden />
            جدول سررسید اقساط
          </h3>
          <span className="flex items-center gap-1 text-xs text-muted">
            <CalendarClock className="h-3.5 w-3.5" aria-hidden />
            {toFaDigits(plan.schedule.length)} قسط ماهانه
          </span>
        </div>

        {/* نمای موبایل PWA */}
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:hidden">
          {plan.schedule.map((row) => (
            <li
              key={row.index}
              className="flex items-center justify-between gap-2 rounded-xl border border-divider/80 bg-surface-2/35 px-3 py-2.5 text-xs"
            >
              <div className="min-w-0">
                <p className="font-bold text-ink">قسط {toFaDigits(row.index)}</p>
                <p className="mt-0.5 text-[11px] text-muted">
                  {row.jalaliDate ? toFaDigits(row.jalaliDate) : `ماه ${toFaDigits(row.index)}`}
                </p>
              </div>
              <div className="text-end">
                <p className="font-bold text-ink">{tomanExact(row.amount)}</p>
                <p className="mt-0.5 text-[10px] text-muted">ارزش امروز: {tomanExact(row.presentValue)}</p>
              </div>
            </li>
          ))}
        </ul>

        {/* نمای دسکتاپ */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-divider text-right text-[11px] font-bold text-muted">
                <th className="py-2 pe-3">قسط</th>
                <th className="py-2 pe-3">سررسید</th>
                <th className="py-2 pe-3">مبلغ قسط</th>
                <th className="py-2">ارزش واقعی به پول امروز</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {plan.schedule.map((row) => (
                <tr key={row.index} className="hover:bg-surface-2/30">
                  <td className="py-2 pe-3 font-bold text-ink">{toFaDigits(row.index)}</td>
                  <td className="py-2 pe-3 text-muted">
                    {row.jalaliDate ? toFaDigits(row.jalaliDate) : `ماه ${toFaDigits(row.index)}`}
                  </td>
                  <td className="py-2 pe-3 font-bold text-ink">{tomanExact(row.amount)}</td>
                  <td className="py-2 text-muted">{tomanExact(row.presentValue)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Surface>
    </CalcShell>
  );
}
