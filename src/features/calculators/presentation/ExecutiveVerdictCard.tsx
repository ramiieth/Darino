/**
 * کارت جمع‌بندی نهایی وضعیت اقتصادی کسب‌وکار (نسخه وب و PWA)
 * چیدمان خلوت، عناوین کوتاه بدون سرریز از کادر و نمایش شفاف سه سطح سربه‌سر.
 */
import { AlertTriangle, CheckCircle2, ShieldCheck } from 'lucide-react';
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
    <span dir="rtl" className={cn('inline-flex max-w-full flex-wrap items-baseline gap-1 tabular-nums', className)}>
      <bdi dir="ltr" className="num-ltr">{prefix}{abs}</bdi>
      <span className="text-[0.76em] font-medium opacity-75">تومان</span>
    </span>
  );
}

const CARD_CLASS =
  'overflow-hidden rounded-2xl border border-white/85 bg-card/90 shadow-[0_1px_12px_rgba(15,23,42,0.04)] dark:border-white/10 dark:bg-card/80';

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

  const kpis = [
    {
      title: 'سربه‌سر نقدی',
      monthly: summary.cashBreakEvenMonthly,
      daily: summary.cashBreakEvenDaily,
      accent: false
    },
    {
      title: 'سربه‌سر حسابداری',
      monthly: summary.accountingBreakEvenMonthly,
      daily: summary.accountingBreakEvenDaily,
      accent: false
    },
    {
      title: 'سربه‌سر اقتصادی',
      monthly: summary.economicBreakEvenMonthly,
      daily: summary.economicBreakEvenDaily,
      accent: true
    }
  ];

  const extraNeeded = summary.extraMonthlyNeededForEconomicBE ?? 0;

  return (
    <section className={CARD_CLASS} aria-label="وضعیت فعلی کسب‌وکار">
      <div className="h-[3px] w-full bg-gradient-to-l from-accent via-accent/60 to-gain/60" aria-hidden />
      <div className="space-y-3.5 p-3.5 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-ink sm:text-base">
              <ShieldCheck className="h-4 w-4 shrink-0 text-accent" aria-hidden />
              <span className="min-w-0 break-words">وضعیت فعلی کسب‌وکار</span>
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              فروش فعلی: <TomanInline value={actualMonthlySales} className="font-bold text-ink" /> در ماه
            </p>
          </div>
          <Badge tone={statusTone} className="shrink-0">
            {statusTone === 'gain' ? (
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
            )}
            {summary.operatingStatusLabel}
          </Badge>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {kpis.map((item) => (
            <div
              key={item.title}
              className={cn(
                'min-w-0 overflow-hidden rounded-xl border p-3',
                item.accent
                  ? 'border-accent/35 bg-accent/[0.05]'
                  : 'border-divider/70 bg-surface-2/40'
              )}
            >
              <p className={cn('text-xs font-bold leading-snug', item.accent ? 'text-accent' : 'text-muted')}>
                {item.title}
              </p>
              <p className="mt-1.5 text-sm font-extrabold text-ink">
                <TomanInline value={item.monthly} />
              </p>
              <p className="mt-1 text-2xs text-muted">
                روزانه: <TomanInline value={item.daily} className="font-semibold text-ink/85" />
              </p>
            </div>
          ))}

          <div className="min-w-0 overflow-hidden rounded-xl border border-divider/70 bg-surface-2/40 p-3">
            <p className="text-xs font-bold leading-snug text-muted">فاصله تا سود اقتصادی</p>
            <p className={cn('mt-1.5 text-sm font-extrabold', extraNeeded > 0 ? 'text-negative' : 'text-positive')}>
              {extraNeeded > 0 ? <TomanInline value={extraNeeded} /> : 'پوشش داده شده'}
            </p>
            <p className="mt-1 text-2xs text-muted">
              {(summary.extraDailyNeededForEconomicBE ?? 0) > 0 ? (
                <>روزانه: <TomanInline value={summary.extraDailyNeededForEconomicBE} className="font-semibold text-ink/85" /></>
              ) : (
                'در محدوده سود اقتصادی'
              )}
            </p>
          </div>
        </div>

        {summary.narrativeLines[0] && (
          <p className="rounded-xl border border-divider/60 bg-surface-2/35 px-3 py-2 text-xs leading-6 text-ink/90">
            {summary.narrativeLines[0]}
          </p>
        )}
      </div>
    </section>
  );
}
