import { useEffect, useState } from 'react';
import { Button } from '@/shared/components/ui/Button';
import { Field, Input, Select } from '@/shared/components/ui/Input';
import { Sheet } from '@/shared/components/ui/Sheet';
import { SmartDateField } from '@/shared/components/ui/SmartDateField';
import type { AddLotInput, SaleInput, TransferInput } from '../data/familyFundStore';
import { TRANSFER_STATUS_LABEL } from '../domain/ledger';
import type { BankTransferRecord, TransferStatus, UsdtLotRecord, UsdtSaleRecord } from '../domain/types';
import {
  fmtTomanAmount,
  fmtUsdt,
  isoToTs,
  parseNumericInput,
  todayIso,
  tsToIso
} from './format';

/* ======================== ثبت / ویرایش فروش تتر ======================== */
export function SaleSheet({
  open,
  onClose,
  availableUsdt,
  editing,
  onSave
}: {
  open: boolean;
  onClose: () => void;
  availableUsdt: number;
  editing: UsdtSaleRecord | null;
  onSave: (input: SaleInput, editingId?: string) => { ok: boolean; error?: string };
}) {
  const [date, setDate] = useState(todayIso);
  const [usdtStr, setUsdtStr] = useState('');
  const [rateStr, setRateStr] = useState('');
  const [feeStr, setFeeStr] = useState('');
  const [otherStr, setOtherStr] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editing) {
      setDate(editing.date);
      setUsdtStr(String(editing.usdtSold));
      setRateStr(String(editing.saleRateToman));
      setFeeStr(editing.exchangeFeeToman ? String(editing.exchangeFeeToman) : '');
      setOtherStr(editing.otherDeductionsToman ? String(editing.otherDeductionsToman) : '');
      setNote(editing.note ?? '');
    } else {
      setDate(todayIso());
      setUsdtStr('');
      setRateStr('');
      setFeeStr('');
      setOtherStr('');
      setNote('');
    }
  }, [open, editing]);

  const maxAllowed = editing ? availableUsdt + editing.usdtSold : availableUsdt;
  const usdtSold = parseNumericInput(usdtStr);
  const saleRate = parseNumericInput(rateStr);
  const exchangeFee = parseNumericInput(feeStr);
  const otherDed = parseNumericInput(otherStr);
  const gross = Math.round(usdtSold * saleRate);
  const totalDed = Math.round(exchangeFee + otherDed);
  const net = Math.max(0, gross - totalDed);

  function handleSubmit() {
    const res = onSave(
      {
        date,
        usdtSold,
        saleRateToman: saleRate,
        exchangeFeeToman: exchangeFee,
        otherDeductionsToman: otherDed,
        note
      },
      editing?.id
    );
    if (!res.ok) {
      setError(res.error ?? 'خطا در ثبت فروش.');
      return;
    }
    onClose();
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={editing ? 'ویرایش فروش تتر' : 'ثبت فروش تتر'}
      description="مبلغ خالص فروش به موجودی تومانی صرافی صندوق حمایتی خانواده اضافه می‌شود."
      size="sm"
      footer={
        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={onClose} className="flex-1">
            انصراف
          </Button>
          <Button onClick={handleSubmit} className="flex-[2] bg-sky-600 text-white hover:bg-sky-700">
            {editing ? 'ذخیره تغییرات' : 'ثبت فروش'}
          </Button>
        </div>
      }
    >
      <div className="space-y-3" dir="rtl">
        <SmartDateField
          label="تاریخ فروش"
          value={isoToTs(date)}
          onChange={(ts) => setDate(tsToIso(ts))}
        />

        <Field
          label="مقدار تتر فروخته‌شده"
          labelAside={
            <button
              type="button"
              onClick={() => setUsdtStr(String(maxAllowed))}
              className="text-[11px] font-semibold text-sky-600 hover:underline dark:text-sky-400"
            >
              کل موجودی ({fmtUsdt(maxAllowed)})
            </button>
          }
        >
          <Input
            dir="ltr"
            inputMode="decimal"
            placeholder="1000"
            suffix="USDT"
            value={usdtStr}
            onChange={(e) => setUsdtStr(e.target.value)}
          />
        </Field>

        <Field label="قیمت واقعی فروش هر تتر">
          <Input
            dir="ltr"
            inputMode="numeric"
            placeholder="150000"
            suffix="تومان"
            value={rateStr}
            onChange={(e) => setRateStr(e.target.value)}
          />
        </Field>

        <div className="grid grid-cols-2 gap-2.5">
          <Field label="کارمزد صرافی">
            <Input
              dir="ltr"
              inputMode="numeric"
              placeholder="0"
              suffix="تومان"
              value={feeStr}
              onChange={(e) => setFeeStr(e.target.value)}
            />
          </Field>
          <Field label="سایر کسورات">
            <Input
              dir="ltr"
              inputMode="numeric"
              placeholder="0"
              suffix="تومان"
              value={otherStr}
              onChange={(e) => setOtherStr(e.target.value)}
            />
          </Field>
        </div>

        <Field label="توضیحات اختیاری">
          <Input
            placeholder="مثلاً: فروش مرحله‌ای برای هزینه ماهانه"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>

        <div className="rounded-xl bg-sky-500/8 p-3 text-xs dark:bg-sky-400/10">
          <div className="flex items-center justify-between gap-2 text-muted">
            <span>مبلغ ناخالص فروش</span>
            <span className="whitespace-nowrap font-semibold tabular-nums text-ink">{fmtTomanAmount(gross)}</span>
          </div>
          <div className="mt-1.5 flex items-center justify-between gap-2 text-muted">
            <span>کارمزد و کسورات</span>
            <span className="whitespace-nowrap font-semibold tabular-nums text-negative">{fmtTomanAmount(totalDed)}</span>
          </div>
          <div className="mt-2 flex items-center justify-between gap-2 border-t border-divider pt-2">
            <span className="font-semibold text-ink">مبلغ خالص دریافتی در صرافی</span>
            <span className="whitespace-nowrap font-bold tabular-nums text-sky-700 dark:text-sky-300">
              {fmtTomanAmount(net)}
            </span>
          </div>
        </div>

        {error && (
          <p className="rounded-xl bg-negative/10 px-3 py-2 text-xs font-medium text-negative">{error}</p>
        )}
      </div>
    </Sheet>
  );
}

/* ======================== ثبت / ویرایش واریز به بانک صندوق حمایتی خانواده ======================== */
export function TransferSheet({
  open,
  onClose,
  availableToTransferToman,
  editing,
  onSave
}: {
  open: boolean;
  onClose: () => void;
  availableToTransferToman: number;
  editing: BankTransferRecord | null;
  onSave: (input: TransferInput, editingId?: string) => { ok: boolean; error?: string };
}) {
  const [date, setDate] = useState(todayIso);
  const [withdrawnStr, setWithdrawnStr] = useState('');
  const [feeStr, setFeeStr] = useState('');
  const [status, setStatus] = useState<TransferStatus>('completed');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editing) {
      setDate(editing.date);
      setWithdrawnStr(String(editing.withdrawnToman));
      setFeeStr(editing.bankFeeToman ? String(editing.bankFeeToman) : '');
      setStatus(editing.status);
      setNote(editing.note ?? '');
    } else {
      setDate(todayIso());
      setWithdrawnStr('');
      setFeeStr('');
      setStatus('completed');
      setNote('');
    }
  }, [open, editing]);

  const maxAllowed =
    editing && editing.status !== 'failed_returned'
      ? availableToTransferToman + editing.withdrawnToman
      : availableToTransferToman;

  const withdrawn = parseNumericInput(withdrawnStr);
  const bankFee = parseNumericInput(feeStr);
  const deposited = Math.max(0, Math.round(withdrawn - bankFee));

  function handleSubmit() {
    const res = onSave(
      {
        date,
        withdrawnToman: withdrawn,
        bankFeeToman: bankFee,
        status,
        note
      },
      editing?.id
    );
    if (!res.ok) {
      setError(res.error ?? 'خطا در ثبت انتقال بانکی.');
      return;
    }
    onClose();
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={editing ? 'ویرایش واریز به بانک صندوق حمایتی خانواده' : 'ثبت واریز به بانک صندوق حمایتی خانواده'}
      description="انتقال از کیف پول ریالی صرافی صندوق حمایتی خانواده به حساب بانکی صندوق حمایتی خانواده."
      size="sm"
      footer={
        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={onClose} className="flex-1">
            انصراف
          </Button>
          <Button onClick={handleSubmit} className="flex-[2] bg-emerald-600 text-white hover:bg-emerald-700">
            {editing ? 'ذخیره تغییرات' : 'ثبت انتقال'}
          </Button>
        </div>
      }
    >
      <div className="space-y-3" dir="rtl">
        <SmartDateField
          label="تاریخ انتقال"
          value={isoToTs(date)}
          onChange={(ts) => setDate(tsToIso(ts))}
        />

        <Field
          label="مبلغ برداشت‌شده از صرافی"
          labelAside={
            <button
              type="button"
              onClick={() => setWithdrawnStr(String(maxAllowed))}
              className="text-[11px] font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
            >
              آزاد ({fmtTomanAmount(maxAllowed)})
            </button>
          }
        >
          <Input
            dir="ltr"
            inputMode="numeric"
            placeholder="50000000"
            suffix="تومان"
            value={withdrawnStr}
            onChange={(e) => setWithdrawnStr(e.target.value)}
          />
        </Field>

        <div className="grid grid-cols-2 gap-2.5">
          <Field label="کارمزد انتقال بانکی">
            <Input
              dir="ltr"
              inputMode="numeric"
              placeholder="0"
              suffix="تومان"
              value={feeStr}
              onChange={(e) => setFeeStr(e.target.value)}
            />
          </Field>

          <Field label="وضعیت انتقال">
            <Select value={status} onChange={(e) => setStatus(e.target.value as TransferStatus)}>
              <option value="completed">{TRANSFER_STATUS_LABEL.completed}</option>
              <option value="pending">{TRANSFER_STATUS_LABEL.pending}</option>
              <option value="failed_returned">{TRANSFER_STATUS_LABEL.failed_returned}</option>
            </Select>
          </Field>
        </div>

        <Field label="توضیحات اختیاری">
          <Input
            placeholder="مثلاً: پایا / ساتنا به حساب صندوق حمایتی خانواده"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>

        <div className="rounded-xl bg-emerald-500/8 p-3 text-xs dark:bg-emerald-400/10">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-ink">مبلغ نهایی واریز به حساب صندوق حمایتی خانواده</span>
            <span className="whitespace-nowrap font-bold tabular-nums text-emerald-700 dark:text-emerald-300">
              {fmtTomanAmount(deposited)}
            </span>
          </div>
          <p className="mt-1.5 text-[11px] text-muted">
            {status === 'completed'
              ? 'از موجودی ریالی صرافی کسر و به مجموع واریز به بانک صندوق حمایتی خانواده اضافه می‌شود.'
              : status === 'pending'
                ? 'در بخش «در انتظار انتقال» رزرو می‌شود و پس از تایید به واریز موفق تبدیل می‌گردد.'
                : 'مبلغی از موجودی ریالی صرافی کسر نمی‌شود و در سوابق ناموفق ثبت می‌ماند.'}
          </p>
        </div>

        {error && (
          <p className="rounded-xl bg-negative/10 px-3 py-2 text-xs font-medium text-negative">{error}</p>
        )}
      </div>
    </Sheet>
  );
}

/* ======================== افزودن / ویرایش دستی تتر ======================== */
export function AddLotSheet({
  open,
  onClose,
  editing,
  onSave
}: {
  open: boolean;
  onClose: () => void;
  editing: UsdtLotRecord | null;
  onSave: (input: AddLotInput, editingId?: string) => { ok: boolean; error?: string };
}) {
  const [date, setDate] = useState(todayIso);
  const [grossStr, setGrossStr] = useState('');
  const [feeStr, setFeeStr] = useState('');
  const [rateStr, setRateStr] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (editing) {
      setDate(editing.date);
      setGrossStr(String(editing.grossUsdt));
      setFeeStr(editing.transferFeeUsdt ? String(editing.transferFeeUsdt) : '');
      setRateStr(editing.entryRateToman ? String(editing.entryRateToman) : '');
      setNote(editing.note ?? '');
    } else {
      setDate(todayIso());
      setGrossStr('');
      setFeeStr('');
      setRateStr('');
      setNote('');
    }
  }, [open, editing]);

  const gross = parseNumericInput(grossStr);
  const fee = parseNumericInput(feeStr);
  const rate = parseNumericInput(rateStr);
  const net = Math.max(0, gross - fee);
  const refToman = rate > 0 && gross > 0 ? Math.round(gross * rate) : null;

  function handleSubmit() {
    const res = onSave(
      {
        date,
        grossUsdt: gross,
        transferFeeUsdt: fee,
        entryRateToman: rate > 0 ? rate : null,
        note
      },
      editing?.id
    );
    if (!res.ok) {
      setError(res.error ?? 'خطا در ثبت تتر.');
      return;
    }
    onClose();
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={editing ? 'ویرایش ورود تتر' : 'افزودن دستی تتر به صندوق'}
      description="افزایش اختیاری و یک‌باره موجودی تتر صرافی صندوق حمایتی خانواده (بدون یادآور یا انتقال ماهانه)."
      size="sm"
      footer={
        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={onClose} className="flex-1">
            انصراف
          </Button>
          <Button onClick={handleSubmit} className="flex-[2] bg-violet-600 text-white hover:bg-violet-700">
            {editing ? 'ذخیره تغییرات' : 'افزودن به صندوق'}
          </Button>
        </div>
      }
    >
      <div className="space-y-3" dir="rtl">
        <SmartDateField
          label="تاریخ انتقال"
          value={isoToTs(date)}
          onChange={(ts) => setDate(tsToIso(ts))}
        />

        <div className="grid grid-cols-2 gap-2.5">
          <Field label="مقدار تتر">
            <Input
              dir="ltr"
              inputMode="decimal"
              placeholder="1000"
              suffix="USDT"
              value={grossStr}
              onChange={(e) => setGrossStr(e.target.value)}
            />
          </Field>
          <Field label="کارمزد انتقال">
            <Input
              dir="ltr"
              inputMode="decimal"
              placeholder="0"
              suffix="USDT"
              value={feeStr}
              onChange={(e) => setFeeStr(e.target.value)}
            />
          </Field>
        </div>

        <Field label="نرخ تتر در زمان ورود (اختیاری)">
          <Input
            dir="ltr"
            inputMode="numeric"
            placeholder="در صورت نبود خالی بگذارید"
            suffix="تومان"
            value={rateStr}
            onChange={(e) => setRateStr(e.target.value)}
          />
        </Field>

        <Field label="توضیحات اختیاری">
          <Input
            placeholder="مثلاً: شارژ اختیاری صندوق"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>

        <div className="grid grid-cols-2 gap-2 rounded-xl bg-violet-500/8 p-3 text-xs dark:bg-violet-400/10">
          <div>
            <span className="block text-[10px] text-muted">خالص اضافه‌شده</span>
            <span className="mt-0.5 block whitespace-nowrap font-bold tabular-nums text-violet-700 dark:text-violet-300">
              {fmtUsdt(net)}
            </span>
          </div>
          <div>
            <span className="block text-[10px] text-muted">ارزش مرجع تومانی</span>
            <span className="mt-0.5 block whitespace-nowrap font-bold tabular-nums text-ink">
              {refToman !== null ? fmtTomanAmount(refToman) : 'نامشخص'}
            </span>
          </div>
        </div>

        {error && (
          <p className="rounded-xl bg-negative/10 px-3 py-2 text-xs font-medium text-negative">{error}</p>
        )}
      </div>
    </Sheet>
  );
}
