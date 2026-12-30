/**
 * کارت جمع‌بندی نهایی وضعیت اقتصادی کسب‌وکار (نسخه وب و PWA)
 * نمایش شفاف و پله‌به‌پله ۴ سطح سربه‌سر (نقدی، حسابداری، اقتصادی، و اقتصادی + خرید مجدد کالا)
 * با توضیح کوتاه هر پله، فروش ماهانه/روزانه و فاصله دقیق از فروش فعلی.
 */
import { AlertTriangle, CheckCircle2, RefreshCw, ShieldCheck } from 'lucide-react';
import { Badge } from '@/shared/components/ui/Badge';
import { toFaDigits } from '@/shared/utils/formatters';
import { cn } from '@/shared/lib/cn';
import type { ExecutiveEconomicSummaryResult } from '@/features/calculators/domain';

export interface ReplacementBreakEvenTier {
  monthlyRequiredSales: number | null;
  dailyRequiredSales: number | null;
  monthlyRestockShortfall: number;
  sourceLabel: string;
  isItemBased: boolean;
}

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
  actualMonthlySales,
  replacementTier
}: {
  summary: ExecutiveEconomicSummaryResult;
  actualMonthlySales: number;
  replacementTier?: ReplacementBreakEvenTier;
}) {
  const statusTone =
    summary.operatingStatusKind === 'economic_profit'
      ? 'gain'
      : summary.operatingStatusKind === 'at_economic_be'
        ? 'neutral'
        : summary.operatingStatusKind === 'cash_loss'
          ? 'loss'
          : 'warn';

  const replacementMonthly = replacementTier?.monthlyRequiredSales ?? null;
  const replacementDaily = replacementTier?.dailyRequiredSales ?? null;
  const gapToReplacement =
    replacementMonthly !== null ? Math.max(0, replacementMonthly - actualMonthlySales) : null;
  const coversReplacement = replacementMonthly !== null && actualMonthlySales >= replacementMonthly;

  const tiers = [
    {
      step: 'پله ۱',
      title: 'سربه‌سر نقدی',
      desc: 'فقط اجاره و هزینه‌های جاری ماهانه پرداخت می‌شود.',
      monthly: summary.cashBreakEvenMonthly,
      daily: summary.cashBreakEvenDaily,
      highlight: 'default' as const,
      sourceNote: null as string | null
    },
    {
      step: 'پله ۲',
      title: 'سربه‌سر حسابداری',
      desc: 'علاوه بر جاری، استهلاک ماهانه دکور و تجهیزات هم پوشش داده می‌شود.',
      monthly: summary.accountingBreakEvenMonthly,
      daily: summary.accountingBreakEvenDaily,
      highlight: 'default' as const,
      sourceNote: null as string | null
    },
    {
      step: 'پله ۳',
      title: 'سربه‌سر اقتصادی',
      desc: 'ارزش کار مالک و هزینه فرصت سرمایه هم روی هزینه‌ها حساب می‌شود.',
      monthly: summary.economicBreakEvenMonthly,
      daily: summary.economicBreakEvenDaily,
      highlight: 'accent' as const,
      sourceNote: null as string | null
    },
    {
      step: 'پله ۴ · هدف امن',
      title: 'اقتصادی + خرید مجدد کالا',
      desc: 'سربه‌سر اقتصادی + جبران کسری خرید مجدد تا موجودی مغازه آب نرود.',
      monthly: replacementMonthly ?? summary.economicBreakEvenMonthly,
      daily: replacementDaily ?? summary.economicBreakEvenDaily,
      highlight: 'replacement' as const,
      sourceNote: replacementTier?.sourceLabel ?? null
    }
  ];

  const extraNeededEconomic = summary.extraMonthlyNeededForEconomicBE ?? 0;

  return (
    <section className={CARD_CLASS} aria-label="وضعیت فعلی و پله‌کان سربه‌سر کسب‌وکار">
      <div className="h-[3px] w-full bg-gradient-to-l from-accent via-accent/60 to-gain/60" aria-hidden />
      <div className="space-y-3.5 p-3.5 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-sm font-extrabold text-ink sm:text-base">
              <ShieldCheck className="h-4 w-4 shrink-0 text-accent" aria-hidden />
              <span className="min-w-0 break-words">جمع‌بندی وضعیت و ۴ پله سربه‌سر کسب‌وکار</span>
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              فروش فعلی ماهانه: <TomanInline value={actualMonthlySales} className="font-bold text-ink" />
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={statusTone} className="shrink-0">
              {statusTone === 'gain' ? (
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
              )}
              {summary.operatingStatusLabel}
            </Badge>
            {replacementTier && replacementTier.monthlyRestockShortfall > 0 && (
              <Badge tone={coversReplacement ? 'gain' : 'warn'} className="shrink-0">
                <RefreshCw className="h-3 w-3" aria-hidden />
                {coversReplacement ? 'پوشش خرید مجدد' : 'کسری خرید مجدد'}
              </Badge>
            )}
          </div>
        </div>

        {/* ۴ پله سربه‌سر کنار هم در دسکتاپ و دو ستون/تک‌ستون منظم در موبایل */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
          {tiers.map((item) => {
            const diff = item.monthly !== null ? actualMonthlySales - item.monthly : null;
            const met = diff !== null && diff >= 0;

            return (
              <div
                key={item.title}
                className={cn(
                  'flex min-w-0 flex-col justify-between gap-2 overflow-hidden rounded-xl border p-3',
                  item.highlight === 'replacement'
                    ? 'border-gold/45 bg-gold/[0.06]'
                    : item.highlight === 'accent'
                      ? 'border-accent/35 bg-accent/[0.05]'
                      : 'border-divider/70 bg-surface-2/40'
                )}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-1.5">
                    <span
                      className={cn(
                        'rounded-md px-1.5 py-0.5 text-2xs font-extrabold',
                        item.highlight === 'replacement'
                          ? 'bg-gold/15 text-gold-text'
                          : item.highlight === 'accent'
                            ? 'bg-accent/12 text-accent'
                            : 'bg-card text-muted ring-1 ring-divider/70'
                      )}
                    >
                      {item.step}
                    </span>
                    {diff !== null && (
                      <span
                        className={cn(
                          'text-2xs font-bold',
                          met ? 'text-positive' : 'text-negative'
                        )}
                      >
                        {met ? 'تأمین شده' : 'کمبود فروش'}
                      </span>
                    )}
                  </div>

                  <p
                    className={cn(
                      'text-xs font-extrabold leading-snug',
                      item.highlight === 'replacement'
                        ? 'text-gold-text'
                        : item.highlight === 'accent'
                          ? 'text-accent'
                          : 'text-ink'
                    )}
                  >
                    {item.title}
                  </p>

                  <p className="text-sm font-extrabold text-ink">
                    <TomanInline value={item.monthly} />
                  </p>

                  <p className="text-2xs text-muted">
                    روزانه: <TomanInline value={item.daily} className="font-semibold text-ink/85" />
                  </p>
                </div>

                <div className="space-y-1 border-t border-divider/55 pt-2">
                  <p className="text-2xs leading-4.5 text-muted">{item.desc}</p>
                  {diff !== null && !met && (
                    <p className="text-2xs font-bold text-negative">
                      فاصله: <TomanInline value={Math.abs(diff)} /> در ماه
                    </p>
                  )}
                  {item.sourceNote && (
                    <p className="text-2xs font-medium text-subtle">{item.sourceNote}</p>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* نوار خلاصه فاصله تا دو هدف کلیدی + توضیح متنی */}
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-divider/65 bg-surface-2/35 px-3 py-2 text-xs">
            <span className="font-semibold text-muted">فاصله تا سربه‌سر اقتصادی (پله ۳)</span>
            <span className={cn('font-extrabold', extraNeededEconomic > 0 ? 'text-negative' : 'text-positive')}>
              {extraNeededEconomic > 0 ? <TomanInline value={extraNeededEconomic} /> : 'پوشش داده شده'}
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gold/30 bg-gold/[0.05] px-3 py-2 text-xs">
            <span className="font-semibold text-muted">فاصله تا اقتصادی + خرید مجدد (پله ۴)</span>
            <span className={cn('font-extrabold', (gapToReplacement ?? 0) > 0 ? 'text-negative' : 'text-positive')}>
              {gapToReplacement !== null && gapToReplacement > 0 ? (
                <TomanInline value={gapToReplacement} />
              ) : (
                'پوشش داده شده'
              )}
            </span>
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
