/**
 * ماشین‌حساب «فروش قسطی و اعتباری» — همهٔ محاسبات در domain/installmentSales؛
 * بخش فروش قسطی مستقیم به زبان ساده و روان بازنویسی شده و بخش پلتفرم‌های اعتباری (اسنپ‌پی) دست‌نخورده حفظ شده است.
 */
import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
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
  if (rounded < 0) return `منفی ${absFa} تومان`;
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

  // تنظیمات پیشرفته
  const [delayMonths, setDelayMonths] = useState('۱');
  const [extraRiskPct, setExtraRiskPct] = useState('۰');
  const [defaultProbPct, setDefaultProbPct] = useState('۰');
  const [recoveryRatePct, setRecoveryRatePct] = useState('۰');
  const [roundStep, setRoundStep] = useState<InstallmentRoundStep>('auto');

  // اسنپ‌پی و فروش اعتباری (BNPL) — خارج از محدوده این بازنویسی و دست‌نخورده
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
        <p className="text-xs font-extrabold text-ink sm:text-sm">
          فروش قسطی؛ قیمت مناسب و مبلغ هر قسط چقدر باشد؟
        </p>
        <p className="mt-0.5 text-xs leading-5 text-muted">
          قیمت فروش و مبلغ اقساط را با توجه به سود موردنظر، نرخ تورم و زمان دریافت پول محاسبه کنید تا ارزش واقعی سرمایه و سود شما حفظ شود.
        </p>
      </div>
      <Badge tone="neutral" className="max-w-full self-start whitespace-normal leading-snug sm:self-center">
        محاسبه ارزش واقعی پول در طول زمان، با درنظرگرفتن تورم، تاریخ سررسید اقساط و سال کبیسه.
      </Badge>
    </Surface>
  );

  const inputs = (
    <>
      {/* ۱. مشخصات کالا و شرایط پرداخت */}
      <div className="space-y-3">
        <p className="text-xs font-extrabold text-ink">۱. مشخصات کالا و شرایط پرداخت</p>
        <Field label="بهای تمام‌شده کالا">
          <FaTomanInput value={costPrice} onChange={setCostPrice} />
        </Field>
        <Field
          label="سود موردنظر در فروش نقدی (درصد نسبت به بهای تمام‌شده)"
          hint="ابتدا مشخص کنید اگر کالا را نقدی می‌فروختید، چه مقدار سود نسبت به بهای تمام‌شده می‌خواستید."
        >
          <FaPctInput value={targetProfitPct} onChange={setTargetProfitPct} />
        </Field>
        <Field label="تعداد اقساط (۱ تا ۶۰)">
          <FaTomanInput value={installmentCount} onChange={setInstallmentCount} suffix="ماه" />
        </Field>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-muted">نوع پیش‌پرداخت</p>
          <SegmentedControl<DownPaymentMode>
            label="نوع پیش‌پرداخت"
            size="sm"
            fill
            value={downMode}
            onChange={(m) => {
              setDownMode(m);
              setDownValue(m === 'percent' ? '۳۰' : '۷٬۲۰۰٬۰۰۰');
            }}
            options={[
              { value: 'percent', label: 'درصدی از قیمت نقدی' },
              { value: 'amount', label: 'مبلغ ثابت' }
            ]}
          />
          <Field label="میزان پیش‌پرداخت">
            {downMode === 'percent' ? (
              <FaPctInput value={downValue} onChange={setDownValue} />
            ) : (
              <FaTomanInput value={downValue} onChange={setDownValue} />
            )}
          </Field>
        </div>

        <Field
          label="نرخ تورم سالانه موردنظر"
          hint="نرخ تورم موردنظر را وارد کنید تا ارزش اقساط آینده به ارزش پول امروز محاسبه شود."
        >
          <FaPctInput value={annualInflationPct} onChange={setAnnualInflationPct} />
        </Field>
        <Field
          label="تاریخ سررسید اولین قسط"
          hint="تاریخ اولین پرداخت را مشخص کنید تا ارزش واقعی هر قسط بر اساس تاریخ سررسید آن محاسبه شود."
        >
          <Input
            dir="ltr"
            value={firstDateJalali}
            placeholder="۱۴۰۵/۰۹/۱۵"
            onChange={(e) => setFirstDateJalali(toFaDigits(e.target.value))}
          />
        </Field>
      </div>

      {/* تنظیمات پیشرفته */}
      <div className="border-t border-divider/70 pt-3">
        <Disclosure summary="تنظیمات پیشرفته">
          <div className="space-y-3 pt-1">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="فاصله اقساط تا اولین پرداخت" hint="۱ = یک ماه بعد، ۰ = هم‌زمان با خرید">
                <FaTomanInput value={delayMonths} onChange={setDelayMonths} suffix="ماه" />
              </Field>
              <Field label="درصد احتیاط (سالانه)" hint="حاشیه اطمینان یا هزینه تأمین مالی اضافه">
                <FaPctInput value={extraRiskPct} onChange={setExtraRiskPct} />
              </Field>
              <Field label="احتمال عدم پرداخت سالانه" hint="اختیاری · ۰ تا ۱۰۰٪">
                <FaPctInput value={defaultProbPct} onChange={setDefaultProbPct} />
              </Field>
              <Field label="درصد قابل وصول از مطالبات معوق" hint="اختیاری · ۰ تا ۱۰۰٪">
                <FaPctInput value={recoveryRatePct} onChange={setRecoveryRatePct} />
              </Field>
            </div>
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-muted">نحوه گرد کردن قیمت و مبلغ قسط</p>
              <SegmentedControl<string>
                label="نحوه گرد کردن قیمت"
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

      {/* ۲. بخش اختصاصی اسنپ‌پی و پلتفرم‌های اعتباری (خارج از محدوده این بازنویسی) */}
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
        <ResultPlaceholder>بهای تمام‌شده کالا و تعداد اقساط را وارد کنید تا مبلغ هر قسط و سود واقعی محاسبه شود.</ResultPlaceholder>
      </CalcShell>
    );
  }

  const realProfitPositive = plan.realProfitToday >= 0;
  const zeroInterestLoss = plan.zeroInterestRealProfitToday < 0;

  return (
    <CalcShell top={top} inputs={inputs}>
      {/* نتیجه محاسبه فروش قسطی (اولویت‌بندی‌شده: ۱. مبلغ هر قسط ۲. مجموع دریافتی ۳. قیمت نقدی ۴. سود واقعی ۵. افزایش قیمت) */}
      <ResultHero
        label={`مبلغ هر قسط (${toFaDigits(plan.schedule.length)} ماه)`}
        value={<span className="text-accent">{tomanExact(plan.roundedMonthlyInstallment)}</span>}
        sub={
          <>
            قیمت نقدی کالا با سود موردنظر:{' '}
            <span className="font-bold text-ink">{tomanExact(plan.cashPriceWithProfit)}</span>
            {' · '}
            پیش‌پرداخت ({faPct(plan.downPaymentPercentOfCash, 0)}):{' '}
            <span className="font-bold text-ink">{tomanExact(plan.downPaymentAmount)}</span>
          </>
        }
      >
        <div className="mb-3 space-y-0.5 text-[11px] leading-5 text-muted">
          <p>
            مجموع مبلغ دریافتی از مشتری (پیش‌پرداخت + تمام اقساط):{' '}
            <span className="font-bold text-ink">{fmtTomanAmount(plan.totalNominalReceived)}</span>
          </p>
          <p>
            مبلغ محاسبه‌شده هر قسط پیش از گرد کردن:{' '}
            <span className="font-semibold text-ink">{tomanExact(plan.rawMonthlyInstallment)}</span>
          </p>
        </div>

        <MetricGrid cols={4} className="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          <Metric
            label="سود واقعی شما با احتساب تورم"
            value={
              <SignedToman
                value={plan.realProfitToday}
                className={realProfitPositive ? 'text-positive' : 'text-negative'}
              />
            }
            sub={`بازده واقعی نسبت به بهای تمام‌شده: ${faPct(plan.realProfitOnCostPercent, 1, true)}`}
          />
          <Metric
            label="افزایش قیمت فروش قسطی نسبت به فروش نقدی"
            value={<bdi dir="ltr" className="num-ltr text-accent">{faPct(plan.markupOverCashPercent, 1)}</bdi>}
            sub="قیمت قسطی نسبت به قیمت نقدی چند درصد بیشتر شده است."
          />
          <Metric
            label="نرخ بازده محاسبه‌شده ماهانه"
            value={
              <bdi dir="ltr" className="num-ltr">
                {plan.effectiveMonthlyIrrPercent !== null ? faPct(plan.effectiveMonthlyIrrPercent, 2) : '—'}
              </bdi>
            }
            sub="نرخ بازده محاسبه‌شده بر اساس مبلغ و تاریخ دریافت اقساط و پیش‌پرداخت."
          />
          <Metric
            label="کاهش ماهانه ارزش پول بر اساس تورم"
            value={<bdi dir="ltr" className="num-ltr">{faPct(plan.monthlyDiscountRatePercent, 2)}</bdi>}
            sub={
              plan.expectedCreditLossAnnualPercent > 0
                ? `معادل سالانه: ${faPct(plan.effectiveAnnualDiscountPercent, 1)} · ریسک نکول: ${faPct(plan.expectedCreditLossAnnualPercent, 1)}`
                : `معادل سالانه: ${faPct(plan.effectiveAnnualDiscountPercent, 1)}`
            }
          />
        </MetricGrid>
        <p className="mt-2.5 text-[11px] leading-5 text-muted">
          «سود واقعی شما با احتساب تورم» نشان می‌دهد پس از محاسبه ارزش امروز پیش‌پرداخت و اقساط آینده و کسر بهای تمام‌شده کالا، چقدر سود واقعی باقی می‌ماند. با این نرخ تورم، ارزش پولی که در ماه‌های آینده دریافت می‌کنید نسبت به پول امروز کمتر است.
        </p>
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
            ارسال پیش‌نویس به تب «دفتر نسیه و چک»
          </Button>
        </div>
      )}

      {/* نتیجه فروش قسطی با قیمت نقدی */}
      <Surface className="space-y-3 p-4 md:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 space-y-0.5">
            <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
              <TrendingDown className={cn('h-4 w-4', zeroInterestLoss ? 'text-negative' : 'text-positive')} aria-hidden />
              اگر کالا را با قیمت نقدی و بدون افزایش قسطی بفروشید چه اتفاقی می‌افتد؟
            </h3>
            <p className="text-xs leading-5 text-muted">
              در این سناریو بررسی می‌شود اگر کالا را با همان قیمت نقدی بفروشید اما پول را به‌صورت اقساطی دریافت کنید، پس از محاسبه تورم چقدر از ارزش سرمایه شما باقی می‌ماند.
            </p>
          </div>
          {zeroInterestLoss ? (
            <Badge tone="loss">
              <AlertTriangle className="h-3 w-3" aria-hidden /> نتیجه فروش قسطی با قیمت نقدی: کاهش سرمایه
            </Badge>
          ) : (
            <Badge tone="gain">
              <CheckCircle2 className="h-3 w-3" aria-hidden /> نتیجه فروش قسطی با قیمت نقدی: سودآور
            </Badge>
          )}
        </div>
        <KeyValueList
          dense
          rows={[
            { label: 'مبلغ هر قسط بدون افزایش قیمت', value: tomanExact(plan.zeroInterestMonthlyInstallment) },
            { label: 'ارزش امروز مجموع اقساط و پیش‌پرداخت', value: tomanExact(plan.zeroInterestPresentValue) },
            {
              label: 'سود یا زیان واقعی نسبت به بهای تمام‌شده',
              value: (
                <SignedToman
                  value={plan.zeroInterestRealProfitToday}
                  className={cn('font-bold', plan.zeroInterestRealProfitToday >= 0 ? 'text-positive' : 'text-negative')}
                />
              ),
              emphasis: true
            }
          ]}
        />
        {zeroInterestLoss ? (
          <Notice tone="warn">
            با وجود اینکه قیمت فروش اولیه شامل {faPct(numOr(targetProfitPct), 0)} سود بوده، دریافت تدریجی پول در شرایط تورم {faPct(plan.effectiveAnnualDiscountPercent, 0)} باعث شده ارزش امروز دریافتی‌ها از بهای تمام‌شده کالا کمتر شود. در نتیجه{' '}
            {tomanExact(Math.abs(plan.zeroInterestRealProfitToday))} از سرمایه اولیه کاهش پیدا می‌کند.
          </Notice>
        ) : (
          <Notice tone="success">
            با توجه به شرایط واردشده، حتی در صورت فروش قسطی با قیمت نقدی، ارزش امروز دریافتی‌ها بیش از بهای تمام‌شده کالا است و{' '}
            {tomanExact(plan.zeroInterestRealProfitToday)} سود واقعی باقی می‌ماند.
          </Notice>
        )}
      </Surface>

      {/* کارت اسنپ‌پی و فروش اعتباری — دست‌نخورده و خارج از محدوده این بازنویسی */}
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

      {/* برنامه پرداخت اقساط و ارزش واقعی دریافتی */}
      <Surface className="space-y-3 p-4 md:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h3 className="flex items-center gap-2 text-sm font-bold text-ink">
              <ListOrdered className="h-4 w-4 text-accent" aria-hidden />
              برنامه پرداخت اقساط و ارزش واقعی دریافتی
            </h3>
            <p className="mt-0.5 text-xs text-muted">
              مبلغ هر قسط و ارزش همان مبلغ در زمان امروز. (مبلغ اسمی اقساط یکسان است، اما با دورتر شدن تاریخ پرداخت، ارزش واقعی آن به پول امروز کمتر می‌شود.)
            </p>
          </div>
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
                <p className="mt-0.5 text-[10px] text-muted">به پول امروز: {tomanExact(row.presentValue)}</p>
              </div>
            </li>
          ))}
        </ul>

        {/* نمای دسکتاپ */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-divider text-right text-[11px] font-bold text-muted">
                <th className="py-2 pe-3">شماره قسط</th>
                <th className="py-2 pe-3">تاریخ پرداخت</th>
                <th className="py-2 pe-3">مبلغ قابل دریافت</th>
                <th className="py-2">ارزش این قسط به پول امروز</th>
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
