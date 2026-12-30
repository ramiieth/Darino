/**
 * بخش تجمیعی «آیا پول فروش برای خرید مجدد کالا کافی است؟» برای تب اول
 * - بهینه‌شده برای PWA و موبایل (بدون شکستن واحد تومان و بدون سرریز از کادر)
 * - نمایش هزینه‌ها، کسورات و کسری‌ها با رنگ قرمز (text-negative)
 */
import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, PackagePlus, RefreshCw, Trash2 } from 'lucide-react';
import { Surface } from '@/shared/components/ui/GlassCard';
import { Field, Input } from '@/shared/components/ui/Input';
import { Button } from '@/shared/components/ui/Button';
import { Badge } from '@/shared/components/ui/Badge';
import { KeyValueList } from '@/shared/components/ui/FinancialValue';
import { Notice } from '@/shared/components/ui/StateViews';
import { toEnDigits, toFaDigits } from '@/shared/utils/formatters';
import { cn } from '@/shared/lib/cn';
import {
  calcInventoryReplacementSummary,
  type InventoryReplacementItemInput,
  type InventoryReplacementSummary
} from '@/features/calculators/domain';
import { numOr } from './parse';

interface EditableReplacementRow {
  id: string;
  name: string;
  quantityTotal: string;
  quantitySold: string;
  historicalUnitCost: string;
  currentSellingPrice: string;
  manualReplacementUnitCost: string;
  estimateIncreasePercent: string;
  restockFreightPerUnit: string;
  restockMiscPerUnit: string;
  variableCostPerSoldUnit: string;
}

function groupDigits(raw: string): string {
  const digits = toEnDigits(raw).replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '');
  return digits === '' ? '' : Number(digits).toLocaleString('en-US');
}

function TomanField({
  value,
  onChange,
  placeholder = '۰'
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <Input
      dir="ltr"
      inputMode="numeric"
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(groupDigits(e.target.value))}
      suffix="تومان"
    />
  );
}

/** مبلغ تومان همیشه در یک خط بدون شکستن واحد */
function TomanAmount({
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
  const sign = signed ? (r > 0 ? '+' : r < 0 ? '-' : '') : r < 0 ? '-' : '';
  return (
    <span dir="rtl" className={cn('inline-flex items-baseline gap-0.5 whitespace-nowrap tabular-nums', className)}>
      <bdi dir="ltr" className="num-ltr">{sign}{abs}</bdi>
      <span className="text-[0.76em] font-medium opacity-75">تومان</span>
    </span>
  );
}

const EMPTY_ROW = (id: string, name: string): EditableReplacementRow => ({
  id,
  name,
  quantityTotal: '',
  quantitySold: '',
  historicalUnitCost: '',
  currentSellingPrice: '',
  manualReplacementUnitCost: '',
  estimateIncreasePercent: '',
  restockFreightPerUnit: '',
  restockMiscPerUnit: '',
  variableCostPerSoldUnit: ''
});

const BASIS_LABEL: Record<string, string> = {
  manual_supplier: 'قیمت تأمین‌کننده',
  fx_or_inflation_estimate: 'تخمین ارزی/تورمی',
  historical: 'خرید اولیه'
};

export function ReplacementInventorySection({
  onSummaryChange
}: {
  onSummaryChange?: (summary: InventoryReplacementSummary | null) => void;
} = {}) {
  const [rows, setRows] = useState<EditableReplacementRow[]>([EMPTY_ROW('rep-1', '')]);

  const updateRow = (id: string, patch: Partial<EditableReplacementRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const addRow = () => {
    setRows((prev) => [...prev, EMPTY_ROW(`rep-${Date.now()}`, '')]);
  };

  const removeRow = (id: string) => {
    setRows((prev) => prev.filter((r) => r.id !== id));
  };

  const summary = useMemo(() => {
    const items: InventoryReplacementItemInput[] = rows
      .filter((r) => numOr(r.quantitySold) > 0 || numOr(r.historicalUnitCost) > 0)
      .map((r, idx) => ({
        id: r.id,
        name: r.name.trim() || `کالای ${toFaDigits(idx + 1)}`,
        quantityTotal: numOr(r.quantityTotal) || numOr(r.quantitySold),
        quantitySold: numOr(r.quantitySold),
        historicalUnitCost: numOr(r.historicalUnitCost),
        currentSellingPrice: numOr(r.currentSellingPrice),
        manualReplacementUnitCost: numOr(r.manualReplacementUnitCost) > 0 ? numOr(r.manualReplacementUnitCost) : null,
        estimateIncreasePercent: r.estimateIncreasePercent.trim() !== '' ? numOr(r.estimateIncreasePercent) : null,
        restockFreightPerUnit: numOr(r.restockFreightPerUnit),
        restockMiscPerUnit: numOr(r.restockMiscPerUnit),
        variableCostPerSoldUnit: numOr(r.variableCostPerSoldUnit)
      }));
    if (items.length === 0) return null;
    return calcInventoryReplacementSummary(items);
  }, [rows]);

  useEffect(() => {
    onSummaryChange?.(summary);
  }, [summary, onSummaryChange]);

  return (
    <Surface className="space-y-3 p-3 sm:space-y-4 sm:p-4 md:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <h3 className="flex items-center gap-1.5 text-xs font-bold text-ink sm:text-sm">
            <RefreshCw className="h-4 w-4 shrink-0 text-accent" aria-hidden />
            آیا پول فروش برای خرید مجدد کالا کافی است؟
          </h3>
          <p className="text-xs leading-5 text-muted sm:text-xs">
            مقایسه سود خرید اولیه با بهای جایگزینی امروز و کسری یا مازاد خرید مجدد.
          </p>
        </div>
        <Button size="sm" variant="outline" icon={<PackagePlus className="h-3.5 w-3.5" />} onClick={addRow}>
          افزودن کالا
        </Button>
      </div>

      {/* فرم ورود کالاها */}
      <ul className="space-y-2.5">
        {rows.map((row, idx) => (
          <li key={row.id} className="space-y-2.5 rounded-xl border border-divider/85 bg-surface-2/35 p-2.5 sm:p-3.5">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-card text-xs font-bold text-muted ring-1 ring-divider/70">
                {toFaDigits(idx + 1)}
              </span>
              <Input
                aria-label="نام کالا"
                value={row.name}
                placeholder="نام کالا (کفش، گوشی...)"
                onChange={(e) => updateRow(row.id, { name: e.target.value })}
                className="min-w-0 flex-1"
              />
              {rows.length > 1 && (
                <button
                  type="button"
                  aria-label={`حذف ${row.name || `کالای ${toFaDigits(idx + 1)}`}`}
                  onClick={() => removeRow(row.id)}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-loss/10 hover:text-negative"
                >
                  <Trash2 className="h-4 w-4" aria-hidden />
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 sm:gap-2.5 lg:grid-cols-4">
              <Field label="تعداد کل موجودی">
                <Input
                  dir="ltr"
                  inputMode="numeric"
                  value={row.quantityTotal}
                  placeholder="عدد"
                  onChange={(e) => updateRow(row.id, { quantityTotal: groupDigits(e.target.value) })}
                  suffix="عدد"
                />
              </Field>
              <Field label="تعداد فروخته‌شده">
                <Input
                  dir="ltr"
                  inputMode="numeric"
                  value={row.quantitySold}
                  placeholder="عدد"
                  onChange={(e) => updateRow(row.id, { quantitySold: groupDigits(e.target.value) })}
                  suffix="عدد"
                />
              </Field>
              <Field label="خرید اولیه هر واحد">
                <TomanField value={row.historicalUnitCost} onChange={(v) => updateRow(row.id, { historicalUnitCost: v })} />
              </Field>
              <Field label="فروش فعلی هر واحد">
                <TomanField value={row.currentSellingPrice} onChange={(v) => updateRow(row.id, { currentSellingPrice: v })} />
              </Field>
              <Field label="جایگزینی امروز">
                <TomanField
                  value={row.manualReplacementUnitCost}
                  onChange={(v) => updateRow(row.id, { manualReplacementUnitCost: v })}
                />
              </Field>
              <Field label="تخمین افزایش (٪)">
                <Input
                  dir="ltr"
                  inputMode="decimal"
                  value={row.estimateIncreasePercent}
                  placeholder="۰"
                  onChange={(e) => updateRow(row.id, { estimateIncreasePercent: e.target.value })}
                  suffix="٪"
                />
              </Field>
              <Field label="حمل و خرید مجدد">
                <TomanField
                  value={row.restockFreightPerUnit}
                  onChange={(v) => updateRow(row.id, { restockFreightPerUnit: v })}
                />
              </Field>
              <Field label="هزینه متغیر فروش">
                <TomanField
                  value={row.variableCostPerSoldUnit}
                  onChange={(v) => updateRow(row.id, { variableCostPerSoldUnit: v })}
                />
              </Field>
            </div>
          </li>
        ))}
      </ul>

      {!summary ? (
        <p className="rounded-lg border border-divider/60 bg-surface-2/30 px-3 py-2 text-xs text-muted">
          حداقل یک کالا با تعداد فروخته‌شده و قیمت‌ها وارد کنید.
        </p>
      ) : (
        <div className="space-y-3">
          {summary.hasPaperProfitButShortfall && (
            <Notice tone="warn" title="هشدار کسری سرمایه جایگزینی">
              روی کاغذ سود کرده‌اید، اما به دلیل افزایش قیمت خرید مجدد، پول فروش برای خرید همان تعداد کالا کافی نیست و موجودی شما آب می‌رود.
            </Notice>
          )}

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            <div className="min-w-0 rounded-xl border border-divider/75 bg-surface-2/45 p-3">
              <p className="text-xs font-semibold text-muted">سود بر اساس خرید اولیه</p>
              <p className="mt-1 text-sm font-extrabold">
                <TomanAmount
                  value={summary.totalHistoricalGrossProfit}
                  signed
                  className={summary.totalHistoricalGrossProfit >= 0 ? 'text-positive' : 'text-negative'}
                />
              </p>
            </div>
            <div className="min-w-0 rounded-xl border border-divider/75 bg-surface-2/45 p-3">
              <p className="text-xs font-semibold text-muted">سود یا زیان خرید مجدد امروز</p>
              <p className="mt-1 text-sm font-extrabold">
                <TomanAmount
                  value={summary.totalReplacementGrossProfit}
                  signed
                  className={summary.totalReplacementGrossProfit >= 0 ? 'text-positive' : 'text-negative'}
                />
              </p>
            </div>
            <div
              className={cn(
                'min-w-0 rounded-xl border p-3',
                summary.totalRestockCapitalGap < 0
                  ? 'border-negative/35 bg-negative/[0.05]'
                  : 'border-positive/35 bg-positive/[0.05]'
              )}
            >
              <p className="text-xs font-semibold text-muted">
                {summary.totalRestockCapitalGap < 0 ? 'کسری پول برای خرید مجدد' : 'مازاد پول پس از خرید مجدد'}
              </p>
              <p className="mt-1 text-sm font-extrabold">
                <TomanAmount
                  value={summary.totalRestockCapitalGap}
                  signed
                  className={summary.totalRestockCapitalGap >= 0 ? 'text-positive' : 'text-negative'}
                />
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-divider/80 bg-surface-2/35 px-3 py-1.5 sm:px-3.5 sm:py-2">
            <KeyValueList
              dense
              rows={[
                { label: 'فروخته‌شده', value: <span className="whitespace-nowrap">{toFaDigits(summary.totalUnitsSold.toLocaleString('en-US'))} عدد</span> },
                { label: 'ارزش فروش کل', value: <TomanAmount value={summary.totalSalesRevenue} className="text-positive" /> },
                { label: 'بهای تاریخی فروخته‌شده', value: <TomanAmount value={summary.totalHistoricalCogs} className="text-negative" /> },
                { label: 'هزینه خرید مجدد کالاها', value: <TomanAmount value={summary.totalReplacementGoodsCost} className="text-negative" /> },
                { label: 'هزینه حمل و تأمین جدید', value: <TomanAmount value={summary.totalRestockExtraCosts} className="text-negative" /> },
                { label: 'کل پول لازم برای جایگزینی', value: <TomanAmount value={summary.totalRestockNeeded} className="text-negative" />, emphasis: true },
                { label: 'قابل استفاده از محل فروش', value: <TomanAmount value={summary.totalAvailableForRestock} /> },
                {
                  label: summary.totalRestockCapitalGap < 0 ? 'کسری سرمایه جایگزینی' : 'مازاد سرمایه جایگزینی',
                  value: (
                    <TomanAmount
                      value={summary.totalRestockCapitalGap}
                      signed
                      className={summary.totalRestockCapitalGap >= 0 ? 'text-positive' : 'text-negative'}
                    />
                  ),
                  emphasis: true
                },
                ...(summary.totalUnitsRemaining > 0
                  ? [
                      {
                        label: `موجودی فروش‌نرفته (${toFaDigits(summary.totalUnitsRemaining.toLocaleString('en-US'))} عدد)`,
                        value: <TomanAmount value={summary.totalRemainingReplacementValue} />
                      }
                    ]
                  : [])
              ]}
            />
          </div>

          {summary.items.length > 0 && (
            <div className={cn('grid grid-cols-1 gap-2', summary.items.length > 1 && 'sm:grid-cols-2')}>
              {summary.items.map((item) => (
                <div
                  key={item.id}
                  className={cn(
                    'min-w-0 space-y-1.5 rounded-lg border p-2.5 text-xs',
                    item.restockCapitalGap < 0
                      ? 'border-negative/35 bg-negative/[0.04]'
                      : 'border-divider/80 bg-card/70'
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="truncate font-bold text-ink">{item.name}</span>
                    <Badge tone={item.restockCapitalGap < 0 ? 'loss' : 'gain'} className="shrink-0 text-2xs">
                      {item.restockCapitalGap < 0 ? (
                        <AlertTriangle className="h-3 w-3" aria-hidden />
                      ) : (
                        <CheckCircle2 className="h-3 w-3" aria-hidden />
                      )}
                      {BASIS_LABEL[item.replacementBasis]}
                    </Badge>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-muted">فروخته‌شده / مانده</span>
                      <span className="whitespace-nowrap font-semibold text-ink">
                        {toFaDigits(item.quantitySold)} / {toFaDigits(item.quantityRemaining)}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-muted">سود خرید اولیه</span>
                      <TomanAmount
                        value={item.historicalGrossProfit}
                        signed
                        className={cn('font-semibold', item.historicalGrossProfit >= 0 ? 'text-positive' : 'text-negative')}
                      />
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-muted">سود جایگزینی امروز</span>
                      <TomanAmount
                        value={item.replacementGrossProfit}
                        signed
                        className={cn('font-semibold', item.replacementGrossProfit >= 0 ? 'text-positive' : 'text-negative')}
                      />
                    </div>
                    <div className="flex items-baseline justify-between gap-2 border-t border-divider/50 pt-1">
                      <span className="text-muted">پول لازم خرید مجدد</span>
                      <TomanAmount value={item.soldTotalRestockNeeded} className="font-bold text-negative" />
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-muted">کسری/مازاد</span>
                      <TomanAmount
                        value={item.restockCapitalGap}
                        signed
                        className={cn('font-bold', item.restockCapitalGap >= 0 ? 'text-positive' : 'text-negative')}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </Surface>
  );
}
