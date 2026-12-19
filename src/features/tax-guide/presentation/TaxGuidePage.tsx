/**
 * صفحهٔ «مرجع تشخیص درآمد و غیردرآمد» — بازطراحی آموزشی، رنگی و خوانا برای وب و PWA.
 * ویژگی‌ها:
 *  - بخش ۱ برجسته آموزشی: ۳ تعریف پایه با مثال واقعی، آزمون ۳مرحله‌ای تشخیص درآمد (Glenshaw) و ۴ شاخص کلان
 *  - بخش ۲: تشخیص‌گر تعاملی سریع (BTC/ETH/SOL، طلا، سهام توکنایزشده، ترید بی‌فیش و بی‌بیمه، وام و ابطال صندوق)
 *  - بخش ۳: سازنده ترکیب شغلی، بیمه و دارایی + تحلیل عمیق AI
 *  - بخش ۴: لوپ نقد «چشم مردم vs قانون و اقتصاد» (حقوق ماهانه، بیمه، تکمیلی، عیدی، سنوات و تورم ۹۵٪)
 *  - بخش‌های ۵ تا ۸: معیارهای جهانی، بازارها و نرخ‌ها، تله تورم ۹۵٪ و شبیه‌ساز ابطال، فهرست ۱۲گانه با مثال و ۴ اقدام صیانتی
 */
import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Banknote,
  BookOpen,
  Briefcase,
  Building2,
  CheckCircle2,
  Circle,
  Clock,
  Coins,
  FileSpreadsheet,
  Flame,
  Gift,
  HeartPulse,
  Home,
  Info,
  Landmark,
  Layers,
  Lightbulb,
  Percent,
  Plane,
  Repeat,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
  XCircle
} from 'lucide-react';
import { Surface } from '@/shared/components/ui/GlassCard';
import { Badge } from '@/shared/components/ui/Badge';
import { Input } from '@/shared/components/ui/Input';
import { SegmentedControl } from '@/shared/components/ui/SegmentedControl';
import { cn } from '@/shared/lib/cn';
import { toFaDigits } from '@/shared/utils/formatters';
import {
  ACTION_STEPS,
  ANALYTICAL_LENSES,
  ANNUAL_INFLATION_RATE,
  ATIYEH_ALLOCATION,
  calcRedemptionSplit,
  CORE_CONCEPTS,
  FUND_RETURNS,
  GLENSHAW_STEPS,
  GUIDE_CHAPTERS,
  INCOME_CLASSIFICATIONS,
  IRAN_CHALLENGES,
  JURISDICTION_RULES,
  MACRO_METRICS,
  PLATFORM_FLOW_LAYERS,
  QUICK_SCENARIOS,
  REALITY_CHECK_ROWS,
  TRADING_VENUES_TABLE,
  WORKFORCE_SLICES,
  type IncomeClassificationItem
} from '../domain/taxGuideData';
import {
  GUIDE_TONE_STYLES,
  IconTile,
  MarkAtiyeh,
  MarkForex,
  MarkJurisdiction,
  MarkLighter,
  MarkRobinhood,
  MarkTaxGuide
} from './GuideMarks';
import {
  AtiyehAllocationDoughnutChart,
  RealReturnBarChart,
  RedemptionStackedBarChart,
  TaxRatesBarChart,
  WorkforceDoughnutChart
} from './GuideCharts';
import { HybridProfileAnalyzer } from './HybridProfileAnalyzer';

const CHECKLIST_STORAGE_KEY = 'darino_tax_guide_checklist_v1';

function loadCheckedSteps(): Record<string, boolean> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(CHECKLIST_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function renderClassificationIcon(key: IncomeClassificationItem['iconKey']) {
  switch (key) {
    case 'trade':
      return <TrendingUp />;
    case 'briefcase':
      return <Briefcase />;
    case 'chart-up':
      return <Layers />;
    case 'coins':
      return <Coins />;
    case 'award':
      return <Award />;
    case 'rotate':
      return <RotateCcw />;
    case 'transfer':
      return <Repeat />;
    case 'clock':
      return <Clock />;
    case 'inflation':
      return <Flame />;
    case 'loan':
      return <Landmark />;
    case 'deposit':
      return <Home />;
    case 'shield':
      return <ShieldCheck />;
  }
}

function SectionHeading({
  num,
  title,
  subtitle,
  tone
}: {
  num: string;
  title: string;
  subtitle?: string;
  tone: keyof typeof GUIDE_TONE_STYLES;
}) {
  const s = GUIDE_TONE_STYLES[tone];
  return (
    <div className="flex items-start gap-3">
      <span
        className={cn(
          'mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-sm font-extrabold text-white shadow-xs',
          s.gradient
        )}
      >
        {num}
      </span>
      <div className="min-w-0 space-y-0.5">
        <h2 className="text-lg font-extrabold tracking-tight text-ink sm:text-xl">{title}</h2>
        {subtitle && <p className="text-xs leading-5 text-muted sm:text-[13px]">{subtitle}</p>}
      </div>
    </div>
  );
}

export function TaxGuidePage() {
  const [activeChapter, setActiveChapter] = useState<string>(GUIDE_CHAPTERS[0].id);
  const [readProgress, setReadProgress] = useState<number>(0);
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(QUICK_SCENARIOS[0].id);
  const [useExactFisher, setUseExactFisher] = useState<boolean>(true);
  const [simWithdrawal, setSimWithdrawal] = useState<number>(100);
  const [simGrowth, setSimGrowth] = useState<number>(164);
  const [classFilter, setClassFilter] = useState<'all' | 'income' | 'non-income'>('all');
  const [classQuery, setClassQuery] = useState<string>('');
  const [checkedSteps, setCheckedSteps] = useState<Record<string, boolean>>(() => loadCheckedSteps());

  useEffect(() => {
    try {
      window.localStorage.setItem(CHECKLIST_STORAGE_KEY, JSON.stringify(checkedSteps));
    } catch {
      // نادیده گرفتن خطای ذخیره‌سازی
    }
  }, [checkedSteps]);

  useEffect(() => {
    const ids = GUIDE_CHAPTERS.map((c) => c.id);
    const onScroll = () => {
      let current = ids[0];
      for (const id of ids) {
        const el = document.getElementById(`tg-sec-${id}`);
        if (el && el.getBoundingClientRect().top <= 170) current = id;
      }
      setActiveChapter(current);

      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight > 0) {
        setReadProgress(Math.min(100, Math.max(0, (window.scrollY / docHeight) * 100)));
      }
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const selectedScenario = useMemo(
    () => QUICK_SCENARIOS.find((s) => s.id === selectedScenarioId) ?? QUICK_SCENARIOS[0],
    [selectedScenarioId]
  );

  const simResult = useMemo(
    () => calcRedemptionSplit(simWithdrawal, simGrowth),
    [simWithdrawal, simGrowth]
  );

  const filteredClassifications = useMemo(() => {
    const q = classQuery.trim().toLowerCase();
    return INCOME_CLASSIFICATIONS.filter((item) => {
      if (classFilter === 'income' && !item.isIncome) return false;
      if (classFilter === 'non-income' && item.isIncome) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.summary.toLowerCase().includes(q) ||
        item.example.toLowerCase().includes(q) ||
        item.badge.toLowerCase().includes(q)
      );
    });
  }, [classFilter, classQuery]);

  const completedCount = useMemo(
    () => ACTION_STEPS.filter((s) => checkedSteps[s.id]).length,
    [checkedSteps]
  );

  function jumpTo(chapterId: string) {
    setActiveChapter(chapterId);
    const el = document.getElementById(`tg-sec-${chapterId}`);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function toggleStep(id: string) {
    setCheckedSteps((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  return (
    <div className="mx-auto max-w-6xl space-y-7 pb-safe-nav md:space-y-10 md:pb-16">
      {/* ======================= هیرو آموزشی و رنگی (وب + PWA) ======================= */}
      <section className="relative overflow-hidden rounded-3xl border border-divider bg-card p-5 shadow-card sm:p-8">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-65 dark:opacity-30"
          style={{
            backgroundImage:
              'radial-gradient(circle at 8% 12%, rgba(46,91,255,0.18), transparent 46%), radial-gradient(circle at 92% 18%, rgba(15,157,107,0.16), transparent 44%), radial-gradient(circle at 75% 92%, rgba(217,119,6,0.13), transparent 42%), radial-gradient(circle at 28% 88%, rgba(124,58,237,0.10), transparent 40%)'
          }}
        />
        <div className="relative space-y-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3.5 sm:gap-4">
              <MarkTaxGuide className="h-12 w-12 shrink-0 shadow-sm sm:h-16 sm:w-16" />
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Badge tone="brand">ایران ۱۴۰۴–۱۴۰۵</Badge>
                  <Badge tone="gain">آموزش + قانون + اقتصاد</Badge>
                  <Badge tone="neutral">وب و PWA</Badge>
                </div>
                <h1 className="text-xl font-extrabold tracking-tight text-ink sm:text-3xl">
                  مرجع تشخیص درآمد و غیردرآمد
                </h1>
                <p className="max-w-2xl text-xs leading-6 text-muted sm:text-sm">
                  آموزش گام‌به‌گام با مثال‌های واقعی تا دقیق بدانید چه چیزی <strong className="text-ink">درآمد</strong> است و چه چیزی <strong className="text-ink">درآمد نیست</strong>؛ از حقوق و بیمه تا رمزارز (<bdi dir="ltr">BTC / ETH / SOL</bdi>)، طلا، سهام توکنایزشده و صندوق‌ها.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => jumpTo('boundaries')}
              className="inline-flex min-h-[44px] items-center gap-2 self-start rounded-2xl border border-divider bg-card/85 px-3.5 py-2 text-xs font-extrabold text-ink shadow-xs backdrop-blur-sm transition-colors hover:border-emerald-500/40 hover:bg-emerald-500/[0.06] sm:self-center"
            >
              <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden />
              <span>{toFaDigits(completedCount)}/{toFaDigits(ACTION_STEPS.length)} اقدام صیانتی</span>
            </button>
          </div>

          {/* نوار خلاصه سریع آموزشی در هیرو */}
          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => jumpTo('basics')}
              className="flex flex-col items-start gap-0.5 rounded-2xl border border-divider/80 bg-card/75 px-3 py-2.5 text-right backdrop-blur-sm transition-colors hover:border-blue-500/40 sm:flex-row sm:items-center sm:gap-2.5 sm:px-4 sm:py-3"
            >
              <IconTile tone="blue" size="sm" className="hidden sm:flex">
                <BookOpen />
              </IconTile>
              <div>
                <p className="text-sm font-extrabold text-blue-600 dark:text-blue-400 sm:text-base">{toFaDigits(3)} آزمون</p>
                <p className="text-[10px] font-semibold text-muted sm:text-[11px]">تشخیص درآمد</p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => jumpTo('boundaries')}
              className="flex flex-col items-start gap-0.5 rounded-2xl border border-divider/80 bg-card/75 px-3 py-2.5 text-right backdrop-blur-sm transition-colors hover:border-emerald-500/40 sm:flex-row sm:items-center sm:gap-2.5 sm:px-4 sm:py-3"
            >
              <IconTile tone="emerald" size="sm" className="hidden sm:flex">
                <CheckCircle2 />
              </IconTile>
              <div>
                <p className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400 sm:text-base">{toFaDigits(12)} مرز قطعی</p>
                <p className="text-[10px] font-semibold text-muted sm:text-[11px]">همراه مثال واقعی</p>
              </div>
            </button>
            <button
              type="button"
              onClick={() => jumpTo('funds')}
              className="flex flex-col items-start gap-0.5 rounded-2xl border border-divider/80 bg-card/75 px-3 py-2.5 text-right backdrop-blur-sm transition-colors hover:border-amber-500/40 sm:flex-row sm:items-center sm:gap-2.5 sm:px-4 sm:py-3"
            >
              <IconTile tone="amber" size="sm" className="hidden sm:flex">
                <Flame />
              </IconTile>
              <div>
                <p className="text-sm font-extrabold text-amber-600 dark:text-amber-400 sm:text-base">{toFaDigits(ANNUAL_INFLATION_RATE)}٪ تورم</p>
                <p className="text-[10px] font-semibold text-muted sm:text-[11px]">مبنای سود واقعی</p>
              </div>
            </button>
          </div>
        </div>
      </section>

      {/* ======================= ناوبری چسبان PWA + نوار پیشرفت مطالعه ======================= */}
      <nav
        aria-label="فهرست بخش‌ها"
        className="sticky top-2 z-20 overflow-hidden rounded-2xl border border-divider bg-card/92 shadow-sm backdrop-blur-md"
      >
        <div
          aria-hidden
          className="h-0.5 bg-gradient-to-l from-emerald-500 via-blue-500 to-violet-500 transition-[width] duration-150"
          style={{ width: `${readProgress}%` }}
        />
        <div className="flex snap-x items-center gap-1.5 overflow-x-auto p-1.5 no-scrollbar">
          {GUIDE_CHAPTERS.map((ch) => {
            const isAct = activeChapter === ch.id;
            const s = GUIDE_TONE_STYLES[ch.tone];
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => jumpTo(ch.id)}
                className={cn(
                  'inline-flex min-h-[40px] shrink-0 snap-start items-center gap-1.5 rounded-xl px-3 text-xs font-bold transition-all coarse:min-h-[44px]',
                  isAct
                    ? 'bg-accent text-on-accent shadow-xs'
                    : 'text-muted hover:bg-surface-2 hover:text-ink'
                )}
              >
                <span
                  className={cn(
                    'inline-flex h-5 w-5 items-center justify-center rounded-md text-[10px] font-extrabold',
                    isAct ? 'bg-white/20 text-white' : cn('bg-gradient-to-br text-white', s.gradient)
                  )}
                >
                  {ch.num}
                </span>
                <span>{ch.shortTitle}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* ======================= بخش ۱: مبانی، تعاریف پایه و آزمون ۳مرحله‌ای ======================= */}
      <section id="tg-sec-basics" className="scroll-mt-24 space-y-5">
        <SectionHeading
          num="۱"
          title="مبانی و تعریف: درآمد دقیقاً چیست؟"
          subtitle="قبل از هر قضاوت مالی یا مالیاتی، مرز بین درآمد، حقوق کارمندی و اصل سرمایه را با مثال واقعی بشناسید."
          tone="blue"
        />

        {/* ۳ کارت تعریف پایه با مثال واقعی */}
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
          {CORE_CONCEPTS.map((c) => {
            const s = GUIDE_TONE_STYLES[c.tone];
            const Icon = c.id === 'income' ? Banknote : c.id === 'salary' ? Briefcase : TrendingUp;
            return (
              <Surface
                key={c.id}
                className={cn('relative flex flex-col justify-between gap-3.5 overflow-hidden border-divider p-5', s.card)}
              >
                <div aria-hidden className={cn('absolute inset-x-0 top-0 h-1 bg-gradient-to-l', s.gradient)} />
                <div className="space-y-3 pt-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <IconTile tone={c.tone} size="md">
                        <Icon />
                      </IconTile>
                      <div>
                        <h3 className="text-base font-extrabold text-ink">{c.title}</h3>
                        <p className="text-[11px] font-semibold text-muted">
                          <bdi dir="ltr">{c.enTerm}</bdi>
                        </p>
                      </div>
                    </div>
                    <span className={cn('rounded-full px-2.5 py-0.5 text-[10px] font-bold', s.pill)}>
                      {c.tag}
                    </span>
                  </div>
                  <p className="text-xs leading-6 text-ink/90 sm:text-[13px]">{c.summary}</p>
                </div>

                <div className="flex items-start gap-2 rounded-xl border border-divider/70 bg-card/85 p-3 text-[11px] leading-5 text-ink/85">
                  <Lightbulb className={cn('mt-0.5 h-3.5 w-3.5 shrink-0', s.text)} aria-hidden />
                  <span>
                    <strong className="text-ink">مثال: </strong>
                    {c.example}
                  </span>
                </div>
              </Surface>
            );
          })}
        </div>

        {/* آزمون ۳مرحله‌ای تشخیص درآمد (Glenshaw Test) */}
        <Surface className="space-y-4 border-divider p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-ink sm:text-base">
                آزمون ۳مرحله‌ای: آیا این پول واقعاً «درآمد» است؟
              </h3>
              <p className="mt-0.5 text-[11px] text-muted sm:text-xs">
                هر واریزی یا رشدی فقط وقتی درآمد محسوب می‌شود که هر سه شرط زیر (<bdi dir="ltr">Glenshaw Test</bdi>) هم‌زمان برقرار باشد:
              </p>
            </div>
            <Badge tone="brand">فرمول طلایی</Badge>
          </div>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
            {GLENSHAW_STEPS.map((step, idx) => {
              const s = GUIDE_TONE_STYLES[step.tone];
              return (
                <div key={step.id} className="relative flex flex-col">
                  <div className={cn('flex h-full flex-col justify-between gap-3 rounded-2xl border p-4', s.card, s.borderAccent)}>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className={cn('inline-flex h-7 w-7 items-center justify-center rounded-xl bg-gradient-to-br text-xs font-extrabold text-white', s.gradient)}>
                          {step.num}
                        </span>
                        <span className="text-[10px] font-semibold text-muted">
                          <bdi dir="ltr">{step.enTerm}</bdi>
                        </span>
                      </div>
                      <h4 className="text-sm font-extrabold text-ink">{step.title}</h4>
                      <p className="text-xs font-bold text-ink/90">{step.question}</p>
                    </div>

                    <div className="space-y-1.5 border-t border-divider/60 pt-2.5 text-[11px] leading-5">
                      <p className="flex items-start gap-1.5 text-emerald-700 dark:text-emerald-300">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                        <span><strong>بله: </strong>{step.passExample}</span>
                      </p>
                      <p className="flex items-start gap-1.5 text-rose-600 dark:text-rose-400">
                        <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
                        <span><strong>خیر: </strong>{step.failExample}</span>
                      </p>
                    </div>
                  </div>
                  {idx < GLENSHAW_STEPS.length - 1 && (
                    <ArrowLeft
                      aria-hidden
                      className="pointer-events-none absolute -left-3.5 top-1/2 hidden h-4 w-4 -translate-y-1/2 text-muted/60 lg:block"
                    />
                  )}
                </div>
              );
            })}
          </div>
        </Surface>

        {/* ۴ شاخص کلان */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {MACRO_METRICS.map((m) => {
            const s = GUIDE_TONE_STYLES[m.tone];
            return (
              <Surface key={m.id} className={cn('flex flex-col justify-between gap-2 border-divider p-4', s.borderAccent)}>
                <p className="text-[11px] font-bold text-muted">{m.source}</p>
                <p className={cn('text-2xl font-extrabold sm:text-3xl', s.text)}>{m.value}</p>
                <div>
                  <p className="text-xs font-extrabold text-ink">{m.title}</p>
                  <p className="mt-0.5 text-[11px] leading-5 text-muted">{m.summary}</p>
                </div>
              </Surface>
            );
          })}
        </div>
      </section>

      {/* ======================= بخش ۲: تشخیص‌گر سریع ======================= */}
      <section id="tg-sec-classifier" className="scroll-mt-24 space-y-4">
        <SectionHeading
          num="۲"
          title="تشخیص‌گر سریع: آیا این پول «درآمد» است؟"
          subtitle="یک سناریوی واقعی انتخاب کنید تا حکم قانون، اقتصاد و نگاه عرف را کنار هم ببینید."
          tone="emerald"
        />

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* دکمه‌های انتخاب سناریو */}
          <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar lg:col-span-5 lg:flex-col lg:overflow-visible lg:pb-0">
            {QUICK_SCENARIOS.map((sc) => {
              const s = GUIDE_TONE_STYLES[sc.tone];
              const active = sc.id === selectedScenario.id;
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => setSelectedScenarioId(sc.id)}
                  className={cn(
                    'flex min-h-[50px] shrink-0 items-center justify-between gap-2.5 rounded-2xl border px-3.5 py-2.5 text-right transition-all coarse:min-h-[52px] lg:w-full',
                    active
                      ? 'border-accent bg-accent-soft/75 shadow-xs'
                      : 'border-divider bg-card hover:border-divider-strong'
                  )}
                >
                  <div className="min-w-0">
                    <p className="whitespace-nowrap text-xs font-extrabold text-ink lg:whitespace-normal">
                      {sc.label}
                    </p>
                    <p className="mt-0.5 text-[10px] font-semibold text-muted">
                      <bdi dir="ltr">{sc.shortAsset}</bdi>
                    </p>
                  </div>
                  <span className={cn('hidden shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold sm:inline-block', s.pill)}>
                    {sc.verdictBadge}
                  </span>
                </button>
              );
            })}
          </div>

          {/* کارت حکم فوری */}
          <div className="lg:col-span-7">
            {(() => {
              const s = GUIDE_TONE_STYLES[selectedScenario.tone];
              const VerdictIcon =
                selectedScenario.verdict === 'income'
                  ? CheckCircle2
                  : selectedScenario.verdict === 'unrealized'
                    ? Clock
                    : XCircle;
              return (
                <Surface
                  className={cn(
                    'flex h-full flex-col justify-between gap-4 border-divider p-5 sm:p-6',
                    s.card,
                    s.borderAccent
                  )}
                >
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <IconTile tone={selectedScenario.tone} size="lg">
                          <VerdictIcon />
                        </IconTile>
                        <div>
                          <span className={cn('rounded-full px-2.5 py-0.5 text-[11px] font-extrabold', s.pill)}>
                            {selectedScenario.verdictBadge}
                          </span>
                          <h3 className="mt-1 text-base font-extrabold text-ink sm:text-lg">
                            {selectedScenario.label}
                          </h3>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="rounded-2xl border border-divider bg-card/90 p-3.5">
                        <p className="text-[11px] font-bold text-muted">در چشم مردم و عرف</p>
                        <p className="mt-1 text-xs leading-6 text-ink">{selectedScenario.publicView}</p>
                      </div>
                      <div className="rounded-2xl border border-divider bg-card/90 p-3.5">
                        <p className="text-[11px] font-bold text-accent">در قانون و اقتصاد</p>
                        <p className="mt-1 text-xs leading-6 text-ink">{selectedScenario.lawView}</p>
                      </div>
                    </div>

                    <div className="rounded-2xl border border-divider/80 bg-card/75 p-3.5 text-xs leading-6">
                      <strong className="text-ink">وضعیت مالیاتی ایران: </strong>
                      <span className="text-ink/85">{selectedScenario.taxNote}</span>
                    </div>
                  </div>

                  <div className={cn('flex items-start gap-2 rounded-xl px-3.5 py-2.5 text-xs font-bold', s.pill)}>
                    <Sparkles className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                    <span>اقدام پیشنهادی: {selectedScenario.actionTip}</span>
                  </div>
                </Surface>
              );
            })()}
          </div>
        </div>
      </section>

      {/* ======================= بخش ۳: سازنده ترکیبی و تحلیل AI ======================= */}
      <section id="tg-sec-hybrid" className="scroll-mt-24 space-y-4">
        <SectionHeading
          num="۳"
          title="سازنده ترکیب شغلی، بیمه و دارایی + تحلیل عمیق AI"
          subtitle="وضعیت قرارداد، بیمه خویش‌فرما و منابع دارایی خود را انتخاب کنید تا تحلیل دقیق و اختصاصی بگیرید."
          tone="violet"
        />
        <HybridProfileAnalyzer />
      </section>

      {/* ======================= بخش ۴: لوپ نقد (بیکار یا پردرآمد؟) ======================= */}
      <section id="tg-sec-critique" className="scroll-mt-24 space-y-4">
        <SectionHeading
          num="۴"
          title="بیکار یا پردرآمد؟ (لوپ نقد: عرف vs قانون و اقتصاد)"
          subtitle="چرا افراد بدون حقوق ثابت و بیمه در چشم جامعه بیکار دیده می‌شوند، اما در اقتصاد و آمار رسمی خیر."
          tone="cyan"
        />

        <Surface className="space-y-3 border-divider p-4 sm:p-5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {REALITY_CHECK_ROWS.map((row) => {
              const s = GUIDE_TONE_STYLES[row.tone];
              return (
                <div
                  key={row.id}
                  className={cn('space-y-2 rounded-2xl border p-4', s.card, s.borderAccent)}
                >
                  <p className="text-xs font-extrabold text-ink sm:text-sm">{row.aspect}</p>
                  <p className="text-xs leading-5 text-muted">
                    <strong className="text-rose-600 dark:text-rose-400">چشم مردم: </strong>
                    {row.publicPerception}
                  </p>
                  <p className="text-xs leading-5 text-ink">
                    <strong className="text-emerald-700 dark:text-emerald-300">واقعیت قانون/اقتصاد: </strong>
                    {row.legalEconomicReality}
                  </p>
                </div>
              );
            })}
          </div>
        </Surface>

        {/* چهار لنز تحلیلی */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {ANALYTICAL_LENSES.map((lens) => {
            const s = GUIDE_TONE_STYLES[lens.tone];
            return (
              <Surface key={lens.id} className="flex flex-col justify-between gap-3 border-divider p-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className={cn('inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br text-xs font-extrabold text-white', s.gradient)}>
                      {lens.num}
                    </span>
                    <h3 className="text-xs font-extrabold text-ink sm:text-sm">{lens.title}</h3>
                  </div>
                  <p className="text-xs leading-6 text-muted">{lens.summary}</p>
                </div>
                <span className={cn('rounded-lg px-2.5 py-1 text-[10px] font-bold', s.pill)}>
                  معیار: {lens.criterion}
                </span>
              </Surface>
            );
          })}
        </div>

        {/* نمودار جمعیت در سن کار ایران (ILO) */}
        <Surface className="space-y-4 border-divider p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <IconTile tone="cyan" size="sm">
                <Users />
              </IconTile>
              <div>
                <h3 className="text-sm font-extrabold text-ink sm:text-base">
                  جایگاه افراد بدون حقوق ثابت در آمار رسمی (مرکز آمار تابستان ۱۴۰۴)
                </h3>
                <p className="text-[11px] text-muted">
                  جمعیت کل در سن کار: {toFaDigits('66.09')} میلیون نفر · استاندارد <bdi dir="ltr">ILO</bdi>
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 items-center gap-5 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <WorkforceDoughnutChart />
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 lg:col-span-7">
              {WORKFORCE_SLICES.map((slice) => {
                const s = GUIDE_TONE_STYLES[slice.tone];
                return (
                  <div key={slice.id} className={cn('rounded-2xl border p-3.5 text-center', s.card)}>
                    <span className="mx-auto mb-1.5 block h-2 w-8 rounded-full" style={{ backgroundColor: slice.color }} />
                    <p className={cn('text-xl font-extrabold', s.text)}>
                      {toFaDigits(slice.millions.toFixed(2))} <span className="text-[11px]">م.ن</span>
                    </p>
                    <p className="text-xs font-bold text-ink">{toFaDigits(slice.percent.toFixed(1))}٪</p>
                    <p className="mt-1 text-[11px] leading-5 text-muted">{slice.label}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </Surface>
      </section>

      {/* ======================= بخش ۵: معیارهای جهانی و چالش‌های ایران ======================= */}
      <section id="tg-sec-global" className="scroll-mt-24 space-y-4">
        <SectionHeading
          num="۵"
          title="مرز بین‌المللی و ۳ چالش نهادی در ایران"
          subtitle="نگاه آمریکا، بریتانیا، استرالیا و پراپ‌فرم‌ها به تریدر در برابر واقعیت بیمه، وام و ویزا در ایران."
          tone="blue"
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {JURISDICTION_RULES.map((rule) => {
            const s = GUIDE_TONE_STYLES[rule.tone];
            return (
              <Surface key={rule.code} className={cn('flex flex-col justify-between gap-3 border-divider p-4', s.borderAccent)}>
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <MarkJurisdiction code={rule.code} />
                      <h3 className="text-xs font-extrabold text-ink sm:text-sm">{rule.title}</h3>
                    </div>
                    <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold', s.pill)}>
                      <bdi dir="ltr">{rule.badge}</bdi>
                    </span>
                  </div>
                  <p className="text-xs leading-6 text-ink/85">{rule.summary}</p>
                </div>
                <span className={cn('self-start rounded-lg px-2.5 py-1 text-[10px] font-bold', s.card)}>
                  معیار: {rule.criterion}
                </span>
              </Surface>
            );
          })}
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {IRAN_CHALLENGES.map((ch) => {
            const s = GUIDE_TONE_STYLES[ch.tone];
            const Icon = ch.id === 'insurance' ? HeartPulse : ch.id === 'credit' ? Building2 : Plane;
            return (
              <Surface key={ch.id} className={cn('space-y-2 border-divider p-4', s.card)}>
                <div className="flex items-center gap-2.5">
                  <IconTile tone={ch.tone} size="sm">
                    <Icon />
                  </IconTile>
                  <h4 className="text-xs font-extrabold text-ink sm:text-sm">{ch.title}</h4>
                </div>
                <p className="text-xs leading-5">
                  <strong className="text-negative">چالش: </strong>
                  <span className="text-muted">{ch.challenge}</span>
                </p>
                <p className="text-xs leading-5">
                  <strong className="text-emerald-700 dark:text-emerald-300">راهکار: </strong>
                  <span className="text-ink">{ch.solution}</span>
                </p>
              </Surface>
            );
          })}
        </div>
      </section>

      {/* ======================= بخش ۶: بازارها و نرخ مالیات ======================= */}
      <section id="tg-sec-platforms" className="scroll-mt-24 space-y-4">
        <SectionHeading
          num="۶"
          title="جریان‌های مالی، مقایسه نرخ‌ها و ۳ میدان معاملاتی"
          subtitle="لحظه دقیق تبدیل هر جریان مالی (بستن معامله، فاندینگ، ایردراپ، سود شناور) به درآمد."
          tone="amber"
        />

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {PLATFORM_FLOW_LAYERS.map((layer) => {
            const s = GUIDE_TONE_STYLES[layer.tone];
            const Icon =
              layer.id === 'realized'
                ? CheckCircle2
                : layer.id === 'funding-div'
                  ? Clock
                  : layer.id === 'airdrop'
                    ? Gift
                    : Layers;
            return (
              <div key={layer.id} className={cn('rounded-2xl border p-4', s.card, s.borderAccent)}>
                <div className="flex items-start gap-3">
                  <IconTile tone={layer.tone} size="sm">
                    <Icon />
                  </IconTile>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-bold', s.pill)}>
                        {layer.badge}
                      </span>
                      <h3 className="text-xs font-extrabold text-ink sm:text-sm">
                        {layer.num}. {layer.title}
                      </h3>
                    </div>
                    <p className="text-xs leading-6 text-ink/85">{layer.summary}</p>
                    <p className="text-[11px] font-semibold text-muted">
                      لحظه مالیاتی: <span className="text-ink">{layer.taxMoment}</span>
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <Surface className="space-y-4 border-divider p-4 sm:p-6">
          <div className="flex items-center gap-2.5">
            <IconTile tone="blue" size="sm">
              <Percent />
            </IconTile>
            <div>
              <h3 className="text-sm font-extrabold text-ink sm:text-base">
                حداکثر نرخ مالیات: ایران، آمریکا و آلمان
              </h3>
              <p className="text-[11px] text-muted">مبنا: قانون مالیات‌های مستقیم و سوداگری ۱۴۰۴</p>
            </div>
          </div>

          <TaxRatesBarChart />

          <div className="flex items-start gap-2 rounded-xl border border-amber-500/30 bg-amber-500/[0.07] p-3 text-xs leading-6 text-amber-900 dark:text-amber-200">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden />
            <span>
              <strong>مزیت قانون ۱۴۰۴ ایران:</strong> معاوضه رمزارز با رمزارز (با صورتحساب الکترونیکی) معاف است؛ فروش غیرشفاف خارج از سامانه مجاز ریسک مالیات بر درآمد اتفاقی دارد.
            </span>
          </div>
        </Surface>

        {/* جدول تطبیقی ۳ میدان معاملاتی */}
        <Surface className="space-y-3 border-divider p-4 sm:p-5">
          <div className="space-y-2.5 md:hidden">
            {TRADING_VENUES_TABLE.map((v) => {
              const s = GUIDE_TONE_STYLES[v.tone];
              const logo =
                v.id === 'forex' ? <MarkForex /> : v.id === 'lighter' ? <MarkLighter /> : <MarkRobinhood />;
              return (
                <div key={v.id} className={cn('space-y-2 rounded-2xl border p-3.5', s.card)}>
                  <div className="flex items-center gap-2.5">
                    {logo}
                    <div>
                      <p className="text-xs font-extrabold text-ink"><bdi dir="ltr">{v.name}</bdi></p>
                      <span className="text-[10px] font-semibold text-muted">{v.tag}</span>
                    </div>
                  </div>
                  <div className="space-y-1 border-t border-divider/60 pt-2 text-[11px] leading-5">
                    <p><strong className="text-ink">ساختار: </strong><span className="text-muted">{v.structure}</span></p>
                    <p><strong className="text-ink">ایران: </strong><span className="text-muted">{v.iranStatus}</span></p>
                    <p><strong className="text-ink">جهانی: </strong><span className="text-muted">{v.globalStandard}</span></p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-separate border-spacing-0 overflow-hidden rounded-2xl border border-divider text-xs">
              <thead>
                <tr className="bg-slate-900 text-right text-white dark:bg-slate-800">
                  <th className="px-4 py-2.5 font-bold">میدان معاملاتی</th>
                  <th className="px-4 py-2.5 font-bold">ساختار فنی</th>
                  <th className="px-4 py-2.5 font-bold">وضعیت در ایران (۱۴۰۴–۱۴۰۵)</th>
                  <th className="px-4 py-2.5 font-bold">استاندارد بین‌المللی</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider">
                {TRADING_VENUES_TABLE.map((v) => {
                  const s = GUIDE_TONE_STYLES[v.tone];
                  const logo =
                    v.id === 'forex' ? <MarkForex /> : v.id === 'lighter' ? <MarkLighter /> : <MarkRobinhood />;
                  return (
                    <tr key={v.id} className="bg-card hover:bg-surface-2/40">
                      <td className="px-4 py-3 align-top">
                        <div className="flex items-center gap-2.5">
                          {logo}
                          <div>
                            <p className="whitespace-nowrap font-extrabold text-ink"><bdi dir="ltr">{v.name}</bdi></p>
                            <span className={cn('mt-0.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold', s.pill)}>
                              {v.tag}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 align-top leading-6 text-ink/85">{v.structure}</td>
                      <td className="px-4 py-3 align-top leading-6 text-ink/85">{v.iranStatus}</td>
                      <td className="px-4 py-3 align-top leading-6 text-ink/85">{v.globalStandard}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Surface>
      </section>

      {/* ======================= بخش ۷: صندوق‌ها، تورم ۹۵٪ و ابطال واحد ======================= */}
      <section id="tg-sec-funds" className="scroll-mt-24 space-y-4">
        <SectionHeading
          num="۷"
          title="تله تورم ۹۵٪ و شبیه‌ساز ابطال صندوق‌ها"
          subtitle="مقایسه سود اسمی با قدرت خرید واقعی و تفکیک اصل سرمایه از عایدی در زمان برداشت."
          tone="amber"
        />

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Surface className="space-y-3 border-divider p-4 sm:p-5 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <MarkAtiyeh />
                <div>
                  <h3 className="text-sm font-extrabold text-ink">بازدهی اسمی در برابر واقعی</h3>
                  <p className="text-[11px] text-muted">
                    {useExactFisher ? `تعدیل‌شده با تورم ${toFaDigits(ANNUAL_INFLATION_RATE)}٪` : 'عدد گزارش PDF (تورم ۷۴.۵٪)'}
                  </p>
                </div>
              </div>
              <SegmentedControl<'pdf' | 'fisher'>
                label="مبنای بازدهی واقعی"
                size="sm"
                value={useExactFisher ? 'fisher' : 'pdf'}
                onChange={(v) => setUseExactFisher(v === 'fisher')}
                options={[
                  { value: 'fisher', label: 'تورم ۹۵٪' },
                  { value: 'pdf', label: 'عدد PDF' }
                ]}
              />
            </div>
            <RealReturnBarChart useExactFisher={useExactFisher} />
            {FUND_RETURNS.some((f) => f.hasPdfDiscrepancyNote) && (
              <p className="text-[11px] leading-5 text-muted">
                نکته دقت: با معادله دقیق فیشر و تورم ۹۵٪، بازدهی واقعی لوتوس <span className="font-bold text-ink">-۳۰.۷٪</span>، آوند <span className="font-bold text-ink">-۲۹.۷٪</span>، افرا <span className="font-bold text-ink">-۲۶.۹٪</span> و آتیه مفید <span className="font-bold text-emerald-600 dark:text-emerald-400">+۳۵.۴٪</span> است.
              </p>
            )}
          </Surface>

          <Surface className="flex flex-col justify-between gap-4 border-divider p-4 sm:p-5 lg:col-span-5">
            <div className="flex items-center gap-2.5">
              <MarkAtiyeh />
              <div>
                <h3 className="text-sm font-extrabold text-ink">ترکیب دارایی آتیه مفید</h3>
                <p className="text-[11px] text-muted">صدور و ابطالی · مالیات ۰٪</p>
              </div>
            </div>
            <AtiyehAllocationDoughnutChart />
            <div className="grid grid-cols-2 gap-2">
              {ATIYEH_ALLOCATION.map((item) => {
                const s = GUIDE_TONE_STYLES[item.tone];
                return (
                  <div key={item.id} className={cn('rounded-xl border px-3 py-2', s.card)}>
                    <div className="flex items-center justify-between">
                      <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: item.color }} />
                      <span className={cn('text-sm font-extrabold', s.text)}>{toFaDigits(item.percent.toFixed(2))}٪</span>
                    </div>
                    <p className="mt-1 text-[10px] font-bold text-ink">{item.label}</p>
                  </div>
                );
              })}
            </div>
          </Surface>
        </div>

        <div className="flex items-start gap-2 rounded-2xl border border-rose-500/25 bg-rose-500/[0.06] p-3.5 text-xs leading-6 text-rose-900 dark:text-rose-200">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400" aria-hidden />
          <span>
            <strong>تله تورم ۹۵٪:</strong> ۱۰۰ م.ت در صندوق ثابت آوند (سود اسمی ۳۷.۱۵٪ معاف از مالیات)، در تورم ۹۵٪ قدرت خریدی معادل <strong>۷۰.۳ م.ت</strong> پارسال دارد (-۲۹.۷٪ واقعی).
          </span>
        </div>

        {/* شبیه‌ساز ابطال */}
        <Surface className="space-y-4 border-divider p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-accent" aria-hidden />
              <h3 className="text-sm font-extrabold text-ink sm:text-base">
                شبیه‌ساز برداشت ابطال: چقدرش «درآمد» است؟
              </h3>
            </div>
            <Badge tone="brand">تعاملی</Badge>
          </div>

          <RedemptionStackedBarChart />

          <div className="grid grid-cols-1 gap-4 rounded-2xl border border-accent/25 bg-accent-soft/20 p-4 sm:grid-cols-2">
            <label className="space-y-2 text-xs font-bold text-ink">
              <div className="flex items-center justify-between">
                <span>مبلغ ابطال</span>
                <span className="text-accent">{toFaDigits(simWithdrawal.toLocaleString('en-US'))} م.ت</span>
              </div>
              <input
                type="range"
                min={10}
                max={500}
                step={10}
                value={simWithdrawal}
                onChange={(e) => setSimWithdrawal(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
            </label>
            <label className="space-y-2 text-xs font-bold text-ink">
              <div className="flex items-center justify-between">
                <span>رشد کل از زمان خرید</span>
                <span className="text-emerald-600 dark:text-emerald-400">{toFaDigits(simGrowth)}٪</span>
              </div>
              <input
                type="range"
                min={0}
                max={500}
                step={5}
                value={simGrowth}
                onChange={(e) => setSimGrowth(Number(e.target.value))}
                className="w-full accent-emerald-600"
              />
            </label>

            <div className="rounded-xl border border-divider bg-card p-3">
              <p className="text-[11px] text-muted">استرداد اصل سرمایه (درآمد نیست)</p>
              <p className="mt-1 text-lg font-extrabold text-ink">
                {toFaDigits(simResult.principalAmount.toFixed(1))} م.ت{' '}
                <span className="text-xs font-semibold text-muted">({toFaDigits(simResult.principalPct.toFixed(1))}٪)</span>
              </p>
            </div>
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.08] p-3">
              <p className="text-[11px] text-emerald-700 dark:text-emerald-300">عایدی سرمایه (درآمد معاف ۰٪)</p>
              <p className="mt-1 text-lg font-extrabold text-emerald-700 dark:text-emerald-300">
                {toFaDigits(simResult.gainAmount.toFixed(1))} م.ت{' '}
                <span className="text-xs font-semibold">({toFaDigits(simResult.gainPct.toFixed(1))}٪)</span>
              </p>
            </div>
          </div>
        </Surface>
      </section>

      {/* ======================= بخش ۸: فهرست ۱۲گانه با مثال و ۴ اقدام صیانتی ======================= */}
      <section id="tg-sec-boundaries" className="scroll-mt-24 space-y-4">
        <SectionHeading
          num="۸"
          title="فهرست قطعی ۱۲گانه (با مثال واقعی) و ۴ اقدام صیانتی"
          subtitle="فهرست کامل ۵ مورد «درآمد» و ۷ مورد «درآمد نیست» همراه با قابلیت جست‌وجو در عنوان، قانون و مثال."
          tone="rose"
        />

        <Surface className="space-y-4 border-divider p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <SegmentedControl<'all' | 'income' | 'non-income'>
              label="فیلتر مرزبندی"
              size="sm"
              value={classFilter}
              onChange={setClassFilter}
              options={[
                { value: 'all', label: `همه (${toFaDigits(12)})` },
                { value: 'income', label: `درآمد (${toFaDigits(5)})` },
                { value: 'non-income', label: `غیردرآمد (${toFaDigits(7)})` }
              ]}
            />
            <div className="sm:w-72">
              <Input
                value={classQuery}
                onChange={(e) => setClassQuery(e.target.value)}
                placeholder="جست‌وجو (طلا، وام، سولانا، ایردراپ...)"
                withSearchIcon
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filteredClassifications.map((item) => {
              const tone = item.isIncome ? 'emerald' : 'rose';
              const s = GUIDE_TONE_STYLES[tone];
              return (
                <div
                  key={item.id}
                  className={cn('flex flex-col justify-between gap-3 rounded-2xl border p-4', s.card, s.borderAccent)}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className={cn('inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold', s.pill)}>
                        {item.isIncome ? <CheckCircle2 className="h-3 w-3" /> : <XCircle className="h-3 w-3" />}
                        {item.badge}
                      </span>
                      <IconTile tone={tone} size="sm">
                        {renderClassificationIcon(item.iconKey)}
                      </IconTile>
                    </div>
                    <h4 className="text-sm font-extrabold text-ink">
                      {item.num}. {item.title}
                    </h4>
                    <p className="text-xs leading-5 text-ink/85">{item.summary}</p>
                  </div>

                  <div className="flex items-start gap-1.5 rounded-xl border border-divider/60 bg-card/85 p-2.5 text-[11px] leading-5 text-ink/85">
                    <Lightbulb className={cn('mt-0.5 h-3.5 w-3.5 shrink-0', s.text)} aria-hidden />
                    <span>
                      <strong className="text-ink">مثال: </strong>
                      {item.example}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
          {filteredClassifications.length === 0 && (
            <p className="py-5 text-center text-xs text-muted">موردی یافت نشد.</p>
          )}
        </Surface>

        {/* پنل تیره ۴ اقدام عملی */}
        <div className="relative overflow-hidden rounded-3xl border border-slate-700/60 bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 p-4 text-white shadow-lg sm:p-7">
          <div className="relative space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-extrabold sm:text-xl">
                ۴ اقدام کلیدی برای صیانت مالی و مالیاتی
              </h3>
              <span className="rounded-xl border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-extrabold text-emerald-300">
                {toFaDigits(completedCount)} از {toFaDigits(ACTION_STEPS.length)} انجام‌شده
              </span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {ACTION_STEPS.map((step) => {
                const done = Boolean(checkedSteps[step.id]);
                const Icon =
                  step.id === 'separate-accounts'
                    ? Wallet
                    : step.id === 'dex-csv'
                      ? FileSpreadsheet
                      : step.id === 'avoid-p2p'
                        ? ShieldAlert
                        : TrendingUp;
                const pill =
                  step.tone === 'cyan'
                    ? 'bg-cyan-500/20 text-cyan-200 border-cyan-400/30'
                    : step.tone === 'blue'
                      ? 'bg-blue-500/20 text-blue-200 border-blue-400/30'
                      : step.tone === 'rose'
                        ? 'bg-rose-500/20 text-rose-200 border-rose-400/30'
                        : 'bg-emerald-500/20 text-emerald-200 border-emerald-400/30';
                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => toggleStep(step.id)}
                    className={cn(
                      'flex flex-col justify-between gap-2.5 rounded-2xl border p-4 text-right transition-all coarse:min-h-[88px]',
                      done
                        ? 'border-emerald-400/50 bg-emerald-500/15'
                        : 'border-white/12 bg-white/[0.06] hover:bg-white/[0.1]'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={cn('inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-xs font-extrabold', pill)}>
                        <Icon className="h-4 w-4" />
                        {step.num}. {step.title}
                      </span>
                      {done ? (
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-300" />
                      ) : (
                        <Circle className="h-5 w-5 shrink-0 text-slate-400" />
                      )}
                    </div>
                    <p className="text-xs leading-6 text-slate-200">{step.summary}</p>
                    <span className={cn('self-start rounded-full border px-2 py-0.5 text-[10px] font-bold', pill)}>
                      {step.tag}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <footer className="rounded-2xl border border-divider bg-surface-2/50 px-4 py-3 text-center text-[11px] leading-5 text-muted">
          محتوای آموزشی و تحلیلی؛ جایگزین مشاوره حقوقی یا حسابرسی رسمی نیست. منابع: قانون مالیات‌های مستقیم، قانون سوداگری ۱۴۰۴، مرکز آمار ایران و بانک مرکزی.
        </footer>
      </section>
    </div>
  );
}
