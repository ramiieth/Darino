/**
 * سازندهٔ ترکیبی و قابل جست‌وجو وضعیت شغلی، بیمه، دارایی‌ها (BTC/ETH/SOL/طلا/سهام توکنایز)،
 * ترید، ایردراپ و وضعیت بازار — با لوگوهای مینیمال برداری و تحلیل عمیق فوری + اتصال زنده به دستیار AI جمینای.
 */
import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Check,
  Sparkles,
  RefreshCw,
  ShieldCheck,
  Briefcase,
  Layers
} from 'lucide-react';
import { Surface } from '@/shared/components/ui/GlassCard';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { Field, Input } from '@/shared/components/ui/Input';
import { Notice } from '@/shared/components/ui/StateViews';
import { fetchJson } from '@/repositories/remoteClient';
import { cn } from '@/shared/lib/cn';
import { toEnDigits, toFaDigits } from '@/shared/utils/formatters';
import {
  ASSET_SOURCE_OPTIONS,
  buildAssistantPrompt,
  EMPLOYMENT_OPTIONS,
  generateDeepLocalAnalysis,
  MARKET_REGIME_OPTIONS,
  type AssetSourceId,
  type EmploymentId,
  type MarketRegimeId
} from '../domain/profileAnalyzer';
import { ANNUAL_INFLATION_RATE } from '../domain/taxGuideData';
import { GUIDE_TONE_STYLES } from './GuideMarks';
import { AssetLogoBadge, EmploymentLogoBadge, MarketRegimeDot } from './ProfileMarks';

function parseSignedM(raw: string): number {
  const en = toEnDigits(raw).replace(/[٫،]/g, '.').replace(/[^\d.-]/g, '');
  const n = Number(en);
  return Number.isFinite(n) ? n : 0;
}

export function HybridProfileAnalyzer() {
  const [employmentQuery, setEmploymentQuery] = useState('');
  const [assetQuery, setAssetQuery] = useState('');

  const [employmentId, setEmploymentId] = useState<EmploymentId>('low-salary-insured');
  const [assetIds, setAssetIds] = useState<AssetSourceId[]>(['btc', 'eth', 'airdrop']);
  const [marketRegime, setMarketRegime] = useState<MarketRegimeId>('range');

  const [monthlySalaryStr, setMonthlySalaryStr] = useState('');
  const [monthlyMarketPnlStr, setMonthlyMarketPnlStr] = useState('');
  const [monthlyRewardStr, setMonthlyRewardStr] = useState('');

  const [aiBusy, setAiBusy] = useState(false);
  const [aiAnswer, setAiAnswer] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);

  const filteredEmployment = useMemo(() => {
    const q = employmentQuery.trim().toLowerCase();
    if (!q) return EMPLOYMENT_OPTIONS;
    return EMPLOYMENT_OPTIONS.filter(
      (o) =>
        o.title.toLowerCase().includes(q) ||
        o.shortLabel.toLowerCase().includes(q) ||
        o.keywords.toLowerCase().includes(q)
    );
  }, [employmentQuery]);

  const filteredAssets = useMemo(() => {
    const q = assetQuery.trim().toLowerCase();
    if (!q) return ASSET_SOURCE_OPTIONS;
    return ASSET_SOURCE_OPTIONS.filter(
      (o) =>
        o.title.toLowerCase().includes(q) ||
        o.symbol.toLowerCase().includes(q) ||
        o.keywords.toLowerCase().includes(q)
    );
  }, [assetQuery]);

  const selection = useMemo(
    () => ({
      employmentId,
      assetIds,
      marketRegime,
      monthlySalaryM: parseSignedM(monthlySalaryStr),
      monthlyMarketPnlM: parseSignedM(monthlyMarketPnlStr),
      monthlyRewardM: parseSignedM(monthlyRewardStr)
    }),
    [employmentId, assetIds, marketRegime, monthlySalaryStr, monthlyMarketPnlStr, monthlyRewardStr]
  );

  const report = useMemo(() => generateDeepLocalAnalysis(selection), [selection]);
  const promptText = useMemo(() => buildAssistantPrompt(selection), [selection]);

  function toggleAsset(id: AssetSourceId) {
    setAssetIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function runGeminiAnalysis() {
    setAiBusy(true);
    setAiError(null);
    try {
      const res = await fetchJson<{ answer: string; generatedAt: number }>(
        '/api/integrations?op=analyze',
        {
          method: 'POST',
          body: {
            question: promptText,
            history: [],
            context: {
              total: null,
              partial: false,
              sources: [],
              positions: [],
              arcus: [],
              profile: {
                horizon: marketRegime === 'bear' ? 'حفظ سرمایه و نقدینگی' : 'میان‌مدت',
                risk: employmentId.includes('uninsured') || employmentId === 'contract-3m-expired' ? 'محتاط' : 'متعادل',
                liquidity: `تورم مبنا: ${ANNUAL_INFLATION_RATE}٪`
              }
            }
          },
          timeoutMs: 90_000
        }
      );
      setAiAnswer(res.answer);
    } catch {
      setAiError(
        'اتصال مستقیم به دستیار AI (Gemini) در این لحظه فعال نیست (مثلاً نیاز به ورود Passkey یا تنظیم API روی سرور). تحلیل عمیق فوری در پایین همین کارت کامل و آماده است؛ همچنین می‌توانید پرامپت را کپی کنید.'
      );
    } finally {
      setAiBusy(false);
    }
  }

  async function handleCopyPrompt() {
    try {
      await navigator.clipboard.writeText(promptText);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 1800);
    } catch {
      // ignore
    }
  }

  const rStyle = GUIDE_TONE_STYLES[report.resilienceTone];

  return (
    <div className="space-y-4">
      <Surface className="space-y-5 border-divider p-4 sm:p-6">
        {/* ۱. وضعیت شغلی و قرارداد (قابل جست‌وجو + لوگو) */}
        <div className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2 text-sm font-extrabold text-ink">
              <Briefcase className="h-4 w-4 text-accent" aria-hidden />
              <span>۱. وضعیت شغلی، قرارداد و بیمه را انتخاب کنید</span>
            </div>
            <div className="sm:w-64">
              <Input
                value={employmentQuery}
                onChange={(e) => setEmploymentQuery(e.target.value)}
                placeholder="جست‌وجو (۳ ماه، تمدید، بیمه...)"
                withSearchIcon
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredEmployment.map((opt) => {
              const active = employmentId === opt.id;
              const s = GUIDE_TONE_STYLES[opt.tone];
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setEmploymentId(opt.id)}
                  className={cn(
                    'flex min-h-[58px] items-center gap-3 rounded-2xl border p-3 text-right transition-all',
                    active
                      ? 'border-accent bg-accent-soft/65 shadow-xs ring-1 ring-accent/30'
                      : 'border-divider bg-card hover:border-divider-strong'
                  )}
                >
                  <EmploymentLogoBadge id={opt.id} />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-extrabold leading-5 text-ink">{opt.title}</p>
                    <span className={cn('mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold', s.pill)}>
                      {opt.badge}
                    </span>
                  </div>
                  {active && <CheckCircle2 className="h-4 w-4 shrink-0 text-accent" aria-hidden />}
                </button>
              );
            })}
          </div>
          {filteredEmployment.length === 0 && (
            <p className="text-xs text-muted">وضعیتی با این عبارت پیدا نشد.</p>
          )}
        </div>

        {/* ۲. منابع سرمایه‌گذاری، ترید و پاداش (چندانتخابی + جست‌وجو + لوگو) */}
        <div className="space-y-3 border-t border-divider/70 pt-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2 text-sm font-extrabold text-ink">
              <Layers className="h-4 w-4 text-accent" aria-hidden />
              <span>۲. منابع درآمد، سرمایه‌گذاری و پاداش ({toFaDigits(assetIds.length)} انتخاب‌شده)</span>
            </div>
            <div className="sm:w-64">
              <Input
                value={assetQuery}
                onChange={(e) => setAssetQuery(e.target.value)}
                placeholder="جست‌وجو (BTC، طلا، ایردراپ...)"
                withSearchIcon
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-3">
            {filteredAssets.map((opt) => {
              const selected = assetIds.includes(opt.id);
              const s = GUIDE_TONE_STYLES[opt.tone];
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => toggleAsset(opt.id)}
                  className={cn(
                    'flex min-h-[56px] items-center gap-2.5 rounded-2xl border p-2.5 text-right transition-all sm:p-3',
                    selected
                      ? cn('border-accent bg-accent-soft/60 shadow-xs')
                      : 'border-divider bg-card hover:border-divider-strong'
                  )}
                >
                  <AssetLogoBadge id={opt.id} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-extrabold text-ink">{opt.title}</p>
                    <div className="mt-0.5 flex items-center gap-1.5">
                      <span className="text-[10px] font-bold text-muted">
                        <bdi dir="ltr">{opt.symbol}</bdi>
                      </span>
                      {opt.isExemptInIran && (
                        <span className={cn('rounded-full px-1.5 py-0.5 text-[9px] font-bold', s.pill)}>
                          ۰٪ معاف
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* ۳. وضعیت بازار + ارقام اختیاری */}
        <div className="grid grid-cols-1 gap-4 border-t border-divider/70 pt-4 lg:grid-cols-12">
          <div className="space-y-2.5 lg:col-span-6">
            <p className="text-xs font-extrabold text-ink sm:text-sm">۳. وضعیت فعلی بازار</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {MARKET_REGIME_OPTIONS.map((m) => {
                const active = marketRegime === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMarketRegime(m.id)}
                    className={cn(
                      'flex items-center gap-2 rounded-2xl border p-2.5 text-right transition-all coarse:min-h-[48px]',
                      active
                        ? 'border-accent bg-accent-soft/60 shadow-xs'
                        : 'border-divider bg-card hover:border-divider-strong'
                    )}
                  >
                    <MarketRegimeDot id={m.id} />
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-ink">{m.title}</p>
                      <p className="text-[10px] text-muted">{m.subtitle}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5 lg:col-span-6">
            <p className="text-xs font-extrabold text-ink sm:text-sm">۴. ارقام تقریبی ماهانه (اختیاری — میلیون تومان)</p>
            <div className="grid grid-cols-3 gap-2">
              <Field label="حقوق ثابت">
                <Input
                  dir="ltr"
                  inputMode="decimal"
                  placeholder="مثلاً ۱۵"
                  value={monthlySalaryStr}
                  onChange={(e) => setMonthlySalaryStr(e.target.value)}
                />
              </Field>
              <Field label="سود/زیان بازار">
                <Input
                  dir="ltr"
                  inputMode="decimal"
                  placeholder="-۱۰ یا ۲۰"
                  value={monthlyMarketPnlStr}
                  onChange={(e) => setMonthlyMarketPnlStr(e.target.value)}
                />
              </Field>
              <Field label="ایردراپ/پاداش">
                <Input
                  dir="ltr"
                  inputMode="decimal"
                  placeholder="مثلاً ۵"
                  value={monthlyRewardStr}
                  onChange={(e) => setMonthlyRewardStr(e.target.value)}
                />
              </Field>
            </div>
          </div>
        </div>
      </Surface>

      {/* خروجی تحلیل عمیق فوری + دکمه تحلیل AI جمینای */}
      <Surface className={cn('space-y-4 border-divider p-4 sm:p-6', rStyle.card, rStyle.borderAccent)}>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={report.resilienceTone === 'emerald' ? 'gain' : report.resilienceTone === 'amber' ? 'gold' : 'loss'}>
                امتیاز تاب‌آوری مالی: {toFaDigits(report.resilienceScore)} / ۱۰۰
              </Badge>
              {report.estimatedNetMonthlyM !== null && (
                <Badge tone={report.estimatedNetMonthlyM >= 0 ? 'brand' : 'loss'}>
                  برآورد خالص ماهانه:{' '}
                  <bdi dir="ltr">
                    {report.estimatedNetMonthlyM > 0 ? '+' : ''}
                    {toFaDigits(report.estimatedNetMonthlyM)} م.ت
                  </bdi>
                </Badge>
              )}
            </div>
            <h3 className="text-base font-extrabold text-ink sm:text-lg">{report.headline}</h3>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void handleCopyPrompt()}
              icon={copiedPrompt ? <Check className="h-3.5 w-3.5 text-positive" /> : <Copy className="h-3.5 w-3.5" />}
            >
              {copiedPrompt ? 'پرامپت کپی شد' : 'کپی پرامپت AI'}
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              loading={aiBusy}
              onClick={() => void runGeminiAnalysis()}
              icon={<Sparkles className="h-3.5 w-3.5" />}
            >
              تحلیل عمیق با دستیار AI
            </Button>
          </div>
        </div>

        {/* ۵ کارت تحلیل عمیق فوری */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div className="rounded-2xl border border-divider bg-card/90 p-3.5 text-xs leading-6">
            <p className="font-extrabold text-accent">وضعیت رسمی و ILO</p>
            <p className="mt-1 text-ink/90">{report.iloStatus}</p>
          </div>
          <div className="rounded-2xl border border-divider bg-card/90 p-3.5 text-xs leading-6">
            <p className="font-extrabold text-rose-600 dark:text-rose-400">در چشم مردم و بانک</p>
            <p className="mt-1 text-ink/90">{report.publicPerception}</p>
          </div>
          <div className="rounded-2xl border border-divider bg-card/90 p-3.5 text-xs leading-6">
            <p className="font-extrabold text-amber-700 dark:text-amber-300">اثر وضعیت فعلی بازار</p>
            <p className="mt-1 text-ink/90">{report.marketImpact}</p>
          </div>
          <div className="rounded-2xl border border-divider bg-card/90 p-3.5 text-xs leading-6">
            <p className="font-extrabold text-cyan-700 dark:text-cyan-300">بیمه، تکمیلی، عیدی و سنوات</p>
            <p className="mt-1 text-ink/90">{report.insuranceAndBenefits}</p>
          </div>
        </div>

        <div className="rounded-2xl border border-divider bg-card/90 p-3.5 text-xs leading-6">
          <p className="font-extrabold text-ink">وضعیت مالیاتی ایران (۱۴۰۴–۱۴۰۵ · تورم مبنا {toFaDigits(ANNUAL_INFLATION_RATE)}٪)</p>
          <p className="mt-1 text-ink/85">{report.taxSummary}</p>
        </div>

        <div className="space-y-2 rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] p-4">
          <p className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-800 dark:text-emerald-300">
            <ShieldCheck className="h-4 w-4" aria-hidden />
            برنامه اقدام ۳ مرحله‌ای برای ترکیب شما
          </p>
          <ul className="space-y-1.5 text-xs leading-6 text-ink/90">
            {report.actionPlan.map((step, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="mt-1 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-[10px] font-bold text-white">
                  {toFaDigits(i + 1)}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ul>
        </div>

        {aiBusy && (
          <div className="flex items-center gap-2 rounded-xl border border-accent/30 bg-accent/[0.06] px-3.5 py-2.5 text-xs font-bold text-accent">
            <RefreshCw className="h-4 w-4 animate-spin" aria-hidden />
            در حال دریافت تحلیل عمیق از دستیار هوشمند جمینای…
          </div>
        )}

        {aiError && (
          <Notice tone="warn">
            <span className="inline-flex items-start gap-1.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <span>{aiError}</span>
            </span>
          </Notice>
        )}

        {aiAnswer && (
          <div className="space-y-2 rounded-2xl border border-accent/35 bg-card p-4 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-extrabold text-accent">
              <Sparkles className="h-4 w-4" aria-hidden />
              پاسخ زنده دستیار هوشمند (Gemini)
            </div>
            <div className="whitespace-pre-wrap text-xs leading-7 text-ink sm:text-sm">
              {aiAnswer}
            </div>
          </div>
        )}
      </Surface>
    </div>
  );
}
