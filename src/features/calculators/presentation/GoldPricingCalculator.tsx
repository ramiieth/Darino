/**
 * ماشین‌حساب «قیمت طلا (زینتی نو، مستعمل و آب‌شده)» — گام هفتم در گروه کسب‌وکار.
 * - قیمت مبنای خرید و فروش هر گرم ۱۸ عیار + نرخ مالیات ارزش افزوده (پیش‌فرض ۱۰٪)
 * - ۳ کارت مجزا و زنده: فروش طلای نو (زینتی)، طلای مستعمل (خرید/فروش)، طلای آب‌شده (خرید/فروش)
 * - پشتیبانی از وزن زیر یک گرم (سوت: ۱ گرم = ۱۰۰۰ سوت) و اجرت درصدی یا تومانی هر گرم
 * - تمام ارقام با اعداد فارسی (toFaDigits) + ذخیرهٔ خودکار در localStorage + چیدمان PWA موبایل و دسکتاپ
 */
import { useEffect, useMemo, useState } from 'react';
import { Coins, Flame, Gem, RotateCcw, Sparkles } from 'lucide-react';
import { Surface } from '@/shared/components/ui/GlassCard';
import { Field, Input } from '@/shared/components/ui/Input';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { SegmentedControl } from '@/shared/components/ui/SegmentedControl';
import { Metric, MetricGrid } from '@/shared/components/ui/FinancialValue';
import { Notice } from '@/shared/components/ui/StateViews';
import { toEnDigits, toFaDigits } from '@/shared/utils/formatters';
import {
  DEFAULT_GOLD_BASE_RATES,
  DEFAULT_MELTED_GOLD_INPUT,
  DEFAULT_NEW_GOLD_INPUT,
  DEFAULT_USED_GOLD_INPUT,
  evaluateBullionOrUsedGold,
  evaluateNewGold,
  toGrams,
  type GoldTradeSide,
  type GoldWageMode,
  type GoldWeightUnit
} from '@/features/calculators/domain';
import { ResultHero } from './StatCard';
import { numOr } from './parse';

const STORAGE_KEY = 'darino_gold_pricing_v1';

interface PersistedGoldState {
  sellPrice18k: string;
  buyPrice18k: string;
  vatPercent: string;
  // طلای نو
  newWeight: string;
  newWeightUnit: GoldWeightUnit;
  newWageMode: GoldWageMode;
  newWagePct: string;
  newWagePerGram: string;
  newProfitPct: string;
  // طلای مستعمل
  usedSide: GoldTradeSide;
  usedWeight: string;
  usedWeightUnit: GoldWeightUnit;
  usedKarat: string;
  usedRatePct: string;
  usedApplyVat: boolean;
  // طلای آب‌شده
  meltedSide: GoldTradeSide;
  meltedWeight: string;
  meltedWeightUnit: GoldWeightUnit;
  meltedKarat: string;
  meltedRatePct: string;
  meltedApplyVat: boolean;
}

function groupFaDigits(raw: string): string {
  const en = toEnDigits(raw).replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '');
  if (en === '') return '';
  return toFaDigits(Number(en).toLocaleString('en-US'));
}

function groupFaDecimal(raw: string): string {
  const en = toEnDigits(raw)
    .replace(/[٫،/]/g, '.')
    .replace(/[^\d.]/g, '');
  const parts = en.split('.');
  const clean = parts.length > 1 ? `${parts[0]}.${parts.slice(1).join('')}` : en;
  return toFaDigits(clean);
}

const tomanExact = (v: number | null) =>
  v === null || !Number.isFinite(v) ? '—' : `${toFaDigits(Math.round(v).toLocaleString('en-US'))} تومان`;

const faPct = (v: number | null, digits = 1) => {
  if (v === null || !Number.isFinite(v)) return '—';
  const rounded = Number(v.toFixed(digits));
  return `${toFaDigits(rounded.toLocaleString('en-US', { maximumFractionDigits: digits }))}٪`;
};

function formatWeightHint(grams: number, unit: GoldWeightUnit): string {
  if (!Number.isFinite(grams) || grams <= 0) return '۱ گرم = ۱٬۰۰۰ سوت';
  if (unit === 'soot') {
    const cleanGrams = Number(grams.toFixed(4));
    return `معادل ${toFaDigits(cleanGrams.toString())} گرم`;
  }
  const soot = Math.round(grams * 1000);
  return `معادل ${toFaDigits(soot.toLocaleString('en-US'))} سوت`;
}

function convertWeightText(raw: string, from: GoldWeightUnit, to: GoldWeightUnit): string {
  if (from === to) return raw;
  const val = numOr(raw, NaN);
  if (!Number.isFinite(val) || val <= 0) return raw;
  const converted = to === 'soot' ? Math.round(val * 1000) : Number((val / 1000).toFixed(4));
  return toFaDigits(String(converted));
}

function loadInitialState(): PersistedGoldState {
  const fallback: PersistedGoldState = {
    sellPrice18k: groupFaDigits(String(DEFAULT_GOLD_BASE_RATES.sellPrice18k)),
    buyPrice18k: groupFaDigits(String(DEFAULT_GOLD_BASE_RATES.buyPrice18k)),
    vatPercent: toFaDigits(String(DEFAULT_GOLD_BASE_RATES.vatPercent)),
    newWeight: toFaDigits(String(DEFAULT_NEW_GOLD_INPUT.weightGrams)),
    newWeightUnit: 'gram',
    newWageMode: 'percent',
    newWagePct: toFaDigits(String(DEFAULT_NEW_GOLD_INPUT.wagePercent)),
    newWagePerGram: groupFaDigits('500000'),
    newProfitPct: toFaDigits(String(DEFAULT_NEW_GOLD_INPUT.profitPercent)),
    usedSide: DEFAULT_USED_GOLD_INPUT.side,
    usedWeight: toFaDigits(String(DEFAULT_USED_GOLD_INPUT.weightGrams)),
    usedWeightUnit: 'gram',
    usedKarat: toFaDigits(String(DEFAULT_USED_GOLD_INPUT.karat)),
    usedRatePct: toFaDigits(String(DEFAULT_USED_GOLD_INPUT.ratePercent)),
    usedApplyVat: DEFAULT_USED_GOLD_INPUT.applyVatOnFee ?? true,
    meltedSide: DEFAULT_MELTED_GOLD_INPUT.side,
    meltedWeight: toFaDigits(String(DEFAULT_MELTED_GOLD_INPUT.weightGrams)),
    meltedWeightUnit: 'gram',
    meltedKarat: toFaDigits(String(DEFAULT_MELTED_GOLD_INPUT.karat)),
    meltedRatePct: toFaDigits(String(DEFAULT_MELTED_GOLD_INPUT.ratePercent)),
    meltedApplyVat: DEFAULT_MELTED_GOLD_INPUT.applyVatOnFee ?? true
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedGoldState>;
    return { ...fallback, ...parsed };
  } catch {
    return fallback;
  }
}

export function GoldPricingCalculator() {
  const initial = useMemo(() => loadInitialState(), []);

  const [sellPrice18k, setSellPrice18k] = useState(initial.sellPrice18k);
  const [buyPrice18k, setBuyPrice18k] = useState(initial.buyPrice18k);
  const [vatPercent, setVatPercent] = useState(initial.vatPercent);

  const [newWeight, setNewWeight] = useState(initial.newWeight);
  const [newWeightUnit, setNewWeightUnit] = useState<GoldWeightUnit>(initial.newWeightUnit);
  const [newWageMode, setNewWageMode] = useState<GoldWageMode>(initial.newWageMode);
  const [newWagePct, setNewWagePct] = useState(initial.newWagePct);
  const [newWagePerGram, setNewWagePerGram] = useState(initial.newWagePerGram);
  const [newProfitPct, setNewProfitPct] = useState(initial.newProfitPct);

  const [usedSide, setUsedSide] = useState<GoldTradeSide>(initial.usedSide);
  const [usedWeight, setUsedWeight] = useState(initial.usedWeight);
  const [usedWeightUnit, setUsedWeightUnit] = useState<GoldWeightUnit>(initial.usedWeightUnit);
  const [usedKarat, setUsedKarat] = useState(initial.usedKarat);
  const [usedRatePct, setUsedRatePct] = useState(initial.usedRatePct);
  const [usedApplyVat, setUsedApplyVat] = useState(initial.usedApplyVat);

  const [meltedSide, setMeltedSide] = useState<GoldTradeSide>(initial.meltedSide);
  const [meltedWeight, setMeltedWeight] = useState(initial.meltedWeight);
  const [meltedWeightUnit, setMeltedWeightUnit] = useState<GoldWeightUnit>(initial.meltedWeightUnit);
  const [meltedKarat, setMeltedKarat] = useState(initial.meltedKarat);
  const [meltedRatePct, setMeltedRatePct] = useState(initial.meltedRatePct);
  const [meltedApplyVat, setMeltedApplyVat] = useState(initial.meltedApplyVat);

  useEffect(() => {
    try {
      const payload: PersistedGoldState = {
        sellPrice18k,
        buyPrice18k,
        vatPercent,
        newWeight,
        newWeightUnit,
        newWageMode,
        newWagePct,
        newWagePerGram,
        newProfitPct,
        usedSide,
        usedWeight,
        usedWeightUnit,
        usedKarat,
        usedRatePct,
        usedApplyVat,
        meltedSide,
        meltedWeight,
        meltedWeightUnit,
        meltedKarat,
        meltedRatePct,
        meltedApplyVat
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // نادیده گرفتن خطای ذخیره
    }
  }, [
    sellPrice18k,
    buyPrice18k,
    vatPercent,
    newWeight,
    newWeightUnit,
    newWageMode,
    newWagePct,
    newWagePerGram,
    newProfitPct,
    usedSide,
    usedWeight,
    usedWeightUnit,
    usedKarat,
    usedRatePct,
    usedApplyVat,
    meltedSide,
    meltedWeight,
    meltedWeightUnit,
    meltedKarat,
    meltedRatePct,
    meltedApplyVat
  ]);

  const rates = useMemo(
    () => ({
      sellPrice18k: numOr(sellPrice18k),
      buyPrice18k: numOr(buyPrice18k),
      vatPercent: numOr(vatPercent)
    }),
    [sellPrice18k, buyPrice18k, vatPercent]
  );

  const newWeightGrams = useMemo(() => toGrams(numOr(newWeight), newWeightUnit), [newWeight, newWeightUnit]);
  const usedWeightGrams = useMemo(() => toGrams(numOr(usedWeight), usedWeightUnit), [usedWeight, usedWeightUnit]);
  const meltedWeightGrams = useMemo(
    () => toGrams(numOr(meltedWeight), meltedWeightUnit),
    [meltedWeight, meltedWeightUnit]
  );

  const newGoldRes = useMemo(
    () =>
      evaluateNewGold(rates, {
        weightGrams: newWeightGrams,
        wageMode: newWageMode,
        wagePercent: numOr(newWagePct),
        wagePerGram: numOr(newWagePerGram),
        profitPercent: numOr(newProfitPct)
      }),
    [rates, newWeightGrams, newWageMode, newWagePct, newWagePerGram, newProfitPct]
  );

  const usedGoldRes = useMemo(
    () =>
      evaluateBullionOrUsedGold(rates, {
        side: usedSide,
        weightGrams: usedWeightGrams,
        karat: numOr(usedKarat),
        ratePercent: numOr(usedRatePct),
        applyVatOnFee: usedApplyVat
      }),
    [rates, usedSide, usedWeightGrams, usedKarat, usedRatePct, usedApplyVat]
  );

  const meltedGoldRes = useMemo(
    () =>
      evaluateBullionOrUsedGold(rates, {
        side: meltedSide,
        weightGrams: meltedWeightGrams,
        karat: numOr(meltedKarat),
        ratePercent: numOr(meltedRatePct),
        applyVatOnFee: meltedApplyVat
      }),
    [rates, meltedSide, meltedWeightGrams, meltedKarat, meltedRatePct, meltedApplyVat]
  );

  function handleResetSample() {
    setSellPrice18k(groupFaDigits(String(DEFAULT_GOLD_BASE_RATES.sellPrice18k)));
    setBuyPrice18k(groupFaDigits(String(DEFAULT_GOLD_BASE_RATES.buyPrice18k)));
    setVatPercent(toFaDigits(String(DEFAULT_GOLD_BASE_RATES.vatPercent)));
    setNewWeight(toFaDigits(String(DEFAULT_NEW_GOLD_INPUT.weightGrams)));
    setNewWeightUnit('gram');
    setNewWageMode('percent');
    setNewWagePct(toFaDigits(String(DEFAULT_NEW_GOLD_INPUT.wagePercent)));
    setNewWagePerGram(groupFaDigits('500000'));
    setNewProfitPct(toFaDigits(String(DEFAULT_NEW_GOLD_INPUT.profitPercent)));
    setUsedSide(DEFAULT_USED_GOLD_INPUT.side);
    setUsedWeight(toFaDigits(String(DEFAULT_USED_GOLD_INPUT.weightGrams)));
    setUsedWeightUnit('gram');
    setUsedKarat(toFaDigits(String(DEFAULT_USED_GOLD_INPUT.karat)));
    setUsedRatePct(toFaDigits(String(DEFAULT_USED_GOLD_INPUT.ratePercent)));
    setUsedApplyVat(true);
    setMeltedSide(DEFAULT_MELTED_GOLD_INPUT.side);
    setMeltedWeight(toFaDigits(String(DEFAULT_MELTED_GOLD_INPUT.weightGrams)));
    setMeltedWeightUnit('gram');
    setMeltedKarat(toFaDigits(String(DEFAULT_MELTED_GOLD_INPUT.karat)));
    setMeltedRatePct(toFaDigits(String(DEFAULT_MELTED_GOLD_INPUT.ratePercent)));
    setMeltedApplyVat(true);
  }

  return (
    <div className="space-y-4">
      {/* نرخ‌های مبنای ۱۸ عیار */}
      <Surface className="space-y-3.5 rounded-2xl border border-white/85 bg-card/90 shadow-[0_1px_12px_rgba(15,23,42,0.04)] dark:border-white/10 dark:bg-card/80 p-3.5 sm:p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-ink sm:text-sm">
              قیمت روز هر گرم طلای ۱۸ عیار
            </p>
          </div>
          <Button type="button" variant="outline" size="sm" onClick={handleResetSample}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden />
            بازنشانی به نمونه
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-3 border-t border-divider/60 pt-3 sm:grid-cols-3">
          <Field label="قیمت فروش هر گرم ۱۸ عیار">
            <Input
              dir="ltr"
              inputMode="numeric"
              value={sellPrice18k}
              onChange={(e) => setSellPrice18k(groupFaDigits(e.target.value))}
              suffix="تومان"
            />
          </Field>
          <Field label="قیمت خرید هر گرم ۱۸ عیار">
            <Input
              dir="ltr"
              inputMode="numeric"
              value={buyPrice18k}
              onChange={(e) => setBuyPrice18k(groupFaDigits(e.target.value))}
              suffix="تومان"
            />
          </Field>
          <Field label="نرخ ارزش افزوده">
            <Input
              dir="ltr"
              inputMode="decimal"
              value={vatPercent}
              onChange={(e) => setVatPercent(groupFaDecimal(e.target.value))}
              suffix="٪"
            />
          </Field>
        </div>
      </Surface>

      {/* کارت ۱: فروش طلای نو (زینتی) */}
      <Surface className="space-y-4 rounded-2xl border border-white/85 bg-card/90 shadow-[0_1px_12px_rgba(15,23,42,0.04)] dark:border-white/10 dark:bg-card/80 p-4 md:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex min-w-0 items-center gap-2 text-sm font-extrabold leading-snug text-ink [&_svg]:shrink-0">
            <Gem className="h-4 w-4 text-accent" aria-hidden />
            ۱. فروش طلای نو (زینتی)
          </h3>
          <div className="flex flex-wrap items-center gap-2">
            <SegmentedControl<GoldWeightUnit>
              label="واحد وزن طلای نو"
              size="sm"
              value={newWeightUnit}
              onChange={(u) => {
                setNewWeight((prev) => convertWeightText(prev, newWeightUnit, u));
                setNewWeightUnit(u);
              }}
              options={[
                { value: 'gram', label: 'گرم' },
                { value: 'soot', label: 'سوت' }
              ]}
            />
            <SegmentedControl<GoldWageMode>
              label="نوع اجرت ساخت"
              size="sm"
              value={newWageMode}
              onChange={setNewWageMode}
              options={[
                { value: 'percent', label: 'اجرت درصدی' },
                { value: 'perGram', label: 'اجرت تومانی (هر گرم)' }
              ]}
            />
            {newGoldRes.isValid && (
              <Badge tone="neutral">
                <Sparkles className="h-3 w-3" aria-hidden />
                {faPct(newGoldRes.markupOverRawPercent, 1)} بالاتر از قیمت خام طلا
              </Badge>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Field
            label={newWeightUnit === 'soot' ? 'وزن (سوت)' : 'وزن (گرم)'}
            hint={formatWeightHint(newWeightGrams, newWeightUnit)}
          >
            <Input
              dir="ltr"
              inputMode="decimal"
              value={newWeight}
              onChange={(e) => setNewWeight(groupFaDecimal(e.target.value))}
              suffix={newWeightUnit === 'soot' ? 'سوت' : 'گرم'}
            />
          </Field>
          {newWageMode === 'percent' ? (
            <Field label="اجرت ساخت (درصدی)">
              <Input
                dir="ltr"
                inputMode="decimal"
                value={newWagePct}
                onChange={(e) => setNewWagePct(groupFaDecimal(e.target.value))}
                suffix="٪"
              />
            </Field>
          ) : (
            <Field label="اجرت ساخت (هر گرم)">
              <Input
                dir="ltr"
                inputMode="numeric"
                value={newWagePerGram}
                onChange={(e) => setNewWagePerGram(groupFaDigits(e.target.value))}
                suffix="تومان"
              />
            </Field>
          )}
          <Field label="سود فروشنده">
            <Input
              dir="ltr"
              inputMode="decimal"
              value={newProfitPct}
              onChange={(e) => setNewProfitPct(groupFaDecimal(e.target.value))}
              suffix="٪"
            />
          </Field>
        </div>

        {!newGoldRes.isValid ? (
          <Notice tone="error">{newGoldRes.errorReason}</Notice>
        ) : (
          <ResultHero
            label="مبلغ نهایی فروش طلای نو"
            value={<span className="text-accent">{tomanExact(newGoldRes.finalTotal)}</span>}
            sub={<>قیمت تمام‌شدهٔ هر گرم: <span className="font-bold text-ink">{tomanExact(newGoldRes.effectivePerGram)}</span></>}
          >
            <MetricGrid cols={4} className="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
              <Metric label="قیمت خام طلا" value={tomanExact(newGoldRes.rawGoldPrice)} />
              <Metric
                label="اجرت ساخت"
                value={tomanExact(newGoldRes.wageAmount)}
                sub={
                  newWageMode === 'percent'
                    ? `${newWagePct || '۰'}٪ از قیمت طلا`
                    : `${newWagePerGram || '۰'} تومان × ${toFaDigits(String(Number(newWeightGrams.toFixed(4))))} گرم`
                }
              />
              <Metric label="سود فروشنده" value={tomanExact(newGoldRes.sellerProfit)} sub={`${newProfitPct || '۰'}٪ از (طلا + اجرت)`} />
              <Metric label="مالیات (روی اجرت + سود)" value={tomanExact(newGoldRes.vatAmount)} sub={`${vatPercent || '۰'}٪ از (اجرت + سود)`} />
            </MetricGrid>
          </ResultHero>
        )}
      </Surface>

      {/* کارت ۲ و ۳ کنار هم در دسکتاپ */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* کارت ۲: طلای مستعمل */}
        <Surface className="space-y-4 rounded-2xl border border-white/85 bg-card/90 shadow-[0_1px_12px_rgba(15,23,42,0.04)] dark:border-white/10 dark:bg-card/80 p-4 md:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex min-w-0 items-center gap-2 text-sm font-extrabold leading-snug text-ink [&_svg]:shrink-0">
              <Coins className="h-4 w-4 text-accent" aria-hidden />
              ۲. طلای مستعمل (خرید / فروش)
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <SegmentedControl<GoldWeightUnit>
                label="واحد وزن طلای مستعمل"
                size="sm"
                value={usedWeightUnit}
                onChange={(u) => {
                  setUsedWeight((prev) => convertWeightText(prev, usedWeightUnit, u));
                  setUsedWeightUnit(u);
                }}
                options={[
                  { value: 'gram', label: 'گرم' },
                  { value: 'soot', label: 'سوت' }
                ]}
              />
              <SegmentedControl<GoldTradeSide>
                label="نوع معامله طلای مستعمل"
                size="sm"
                value={usedSide}
                onChange={setUsedSide}
                options={[
                  { value: 'sell', label: 'فروش به مشتری' },
                  { value: 'buy', label: 'خرید از مشتری' }
                ]}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field
              label={usedWeightUnit === 'soot' ? 'وزن (سوت)' : 'وزن (گرم)'}
              hint={formatWeightHint(usedWeightGrams, usedWeightUnit)}
            >
              <Input
                dir="ltr"
                inputMode="decimal"
                value={usedWeight}
                onChange={(e) => setUsedWeight(groupFaDecimal(e.target.value))}
                suffix={usedWeightUnit === 'soot' ? 'سوت' : 'گرم'}
              />
            </Field>
            <Field label="عیار (مثلاً ۷۵۰)">
              <Input
                dir="ltr"
                inputMode="decimal"
                value={usedKarat}
                onChange={(e) => setUsedKarat(groupFaDecimal(e.target.value))}
              />
            </Field>
            <Field label={usedSide === 'sell' ? 'درصد سود فروش' : 'درصد کسر هنگام خرید'}>
              <Input
                dir="ltr"
                inputMode="decimal"
                value={usedRatePct}
                onChange={(e) => setUsedRatePct(groupFaDecimal(e.target.value))}
                suffix="٪"
              />
            </Field>
          </div>

          {usedSide === 'sell' && (
            <label className="flex cursor-pointer items-center gap-2 text-xs text-muted">
              <input
                type="checkbox"
                checked={usedApplyVat}
                onChange={(e) => setUsedApplyVat(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent)]"
              />
              محاسبهٔ مالیات ({vatPercent || '۰'}٪) روی سود فروش
            </label>
          )}

          {!usedGoldRes.isValid ? (
            <Notice tone="error">{usedGoldRes.errorReason}</Notice>
          ) : (
            <div className="space-y-3 rounded-xl border border-divider/70 bg-surface-2/35 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-muted">
                    {usedSide === 'sell' ? 'مبلغ نهایی فروش مستعمل' : 'مبلغ پرداختی خرید مستعمل'}
                  </div>
                  <div className="mt-0.5 text-xs text-muted">
                    {usedSide === 'sell' ? 'قیمت تمام‌شدهٔ هر گرم:' : 'دریافتی هر گرم:'}{' '}
                    <span className="font-bold text-ink">{tomanExact(usedGoldRes.effectivePerGram)}</span>
                  </div>
                </div>
                <span className="shrink-0 text-base font-extrabold text-accent">{tomanExact(usedGoldRes.finalTotal)}</span>
              </div>
              <MetricGrid cols={3} className="grid-cols-1 sm:grid-cols-3">
                <Metric label="ارزش خام طلا" value={tomanExact(usedGoldRes.rawGoldValue)} sub={`مبنای ۱۸: ${tomanExact(usedGoldRes.basePrice18k)}`} />
                <Metric
                  label={usedSide === 'sell' ? 'سود فروش' : 'کسر خرید'}
                  value={tomanExact(usedGoldRes.feeOrDeductionAmount)}
                />
                <Metric label="مالیات" value={tomanExact(usedGoldRes.vatAmount)} />
              </MetricGrid>
            </div>
          )}
        </Surface>

        {/* کارت ۳: طلای آب‌شده */}
        <Surface className="space-y-4 rounded-2xl border border-white/85 bg-card/90 shadow-[0_1px_12px_rgba(15,23,42,0.04)] dark:border-white/10 dark:bg-card/80 p-4 md:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex min-w-0 items-center gap-2 text-sm font-extrabold leading-snug text-ink [&_svg]:shrink-0">
              <Flame className="h-4 w-4 text-accent" aria-hidden />
              ۳. طلای آب‌شده (خرید / فروش)
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <SegmentedControl<GoldWeightUnit>
                label="واحد وزن طلای آب‌شده"
                size="sm"
                value={meltedWeightUnit}
                onChange={(u) => {
                  setMeltedWeight((prev) => convertWeightText(prev, meltedWeightUnit, u));
                  setMeltedWeightUnit(u);
                }}
                options={[
                  { value: 'gram', label: 'گرم' },
                  { value: 'soot', label: 'سوت' }
                ]}
              />
              <SegmentedControl<GoldTradeSide>
                label="نوع معامله طلای آب‌شده"
                size="sm"
                value={meltedSide}
                onChange={setMeltedSide}
                options={[
                  { value: 'sell', label: 'فروش به مشتری' },
                  { value: 'buy', label: 'خرید از مشتری' }
                ]}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field
              label={meltedWeightUnit === 'soot' ? 'وزن (سوت)' : 'وزن (گرم)'}
              hint={formatWeightHint(meltedWeightGrams, meltedWeightUnit)}
            >
              <Input
                dir="ltr"
                inputMode="decimal"
                value={meltedWeight}
                onChange={(e) => setMeltedWeight(groupFaDecimal(e.target.value))}
                suffix={meltedWeightUnit === 'soot' ? 'سوت' : 'گرم'}
              />
            </Field>
            <Field label="عیار (مثلاً ۷۵۰ یا ۹۹۵)">
              <Input
                dir="ltr"
                inputMode="decimal"
                value={meltedKarat}
                onChange={(e) => setMeltedKarat(groupFaDecimal(e.target.value))}
              />
            </Field>
            <Field label={meltedSide === 'sell' ? 'درصد کارمزد فروش' : 'درصد کسر هنگام خرید'}>
              <Input
                dir="ltr"
                inputMode="decimal"
                value={meltedRatePct}
                onChange={(e) => setMeltedRatePct(groupFaDecimal(e.target.value))}
                suffix="٪"
              />
            </Field>
          </div>

          {meltedSide === 'sell' && (
            <label className="flex cursor-pointer items-center gap-2 text-xs text-muted">
              <input
                type="checkbox"
                checked={meltedApplyVat}
                onChange={(e) => setMeltedApplyVat(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent)]"
              />
              محاسبهٔ مالیات ({vatPercent || '۰'}٪) روی کارمزد فروش
            </label>
          )}

          {!meltedGoldRes.isValid ? (
            <Notice tone="error">{meltedGoldRes.errorReason}</Notice>
          ) : (
            <div className="space-y-3 rounded-xl border border-divider/70 bg-surface-2/35 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-muted">
                    {meltedSide === 'sell' ? 'مبلغ نهایی فروش آب‌شده' : 'مبلغ پرداختی خرید آب‌شده'}
                  </div>
                  <div className="mt-0.5 text-xs text-muted">
                    {meltedSide === 'sell' ? 'قیمت تمام‌شدهٔ هر گرم:' : 'دریافتی هر گرم:'}{' '}
                    <span className="font-bold text-ink">{tomanExact(meltedGoldRes.effectivePerGram)}</span>
                  </div>
                </div>
                <span className="shrink-0 text-base font-extrabold text-accent">{tomanExact(meltedGoldRes.finalTotal)}</span>
              </div>
              <MetricGrid cols={3} className="grid-cols-1 sm:grid-cols-3">
                <Metric label="ارزش خام طلا" value={tomanExact(meltedGoldRes.rawGoldValue)} sub={`مبنای ۱۸: ${tomanExact(meltedGoldRes.basePrice18k)}`} />
                <Metric
                  label={meltedSide === 'sell' ? 'کارمزد فروش' : 'کسر خرید'}
                  value={tomanExact(meltedGoldRes.feeOrDeductionAmount)}
                />
                <Metric label="مالیات" value={tomanExact(meltedGoldRes.vatAmount)} />
              </MetricGrid>
            </div>
          )}
        </Surface>
      </div>
    </div>
  );
}
