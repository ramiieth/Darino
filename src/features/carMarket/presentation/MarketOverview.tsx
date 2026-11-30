/** ============================================================
 * خلاصه بازار خودرو در دوره انتخابی: شاخص میانگین تومانی/دلاری،
 * گران/ارزان‌شده‌ها، و تا ۱۵ مدل با بیشترین رشد و کاهش (فهرست اسکرول‌شونده)
 * ============================================================ */
import { Activity, TrendingDown, TrendingUp } from 'lucide-react';
import { cn } from '@/shared/lib/cn';
import { toFaDigits } from '@/shared/utils/formatters';
import { formatJalali } from '@/shared/utils/jalali';
import type { CarModelView, MarketSummary } from '../domain/models';
import { CarBrandLogo } from './CarBrandLogo';
import { ChangePill, trendOf } from './ChangeCell';
import { fmtCarPct, fmtCarTomanSigned } from './format';

/** حداقل ۱۵ خودرو برای هر برند/فیلتر */
const MOVERS = 15;

function Mover({ m, rank, onPick }: { m: CarModelView; rank: number; onPick: (m: CarModelView) => void }) {
  return (
    <button
      type="button"
      onClick={() => onPick(m)}
      className="group flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-start transition-colors hover:bg-card"
    >
      <span className="w-4 shrink-0 text-center text-[10px] font-bold text-subtle">{toFaDigits(rank)}</span>
      <CarBrandLogo brand={m.brand} label={m.brandFa} size={24} className="shrink-0" />
      <span className="min-w-0 flex-1 truncate text-xs font-semibold text-ink group-hover:text-accent">{m.model}</span>
      <ChangePill pct={m.change?.tomanPct} amount={fmtCarTomanSigned(m.change?.tomanAbs) || undefined} />
    </button>
  );
}

export function MarketOverview({
  summary,
  periodLabel,
  baseTs,
  availableFrom,
  models,
  onPick
}: {
  summary: MarketSummary;
  periodLabel: string;
  baseTs: number | null;
  availableFrom: number | null;
  models: CarModelView[];
  onPick: (m: CarModelView) => void;
}) {
  const ranked = models.filter((m) => m.onMarket && m.change).sort((a, b) => b.change!.tomanPct - a.change!.tomanPct);
  const gainers = ranked.filter((m) => m.change!.tomanPct > 0.05).slice(0, MOVERS);
  const losers = ranked.filter((m) => m.change!.tomanPct < -0.05).reverse().slice(0, MOVERS);
  const t = trendOf(summary.tomanPct);
  const hasData = summary.withChange > 0;

  return (
    <section
      aria-label="خلاصه بازار"
      className="relative overflow-hidden rounded-2xl border border-divider/85 bg-card p-4 shadow-card sm:p-5 md:p-6"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-l from-[#0B1B5C] via-[#2E5BFF] to-gain/70"
      />
      <div
        aria-hidden
        className={cn(
          'pointer-events-none absolute -top-24 end-0 h-56 w-56 rounded-full blur-3xl',
          t === 'up' ? 'bg-gain/12' : t === 'down' ? 'bg-negative/12' : 'bg-accent/10'
        )}
      />

      <div className="relative grid gap-4 lg:grid-cols-[1.15fr_1fr_1fr] lg:gap-5">
        {/* شاخص میانگین بازار */}
        <div className="flex min-w-0 flex-col justify-between rounded-xl border border-divider/70 bg-surface-2/40 p-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-accent/10 text-accent">
                <Activity className="h-4 w-4" aria-hidden />
              </span>
              <p className="truncate text-xs font-bold text-muted">شاخص بازار خودرو · {periodLabel}</p>
            </div>

            {hasData ? (
              <>
                <p
                  className={cn(
                    'mt-3 flex flex-wrap items-baseline gap-2 text-3xl font-extrabold tracking-tight sm:text-4xl',
                    t === 'up' ? 'text-positive' : t === 'down' ? 'text-negative' : 'text-ink'
                  )}
                >
                  {t === 'up' ? <TrendingUp aria-hidden className="h-7 w-7 shrink-0 self-center" /> : t === 'down' ? <TrendingDown aria-hidden className="h-7 w-7 shrink-0 self-center" /> : null}
                  <span className="num-ltr">{fmtCarPct(summary.tomanPct)}</span>
                  <span className="text-sm font-semibold text-muted sm:text-base">تومانی</span>
                </p>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <ChangePill pct={summary.usdPct} label="دلاری" size="md" />
                </div>

                <div className="mt-3.5 grid grid-cols-3 gap-2">
                  <div className="min-w-0 rounded-lg border border-gain/25 bg-gain/[0.06] px-2.5 py-2 text-center">
                    <p className="text-sm font-extrabold text-positive">{toFaDigits(summary.up)}</p>
                    <p className="truncate text-[10px] font-medium text-muted">گران‌شده</p>
                  </div>
                  <div className="min-w-0 rounded-lg border border-loss/25 bg-loss/[0.06] px-2.5 py-2 text-center">
                    <p className="text-sm font-extrabold text-negative">{toFaDigits(summary.down)}</p>
                    <p className="truncate text-[10px] font-medium text-muted">ارزان‌شده</p>
                  </div>
                  <div className="min-w-0 rounded-lg border border-divider/70 bg-card px-2.5 py-2 text-center">
                    <p className="text-sm font-extrabold text-ink">{toFaDigits(summary.flat)}</p>
                    <p className="truncate text-[10px] font-medium text-muted">بدون تغییر</p>
                  </div>
                </div>
              </>
            ) : (
              <div className="mt-3 rounded-xl border border-divider/70 bg-card p-3.5 text-xs leading-6 text-muted">
                تاریخچه دوره {periodLabel} هنوز کامل نشده
                {availableFrom && availableFrom > Date.now() ? ` — از ${formatJalali(availableFrom)} نمایش داده می‌شود` : ''}.
                <span className="mt-1 block text-2xs text-subtle">قیمت‌ها هر روز خودکار ذخیره می‌شوند.</span>
              </div>
            )}
          </div>

          {hasData && (
            <p className="mt-3 border-t border-divider/60 pt-2.5 text-2xs text-subtle">
              میانگین ساده {toFaDigits(summary.withChange)} مدل در حال عرضه{baseTs ? ` · از ${formatJalali(baseTs)}` : ''}
            </p>
          )}
        </div>

        {/* بیشترین رشد */}
        <div className="min-w-0 rounded-xl border border-gain/25 bg-gain/[0.03] p-3">
          <div className="mb-2 flex items-center justify-between gap-2 px-1">
            <p className="flex items-center gap-1.5 text-xs font-extrabold text-positive">
              <TrendingUp className="h-3.5 w-3.5" aria-hidden />
              بیشترین رشد
            </p>
            <span className="rounded-full bg-gain/15 px-2 py-0.5 text-[10px] font-bold text-positive">
              {toFaDigits(gainers.length)} مدل
            </span>
          </div>
          {gainers.length ? (
            <div className="max-h-72 space-y-0.5 overflow-y-auto pe-0.5">
              {gainers.map((m, idx) => (
                <Mover key={m.key} m={m} rank={idx + 1} onPick={onPick} />
              ))}
            </div>
          ) : (
            <p className="px-2 py-4 text-center text-xs text-subtle">—</p>
          )}
        </div>

        {/* بیشترین کاهش */}
        <div className="min-w-0 rounded-xl border border-loss/25 bg-loss/[0.03] p-3">
          <div className="mb-2 flex items-center justify-between gap-2 px-1">
            <p className="flex items-center gap-1.5 text-xs font-extrabold text-negative">
              <TrendingDown className="h-3.5 w-3.5" aria-hidden />
              بیشترین کاهش
            </p>
            <span className="rounded-full bg-loss/15 px-2 py-0.5 text-[10px] font-bold text-negative">
              {toFaDigits(losers.length)} مدل
            </span>
          </div>
          {losers.length ? (
            <div className="max-h-72 space-y-0.5 overflow-y-auto pe-0.5">
              {losers.map((m, idx) => (
                <Mover key={m.key} m={m} rank={idx + 1} onPick={onPick} />
              ))}
            </div>
          ) : (
            <p className="px-2 py-4 text-center text-xs text-subtle">—</p>
          )}
        </div>
      </div>
    </section>
  );
}
