import { useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Bitcoin,
  Coins,
  Gem,
  Scale,
  ShieldCheck,
  TrendingDown,
  TrendingUp
} from 'lucide-react';
import { Badge, StatusDot } from '@/shared/components/ui/Badge';
import { cn } from '@/shared/lib/cn';
import { useUsdRate } from '@/shared/store/usdtStore';
import { computeFundAnalytics } from '../domain/analytics';
import type { FamilyFundData, FundSummary } from '../domain/types';
import { TetherLogo, TomanLogo } from './CurrencyLogos';
import {
  fmtPctSigned,
  fmtTomanAmount,
  fmtTomanSigned,
  fmtUsdt,
  fmtUsdtSigned,
  hairlineCardClass,
  toFaDigits,
  whiteFrameCardClass
} from './format';

export function AnalyticsTab({
  data,
  summary
}: {
  data: FamilyFundData;
  summary: FundSummary;
}) {
  const usdRate = useUsdRate();
  const [selectedMonths, setSelectedMonths] = useState<3 | 6 | 12>(6);

  const analytics = useMemo(
    () => computeFundAnalytics(data, summary, usdRate.rate),
    [data, summary, usdRate.rate]
  );

  const activePlan =
    analytics.plans.find((p) => p.months === selectedMonths) ?? analytics.plans[1];

  const remainingPct = Math.max(0, Math.min(100, 100 - analytics.soldRatioPct));
  const tomanTone =
    analytics.tomanChange === null
      ? 'neutral'
      : analytics.tomanChange > 0
        ? 'gain'
        : analytics.tomanChange < 0
          ? 'loss'
          : 'neutral';
  const usdtTone =
    analytics.usdtChange === null
      ? 'neutral'
      : analytics.usdtChange > 0
        ? 'gain'
        : analytics.usdtChange < 0
          ? 'loss'
          : 'neutral';

  const gapIsCostlier = (analytics.replacementGapToman ?? 0) > 0;

  return (
    <div className="space-y-3.5" dir="rtl">
      {/* نوار نرخ زنده تتر مورد استفاده در تحلیل */}
      <div className={cn(hairlineCardClass, 'flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[11px]')}>
        <div className="flex items-center gap-1.5">
          <TetherLogo size={16} />
          <span className="font-semibold text-ink">مبنای نرخ زنده تتر</span>
          <StatusDot
            tone={usdRate.kind === 'live' ? 'gain' : usdRate.kind === 'stale' ? 'warn' : 'loss'}
            pulse={usdRate.kind === 'live'}
            label={
              usdRate.kind === 'live'
                ? 'زنده'
                : usdRate.kind === 'stale'
                  ? 'آخرین نرخ ذخیره‌شده'
                  : 'نامشخص'
            }
          />
        </div>
        <span className="whitespace-nowrap font-bold tabular-nums text-ink">
          {usdRate.rate ? fmtTomanAmount(usdRate.rate) : 'در دسترس نیست'}
        </span>
      </div>

      {/* دو کارت اصلی: رشد/کاهش تومانی و رشد/کاهش دلاری — هر کدام داخل کادر مستقل با حاشیه سفید ظریف دورتادور */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <GrowthFrameCard
          logo={<TomanLogo size={18} />}
          title="رشد / کاهش تومانی صندوق"
          tone={tomanTone}
          pctText={analytics.tomanChangePct !== null ? fmtPctSigned(analytics.tomanChangePct) : null}
          valueText={
            analytics.tomanChange !== null
              ? fmtTomanSigned(analytics.tomanChange)
              : analytics.hasCompleteEntryRates
                ? 'در انتظار نرخ زنده'
                : 'نرخ ورود برخی لات‌ها ثبت نشده'
          }
          leftLabel="ارزش تومانی ورود"
          leftValue={analytics.entryTotalToman !== null ? fmtTomanAmount(analytics.entryTotalToman) : '—'}
          rightLabel="ارزش تومانی امروز"
          rightValue={analytics.currentTotalToman !== null ? fmtTomanAmount(analytics.currentTotalToman) : '—'}
        />

        <GrowthFrameCard
          logo={<TetherLogo size={18} />}
          title="رشد / کاهش دلاری (تتری)"
          tone={usdtTone}
          pctText={analytics.usdtChangePct !== null ? fmtPctSigned(analytics.usdtChangePct) : null}
          valueText={analytics.usdtChange !== null ? fmtUsdtSigned(analytics.usdtChange) : 'در انتظار نرخ زنده'}
          leftLabel="کل تتر ورودی"
          leftValue={fmtUsdt(analytics.totalInUsdt)}
          rightLabel="معادل دلاری امروز"
          rightValue={analytics.currentTotalUsdt !== null ? fmtUsdt(analytics.currentTotalUsdt) : '—'}
        />
      </div>

      {/* چیدمان متوازن ۲ ستونه دسکتاپ: میزان فروش و بازخرید کنار برنامه جبران تدریجی */}
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
        <div className={cn(whiteFrameCardClass, 'space-y-3 p-3.5 lg:col-span-7')}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Activity className="h-4 w-4 text-teal-600 dark:text-teal-300" />
              <h2 className="text-xs font-bold text-ink">چقدر تتر فروش رفته و چقدر باید جبران شود؟</h2>
            </div>
            <Badge tone="neutral" className="text-[10px]">
              {toFaDigits(analytics.soldRatioPct)}٪ مصرف‌شده
            </Badge>
          </div>

          <div>
            <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-surface-2">
              <div
                className="bg-teal-500 transition-all duration-300"
                style={{ width: `${remainingPct}%` }}
              />
              <div
                className="bg-amber-400 transition-all duration-300"
                style={{ width: `${analytics.soldRatioPct}%` }}
              />
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-muted">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-teal-500" aria-hidden />
                باقی‌مانده: <strong className="tabular-nums text-ink">{fmtUsdt(analytics.remainingUsdt)}</strong>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-amber-400" aria-hidden />
                نیاز به جبران: <strong className="tabular-nums text-ink">{fmtUsdt(analytics.soldUsdt)}</strong>
              </span>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 rounded-xl border border-white/80 bg-surface-2/50 p-2.5 text-[11px] ring-1 ring-slate-900/[0.03] dark:border-white/10 sm:grid-cols-3">
            <div>
              <span className="block text-[10px] text-muted">خالص دریافتی فروش</span>
              <span className="mt-0.5 block whitespace-nowrap font-bold tabular-nums text-ink">
                {fmtTomanAmount(summary.totalSalesNetToman)}
              </span>
            </div>
            <div>
              <span className="block text-[10px] text-muted">هزینه بازخرید امروز</span>
              <span className="mt-0.5 block whitespace-nowrap font-bold tabular-nums text-teal-700 dark:text-teal-300">
                {analytics.replacementCostToman !== null ? fmtTomanAmount(analytics.replacementCostToman) : '—'}
              </span>
            </div>
            <div>
              <span className="block text-[10px] text-muted">اختلاف بازخرید</span>
              <span
                className={cn(
                  'mt-0.5 block whitespace-nowrap font-bold tabular-nums',
                  analytics.replacementGapToman === null
                    ? 'text-muted'
                    : gapIsCostlier
                      ? 'text-negative'
                      : 'text-emerald-700 dark:text-emerald-300'
                )}
              >
                {analytics.replacementGapToman !== null ? fmtTomanSigned(analytics.replacementGapToman) : '—'}
              </span>
            </div>
          </div>
        </div>

        {/* برنامه جبران تدریجی */}
        <div className={cn(whiteFrameCardClass, 'flex flex-col justify-between space-y-3 p-3.5 lg:col-span-5')}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <Scale className="h-4 w-4 text-teal-600 dark:text-teal-300" />
              <h2 className="text-xs font-bold text-ink">برنامه جبران تدریجی</h2>
            </div>
            <div className="inline-flex items-center gap-0.5 rounded-xl border border-white/80 bg-surface-2/80 p-0.5 dark:border-white/10">
              {([3, 6, 12] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setSelectedMonths(m)}
                  className={cn(
                    'rounded-lg px-2 py-1 text-[10.5px] font-semibold transition-all',
                    selectedMonths === m
                      ? 'bg-card text-ink shadow-sm'
                      : 'text-muted hover:text-ink'
                  )}
                >
                  {toFaDigits(m)} ماه
                </button>
              ))}
            </div>
          </div>

          {analytics.soldUsdt <= 0 ? (
            <p className="py-4 text-center text-[11px] leading-relaxed text-muted">
              هنوز تتری فروخته نشده؛ موجودی صندوق کامل است و نیازی به جبران نیست.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl border border-white/80 bg-teal-500/7 p-2.5 dark:border-white/10 dark:bg-teal-400/10">
                <span className="block text-[10px] text-muted">خرید تتر ماهانه</span>
                <span className="mt-0.5 block whitespace-nowrap text-xs font-bold tabular-nums text-teal-700 dark:text-teal-300">
                  {fmtUsdt(activePlan.monthlyUsdt)}
                </span>
              </div>
              <div className="rounded-xl border border-white/80 bg-sky-500/7 p-2.5 dark:border-white/10 dark:bg-sky-400/10">
                <span className="block text-[10px] text-muted">معادل تومانی ماهانه</span>
                <span className="mt-0.5 block whitespace-nowrap text-xs font-bold tabular-nums text-sky-700 dark:text-sky-300">
                  {activePlan.monthlyToman !== null ? fmtTomanAmount(activePlan.monthlyToman) : '—'}
                </span>
              </div>
              <div className="col-span-2 rounded-xl border border-white/80 bg-surface-2/60 p-2.5 dark:border-white/10">
                <span className="block text-[10px] text-muted">رشد ریاضی لازم روی تتر باقی‌مانده</span>
                <span className="mt-0.5 block whitespace-nowrap text-xs font-bold tabular-nums text-ink">
                  {analytics.requiredReturnOnRemainingPct !== null
                    ? fmtPctSigned(analytics.requiredReturnOnRemainingPct)
                    : '—'}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* گزینه‌های جبران و سرمایه‌گذاری (تحلیلی و آموزشی) */}
      <div className={cn(whiteFrameCardClass, 'space-y-3 p-3.5')}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-bold text-ink">مسیرهای ممکن برای جبران ارزش صندوق</h2>
          <Badge tone="neutral" className="text-[10px]">تحلیلی · بدون تضمین سود</Badge>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          <OptionCard
            icon={<Coins className="h-4 w-4 text-amber-600 dark:text-amber-300" />}
            title="طلا یا صندوق طلا"
            risk="متوسط"
            riskTone="warn"
            horizon="۶ تا ۱۸ ماه"
            description="مناسب حفظ قدرت خرید تومانی و پوشش تورم با نوسان کمتر از رمزارزها."
          />
          <OptionCard
            icon={<Bitcoin className="h-4 w-4 text-orange-500" />}
            title="بیت‌کوین"
            risk="بالا"
            riskTone="loss"
            horizon="۱ تا ۳ سال"
            description="پتانسیل رشد دلاری بلندمدت؛ نامناسب برای بخش نقدی و نیاز فوری صندوق."
          />
          <OptionCard
            icon={<Gem className="h-4 w-4 text-indigo-500 dark:text-indigo-300" />}
            title="اتریوم"
            risk="بالا"
            riskTone="loss"
            horizon="۱ تا ۳ سال"
            description="گزینهٔ مکمل با نوسان بیشتر از بیت‌کوین؛ صرفاً برای سهم کوچک و افق طولانی."
          />
          <OptionCard
            icon={<ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-300" />}
            title="استیبل‌کوین / درآمد ثابت"
            risk="کم"
            riskTone="gain"
            horizon="کوتاه‌مدت"
            description="مناسب نقدینگی اصلی صندوق تا هزینه‌های جاری بدون ریسک دلاری تامین شوند."
          />
        </div>

        <div className="flex items-start gap-2 rounded-xl border border-amber-200/60 bg-amber-500/7 px-3 py-2 text-[10.5px] leading-relaxed text-amber-900 dark:border-amber-500/20 dark:bg-amber-400/10 dark:text-amber-200">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            درصد رشد نمایش‌داده‌شده کاملاً ریاضی است ({fmtUsdt(analytics.soldUsdt)} تقسیم بر {fmtUsdt(analytics.remainingUsdt)}) و به معنای بازدهی تضمینی نیست. سرمایهٔ موردنیاز برای هزینه‌های نزدیک نباید در دارایی‌های پرنوسان قفل شود.
          </span>
        </div>
      </div>
    </div>
  );
}

function GrowthFrameCard({
  logo,
  title,
  tone,
  pctText,
  valueText,
  leftLabel,
  leftValue,
  rightLabel,
  rightValue
}: {
  logo: React.ReactNode;
  title: string;
  tone: 'gain' | 'loss' | 'neutral';
  pctText: string | null;
  valueText: string;
  leftLabel: string;
  leftValue: string;
  rightLabel: string;
  rightValue: string;
}) {
  return (
    <div className={cn(whiteFrameCardClass, 'p-3.5 sm:p-4')}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {logo}
          <span className="text-[11.5px] font-bold text-ink sm:text-xs">{title}</span>
        </div>
        {pctText && (
          <Badge tone={tone} className="text-[10px]">
            <span dir="ltr" className="tabular-nums">
              {pctText}
            </span>
          </Badge>
        )}
      </div>

      <div
        className={cn(
          'mt-2.5 flex items-center gap-1.5 text-[16px] font-extrabold tracking-tight tabular-nums sm:text-[18px]',
          tone === 'gain'
            ? 'text-emerald-700 dark:text-emerald-300'
            : tone === 'loss'
              ? 'text-negative'
              : 'text-muted'
        )}
      >
        {tone === 'gain' && <TrendingUp className="h-4 w-4 shrink-0" />}
        {tone === 'loss' && <TrendingDown className="h-4 w-4 shrink-0" />}
        <span>{valueText}</span>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 border-t border-divider/60 pt-2.5 text-[10.5px]">
        <div>
          <span className="block text-subtle">{leftLabel}</span>
          <span className="mt-0.5 block whitespace-nowrap font-semibold tabular-nums text-ink">
            {leftValue}
          </span>
        </div>
        <div>
          <span className="block text-subtle">{rightLabel}</span>
          <span className="mt-0.5 block whitespace-nowrap font-semibold tabular-nums text-ink">
            {rightValue}
          </span>
        </div>
      </div>
    </div>
  );
}

function OptionCard({
  icon,
  title,
  risk,
  riskTone,
  horizon,
  description
}: {
  icon: React.ReactNode;
  title: string;
  risk: string;
  riskTone: 'gain' | 'warn' | 'loss';
  horizon: string;
  description: string;
}) {
  return (
    <div className="flex flex-col justify-between rounded-xl border border-white/90 bg-surface-2/40 p-2.5 ring-1 ring-slate-900/[0.03] dark:border-white/10">
      <div>
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            {icon}
            <span className="truncate text-[11.5px] font-bold text-ink">{title}</span>
          </div>
          <Badge tone={riskTone} className="shrink-0 text-[9.5px]">
            ریسک {risk}
          </Badge>
        </div>
        <p className="mt-1.5 text-[10.5px] leading-relaxed text-muted">{description}</p>
      </div>
      <div className="mt-2 border-t border-divider/50 pt-1.5 text-[10px] font-medium text-subtle">
        افق پیشنهادی: {horizon}
      </div>
    </div>
  );
}
