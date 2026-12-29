/**
 * کارت جمع‌بندی نهایی وضعیت اقتصادی کسب‌وکار (نسخه وب و PWA)
 * - نمایش دو وضعیت مستقل: وضعیت فعالیت جاری + وضعیت مقایسه سرمایه اولیه با دلار و طلا
 * - پاسخ سریع به ۱۰ سؤال کلیدی با حاشیه سفید ظریف و بدون سرریز در نمایشگرهای کوچک
 * - توضیح خودکار و پویا به زبان ساده بر اساس داده‌های واقعی کاربر
 */
import { AlertTriangle, CheckCircle2, Info, ShieldCheck } from 'lucide-react';
import { Badge } from '@/shared/components/ui/Badge';
import { toFaDigits } from '@/shared/utils/formatters';
import { cn } from '@/shared/lib/cn';
import type { ExecutiveEconomicSummaryResult } from '@/features/calculators/domain';

function TomanInline({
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
  const prefix = signed ? (r > 0 ? '+' : r < 0 ? '-' : '') : r < 0 ? '-' : '';
  return (
    <span dir="rtl" className={cn('inline-flex items-baseline gap-0.5 whitespace-nowrap tabular-nums', className)}>
      <bdi dir="ltr" className="num-ltr">{prefix}{abs}</bdi>
      <span className="text-[0.72em] font-medium opacity-75">تومان</span>
    </span>
  );
}

const HAIRLINE =
  'rounded-2xl border border-white/80 bg-card/75 shadow-[0_1px_10px_rgba(15,23,42,0.03)] backdrop-blur-md dark:border-white/10 dark:bg-card/70';

export function ExecutiveVerdictCard({
  summary,
  actualMonthlySales
}: {
  summary: ExecutiveEconomicSummaryResult;
  actualMonthlySales: number;
}) {
  const statusTone =
    summary.operatingStatusKind === 'economic_profit'
      ? 'gain'
      : summary.operatingStatusKind === 'at_economic_be'
        ? 'neutral'
        : summary.operatingStatusKind === 'cash_loss'
          ? 'loss'
          : 'warn';

  return (
    <section className={cn('overflow-hidden', HAIRLINE)} aria-label="وضعیت فعلی کسب‌وکار">
      <div className="h-[2px] w-full bg-gradient-to-l from-accent/90 via-accent/45 to-emerald-400/50" aria-hidden />
      <div className="space-y-3 p-3 sm:p-4">
        {/* سربرگ و دو وضعیت مستقل */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="flex items-center gap-1.5 text-xs font-extrabold text-ink sm:text-sm">
              <ShieldCheck className="h-4 w-4 shrink-0 text-accent" aria-hidden />
              وضعیت فعلی کسب‌وکار؛ سود می‌کنید یا ضرر؟
            </h2>
            <p className="mt-0.5 text-[10px] text-muted sm:text-2xs">
              بر اساس فروش فعلی: <TomanInline value={actualMonthlySales} className="font-bold text-ink" /> در ماه
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={statusTone} className="text-[10px] sm:text-2xs">
              {statusTone === 'gain' ? (
                <CheckCircle2 className="h-3 w-3" aria-hidden />
              ) : (
                <AlertTriangle className="h-3 w-3" aria-hidden />
              )}
              {summary.operatingStatusLabel}
            </Badge>
          </div>
        </div>

        {/* سه سطح سربه‌سر + افزایش لازم در یک نگاه */}
        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4 sm:gap-2">
          <div className="min-w-0 rounded-xl border border-white/75 bg-white/50 p-2 dark:border-white/10 dark:bg-surface-2/30 sm:p-2.5">
            <p className="text-[9.5px] font-semibold text-muted sm:text-2xs">سربه‌سر نقدی (بقا)</p>
            <p className="mt-0.5 text-[11px] font-extrabold text-ink sm:text-xs">
              <TomanInline value={summary.cashBreakEvenMonthly} />
            </p>
            <p className="text-[9px] text-subtle sm:text-[10px]">
              روزانه: <TomanInline value={summary.cashBreakEvenDaily} />
            </p>
          </div>

          <div className="min-w-0 rounded-xl border border-white/75 bg-white/50 p-2 dark:border-white/10 dark:bg-surface-2/30 sm:p-2.5">
            <p className="text-[9.5px] font-semibold text-muted sm:text-2xs">سربه‌سر حسابداری</p>
            <p className="mt-0.5 text-[11px] font-extrabold text-ink sm:text-xs">
              <TomanInline value={summary.accountingBreakEvenMonthly} />
            </p>
            <p className="text-[9px] text-subtle sm:text-[10px]">
              روزانه: <TomanInline value={summary.accountingBreakEvenDaily} />
            </p>
          </div>

          <div className="min-w-0 rounded-xl border border-white/75 bg-white/50 p-2 dark:border-white/10 dark:bg-surface-2/30 sm:p-2.5">
            <p className="text-[9.5px] font-semibold text-muted sm:text-2xs">سربه‌سر اقتصادی</p>
            <p className="mt-0.5 text-[11px] font-extrabold text-ink sm:text-xs">
              <TomanInline value={summary.economicBreakEvenMonthly} />
            </p>
            <p className="text-[9px] text-subtle sm:text-[10px]">
              روزانه: <TomanInline value={summary.economicBreakEvenDaily} />
            </p>
          </div>

          <div className="min-w-0 rounded-xl border border-accent/25 bg-accent/[0.04] p-2 sm:p-2.5">
            <p className="text-[9.5px] font-bold text-accent sm:text-2xs">افزایش لازم تا اقتصادی</p>
            <p
              className={cn(
                'mt-0.5 text-[11px] font-extrabold sm:text-xs',
                (summary.extraMonthlyNeededForEconomicBE ?? 0) > 0 ? 'text-negative' : 'text-positive'
              )}
            >
              {(summary.extraMonthlyNeededForEconomicBE ?? 0) > 0 ? (
                <TomanInline value={summary.extraMonthlyNeededForEconomicBE} />
              ) : (
                'پوشش داده شده'
              )}
            </p>
            <p className="text-[9px] text-subtle sm:text-[10px]">
              {(summary.extraDailyNeededForEconomicBE ?? 0) > 0 ? (
                <>روزانه: <TomanInline value={summary.extraDailyNeededForEconomicBE} /></>
              ) : (
                'در محدوده سود اقتصادی'
              )}
            </p>
          </div>
        </div>

        {/* مقایسه سرمایه اولیه با دلار و طلا (در صورت وجود) */}
        {summary.totalStartupCapital !== null && (
          <div className="grid grid-cols-2 gap-1.5 border-t border-white/70 pt-2.5 dark:border-white/10 sm:grid-cols-4 sm:gap-2">
            <div className="min-w-0 text-[10px] sm:text-2xs">
              <span className="block text-muted">کل سرمایه اولیه</span>
              <TomanInline value={summary.totalStartupCapital} className="font-bold text-ink" />
            </div>
            <div className="min-w-0 text-[10px] sm:text-2xs">
              <span className="block text-muted">قابل بازیابی (خالص)</span>
              <TomanInline value={summary.netRecoverableValue} className="font-bold text-positive" />
            </div>
            <div className="min-w-0 text-[10px] sm:text-2xs">
              <span className="block text-muted">غیرقابل‌بازیابی / بدهی</span>
              <span className="flex flex-wrap gap-x-1.5 font-bold text-negative">
                <TomanInline value={summary.sunkCostsTotal} />
              </span>
            </div>
            <div className="min-w-0 text-[10px] sm:text-2xs">
              <span className="block text-muted">{summary.capitalComparisonTitle.includes('بازده') ? 'بازده تجمعی' : 'نسبت به دلار/طلا'}</span>
              <span className="font-bold text-ink">{summary.capitalStatusLabel}</span>
            </div>
          </div>
        )}

        {/* نتیجه‌گیری خودکار به زبان ساده */}
        {summary.narrativeLines.length > 0 && (
          <div className="space-y-1 rounded-xl border border-white/75 bg-white/45 px-2.5 py-2 text-[11px] leading-5 text-ink/90 dark:border-white/10 dark:bg-surface-2/30 sm:px-3 sm:text-xs">
            {summary.narrativeLines.map((line, i) => (
              <p key={i}>{line}</p>
            ))}
          </div>
        )}

        {/* گزارش ممیزی خودکار دوباره‌شماری و کمبود داده */}
        {summary.auditItems.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {summary.auditItems.map((item) => (
              <span
                key={item.code}
                className={cn(
                  'inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px]',
                  item.severity === 'warn'
                    ? 'bg-amber-500/10 text-amber-800 dark:text-amber-300'
                    : 'bg-surface-2/80 text-muted'
                )}
              >
                {item.severity === 'warn' ? (
                  <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden />
                ) : (
                  <Info className="h-3 w-3 shrink-0" aria-hidden />
                )}
                <span>{item.message}</span>
              </span>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
