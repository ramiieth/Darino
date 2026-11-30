/**
 * صفحهٔ «صرافی‌های ایران» — یک ارز کجا ارزان‌تر خریده و کجا گران‌تر فروخته می‌شود:
 *   ۱) کارت خلاصه: ارزان‌ترین خرید، بهترین فروش، فاصلهٔ صرافی‌ها و آربیتراژ ناخالص
 *   ۲) فهرست صرافی‌ها: خرید، فروش و اسپرد هر کدام با مرتب‌سازی و نوار مقایسهٔ قیمت (وب و PWA)
 * دادهٔ /api/intel?op=irx؛ ارز انتخابی در ?coin= می‌ماند.
 */
import { useMemo, useState } from 'react';
import { ArrowDownUp, ExternalLink, RefreshCw, Sparkles, TrendingDown, TrendingUp } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { Page, PageHeader } from '@/shared/components/layout/Page';
import { Surface } from '@/shared/components/ui/GlassCard';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { ChipGroup } from '@/shared/components/ui/SegmentedControl';
import { Disclosure } from '@/shared/components/ui/Disclosure';
import { ErrorState, ListSkeleton, Notice } from '@/shared/components/ui/StateViews';
import { cn } from '@/shared/lib/cn';
import { fmtRelativeAge, toFaDigits } from '@/shared/utils/formatters';
import { COIN_FA, EXCHANGE_FA, IRX_COINS, irxSummary, type IrxCoin, type IrxPayload, type IrxSummary } from '../domain/irExchanges';
import { useIrExchanges } from '../data/intelApi';

type SortKey = 'buy' | 'sell' | 'spread';

const pct = (v: number, digits = 2) =>
  `${toFaDigits((v * 100).toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits }))}٪`;

/** تتر و ارزهای ارزان با تومان کامل، بیت‌کوین و اتریوم به میلیون */
const toman = (v: number) =>
  v >= 1e8
    ? `${toFaDigits((v / 1e6).toLocaleString('en-US', { maximumFractionDigits: 2 }))} میلیون`
    : toFaDigits(v.toLocaleString('en-US', { maximumFractionDigits: v < 100 ? 2 : 0 }));

export default function IrExchangesPage() {
  const [params, setParams] = useSearchParams();
  const raw = (params.get('coin') ?? 'USDT').toUpperCase();
  const coin: IrxCoin = (IRX_COINS as readonly string[]).includes(raw) ? (raw as IrxCoin) : 'USDT';
  const q = useIrExchanges(coin);

  return (
    <Page>
      <PageHeader
        eyebrow="نوبیتکس · والکس · بیت‌پین · رمزینکس · تبدیل · اکسیر · بیت۲۴ · آبان تتر · …"
        title="صرافی‌های ایران"
        meta={
          <p className="max-w-3xl text-sm leading-7 text-muted">
            هر ارز را کجا ارزان‌تر بخرید و کجا گران‌تر بفروشید: بهترین قیمت خرید و فروش و اسپرد در ۱۱ صرافی ایرانی، هر ۳۰ ثانیه.
          </p>
        }
        actions={
          <Button
            size="sm"
            variant="outline"
            icon={<RefreshCw className="h-3.5 w-3.5" />}
            loading={q.isFetching}
            onClick={() => void q.refetch()}
          >
            به‌روزرسانی
          </Button>
        }
      />

      <div className="space-y-5">
        <ChipGroup
          label="ارز"
          bleed
          options={IRX_COINS.map((c) => ({ value: c, label: COIN_FA[c] }))}
          value={coin}
          onChange={(c) =>
            setParams(
              (p) => {
                p.set('coin', c);
                return p;
              },
              { replace: true }
            )
          }
        />

        {q.isLoading ? (
          <ListSkeleton rows={6} />
        ) : q.isError || !q.data ? (
          <ErrorState message="قیمت صرافی‌ها دریافت نشد" onRetry={() => void q.refetch()} />
        ) : (
          <Content d={q.data} />
        )}
      </div>
    </Page>
  );
}

function Content({ d }: { d: IrxPayload }) {
  const s = irxSummary(d.rows);
  return (
    <>
      {s && <SummaryCard d={d} s={s} />}
      <Exchanges d={d} s={s} />
      <Notice tone="neutral">
        کارمزد معامله (معمولاً ۰.۱ تا ۰.۳۵٪) و کارمزد برداشت در قیمت‌ها نیست. قیمت‌ها بهترین سفارش دفتر است؛ خرید بزرگ پله‌های بعدی را هم می‌خورد و گران‌تر تمام می‌شود.
      </Notice>
      <Disclosure summary="روش محاسبه و منبع">
        <ul className="list-disc space-y-1.5 ps-5 text-xs leading-6 text-muted">
          <li>«خرید» قیمتی است که شما می‌خرید (ارزان‌ترین پیشنهاد فروش) و «فروش» قیمتی که می‌فروشید (گران‌ترین پیشنهاد خرید). اسپرد = فاصلهٔ این دو ÷ میانه‌شان.</li>
          <li>آبان تتر، اوکی اکسچنج و تترلند دفتر سفارش ندارند و خودشان قیمت می‌دهند. تترلند یک قیمت برای خرید و فروش دارد و هزینه‌اش در کارمزد است.</li>
          <li>صرافی‌ای که قیمتش بیش از ۲۰٪ با میانهٔ بقیه فرق کند کنار می‌رود (واحد اشتباه یا بازار بی‌معامله).</li>
          <li>آربیتراژ ناخالص است: کارمزد دو معامله، کارمزد و زمان انتقال بین صرافی‌ها و عمق دفتر در آن حساب نشده است.</li>
          <li>نشانی‌ها از پروژهٔ متن‌باز iran-crypto-mcp سپهر رادمرد (github.com/sepehr071). توصیهٔ مالی نیست.</li>
        </ul>
      </Disclosure>
    </>
  );
}

function SummaryCard({ d, s }: { d: IrxPayload; s: IrxSummary }) {
  const name = (r: { exchange: keyof typeof EXCHANGE_FA }) => EXCHANGE_FA[r.exchange].name;
  return (
    <Surface variant="focal" className="relative overflow-hidden p-4 sm:p-6">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-l from-gain via-[#2E5BFF] to-[#0B1B5C]"
      />
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-base font-extrabold leading-snug text-ink sm:text-lg">
            {COIN_FA[d.coin]} را ارزان‌تر از {name(s.cheapest)} بخرید
          </h3>
          <p className="mt-1 text-xs leading-6 text-muted sm:text-sm">
            بهترین قیمت فروش در <strong className="font-bold text-ink">{name(s.bestSell)}</strong> است؛ فاصلهٔ ارزان‌ترین و گران‌ترین خرید:{' '}
            <strong className="font-bold text-ink">{pct(s.gap)}</strong>
          </p>
        </div>
        <Badge tone="neutral" className="shrink-0 text-[11px]">
          به‌روز {fmtRelativeAge(d.fetchedAt)}
        </Badge>
      </div>

      {/* سه کارت KPI ریسپانسیو — بدون سرریز در PWA */}
      <dl className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-3">
        <div className="min-w-0 overflow-hidden rounded-xl border border-gain/30 bg-gain/[0.06] p-3">
          <dt className="flex items-center gap-1.5 text-[11px] font-bold text-positive">
            <TrendingDown className="h-3.5 w-3.5 shrink-0" aria-hidden />
            ارزان‌ترین خرید
          </dt>
          <dd className="mt-1.5 break-words text-lg font-extrabold leading-tight text-ink sm:text-xl">
            {toman(s.cheapest.ask)} <span className="text-xs font-semibold text-muted">تومان</span>
          </dd>
          <dd className="mt-1 truncate text-2xs font-medium text-muted">{name(s.cheapest)}</dd>
        </div>

        <div className="min-w-0 overflow-hidden rounded-xl border border-accent/25 bg-accent/[0.05] p-3">
          <dt className="flex items-center gap-1.5 text-[11px] font-bold text-accent">
            <TrendingUp className="h-3.5 w-3.5 shrink-0" aria-hidden />
            بهترین فروش
          </dt>
          <dd className="mt-1.5 break-words text-lg font-extrabold leading-tight text-ink sm:text-xl">
            {toman(s.bestSell.bid)} <span className="text-xs font-semibold text-muted">تومان</span>
          </dd>
          <dd className="mt-1 truncate text-2xs font-medium text-muted">{name(s.bestSell)}</dd>
        </div>

        <div className="min-w-0 overflow-hidden rounded-xl border border-divider/80 bg-surface-2/55 p-3">
          <dt className="flex items-center gap-1.5 text-[11px] font-bold text-muted">
            <ArrowDownUp className="h-3.5 w-3.5 shrink-0" aria-hidden />
            اسپرد {name(s.cheapest)}
          </dt>
          <dd className="mt-1.5 break-words text-lg font-extrabold leading-tight text-ink sm:text-xl">
            {pct(s.cheapest.spread)}
          </dd>
          <dd className="mt-1 truncate text-2xs text-subtle">فاصلهٔ خرید و فروش</dd>
        </div>
      </dl>

      {s.arbitrage && (
        <div className="mt-3.5 flex flex-wrap items-center gap-2 rounded-xl border border-gain/25 bg-gain/[0.07] px-3.5 py-2.5 text-xs leading-6 text-ink">
          <Sparkles className="h-4 w-4 shrink-0 text-positive" aria-hidden />
          <span>
            خرید از <strong>{name(s.arbitrage.buy)}</strong> و فروش در <strong>{name(s.arbitrage.sell)}</strong>:{' '}
            <strong className="font-extrabold text-positive">{pct(s.arbitrage.gross)}</strong> ناخالص (پیش از کارمزد معامله و انتقال)
          </span>
        </div>
      )}
    </Surface>
  );
}

function Exchanges({ d, s }: { d: IrxPayload; s: IrxSummary | null }) {
  const [sort, setSort] = useState<SortKey>('buy');

  const sortedRows = useMemo(() => {
    const list = [...d.rows];
    if (sort === 'sell') return list.sort((a, b) => b.bid - a.bid || a.ask - b.ask);
    if (sort === 'spread') return list.sort((a, b) => a.spread - b.spread || a.ask - b.ask);
    return list.sort((a, b) => a.ask - b.ask || b.bid - a.bid);
  }, [d.rows, sort]);

  const minAsk = d.rows.length ? Math.min(...d.rows.map((r) => r.ask)) : 0;
  const maxAsk = d.rows.length ? Math.max(...d.rows.map((r) => r.ask)) : 0;
  const askSpan = maxAsk - minAsk;

  const sortOptions: { key: SortKey; label: string }[] = [
    { key: 'buy', label: 'ارزان‌ترین خرید' },
    { key: 'sell', label: 'بهترین فروش' },
    { key: 'spread', label: 'کم‌ترین اسپرد' }
  ];

  return (
    <Surface className="p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-sm font-extrabold text-ink sm:text-base">
            مقایسهٔ صرافی‌ها برای {COIN_FA[d.coin]}
          </h3>
          <p className="mt-0.5 text-2xs text-muted">
            {toFaDigits(d.rows.length)} صرافی فعال · قیمت‌ها به تومان
          </p>
        </div>

        {/* دکمه‌های مرتب‌سازی لمسی */}
        <div className="flex flex-wrap items-center gap-1.5">
          {sortOptions.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setSort(opt.key)}
              className={cn(
                'rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors',
                sort === opt.key
                  ? 'border-accent bg-accent text-white shadow-2xs'
                  : 'border-divider bg-surface-2/50 text-muted hover:border-divider-strong hover:text-ink'
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* لیست کارت‌های صرافی (بهینه برای هر دو نسخه وب و PWA) */}
      <ul className="mt-4 space-y-2.5">
        {sortedRows.map((r, idx) => {
          const ex = EXCHANGE_FA[r.exchange];
          const isCheapest = s?.cheapest.exchange === r.exchange;
          const isBestSell = s?.bestSell.exchange === r.exchange && d.rows.length > 1;
          const barPct = askSpan > 0 ? Math.max(8, Math.round((1 - (r.ask - minAsk) / askSpan) * 100)) : 100;

          return (
            <li
              key={r.exchange}
              className={cn(
                'rounded-xl border p-3.5 transition-all duration-150 sm:p-4',
                isCheapest
                  ? 'border-gain/45 bg-gain/[0.04] shadow-2xs'
                  : 'border-divider/80 bg-card hover:border-accent/35 hover:bg-surface-2/30'
              )}
            >
              <div className="flex items-start justify-between gap-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span
                    className={cn(
                      'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold',
                      idx === 0
                        ? 'bg-accent text-white'
                        : 'border border-divider/80 bg-surface-2 text-muted'
                    )}
                  >
                    {toFaDigits(idx + 1)}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold text-ink">{ex.name}</span>
                      {isCheapest && <Badge tone="gain">ارزان‌ترین خرید</Badge>}
                      {isBestSell && <Badge tone="info">بهترین فروش</Badge>}
                      {ex.kind === 'broker' && <Badge tone="neutral">قیمت‌گذار</Badge>}
                    </div>
                  </div>
                </div>

                <a
                  href={ex.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`باز کردن ${ex.name}`}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-divider/70 bg-surface-2/60 text-muted transition-colors hover:border-accent/40 hover:bg-accent/10 hover:text-accent"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden />
                </a>
              </div>

              {/* سه ستون قیمت: خرید، فروش، اسپرد — ریسپانسیو و بدون سرریز در PWA */}
              <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg border border-divider/60 bg-surface-2/50 px-2.5 py-2 sm:gap-3 sm:px-3">
                <div className="min-w-0">
                  <p className="truncate text-[10px] font-semibold text-muted">خرید (از صرافی)</p>
                  <p className={cn('mt-0.5 break-words text-xs font-extrabold leading-snug sm:text-sm', isCheapest ? 'text-positive' : 'text-ink')}>
                    {toman(r.ask)}
                  </p>
                </div>
                <div className="min-w-0">
                  <p className="truncate text-[10px] font-semibold text-muted">فروش (به صرافی)</p>
                  <p className={cn('mt-0.5 break-words text-xs font-extrabold leading-snug sm:text-sm', isBestSell ? 'text-accent' : 'text-ink')}>
                    {toman(r.bid)}
                  </p>
                </div>
                <div className="min-w-0 text-end">
                  <p className="truncate text-[10px] font-semibold text-muted">اسپرد</p>
                  <p className="mt-0.5 truncate text-xs font-bold leading-snug text-ink sm:text-sm">
                    {r.ask === r.bid ? '—' : pct(r.spread)}
                  </p>
                </div>
              </div>

              {/* نوار بصری نسبت قیمت خرید */}
              {d.rows.length > 1 && (
                <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-2">
                  <div
                    className={cn('h-full rounded-full transition-all', isCheapest ? 'bg-gain' : 'bg-accent/65')}
                    style={{ width: `${barPct}%` }}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {d.missing.length > 0 && (
        <p className="mt-3.5 rounded-xl bg-surface-2/40 px-3 py-2 text-2xs leading-5 text-subtle">
          جواب نداد یا {COIN_FA[d.coin]} ندارد: {d.missing.map((e) => EXCHANGE_FA[e].name).join('، ')}
        </p>
      )}
    </Surface>
  );
}
