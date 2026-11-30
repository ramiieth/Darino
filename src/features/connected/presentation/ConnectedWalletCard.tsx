import { useState } from 'react';
import { Archive, Check, Copy, MoreHorizontal, Pencil } from 'lucide-react';
import { AssetValue } from './AssetValue';
import { isBitcoinAddress } from '../domain/bitcoinAddress';
import { Sheet } from '@/shared/components/ui/Sheet';
import { Button } from '@/shared/components/ui/Button';
import { Field, Input } from '@/shared/components/ui/Input';
import { LogoImage } from '@/shared/components/ui/EntityLogo';
import { Notice } from '@/shared/components/ui/StateViews';
import { cn } from '@/shared/lib/cn';
import { saveHolding } from '@/features/custody/data/repository';
import type { Holding } from '@/features/custody/domain/types';

export function ConnectedWalletCard({
  holding: h,
  onDisconnect,
  value = null,
  stale = false,
  loading = false
}: {
  holding: Holding;
  onDisconnect: () => Promise<void>;
  value?: number | null;
  stale?: boolean;
  loading?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(h.label);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [quickCopied, setQuickCopied] = useState(false);

  const address = h.address ?? '';
  const short = address.length > 18 ? `${address.slice(0, 8)}…${address.slice(-6)}` : address;

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await work();
    } catch {
      setError('عملیات انجام نشد؛ دوباره تلاش کنید');
    } finally {
      setBusy(false);
    }
  }

  async function copyQuick() {
    if (!address) return;
    try {
      await navigator.clipboard.writeText(address);
      setQuickCopied(true);
      window.setTimeout(() => setQuickCopied(false), 1800);
    } catch {
      // اگر دسترسی کلیپ‌بورد مسدود بود، کاربر از شیت مدیریت کپی می‌کند
    }
  }

  const isBtc = isBitcoinAddress(address);
  const isEvm = address.startsWith('0x');
  const network = isBtc ? 'بیت‌کوین' : isEvm ? 'شبکه‌های EVM' : 'سولانا';
  const networkLogo = isBtc
    ? '/logos/token-btc.png'
    : isEvm
      ? '/logos/platform-zerion.svg'
      : '/logos/chain-solana.svg';

  const statusLabel = loading
    ? 'در حال دریافت'
    : stale
      ? 'نیاز به به‌روزرسانی'
      : value === null
        ? 'در انتظار موجودی'
        : 'متصل';

  const statusTone = stale
    ? 'border-warn/30 bg-warn/10 text-warn'
    : loading || value === null
      ? 'border-divider bg-surface-2 text-muted'
      : 'border-gain/30 bg-gain/10 text-positive';

  const statusDot = stale ? 'bg-warn' : loading || value === null ? 'bg-muted' : 'bg-gain';

  return (
    <>
      <div className="wallet-management-row flex h-full flex-col gap-3.5 p-4 sm:p-5">
        {/* هدر کارت: لوگو + نام + شبکه + دکمه مدیریت */}
        <div className="flex items-start gap-3">
          <LogoImage src={networkLogo} label={network} size={40} square />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-ink">{h.label}</p>
            <div className="mt-1 flex flex-wrap items-center gap-1.5">
              <span className="rounded-md bg-surface-2 px-1.5 py-0.5 text-[11px] font-medium text-muted">
                {network}
              </span>
              <span
                className={cn(
                  'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold',
                  statusTone
                )}
              >
                <span className={cn('h-1.5 w-1.5 rounded-full', statusDot)} aria-hidden />
                {statusLabel}
              </span>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            className="shrink-0"
            aria-label={`مدیریت ${h.label}`}
            onClick={() => {
              setName(h.label);
              setEditing(false);
              setError(null);
              setCopied(false);
              setOpen(true);
            }}
          >
            <MoreHorizontal className="h-5 w-5" />
          </Button>
        </div>

        {/* نوار آدرس عمومی با دکمه کپی سریع لمسی */}
        <div className="flex items-center justify-between gap-2 rounded-xl border border-divider/70 bg-surface-2/60 px-3 py-2">
          <bdi dir="ltr" title={address} className="min-w-0 truncate font-mono text-xs text-muted sm:text-[13px]">
            {short}
          </bdi>
          <button
            type="button"
            onClick={() => void copyQuick()}
            aria-label={quickCopied ? 'آدرس کپی شد' : `کپی آدرس ${h.label}`}
            className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-divider/70 bg-card px-2 text-[11px] font-semibold text-muted transition-colors hover:border-accent/40 hover:text-accent"
          >
            {quickCopied ? <Check className="h-3.5 w-3.5 text-positive" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
            <span className="hidden sm:inline">{quickCopied ? 'کپی شد' : 'کپی'}</span>
          </button>
        </div>

        {/* باکس ارزش دارایی‌ها — مقاوم در برابر سرریز در نسخه PWA */}
        <div className="mt-auto rounded-xl border border-divider/70 bg-surface-2/40 p-3">
          <p className="text-[11px] font-semibold text-muted">ارزش دارایی‌ها</p>
          <AssetValue
            value={value}
            stale={stale}
            className="mt-1.5"
            primaryClassName="text-base font-extrabold leading-tight sm:text-lg"
          />
        </div>
      </div>

      <Sheet
        open={open}
        onClose={() => {
          if (!busy) setOpen(false);
        }}
        title={h.label}
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-divider/70 bg-surface-2/60 p-3">
            <p className="mb-1 text-[11px] font-semibold text-muted">آدرس عمومی ({network})</p>
            <bdi dir="ltr" className="block break-all font-mono text-xs leading-6 text-ink sm:text-sm">
              {address}
            </bdi>
          </div>
          {error && <Notice tone="warn">{error}</Notice>}
          <Button
            variant="outline"
            className="w-full"
            icon={copied ? <Check className="h-4 w-4 text-positive" /> : <Copy className="h-4 w-4" />}
            loading={busy}
            onClick={() =>
              void run(async () => {
                await navigator.clipboard.writeText(address);
                setCopied(true);
              })
            }
          >
            {copied ? 'کپی شد' : 'کپی آدرس'}
          </Button>
          {editing ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void run(async () => {
                  await saveHolding({ ...h, label: name.trim(), updatedAt: Date.now() });
                  setEditing(false);
                });
              }}
              className="space-y-3 rounded-xl border border-divider/70 bg-surface-2/40 p-3"
            >
              <Field label="نام کیف پول">
                <Input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
              </Field>
              <div className="flex items-center gap-2">
                <Button type="submit" disabled={!name.trim()} loading={busy} className="flex-1">
                  ذخیرهٔ نام
                </Button>
                <Button type="button" variant="ghost" disabled={busy} onClick={() => setEditing(false)}>
                  انصراف
                </Button>
              </div>
            </form>
          ) : (
            <Button className="w-full" variant="ghost" icon={<Pencil className="h-4 w-4" />} onClick={() => setEditing(true)}>
              تغییر نام
            </Button>
          )}
          <Button
            className="w-full text-negative hover:bg-loss/10"
            variant="ghost"
            icon={<Archive className="h-4 w-4" />}
            loading={busy}
            onClick={() =>
              void run(async () => {
                await onDisconnect();
                setOpen(false);
              })
            }
          >
            قطع همگام‌سازی
          </Button>
        </div>
      </Sheet>
    </>
  );
}
