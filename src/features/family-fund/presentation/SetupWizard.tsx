import { useMemo, useState } from 'react';
import { CheckCircle2, HeartHandshake, ShieldCheck } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import { Field, Input } from '@/shared/components/ui/Input';
import { SegmentedControl } from '@/shared/components/ui/SegmentedControl';
import { SmartDateField } from '@/shared/components/ui/SmartDateField';
import { cn } from '@/shared/lib/cn';
import type { SetupMode } from '../domain/types';
import type { SetupFundInput } from '../data/familyFundStore';
import { TetherLogo, UsdcLogo } from './CurrencyLogos';
import {
  fmtTomanAmount,
  fmtUsdt,
  isoToTs,
  parseNumericInput,
  previewPanelClass,
  todayIso,
  tsToIso,
  whiteFrameCardClass
} from './format';

export function SetupWizard({
  onSubmit
}: {
  onSubmit: (input: SetupFundInput) => { ok: boolean; error?: string };
}) {
  const [mode, setMode] = useState<SetupMode>('from_scratch');
  const [date, setDate] = useState(todayIso);
  const [grossUsdtStr, setGrossUsdtStr] = useState('');
  const [feeUsdtStr, setFeeUsdtStr] = useState('');
  const [entryRateStr, setEntryRateStr] = useState('');
  const [exchangeTomanStr, setExchangeTomanStr] = useState('');
  const [historicalBankStr, setHistoricalBankStr] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const grossUsdt = parseNumericInput(grossUsdtStr);
  const feeUsdt = parseNumericInput(feeUsdtStr);
  const entryRate = parseNumericInput(entryRateStr);
  const netUsdt = Math.max(0, grossUsdt - feeUsdt);
  const initialTomanValue = entryRate > 0 && grossUsdt > 0 ? Math.round(grossUsdt * entryRate) : null;

  const modeOptions = useMemo(
    () => [
      { value: 'from_scratch' as const, label: 'ثبت سوابق از ابتدا' },
      { value: 'current_balance' as const, label: 'شروع از موجودی فعلی' }
    ],
    []
  );

  function handleSave() {
    setError(null);
    if (grossUsdt <= 0 && mode === 'from_scratch') {
      setError('مقدار تتر اولیه را وارد کنید.');
      return;
    }
    const res = onSubmit({
      mode,
      date,
      grossUsdt,
      transferFeeUsdt: mode === 'from_scratch' ? feeUsdt : 0,
      entryRateToman: entryRate > 0 ? entryRate : null,
      referenceTomanValue: initialTomanValue,
      initialExchangeToman: mode === 'current_balance' ? parseNumericInput(exchangeTomanStr) : 0,
      historicalBankTotalToman: mode === 'current_balance' ? parseNumericInput(historicalBankStr) : 0,
      note
    });
    if (!res.ok) setError(res.error ?? 'خطا در ثبت اطلاعات اولیه.');
  }

  return (
    <div className="mx-auto w-full max-w-xl space-y-4">
      <div className={cn(whiteFrameCardClass, 'p-4 sm:p-5')}>
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/90 bg-teal-500/10 text-teal-700 shadow-[0_1px_8px_rgba(15,23,42,0.04)] dark:border-white/15 dark:bg-teal-400/15 dark:text-teal-300">
            <HeartHandshake className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="text-[15px] font-bold text-ink sm:text-base">راه‌اندازی صندوق حمایتی خانواده</h1>
            <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
              تترهای منتقل‌شده به صرافی صندوق حمایتی خانواده را به‌عنوان نقطهٔ شروع ثبت کنید. این بخش کاملاً مستقل از دارایی‌های شخصی شماست.
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-surface-2/80 px-2 py-0.5 text-[10px] font-semibold text-ink">
                <TetherLogo size={13} />
                تتر
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-surface-2/80 px-2 py-0.5 text-[10px] font-semibold text-muted">
                <UsdcLogo size={13} />
                یو اس دی کوین (به‌زودی)
              </span>
            </div>
          </div>
        </div>

        <div className="mt-3.5 flex items-center gap-2 rounded-xl border border-white/80 bg-teal-500/7 px-3 py-2 text-[11px] text-teal-900 dark:border-white/10 dark:bg-teal-400/10 dark:text-teal-200">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>هیچ رمز عبور، کد پیامکی یا کلید API صرافی در این برنامه ذخیره نمی‌شود.</span>
        </div>

        <div className="mt-4">
          <SegmentedControl<SetupMode>
            options={modeOptions}
            value={mode}
            onChange={(v) => {
              setMode(v);
              setError(null);
            }}
            fill
            size="sm"
            label="روش راه‌اندازی صندوق"
          />
        </div>

        <p className="mt-2.5 text-[11px] leading-relaxed text-muted">
          {mode === 'from_scratch'
            ? 'موجودی اولیهٔ تتر را ثبت کنید و سپس فروش‌ها و واریزهای قبلی را اضافه کنید تا تاریخچهٔ کامل ساخته شود.'
            : 'فقط موجودی فعلی صرافی و مجموع واریزهای قبلی به بانک را وارد کنید؛ نیازی به بازنویسی سوابق گذشته نیست.'}
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={mode === 'from_scratch' ? 'مقدار کل تتر منتقل‌شده' : 'موجودی فعلی تتر در صرافی'}>
            <Input
              dir="ltr"
              inputMode="decimal"
              placeholder="10000"
              suffix="تتر"
              value={grossUsdtStr}
              onChange={(e) => setGrossUsdtStr(e.target.value)}
            />
          </Field>

          <SmartDateField
            label={mode === 'from_scratch' ? 'تاریخ انتقال اولیه' : 'تاریخ شروع ثبت'}
            value={isoToTs(date)}
            onChange={(ts) => setDate(tsToIso(ts))}
          />

          <Field label="قیمت تتر در زمان ورود (اختیاری)">
            <Input
              dir="ltr"
              inputMode="numeric"
              placeholder="در صورت نبود خالی بگذارید"
              suffix="تومان"
              value={entryRateStr}
              onChange={(e) => setEntryRateStr(e.target.value)}
            />
          </Field>

          {mode === 'from_scratch' ? (
            <Field label="کارمزد انتقال تتر (اختیاری)">
              <Input
                dir="ltr"
                inputMode="decimal"
                placeholder="0"
                suffix="تتر"
                value={feeUsdtStr}
                onChange={(e) => setFeeUsdtStr(e.target.value)}
              />
            </Field>
          ) : (
            <Field label="موجودی فعلی تومانی صرافی">
              <Input
                dir="ltr"
                inputMode="numeric"
                placeholder="0"
                suffix="تومان"
                value={exchangeTomanStr}
                onChange={(e) => setExchangeTomanStr(e.target.value)}
              />
            </Field>
          )}

          {mode === 'current_balance' && (
            <Field label="مجموع واریزهای قبلی به بانک صندوق" className="sm:col-span-2">
              <Input
                dir="ltr"
                inputMode="numeric"
                placeholder="0"
                suffix="تومان"
                value={historicalBankStr}
                onChange={(e) => setHistoricalBankStr(e.target.value)}
              />
            </Field>
          )}

          <Field label="توضیحات اختیاری" className="sm:col-span-2">
            <Input
              placeholder="مثلاً: ذخیره حمایتی انتقال‌یافته به صرافی صندوق حمایتی خانواده"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </Field>
        </div>

        {(grossUsdt > 0 || initialTomanValue !== null) && (
          <div className={cn(previewPanelClass, 'mt-4 grid grid-cols-2 gap-2 text-xs')}>
            <div>
              <span className="block text-[10px] text-muted">خالص تتر قابل فروش</span>
              <span className="mt-0.5 block whitespace-nowrap font-bold tabular-nums text-teal-700 dark:text-teal-300">
                {fmtUsdt(netUsdt)}
              </span>
            </div>
            <div>
              <span className="block text-[10px] text-muted">ارزش تومانی اولیه</span>
              <span className="mt-0.5 block whitespace-nowrap font-bold tabular-nums text-ink">
                {initialTomanValue !== null ? fmtTomanAmount(initialTomanValue) : 'نامشخص (ثبت دستی)'}
              </span>
            </div>
          </div>
        )}

        {error && (
          <p className="mt-3 rounded-xl bg-negative/10 px-3 py-2 text-xs font-medium text-negative">
            {error}
          </p>
        )}

        <Button
          onClick={handleSave}
          className="mt-4 w-full rounded-xl bg-teal-600 text-white shadow-[0_2px_10px_rgba(13,148,136,0.22)] hover:bg-teal-700"
          icon={<CheckCircle2 className="h-4 w-4" />}
        >
          ذخیره و ورود به صندوق حمایتی
        </Button>
      </div>
    </div>
  );
}
