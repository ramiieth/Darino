import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Layers, Plus, RefreshCw, ShieldCheck, Sparkles, Wallet } from 'lucide-react';
import { PerpsIdentity } from '@/features/perps/presentation/PerpsIdentity';
import { Page, PageHeader } from '@/shared/components/layout/Page';
import { Surface } from '@/shared/components/ui/GlassCard';
import { Field, Input } from '@/shared/components/ui/Input';
import { Button } from '@/shared/components/ui/Button';
import { Badge } from '@/shared/components/ui/Badge';
import { Sheet } from '@/shared/components/ui/Sheet';
import { Notice } from '@/shared/components/ui/StateViews';
import { LogoImage } from '@/shared/components/ui/EntityLogo';
import { HttpError } from '@/repositories/remoteClient';
import { useCustody } from '@/features/custody/data/useCustody';
import { getCustodySnapshot, getPref, saveHolding, savePref } from '@/features/custody/data/repository';
import { useCustodySync } from '@/features/custody/data/sync';
import { toFaDigits } from '@/shared/utils/formatters';
import { AssetValue } from './AssetValue';
import { CONNECTED_PREF, useConnectedPortfolio } from '../data/useConnectedPortfolio';
import { addressKey, validPublicAddress } from '../domain/model';
import { ConnectedWalletCard } from './ConnectedWalletCard';
import { LighterRhSuggestion } from './LighterRhSuggestion';
import { PerpAccountSuggestion } from './PerpAccountSuggestion';

export const providerError = (e: unknown) =>
  e instanceof HttpError ? e.code ?? 'ارتباط با سرور برقرار نشد' : e instanceof Error ? e.message : 'دریافت داده انجام نشد';
export const dateTime = (at: number) => new Date(at).toLocaleString('fa-IR', { dateStyle: 'short', timeStyle: 'short' });

const PERP_PLATFORMS = [
  { to: '/lighter', provider: 'lighter-mainnet' as const, detail: 'پرپچوال · اسپات · دارایی‌ها · رابین‌هود' },
  { to: '/txflow', provider: 'txflow' as const, detail: 'پرپچوال با API سازگار با هایپرلیکوئید · موجودی و سود/زیان' },
  { to: '/variational', provider: 'variational' as const, detail: 'پروتکل پرپچوال RFQ بدون کارمزد · ۵۵۰+ بازار کریپتو، سهام و کالا' },
  { to: '/ondo-perps', provider: 'ondo' as const, detail: 'بازارهای عمومی و دسترسی به پلتفرم رسمی' }
];

export default function ConnectedPage() {
  useCustodySync();
  const custody = useCustody();
  const portfolio = useConnectedPortfolio();
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState(false);
  const [address, setAddress] = useState('');
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const enabled = getPref<string[]>(CONNECTED_PREF)?.value ?? [];
  const wallets = custody.holdings.filter((h) => h.kind === 'wallet' && !h.archivedAt && h.address && enabled.includes(h.id));
  const arcus = custody.holdings.filter((h) => h.kind === 'arcus' && !h.archivedAt);

  async function add() {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      const publicAddress = address.trim();
      if (!(await validPublicAddress(publicAddress))) throw Error('آدرس عمومی معتبر وارد کنید');
      const existing = getCustodySnapshot().holdings.find(
        (h) => h.kind === 'wallet' && h.address && addressKey(h.address) === addressKey(publicAddress)
      );
      if (existing && enabled.includes(existing.id) && !existing.archivedAt) throw Error('این کیف پول قبلاً اضافه شده است');
      const now = Date.now();
      const id = existing?.id ?? crypto.randomUUID();
      await saveHolding({
        ...existing,
        id,
        kind: 'wallet',
        address: publicAddress,
        label: label.trim() || existing?.label || 'کیف پول من',
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
        archivedAt: null
      });
      await savePref(CONNECTED_PREF, [...new Set([...enabled, id])]);
      setOpen(false);
      setAddress('');
      setLabel('');
    } catch (e) {
      setError(providerError(e));
    } finally {
      setBusy(false);
    }
  }

  async function disconnect(id: string) {
    const ids = getPref<string[]>(CONNECTED_PREF)?.value ?? [];
    await savePref(CONNECTED_PREF, ids.filter((x) => x !== id));
  }

  const filteredWallets = wallets.filter((h) => `${h.label} ${h.address}`.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <Page>
      <PageHeader
        title="مدیریت کیف پول‌ها"
        subtitle="موجودی، اتصال و تنظیمات حساب‌ها در یک نگاه"
        actions={
          <Button
            icon={<Plus className="h-4 w-4" />}
            onClick={() => {
              setError(null);
              setOpen(true);
            }}
          >
            افزودن کیف پول
          </Button>
        }
      />

      {/* کارت هیرو: ارزش کل و وضعیت همگام‌سازی */}
      <Surface variant="focal" className="relative overflow-hidden p-4 sm:p-6 md:p-7">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-l from-[#0B1B5C] via-[#2E5BFF] to-[#2E5BFF]/40"
        />
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent">
                <Wallet className="h-4 w-4" aria-hidden />
              </span>
              <p className="text-xs font-bold text-muted sm:text-sm">ارزش کل حساب‌های متصل</p>
              <Badge tone={portfolio.stale ? 'warn' : 'gain'} className="text-[10px]">
                {portfolio.loading ? 'در حال همگام‌سازی' : portfolio.stale ? 'نیاز به تازه‌سازی' : 'فقط‌خواندنی · امن'}
              </Badge>
            </div>
            <AssetValue
              value={portfolio.total}
              stale={portfolio.stale}
              className="mt-3"
              primaryClassName="text-2xl font-extrabold leading-tight sm:text-3xl md:text-4xl"
            />
          </div>

          <Button
            variant="outline"
            size="sm"
            loading={portfolio.loading}
            icon={<RefreshCw className="h-3.5 w-3.5" />}
            onClick={() => void portfolio.refresh()}
            className="w-full shrink-0 sm:w-auto"
          >
            به‌روزرسانی موجودی‌ها
          </Button>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-divider/70 bg-surface-2/50 px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-muted">
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-card px-2.5 py-1 text-ink shadow-2xs ring-1 ring-divider/60">
              <Wallet className="h-3.5 w-3.5 text-accent" aria-hidden />
              {toFaDigits(wallets.length)} کیف پول
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-card px-2.5 py-1 text-ink shadow-2xs ring-1 ring-divider/60">
              <Layers className="h-3.5 w-3.5 text-accent" aria-hidden />
              {toFaDigits(arcus.length)} حساب آرکوس
            </span>
          </div>
          <Link
            to="/dashboard"
            className="inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-xs font-bold text-accent transition-colors hover:bg-accent/10 sm:text-sm"
          >
            مشاهدهٔ پرتفولیو
            <ArrowLeft className="h-4 w-4" aria-hidden />
          </Link>
        </div>

        {portfolio.partial && (
          <p className="mt-2.5 text-xs leading-6 text-muted">
            مجموع بر اساس موجودی‌های دریافت‌شده است؛ برخی حساب‌ها هنوز کامل همگام نشده‌اند.
          </p>
        )}
      </Surface>

      {/* بخش کیف پول‌های متصل */}
      <section className="space-y-4" aria-labelledby="wallet-list-title">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-accent/10 text-accent">
              <Wallet className="h-4 w-4" aria-hidden />
            </span>
            <h2 id="wallet-list-title" className="text-base font-bold text-ink">
              کیف پول‌های من
            </h2>
            {wallets.length > 0 && <Badge tone="neutral">{toFaDigits(wallets.length)}</Badge>}
          </div>
          {wallets.length > 0 && (
            <div className="relative w-full sm:w-72">
              <Input
                aria-label="جست‌وجوی کیف پول"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="جست‌وجوی نام یا آدرس"
                withSearchIcon
              />
            </div>
          )}
        </div>

        {wallets.length ? (
          <ul aria-label="کیف پول‌های متصل" className="wallet-management-list grid gap-3.5 sm:gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filteredWallets.map((h) => {
              const source = portfolio.wallets.find((w) => w.holding.id === h.id);
              return (
                <li key={h.id} className="min-w-0">
                  <Surface className="flex h-full flex-col overflow-hidden transition-all duration-200 hover:border-accent/35 hover:shadow-sm">
                    <ConnectedWalletCard
                      holding={h}
                      value={source?.value ?? null}
                      stale={source?.stale}
                      loading={source?.state?.loading}
                      onDisconnect={() => disconnect(h.id)}
                    />
                    <LighterRhSuggestion address={h.address!} label={h.label} />
                    <LighterRhSuggestion network="mainnet" address={h.address!} label={h.label} />
                    <PerpAccountSuggestion venue="hyperliquid" address={h.address!} label={h.label} />
                    <PerpAccountSuggestion venue="txflow" address={h.address!} label={h.label} />
                  </Surface>
                </li>
              );
            })}
          </ul>
        ) : (
          <Surface className="flex flex-col items-center gap-3.5 px-5 py-10 text-center">
            <span className="rounded-2xl bg-accent/10 p-4 text-accent">
              <Wallet className="h-7 w-7" aria-hidden />
            </span>
            <h3 className="text-sm font-bold text-ink">اولین کیف پول خود را اضافه کنید</h3>
            <p className="max-w-sm text-xs leading-6 text-muted">
              با آدرس عمومی (بدون نیاز به کلید خصوصی یا امضا)، موجودی و فعالیت‌های کیف پول را در داشبورد ببینید.
            </p>
            <Button
              variant="outline"
              icon={<Plus className="h-4 w-4" />}
              onClick={() => {
                setError(null);
                setOpen(true);
              }}
            >
              اتصال اولین کیف پول
            </Button>
          </Surface>
        )}

        {wallets.length > 0 && !filteredWallets.length && (
          <p className="rounded-xl border border-dashed border-divider bg-surface-2/30 py-6 text-center text-sm text-muted">
            کیف پولی با این نام یا آدرس پیدا نشد.
          </p>
        )}
      </section>

      {/* بخش حساب‌های آرکوس */}
      {arcus.length > 0 && (
        <section className="space-y-3.5" aria-labelledby="arcus-list-title">
          <div className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-accent/10 text-accent">
              <Layers className="h-4 w-4" aria-hidden />
            </span>
            <h2 id="arcus-list-title" className="text-base font-bold text-ink">
              حساب‌های آرکوس
            </h2>
            <Badge tone="neutral">{toFaDigits(arcus.length)}</Badge>
          </div>
          <ul className="grid gap-3.5 sm:gap-4 md:grid-cols-2 xl:grid-cols-3">
            {arcus.map((h) => (
              <li key={h.id} className="min-w-0">
                <Surface className="transition-all duration-200 hover:border-accent/40 hover:shadow-sm">
                  <Link to="/arcus" className="group flex min-h-20 items-center gap-3.5 p-4 sm:p-5">
                    <LogoImage src="/logos/platform-arcus.png" label="آرکوس" size={40} square />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-ink">{h.label}</p>
                      <p className="mt-1 text-xs text-muted">
                        {h.arcus?.env === 'testnet' ? 'حساب آزمایشی' : 'حساب اصلی'} · مشاهدهٔ حساب
                      </p>
                    </div>
                    <ArrowLeft className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:-translate-x-0.5 group-hover:text-accent" aria-hidden />
                  </Link>
                </Surface>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* بخش پلتفرم‌های پرپچوال */}
      <section className="space-y-3.5" aria-label="پلتفرم‌های پرپچوال">
        <div className="flex items-center gap-2">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-accent/10 text-accent">
            <Sparkles className="h-4 w-4" aria-hidden />
          </span>
          <h2 className="text-base font-bold text-ink">پلتفرم‌های پرپچوال</h2>
        </div>
        <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {PERP_PLATFORMS.map((p) => (
            <Surface key={p.to} className="transition-all duration-200 hover:border-accent/40 hover:shadow-sm">
              <Link to={p.to} className="group flex h-full min-h-24 items-center justify-between gap-3 p-4 sm:p-5">
                <div className="min-w-0">
                  <PerpsIdentity provider={p.provider} />
                  <p className="mt-2.5 text-xs leading-5 text-muted">{p.detail}</p>
                </div>
                <ArrowLeft className="h-4 w-4 shrink-0 text-muted transition-transform group-hover:-translate-x-0.5 group-hover:text-accent" aria-hidden />
              </Link>
            </Surface>
          ))}
        </div>
      </section>

      {/* شیت افزودن کیف پول */}
      <Sheet
        open={open}
        onClose={() => {
          if (!busy) setOpen(false);
        }}
        title="افزودن کیف پول"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void add();
          }}
          className="space-y-4"
        >
          <div className="flex items-start gap-2.5 rounded-xl border border-accent/20 bg-accent/[0.05] p-3 text-xs leading-6 text-muted">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent" aria-hidden />
            <span>فقط آدرس عمومی (EVM، سولانا یا بیت‌کوین) ثبت می‌شود؛ هیچ کلید خصوصی یا امضایی دریافت نمی‌شود.</span>
          </div>
          <Field label="نام کیف پول">
            <Input
              disabled={busy}
              value={label}
              maxLength={80}
              placeholder="مثلاً کیف پول اصلی"
              onChange={(e) => setLabel(e.target.value)}
            />
          </Field>
          <Field label="آدرس عمومی">
            <Input
              disabled={busy}
              dir="ltr"
              value={address}
              maxLength={100}
              autoComplete="off"
              placeholder="0x…"
              onChange={(e) => setAddress(e.target.value)}
            />
          </Field>
          {error && <Notice tone="warn">{error}</Notice>}
          <Button type="submit" className="w-full" loading={busy} disabled={!address.trim()}>
            افزودن
          </Button>
        </form>
      </Sheet>
    </Page>
  );
}
