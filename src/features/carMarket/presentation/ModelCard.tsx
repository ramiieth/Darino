/** ============================================================
 * کارت مدل خودرو: لوگو، نام، وضعیت تولید، قیمت مبنا (آخرین سال ساخت)،
 * معادل دلاری، تغییر تومانی/دلاری دوره و نمودارک روند
 * ============================================================ */
import { memo } from 'react';
import { cn } from '@/shared/lib/cn';
import { toFaDigits } from '@/shared/utils/formatters';
import { formatJalali } from '@/shared/utils/jalali';
import type { SeriesPoint } from '../domain/changes';
import type { CarModelView } from '../domain/models';
import { CarBrandLogo } from './CarBrandLogo';
import { ChangePill } from './ChangeCell';
import { Sparkline } from './Sparkline';
import { CategoryBadge, StatusBadge } from './StatusBadge';
import { fmtCarPct, fmtCarToman, fmtCarTomanSigned, fmtCarUsd, fmtCarUsdSigned } from './format';

export const ModelCard = memo(function ModelCard({
  model: m,
  series,
  onPick
}: {
  model: CarModelView;
  series: SeriesPoint[] | undefined;
  onPick: (m: CarModelView) => void;
}) {
  const r = m.basis.row;
  const price = r.market ?? r.dealer;
  const isFactoryOnly = r.market === null && r.dealer !== null;
  const years = [...new Set(m.trims.map((t) => t.row.year))].length;

  return (
    <button
      type="button"
      onClick={() => onPick(m)}
      className={cn(
        'group flex h-full w-full flex-col rounded-2xl border border-divider/85 bg-card p-3.5 text-start shadow-card transition-all duration-200 sm:p-4',
        'hover:-translate-y-0.5 hover:border-accent/40 hover:shadow-card-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
        m.status === 'stopped' && 'bg-surface-2/40'
      )}
    >
      {/* هدر کارت: لوگو + برند + نام مدل + برچسب‌ها */}
      <div className="flex items-start gap-3">
        <CarBrandLogo brand={m.brand} label={m.brandFa} size={42} className="shrink-0 shadow-2xs ring-1 ring-divider/60" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-2xs font-medium text-muted">{m.brandFa}</p>
          <p className="truncate text-sm font-extrabold text-ink transition-colors group-hover:text-accent">{m.model}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-1">
            <StatusBadge model={m} />
            <CategoryBadge category={m.category} />
            {r.source === 'divar' && (
              <span
                className="rounded-full bg-accent-soft px-2 py-0.5 text-2xs font-semibold text-accent"
                title="صدک ۶۵ آگهی‌های سالم دیوار تهران در ۷ تا ۱۴ روز اخیر"
              >
                بازار دیوار{r.n ? ` · ${toFaDigits(r.n)} آگهی` : ''}
              </span>
            )}
            {isFactoryOnly && (
              <span className="rounded-full bg-warn/15 px-2 py-0.5 text-2xs font-semibold text-warn" title="قیمت بازار آزاد ثبت نشده؛ مبلغ نمایشی قیمت کارخانه است">
                قیمت کارخانه
              </span>
            )}
          </div>
        </div>
      </div>

      {/* باکس قیمت مبنا + معادل دلاری + نمودارک — مقاوم در برابر سرریز در نسخه PWA */}
      <div className="mt-3.5 flex items-end justify-between gap-2.5 rounded-xl border border-divider/60 bg-surface-2/45 p-3">
        <div className="min-w-0 flex-1">
          <p className="truncate text-2xs font-medium text-subtle">
            مدل {toFaDigits(r.year)}
            {r.option ? ` · ${r.option}` : ''}
            {years > 1 ? ` · ${toFaDigits(years)} سال` : ''}
          </p>
          <p className="mt-0.5 break-words text-lg font-extrabold leading-tight tracking-tight text-ink sm:text-xl">
            {fmtCarToman(price)}
            <span className="ms-1 text-xs font-semibold text-muted">تومان</span>
          </p>
          <p className="mt-0.5 truncate text-xs font-medium text-muted">≈ {fmtCarUsd(m.basis.marketUsd)}</p>
        </div>
        <Sparkline values={(series ?? []).map((p) => p.toman)} className="shrink-0" />
      </div>

      {/* نوار تغییرات و حباب */}
      <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-3">
        {m.delisted ? (
          <span className="text-2xs text-muted">آخرین قیمت ثبت‌شده: {m.lastSeenTs ? formatJalali(m.lastSeenTs) : '—'}</span>
        ) : (
          <>
            <ChangePill
              pct={m.change?.tomanPct}
              label="تومانی"
              amount={fmtCarTomanSigned(m.change?.tomanAbs) || undefined}
              estimated={m.change?.basis === 'source'}
            />
            <ChangePill
              pct={m.change?.usdPct}
              label="دلاری"
              amount={m.change?.usdAbs != null ? fmtCarUsdSigned(m.change.usdAbs) : undefined}
            />
            {m.basis.gapPct !== null && (
              <span
                className="ms-auto rounded-md bg-surface-2 px-1.5 py-0.5 text-2xs font-semibold text-subtle"
                title="اختلاف قیمت بازار با کارخانه"
              >
                حباب {fmtCarPct(m.basis.gapPct)}
              </span>
            )}
            {m.basis.stale && (
              <span className="ms-auto text-2xs font-medium text-warn">
                قیمت {r.marketUpdatedAt ? formatJalali(r.marketUpdatedAt) : 'قدیمی'}
              </span>
            )}
          </>
        )}
      </div>
    </button>
  );
});
