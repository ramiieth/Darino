/**
 * داشبورد — بخش پرپچوال: سود/زیان همهٔ پلتفرم‌ها در بازهٔ انتخابی (۲۴ ساعت/۷ روز/۳۰ روز/از ابتدا)
 * + سود/زیان بسته‌شده، باز و ارزش حساب؛ یک کارت برای هر حساب (آرکوس، لایتر رابین‌هود، لایتر، هایپرلیکوئید،
 * تی‌اکس‌فلو، و با کلید فقط‌خواندنی env: اوندو پرپس).
 * محاسبات در domain/perpPortfolio؛ داده در data/usePerpVenues.
 */
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ChevronDown, TrendingUp } from 'lucide-react';
import { Surface } from '@/shared/components/ui/GlassCard';
import { Badge } from '@/shared/components/ui/Badge';
import { LogoImage } from '@/shared/components/ui/EntityLogo';
import { buttonClass } from '@/shared/components/ui/Button';
import { SegmentedControl } from '@/shared/components/ui/SegmentedControl';
import { Metric, MetricGrid, MoneyValue } from '@/shared/components/ui/FinancialValue';
import { faNumber, toFaDigits } from '@/shared/utils/formatters';
import { cn } from '@/shared/lib/cn';
import type { ConnectedPortfolio } from '@/features/connected/data/useConnectedPortfolio';
import { perpTotals, type PnlPeriod, type PerpVenue, type PerpVenueAccount } from '../domain/perpPortfolio';
import { usePerpVenues } from '../data/usePerpVenues';
import { MarketAssetIdentity } from './MarketAssetIdentity';

/** to: مسیر داخلی (کارنامهٔ هایپرلیکوئید در میز معامله) · href: پلتفرم بیرونی */
const VENUE: Record<PerpVenue, { name: string; logo: string; network?: string; to?: (a: PerpVenueAccount) => string; href?: string; cta?: string }> = {
  arcus: { name: 'آرکوس', logo: '/logos/platform-arcus.png', to: () => '/arcus' },
  'lighter-robinhood': { name: 'لایتر رابین‌هود', logo: '/logos/platform-lighter.png', network: '/logos/chain-4663.svg', to: () => '/lighter-robinhood' },
  'lighter-mainnet': { name: 'لایتر', logo: '/logos/platform-lighter.png', to: () => '/lighter' },
  hyperliquid: { name: 'هایپرلیکوئید', logo: '/logos/token-hype.png', to: (a) => `/desk?a=${a.address ?? ''}`, cta: 'کارنامه و تاریخچهٔ معاملات' },
  txflow: { name: 'تی‌اکس‌فلو', logo: '/logos/platform-txflow.png', to: () => '/txflow' },
  ondo: { name: 'اوندو پرپس', logo: '/logos/platform-ondo.png', to: () => '/ondo-perps' },
  variational: { name: 'وریشنال', logo: '/logos/platform-variational.png', network: '/logos/chain-42161.png', to: () => '/variational' }
};
type Range = PnlPeriod | 'all';
const RANGES: { value: Range; label: string; title: string }[] = [
  { value: 'day', label: '۲۴ ساعت', title: '۲۴ ساعت گذشته' },
  { value: 'week', label: '۷ روز', title: '۷ روز گذشته' },
  { value: 'month', label: '۳۰ روز', title: '۳۰ روز گذشته' },
  { value: 'all', label: 'از ابتدا', title: 'از ابتدا' }
];
const rangeTitle = (r: Range) => RANGES.find((x) => x.value === r)!.title;
const pnlIn = (a: { allTimePnl: number | null; periodPnl: Record<PnlPeriod, number | null> }, r: Range) => (r === 'all' ? a.allTimePnl : a.periodPnl[r]);
const fmtPosSize = (n: number | null) => {
  if (n === null || !Number.isFinite(n)) return '—';
  const abs = Math.abs(n);
  const max = abs >= 100 ? 2 : abs >= 1 ? 3 : 5;
  return faNumber(n, { maximumFractionDigits: max });
};
const fmtPosPrice = (n: number | null) => {
  if (n === null || !Number.isFinite(n)) return '—';
  const abs = Math.abs(n);
  const max = abs >= 1000 ? 1 : abs >= 10 ? 2 : abs >= 1 ? 3 : 5;
  return faNumber(n, { maximumFractionDigits: max });
};
const exactNum = (n: number | null) => (n === null || !Number.isFinite(n) ? undefined : String(n));

function StatusBadge({ a }: { a: PerpVenueAccount }) {
  if (a.status === 'loading') return <Badge>در حال دریافت</Badge>;
  if (a.status === 'error')
    return (
      <span title={a.error}>
        <Badge tone="warn">دریافت نشد</Badge>
      </span>
    );
  if (a.stale) return <Badge tone="warn">قدیمی</Badge>;
  return null;
}

function VenueCard({ a, range }: { a: PerpVenueAccount; range: Range }) {
  const v = VENUE[a.venue];
  const state = a.status === 'loading' ? 'loading' : 'ready';
  return (
    <Surface className="group flex flex-col gap-4 p-4 transition-all duration-200 hover:border-accent/35 hover:shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="relative shrink-0">
            <LogoImage src={v.logo} label={v.name} size={38} />
            {v.network && (
              <span className="absolute -bottom-1 -end-1 rounded-full bg-card p-px">
                <LogoImage src={v.network} label="رابین‌هود" size={15} />
              </span>
            )}
          </span>
          <div className="min-w-0">
            <p className="font-bold text-ink">{v.name}</p>
            <p className="truncate text-xs text-muted">{a.label}</p>
          </div>
        </div>
        <StatusBadge a={a} />
      </div>

      <Metric
        size="lg"
        label={`سود/زیان ${rangeTitle(range)}`}
        value={<MoneyValue value={pnlIn(a, range)} signed tone="auto" state={state} />}
        sub={a.venue === 'txflow' && range !== 'all' && pnlIn(a, range) === null ? 'سری دوره‌ای عمومی ندارد (از ابتدا در دسترس است)' : undefined}
      />

      <MetricGrid cols={3} className="!gap-x-3 rounded-xl border border-divider/70 bg-surface-2/50 p-3">
        <Metric size="sm" label="بسته‌شده" value={<MoneyValue value={a.realizedPnl} signed tone="auto" state={state} />} />
        <Metric size="sm" label="باز" value={<MoneyValue value={a.unrealizedPnl} signed tone="auto" state={state} />} />
        <Metric size="sm" label="ارزش حساب" value={<MoneyValue value={a.equity} state={state} />} />
      </MetricGrid>

      <div className="mt-auto space-y-2.5 border-t border-divider/70 pt-3">
        {a.positions.length ? (
          <details className="group/pos overflow-hidden rounded-xl border border-divider/80 bg-surface-2/35 transition-colors">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2.5 text-xs font-bold text-ink transition-colors hover:bg-surface-2/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent/35 [&::-webkit-details-marker]:hidden">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 shrink-0 rounded-full bg-accent" aria-hidden />
                <span>{`${toFaDigits(a.positions.length)} پوزیشن باز`}</span>
              </span>
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-divider/70 bg-card/90 text-muted transition-colors group-hover/pos:border-accent/35 group-hover/pos:text-accent">
                <ChevronDown
                  aria-hidden
                  className="h-3.5 w-3.5 transition-transform duration-200 group-open/pos:rotate-180"
                />
              </span>
            </summary>
            <ul className="space-y-2 border-t border-divider/60 p-2.5">
              {a.positions.map((p, i) => {
                const isLong = p.side === 'long';
                const pnlTone =
                  p.pnl === null || p.pnl === 0
                    ? 'bg-surface-2/80 border-divider/60'
                    : p.pnl > 0
                      ? 'bg-gain/10 border-gain/25'
                      : 'bg-loss/10 border-loss/25';
                const stats: { label: string; value: string; title?: string; tone?: string }[] = [
                  { label: 'حجم', value: fmtPosSize(p.size), title: exactNum(p.size) },
                  { label: 'قیمت ورود', value: fmtPosPrice(p.entry), title: exactNum(p.entry) }
                ];
                if (p.mark !== null) {
                  stats.push({ label: 'قیمت مارک', value: fmtPosPrice(p.mark), title: exactNum(p.mark) });
                }
                if (p.liquidation !== null) {
                  stats.push({ label: 'لیکویید', value: fmtPosPrice(p.liquidation), title: exactNum(p.liquidation), tone: 'text-negative' });
                }
                const gridCols = stats.length === 3 ? 'grid-cols-3' : 'grid-cols-2';
                return (
                  <li
                    key={`${p.symbol}-${i}`}
                    className={cn(
                      'rounded-xl border border-divider/80 border-s-[3px] bg-card p-3 shadow-2xs transition-colors',
                      isLong ? 'border-s-gain' : 'border-s-loss'
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <MarketAssetIdentity symbol={p.symbol} robinhood={a.venue === 'lighter-robinhood'} />
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1.5">
                        <Badge tone={isLong ? 'gain' : 'loss'} className="text-[11px] font-bold">
                          {isLong ? 'لانگ' : 'شورت'}
                        </Badge>
                        <span className={cn('inline-flex items-center rounded-lg border px-2 py-0.5 text-xs font-bold', pnlTone)}>
                          <MoneyValue value={p.pnl} signed tone="auto" />
                        </span>
                      </div>
                    </div>

                    <div
                      className={cn(
                        'mt-2.5 grid gap-2 rounded-lg border border-divider/55 bg-surface-2/50 px-2.5 py-2',
                        gridCols
                      )}
                    >
                      {stats.map((st) => (
                        <div key={st.label} className="min-w-0" title={st.title}>
                          <p className="truncate text-[10px] font-medium text-muted">{st.label}</p>
                          <p className={cn('num-ltr mt-0.5 truncate text-xs font-bold tabular-nums text-ink', st.tone)}>
                            {st.value}
                          </p>
                        </div>
                      ))}
                    </div>
                  </li>
                );
              })}
            </ul>
          </details>
        ) : (
          <p className="rounded-xl border border-dashed border-divider/80 bg-surface-2/30 px-3 py-2.5 text-xs text-muted">
            {a.status === 'ready' ? 'پوزیشن بازی وجود ندارد؛ کل سود/زیان این حساب بسته‌شده است.' : ' '}
          </p>
        )}
        {v.to ? (
          <Link to={v.to(a)} className={cn(buttonClass('ghost', 'sm'), 'mt-1 w-full justify-between hover:bg-surface-2/80')}>
            {v.cta ?? `تاریخچه و جزئیات ${v.name}`}
            <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" aria-hidden />
          </Link>
        ) : v.href ? (
          <a
            href={v.href}
            target="_blank"
            rel="noopener noreferrer"
            className={cn(buttonClass('ghost', 'sm'), 'mt-1 w-full justify-between hover:bg-surface-2/80')}
          >
            باز کردن {v.name}
            <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-0.5" aria-hidden />
          </a>
        ) : null}
      </div>
    </Surface>
  );
}

export function PerpPortfolioSection({ arcus }: { arcus: ConnectedPortfolio['arcus'] }) {
  const accounts = usePerpVenues(arcus);
  const [range, setRange] = useState<Range>('all');
  if (!accounts.length) return null;
  const t = perpTotals(accounts);
  const loading = accounts.every((a) => a.status === 'loading') ? 'loading' : 'ready';

  return (
    <section aria-labelledby="perp-portfolio-title" className="space-y-4">
      <Surface variant="focal" className="relative space-y-5 overflow-hidden p-5 md:p-6">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-l from-accent/80 via-gain/60 to-accent/40"
        />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-accent/10 text-accent">
                <TrendingUp className="h-4 w-4" aria-hidden />
              </span>
              <h2 id="perp-portfolio-title" className="text-sm font-semibold text-muted">
                سود/زیان پرپچوال
              </h2>
            </div>
            <div className="mt-2 text-3xl font-extrabold tracking-tight md:text-4xl">
              <MoneyValue value={pnlIn(t, range)} signed tone="auto" state={loading} />
            </div>
            <p className="mt-1.5 text-xs text-muted">
              {rangeTitle(range)} · {toFaDigits(t.accounts)} حساب · {toFaDigits(t.positions)} پوزیشن باز
              {t.partial && ' · برخی مقادیر در دسترس نیست و در جمع نیامده'}
            </p>
          </div>
          <SegmentedControl
            label="بازهٔ سود/زیان"
            size="sm"
            options={RANGES.map(({ value, label }) => ({ value, label }))}
            value={range}
            onChange={setRange}
          />
        </div>
        <MetricGrid cols={3} className="!gap-3 border-t border-divider/80 pt-4">
          <div className="rounded-xl border border-divider/70 bg-surface-2/50 p-3">
            <Metric
              label="سود/زیان بسته‌شده"
              value={<MoneyValue value={t.realizedPnl} signed tone="auto" state={loading} />}
              sub="معاملات بسته + فاندینگ − کارمزد"
            />
          </div>
          <div className="rounded-xl border border-divider/70 bg-surface-2/50 p-3">
            <Metric
              label="سود/زیان باز"
              value={<MoneyValue value={t.unrealizedPnl} signed tone="auto" state={loading} />}
              sub="پوزیشن‌های فعلی"
            />
          </div>
          <div className="rounded-xl border border-divider/70 bg-surface-2/50 p-3">
            <Metric label="ارزش کل حساب‌ها" value={<MoneyValue value={t.equity} state={loading} />} />
          </div>
        </MetricGrid>
      </Surface>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {accounts.map((a) => (
          <VenueCard key={a.id} a={a} range={range} />
        ))}
      </div>
      <p className="text-2xs leading-5 text-muted">
        سود/زیان از ابتدا: آرکوس و تی‌اکس‌فلو = ارزش حساب − خالص واریز؛ لایتر = سود/زیان معاملات پرپ از تاریخچهٔ خود لایتر (اسپات جداست)؛ هایپرلیکوئید = تاریخچهٔ تجمعی صرافی. بسته‌شده = از ابتدا − باز.
        واحد حساب‌ها یو اس دی کوین/دلار جهانی است و ≈ ۱ دلار در نظر گرفته شده. این مبالغ جدا از مجموع کیف پول‌ها نمایش داده می‌شوند.
      </p>
    </section>
  );
}
