/**
 * Calculator layout primitives — shared across all Darino calculators.
 *
 *   CalcShell         INPUT (start column, sticky on desktop) · RESULT (end column)
 *   ResultHero        dominant output + top subtle gradient bar + secondary metrics
 *   ResultPlaceholder inviting empty state before inputs are filled
 *   StatCard          legacy alias → renders Metric
 */
import type { ReactNode } from 'react';
import { Calculator, SlidersHorizontal } from 'lucide-react';
import { Surface } from '@/shared/components/ui/GlassCard';
import { Metric, AmountText } from '@/shared/components/ui/FinancialValue';
import { cn } from '@/shared/lib/cn';

export function CalcShell({
  inputs,
  children,
  inputTitle = 'ورودی‌ها',
  resultTitle = 'نتایج و تحلیل',
  top,
  stacked = false
}: {
  inputs: ReactNode;
  children: ReactNode;
  inputTitle?: string;
  resultTitle?: string;
  /** کارت تمام‌عرض بالای ورودی‌ها (مثلاً «وضعیت امروز») — روی موبایل اول دیده می‌شود */
  top?: ReactNode;
  /** چیدمان گام‌به‌گام: ابتدا ورودی‌ها در بالا، سپس نتایج در پایین */
  stacked?: boolean;
}) {
  if (stacked) {
    return (
      <div className="space-y-5">
        {top && <div className="min-w-0">{top}</div>}
        <section aria-label={inputTitle} className="min-w-0 space-y-3">
          <div className="flex items-center gap-2.5 px-0.5">
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-accent/12 text-xs font-extrabold text-accent">
              ۱
            </span>
            <h2 className="min-w-0 break-words text-sm font-extrabold text-ink sm:text-base">{inputTitle}</h2>
          </div>
          <Surface className="space-y-4 rounded-2xl border border-white/85 bg-card/90 p-3.5 shadow-[0_1px_12px_rgba(15,23,42,0.04)] dark:border-white/10 dark:bg-card/80 sm:p-5">
            {inputs}
          </Surface>
        </section>
        <section aria-label={resultTitle} aria-live="polite" className="min-w-0 space-y-3.5">
          <div className="flex items-center gap-2.5 px-0.5">
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-accent/12 text-xs font-extrabold text-accent">
              ۲
            </span>
            <h2 className="min-w-0 break-words text-sm font-extrabold text-ink sm:text-base">{resultTitle}</h2>
          </div>
          <div className="space-y-4">{children}</div>
        </section>
      </div>
    );
  }
  return (
    <div className="grid gap-5 lg:grid-cols-12 lg:gap-7">
      {top && <div className="min-w-0 lg:col-span-12">{top}</div>}
      <section aria-label={inputTitle} className="min-w-0 lg:col-span-4">
        <Surface className="space-y-4 border-divider/90 p-3.5 sm:p-4 lg:sticky lg:top-8">
          <div className="flex items-center gap-2 border-b border-divider/70 pb-3">
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-accent/10 text-accent">
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />
            </span>
            <h2 className="text-sm font-bold text-ink">{inputTitle}</h2>
          </div>
          {inputs}
        </Surface>
      </section>
      <section aria-label="نتیجه" aria-live="polite" className="min-w-0 space-y-4 sm:space-y-5 lg:col-span-8">
        {children}
      </section>
    </div>
  );
}

export function ResultHero({
  label,
  value,
  sub,
  aside,
  children
}: {
  label: string;
  value: ReactNode;
  sub?: ReactNode;
  aside?: ReactNode;
  /** secondary metrics (MetricGrid) */
  children?: ReactNode;
}) {
  return (
    <Surface variant="focal" className="relative overflow-hidden p-4 sm:p-5 md:p-6">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-l from-accent via-gain/65 to-transparent"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -end-16 -top-16 h-40 w-40 rounded-full bg-accent/[0.06] blur-3xl"
      />
      <div className="relative flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-muted sm:text-xs md:text-sm">{label}</p>
          <div className="mt-1.5 text-lg font-extrabold tracking-tight text-ink sm:text-2xl md:text-3xl">{value}</div>
          {sub && <div className="mt-1.5 text-xs leading-5 text-muted sm:text-xs md:text-sm md:leading-6">{sub}</div>}
        </div>
        {aside}
      </div>
      {children && <div className="relative mt-5 border-t border-divider/80 pt-5">{children}</div>}
    </Surface>
  );
}

/** Empty result placeholder: tells the user what is missing */
export function ResultPlaceholder({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-[13rem] flex-col items-center justify-center gap-3 rounded-card border border-dashed border-divider-strong bg-surface-2/35 px-6 py-10 text-center text-sm text-muted">
      <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-card text-muted shadow-card ring-1 ring-divider/80">
        <Calculator className="h-5 w-5" aria-hidden />
      </span>
      <p className="max-w-sm leading-6">{children}</p>
    </div>
  );
}

/** @deprecated legacy stat tile — renders the shared Metric */
export function StatCard({
  label,
  value,
  sub,
  tone = 'neutral'
}: {
  label: string;
  value: string;
  sub?: string;
  tone?: 'neutral' | 'positive' | 'negative' | 'accent';
  delay?: number;
}) {
  return (
    <Metric
      size="md"
      label={label}
      value={
        <span className={cn('num-ltr', tone === 'positive' && 'text-positive', tone === 'negative' && 'text-negative')}>
          <AmountText text={value} />
        </span>
      }
      sub={sub}
    />
  );
}
