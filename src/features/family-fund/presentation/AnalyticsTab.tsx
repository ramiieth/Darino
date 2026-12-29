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
  toFaDigits
} from './format';

/** کارت با حاشیه سفید ظریف دورتادور برای نسخه PWA و وب */
const whiteFrameCardClass =
  'min-w-0 rounded-2xl border border-white/95 bg-card/85 p-3 shadow-[0_2px_14px_rgba(15,23,42,0.045)] ring-1 ring-slate-900/[0.04] backdrop-blur-md dark:border-white/20 dark:bg-card/75 dark:ring-white/[0.06] sm:p-3.5';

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
    <div className="space-y-3" dir="rtl">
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

      {/* دو کارت اصلی: رشد/کاهش تومانی و رشد/کاهش دلاری — هر کدام داخل کادر با حاشیه سفید ظریف دورتادور */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div className={whiteFrameCardClass}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <TomanLogo size={17} />
              <span className="text-[11px] font-bold text-ink sm:text-xs">رشد / کاهش تومانی صندوق</span>
            </div>
            {analytics.tomanChangePct !== null && (
              <Badge tone={tomanTone} className="text-[10px]">
                <span dir="ltr" className="tabular-nums">
                  {fmtPctSigned(analytics.tomanChangePct)}
                </span>
              </Badge>
            )}
          </div>

          <div
            className={cn(
              'mt-2 flex items-center gap-1.5 text-[15px] font-bold tabular-nums sm:text-base',
              tomanTone === 'gain'
                ? 'text-emerald-700 dark:text-emerald-300'
                : tomanTone === 'loss'
                  ? 'text-negative'
                  : 'text-muted'
            )}
          >
            {tomanTone === 'gain' && <TrendingUp className="h-4 w-4 shrink-0" />}
            {tomanTone === 'loss' && <TrendingDown className="h-4 w-4 shrink-0" />}
            <span>
              {analytics.tomanChange !== null
                ? fmtTomanSigned(analytics.tomanChange)
                : analytics.hasCompleteEntryRates
                  ? 'در انتظار نرخ زنده'
                  : 'نرخ ورود برخی لات‌ها ثبت نشده'}
            </span>
          </div>

          <div className="mt-2 grid grid-cols-2 gap-2 border-t border-divider/60 pt-2 text-[10.5px]">
            <div>
              <span className="block text-subtle">ارزش تومانی ورود</span>
              <span className="mt-0.5 block whitespace-nowrap font-semibold tabular-nums text-ink">
                {analytics.entryTotalToman !== null ? fmtTomanAmount(analytics.entryTotalToman) : '—'}
              </span>
            </div>
            <div>
              <span className="block text-subtle">ارزش تومانی امروز</span>
              <span className="mt-0.5 block whitespace-nowrap font-semibold tabular-nums text-ink">
                {analytics.currentTotalToman !== null ? fmtTomanAmount(analytics.currentTotalToman) : '—'}
              </span>
            </div>
          </div>
        </div>

        <div className={whiteFrameCardClass}>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <TetherLogo size={17} />
              <span className="text-[11px] font-bold text-ink sm:text-xs">رشد / کاهش دلاری (تتری)</span>
            </div>
            {analytics.usdtChangePct !== null && (
              <Badge tone={usdtTone} className="text-[10px]">
                <span dir="ltr" className="tabular-nums">
                  {fmtPctSigned(analytics.usdtChangePct)}
                </span>
              </Badge>
            )}
          </div>

          <div
            className={cn(
              'mt-2 flex items-center gap-1.5 text-[15px] font-bold tabular-nums sm:text-base',
              usdtTone === 'gain'
                ? 'text-emerald-700 dark:text-emerald-300'
                : usdtTone === 'loss'
                  ? 'text-negative'
                  : 'text-muted'
            )}
          >
            {usdtTone === 'gain' && <TrendingUp className="h-4 w-4 shrink-0" />}
            {usdtTone === 'loss' && <TrendingDown className="h-4 w-4 shrink-0" />}
            <span>
              {analytics.usdtChange !== null ? fmtUsdtSigned(analytics.usdtChange) : 'در انتظار نرخ زنده'}
            </span>
          </div>

          <div className="mt-2 grid grid-cols-2 gap-2 border-t border-divider/60 pt-2 text-[10.5px]">
            <div>
              <span className="block text-subtle">کل تتر ورودی</span>
              <span className="mt-0.5 block whitespace-nowrap font-semibold tabular-nums text-ink">
                {fmtUsdt(analytics.totalInUsdt)}
              </span>
            </div>
            <div>
              <span className="block text-subtle">معادل دلاری امروز</span>
              <span className="mt-0.5 block whitespace-nowrap font-semibold tabular-nums text-ink">
                {analytics.currentTotalUsdt !== null ? fmtUsdt(analytics.currentTotalUsdt) : '—'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* وضعیت فروش رفته و نیاز به جبران */}
      <div className={cn(hairlineCardClass, 'space-y-2.5 p-3 sm:p-3.5')}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Activity className="h-4 w-4 text-sky-600 dark:text-sky-300" />
            <h2 className="text-xs font-bold text-ink">چقدر تتر فروش رفته و چقدر باید جبران شود؟</h2>
          </div>
          <Badge tone="info" className="text-[10px]">
            {toFaDigits(analytics.soldRatioPct)}٪ مصرف‌شده
          </Badge>
        </div>

        {/* نوار پیشرفت مصرف تتر */}
        <div>
          <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-surface-2">
            <div
              className="bg-sky-500 transition-all duration-300"
              style={{ width: `${remainingPct}%` }}
            />
            <div
              className="bg-amber-400 transition-all duration-300"
              style={{ width: `${analytics.soldRatioPct}%` }}
            />
          </div>
          <div className="mt-1.5 flex items-center justify-between text-[10.5px] text-muted">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-sky-500" aria-hidden />
              باقی‌مانده: <strong className="tabular-nums text-ink">{fmtUsdt(analytics.remainingUsdt)}</strong>
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-amber-400" aria-hidden />
              نیاز به جبران: <strong className="tabular-nums text-ink">{fmtUsdt(analytics.soldUsdt)}</strong>
            </span>
          </div>
        </div>

        {/* جزئیات هزینه بازخرید امروز */}
        <div className="grid grid-cols-1 gap-2 rounded-xl bg-surface-2/55 p-2.5 text-[11px] sm:grid-cols-3">
          <div>
            <span className="block text-[10px] text-muted">خالص دریافتی از فروش</span>
            <span className="mt-0.5 block whitespace-nowrap font-bold tabular-nums text-ink">
              {fmtTomanAmount(summary.totalSalesNetToman)}
            </span>
          </div>
          <div>
            <span className="block text-[10px] text-muted">هزینه بازخرید امروز</span>
            <span className="mt-0.5 block whitespace-nowrap font-bold tabular-nums text-sky-700 dark:text-sky-300">
              {analytics.replacementCostToman !== null ? fmtTomanAmount(analytics.replacementCostToman) : '—'}
            </span>
          </div>
          <div>
            <span className="block text-[10px] text-muted">اختلاف هزینه بازخرید</span>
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
      <div className={cn(hairlineCardClass, 'space-y-2.5 p-3 sm:p-3.5')}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Scale className="h-4 w-4 text-violet-600 dark:text-violet-300" />
            <h2 className="text-xs font-bold text-ink">برنامه جبران تدریجی تتر</h2>
          </div>
          <div className="inline-flex items-center gap-1 rounded-xl bg-surface-2 p-0.5">
            {([3, 6, 12] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setSelectedMonths(m)}
                className={cn(
                  'rounded-lg px-2 py-1 text-[10.5px] font-semibold transition-colors',
                  selectedMonths === m ? 'bg-card text-ink shadow-sm' : 'text-muted hover:text-ink'
                )}
              >
                {toFaDigits(m)} ماهه
              </button>
            ))}
          </div>
        </div>

        {analytics.soldUsdt <= 0 ? (
          <p className="py-2 text-[11px] text-muted">
            هنوز تتری فروخته نشده؛ موجودی صندوق کامل است و نیازی به جبران نیست.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <div className="rounded-xl bg-violet-500/8 p-2.5 dark:bg-violet-400/10">
              <span className="block text-[10px] text-muted">خرید تتر در هر ماه</span>
              <span className="mt-0.5 block whitespace-nowrap text-xs font-bold tabular-nums text-violet-700 dark:text-violet-300">
                {fmtUsdt(activePlan.monthlyUsdt)}
              </span>
            </div>
            <div className="rounded-xl bg-sky-500/8 p-2.5 dark:bg-sky-400/10">
              <span className="block text-[10px] text-muted">مبلغ تومانی ماهانه (نرخ فعلی)</span>
              <span className="mt-0.5 block whitespace-nowrap text-xs font-bold tabular-nums text-sky-700 dark:text-sky-300">
                {activePlan.monthlyToman !== null ? fmtTomanAmount(activePlan.monthlyToman) : '—'}
              </span>
            </div>
            <div className="col-span-2 rounded-xl bg-surface-2/65 p-2.5 sm:col-span-1">
              <span className="block text-[10px] text-muted">رشد لازم روی تتر باقی‌مانده</span>
              <span className="mt-0.5 block whitespace-nowrap text-xs font-bold tabular-nums text-ink">
                {analytics.requiredReturnOnRemainingPct !== null
                  ? fmtPctSigned(analytics.requiredReturnOnRemainingPct)
                  : '—'}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* گزینه‌های جبران و سرمایه‌گذاری (تحلیلی و آموزشی) */}
      <div className={cn(hairlineCardClass, 'space-y-2.5 p-3 sm:p-3.5')}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-bold text-ink">مسیرهای ممکن برای جبران ارزش صندوق</h2>
          <Badge tone="neutral" className="text-[10px]">تحلیلی · بدون تضمین سود</Badge>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <OptionCard
            icon={<Coins className="h-4 w-4 text-amber-600 dark:text-amber-300" />}
            title="طلا یا صندوق طلا"
            risk="متوسط"
            riskTone="warn"
            horizon="۶ تا ۱۸ ماه"
            description="مناسب حفظ قدرت خرید تومانی و پوشش تورم در کنار نوسان کمتر نسبت به رمزارزها."
          />
          <OptionCard
            icon={<Bitcoin className="h-4 w-4 text-orange-500" />}
            title="بیت‌کوین"
            risk="بالا"
            riskTone="loss"
            horizon="۱ تا ۳ سال"
            description="پتانسیل رشد دلاری در افق بلندمدت؛ اما برای بخش نقدی و نیاز فوری صندوق حمایتی خانواده مناسب نیست."
          />
          <OptionCard
            icon={<Gem className="h-4 w-4 text-indigo-500 dark:text-indigo-300" />}
            title="اتریوم"
            risk="بالا"
            riskTone="loss"
            horizon="۱ تا ۳ سال"
            description="گزینهٔ مکمل با نوسان بیشتر از بیت‌کوین؛ صرفاً برای بخش کوچکی از سرمایهٔ با افق طولانی."
          />
          <OptionCard
            icon={<ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-300" />}
            title="استیبل‌کوین / درآمد ثابت دلاری"
            risk="کم"
            riskTone="gain"
            horizon="کوتاه‌مدت"
            description="مناسب اصل نقدینگی صندوق حمایتی تا هزینه‌های جاری بدون ریسک افت ارزش دلاری تامین شوند."
          />
        </div>

        <div className="flex items-start gap-2 rounded-xl bg-amber-500/8 px-3 py-2 text-[10.5px] leading-relaxed text-amber-900 dark:bg-amber-400/10 dark:text-amber-200">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            درصد رشد نمایش‌داده‌شده کاملاً ریاضی است ({fmtUsdt(analytics.soldUsdt)} تقسیم بر {fmtUsdt(analytics.remainingUsdt)}) و به معنای بازدهی تضمینی نیست. سرمایهٔ موردنیاز برای هزینه‌های نزدیک نباید در دارایی‌های پرنوسان قفل شود.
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
    <div className="rounded-xl border border-white/80 bg-surface-2/40 p-2.5 shadow-[0_1px_6px_rgba(15,23,42,0.025)] dark:border-white/10">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {icon}
          <span className="text-[11.5px] font-bold text-ink">{title}</span>
        </div>
        <Badge tone={riskTone} className="text-[10px]">ریسک {risk}</Badge>
      </div>
      <p className="mt-1.5 text-[10.5px] leading-relaxed text-muted">{description}</p>
      <div className="mt-1.5 text-[10px] font-medium text-subtle">افق پیشنهادی: {horizon}</div>
    </div>
  );
}
