/**
 * «میز تحلیل هوشمند بازار سهام و صندوق‌های ایران» در دارینو
 *
 * یکپارچه‌شده زیر بخش «بورس ایران و آتیه» در صفحهٔ بازارها:
 *   • دریافت خودکار اطلاعات زندهٔ هر نماد و صندوق از `/api/integrations?op=iran-market` (فقط با BRSAPI_KEY در Vercel — بدون نیاز به اکسل)
 *   • داشبورد و تحلیل کامل End-to-End با تیم ۶ نفره
 *   • اسکنر بازار · تیم ۶ نفره (با Google Gemini) · مدیر ریسک · بکتست واقعی · چک‌لیست ۱۱ موردی · ژورنال و مدیریت داده‌ها
 */
import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Bot,
  CheckCircle2,
  Database,
  DownloadCloud,
  Play,
  Radar,
  ShieldAlert,
  Sparkles,
  TrendingDown,
  TrendingUp,
  XCircle
} from 'lucide-react';
import { Surface } from '@/shared/components/ui/GlassCard';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { Disclosure } from '@/shared/components/ui/Disclosure';
import { Field, Input } from '@/shared/components/ui/Input';
import { SegmentedControl, Tabs } from '@/shared/components/ui/SegmentedControl';
import { EmptyState } from '@/shared/components/ui/StateViews';
import {
  IRAN_MARKET_CATALOG,
  fetchIranMarketData,
  normalizeFaSearch,
  type IranMarketInstrument
} from '@/features/markets/data/iranMarketCatalog';
import { IranInstrumentLogo } from '@/features/markets/presentation/IranInstrumentLogo';
import { cn } from '@/shared/lib/cn';
import { toEnDigits, toFaDigits } from '@/shared/utils/formatters';
import { ASSET_TYPE_LABELS, DESK_AGENTS } from '../domain/agents';
import {
  FINAL_VERDICT_META,
  runFullAnalysisPipeline,
  runSingleDeskAgent
} from '../domain/orchestrator';
import { evaluateTradeRisk } from '../domain/riskManager';
import { runMarketScanner } from '../domain/scanner';
import type {
  DeskAgentId,
  DeskAssetType,
  IntegratedAnalysisReport,
  RiskManagerResult,
  ScannerResult,
  UploadedCodalDocument
} from '../domain/types';
import { useIranDeskState } from '../data/store';
import { IranDeskBacktestPanel } from './IranDeskBacktestPanel';
import { IranDeskDataPanel } from './IranDeskDataPanel';
import { IranDeskJournalPanel } from './IranDeskJournalPanel';
import { IranDeskScreenerPanel } from './IranDeskScreenerPanel';

type DeskSubTab = 'overview' | 'scanner' | 'agents' | 'backtest' | 'journal' | 'data';

const AGENT_VISUALS: Record<
  DeskAgentId,
  { bar: string; badgeBg: string; badgeText: string }
> = {
  scanner: {
    bar: 'from-cyan-500 via-sky-500 to-blue-500',
    badgeBg: 'bg-cyan-500/15 ring-cyan-500/30',
    badgeText: 'text-cyan-700 dark:text-cyan-300'
  },
  fundamental: {
    bar: 'from-indigo-500 via-blue-500 to-violet-500',
    badgeBg: 'bg-indigo-500/15 ring-indigo-500/30',
    badgeText: 'text-indigo-700 dark:text-indigo-300'
  },
  bull: {
    bar: 'from-emerald-500 via-green-500 to-teal-500',
    badgeBg: 'bg-emerald-500/15 ring-emerald-500/30',
    badgeText: 'text-emerald-700 dark:text-emerald-300'
  },
  bear: {
    bar: 'from-rose-500 via-red-500 to-orange-500',
    badgeBg: 'bg-rose-500/15 ring-rose-500/30',
    badgeText: 'text-rose-700 dark:text-rose-300'
  },
  risk_manager: {
    bar: 'from-amber-500 via-orange-500 to-yellow-500',
    badgeBg: 'bg-amber-500/15 ring-amber-500/30',
    badgeText: 'text-amber-700 dark:text-amber-300'
  },
  backtester: {
    bar: 'from-violet-500 via-purple-500 to-fuchsia-500',
    badgeBg: 'bg-violet-500/15 ring-violet-500/30',
    badgeText: 'text-violet-700 dark:text-violet-300'
  }
};

const parseNum = (s: string, fallback = 0) => {
  const n = Number(toEnDigits(s).replace(/[,٬\s]/g, ''));
  return Number.isFinite(n) && n >= 0 ? n : fallback;
};

function mapCatalogToAssetType(seg: string, sub?: string): DeskAssetType {
  if (seg === 'ime') return 'commodity';
  if (seg === 'pension' || sub === 'pension') return 'fund_pension';
  if (seg === 'funds') {
    if (sub === 'fixed_income') return 'fund_fixed_income';
    if (sub === 'gold') return 'fund_gold';
    if (sub === 'index') return 'fund_index';
    return 'fund_equity';
  }
  return 'stock';
}

export function IranSmartDesk() {
  const { state, updateState } = useIranDeskState();
  const [subTab, setSubTab] = useState<DeskSubTab>('overview');
  const [selectedSymbol, setSelectedSymbol] = useState<string>(
    () => state.datasets[0]?.symbol ?? IRAN_MARKET_CATALOG[0]?.symbol ?? 'فولاد'
  );
  const [liveItems, setLiveItems] = useState<IranMarketInstrument[]>([]);
  const [symbolFilter, setSymbolFilter] = useState('');
  const deferredSymbolFilter = useDeferredValue(symbolFilter);
  const [useGemini, setUseGemini] = useState<boolean>(true);
  const [runningAgent, setRunningAgent] = useState<DeskAgentId | 'full' | null>(null);
  const [fetchingAuto, setFetchingAuto] = useState<boolean>(false);
  const [fetchNotice, setFetchNotice] = useState<string | null>(null);
  const [scannerResult, setScannerResult] = useState<ScannerResult | null>(null);

  // پارامترهای تعاملی مدیر ریسک (Agent 5)
  const [capitalStr, setCapitalStr] = useState('1000000000');
  const [maxRiskPct, setMaxRiskPct] = useState<'1' | '2'>('1');
  const [entryStr, setEntryStr] = useState('');
  const [stopStr, setStopStr] = useState('');
  const [targetStr, setTargetStr] = useState('');
  const [dailyLimitStr, setDailyLimitStr] = useState('3');
  const [existingExpStr, setExistingExpStr] = useState('0');
  const [manualRiskResult, setManualRiskResult] = useState<RiskManagerResult | null>(null);

  // بارگذاری سبک کش‌شدهٔ نمادهای زنده هنگام باز کردن میز تحلیل (بدون درخواست تکراری)
  useEffect(() => {
    let alive = true;
    void fetchIranMarketData().then((res) => {
      if (alive && res.source === 'live') setLiveItems(res.items);
    });
    return () => {
      alive = false;
    };
  }, []);

  // فهرست یکپارچه بدون تکرار نمادها (فایل‌های بارگذاری‌شده + نمادهای زنده + کاتالوگ)
  const availableSymbols = useMemo(() => {
    const map = new Map<string, { symbol: string; nameFa: string; assetType: DeskAssetType; hasData: boolean }>();
    const add = (symbol: string, nameFa: string, assetType: DeskAssetType, hasData: boolean) => {
      const k = normalizeFaSearch(symbol);
      if (!k || map.has(k)) return;
      map.set(k, { symbol, nameFa, assetType, hasData });
    };
    for (const ds of state.datasets) add(ds.symbol, ds.nameFa, ds.assetType, true);
    for (const li of liveItems) add(li.symbol, li.nameFa, mapCatalogToAssetType(li.segment, li.fundSubtype), Boolean(li.live));
    for (const c of IRAN_MARKET_CATALOG) add(c.symbol, c.nameFa, mapCatalogToAssetType(c.segment, c.fundSubtype), false);
    return [...map.values()];
  }, [state.datasets, liveItems]);

  // محدودسازی گزینه‌های DOM منوی کشویی به حداکثر ۱۲۰ نماد برای حفظ سرعت در ۴٬۰۰۰+ نماد
  const dropdownSymbols = useMemo(() => {
    const q = normalizeFaSearch(deferredSymbolFilter);
    const list = q
      ? availableSymbols.filter(
          (s) => normalizeFaSearch(s.symbol).includes(q) || normalizeFaSearch(s.nameFa).includes(q)
        )
      : availableSymbols;
    const sliced = list.slice(0, 120);
    if (!sliced.some((s) => s.symbol === selectedSymbol)) {
      const current = availableSymbols.find((s) => s.symbol === selectedSymbol);
      if (current) return [current, ...sliced];
    }
    return sliced;
  }, [availableSymbols, deferredSymbolFilter, selectedSymbol]);

  const activeMeta = useMemo(
    () =>
      availableSymbols.find((s) => s.symbol === selectedSymbol) ?? {
        symbol: selectedSymbol,
        nameFa: selectedSymbol,
        assetType: 'stock' as DeskAssetType,
        hasData: false
      },
    [availableSymbols, selectedSymbol]
  );

  const activeLiveItem = useMemo(
    () => liveItems.find((i) => i.symbol === selectedSymbol && i.live) ?? null,
    [liveItems, selectedSymbol]
  );

  const activeDataset = useMemo(
    () => state.datasets.find((d) => d.symbol === selectedSymbol) ?? null,
    [state.datasets, selectedSymbol]
  );
  const activeDocs = useMemo(
    () => state.documents.filter((d) => d.symbol === selectedSymbol),
    [state.documents, selectedSymbol]
  );
  const activeRuns = state.agentRuns[selectedSymbol] ?? {};
  const latestReport: IntegratedAnalysisReport | null = useMemo(
    () => state.reports.find((r) => r.symbol === selectedSymbol) ?? null,
    [state.reports, selectedSymbol]
  );

  /** دریافت خودکار داده‌های زندهٔ کل بازار و نماد انتخاب‌شده با BRSAPI_KEY (بدون نیاز به فایل اکسل) */
  const fetchAutoMarketData = async (): Promise<{ docs: UploadedCodalDocument[]; liveItem: IranMarketInstrument | null }> => {
    setFetchingAuto(true);
    setFetchNotice(null);
    try {
      const res = await fetchIranMarketData({ force: true });
      if (res.source !== 'live') {
        setFetchNotice('پس از راه‌اندازی پل بورس مک (BOURSE_BRIDGE_KEY) یا ثبت BRSAPI_KEY در Vercel، اطلاعات زندهٔ تمام نمادها خودکار دریافت می‌شود.');
        return { docs: activeDocs, liveItem: activeLiveItem };
      }
      setLiveItems(res.items);
      const found = res.items.find((i) => i.symbol === selectedSymbol && i.live) ?? null;
      if (!found) {
        setFetchNotice(`تابلوی زنده (${toFaDigits(res.items.length)} نماد) دریافت شد؛ نماد «${selectedSymbol}» در فهرست زنده یافت نشد.`);
        return { docs: activeDocs, liveItem: null };
      }

      // محاسبه میانگین P/E واقعی همین صنعت از کل نمادهای زنده دریافت‌شده
      const sameSectorPes = res.items
        .filter((i) => i.live && i.sectorFa === found.sectorFa && i.pe && i.pe > 0 && i.pe < 120)
        .map((i) => i.pe!);
      const sectorAvgPe =
        sameSectorPes.length >= 3
          ? Number((sameSectorPes.reduce((s, x) => s + x, 0) / sameSectorPes.length).toFixed(2))
          : null;

      const lastPx = found.lastPriceRial ?? found.closePriceRial ?? 0;
      if (lastPx > 0 && !entryStr) {
        setEntryStr(String(Math.round(lastPx)));
        setStopStr(String(Math.round(lastPx * 0.94)));
        setTargetStr(String(Math.round(lastPx * 1.15)));
      }

      const autoDoc: UploadedCodalDocument = {
        id: `live-snap-${selectedSymbol}`,
        symbol: selectedSymbol,
        title: `دادهٔ زندهٔ تابلو و صنعت (${selectedSymbol})`,
        docType: found.segment === 'funds' || found.segment === 'pension' ? 'fund_report' : 'financial_statement',
        fileName: 'تابلوی زنده بازار سرمایه',
        reportDate: new Date().toISOString().slice(0, 10),
        uploadedAt: Date.now(),
        extractedText: [
          `نام کامل: ${found.nameFa}`,
          `صنعت: ${found.sectorFa}`,
          lastPx > 0 ? `آخرین قیمت: ${Math.round(lastPx).toLocaleString('en-US')} ریال` : null,
          found.closePriceRial ? `قیمت پایانی: ${Math.round(found.closePriceRial).toLocaleString('en-US')} ریال` : null,
          found.changePct !== null && found.changePct !== undefined ? `تغییر ۱ روزه: ${found.changePct}٪` : null,
          found.pe && found.pe > 0 ? `نسبت P/E: ${found.pe}` : null,
          sectorAvgPe ? `میانگین P/E صنعت (${found.sectorFa}): ${sectorAvgPe}` : null,
          found.tradeValueBillionToman ? `ارزش معاملات روز: ${found.tradeValueBillionToman} میلیارد تومان` : null
        ]
          .filter(Boolean)
          .join(' · '),
        metrics: {
          pe: found.pe ?? null,
          sectorAvgPe,
          marketPriceRial: lastPx > 0 ? lastPx : null
        }
      };

      const nextDocs = [autoDoc, ...activeDocs.filter((d) => d.id !== autoDoc.id)];
      updateState((prev) => ({
        ...prev,
        documents: [autoDoc, ...prev.documents.filter((d) => d.id !== autoDoc.id)]
      }));
      setFetchNotice(`اطلاعات زندهٔ ${selectedSymbol} و میانگین صنعت با موفقیت دریافت شد.`);
      return { docs: nextDocs, liveItem: found };
    } finally {
      setFetchingAuto(false);
    }
  };

  const buildRiskInput = (liveOverride?: IranMarketInstrument | null) => {
    const liveItem = liveOverride ?? activeLiveItem;
    const bars = activeDataset?.bars ?? [];
    const lastClose =
      (bars.length ? bars[bars.length - 1].close : 0) ||
      liveItem?.lastPriceRial ||
      liveItem?.closePriceRial ||
      0;
    const prev20 = bars.slice(-21, -1);
    const avgVal20 = prev20.length
      ? prev20.reduce((s, b) => s + b.tradeValueRial, 0) / prev20.length
      : liveItem?.tradeValueBillionToman
        ? liveItem.tradeValueBillionToman * 10_000_000_000
        : null;

    return {
      symbol: selectedSymbol,
      assetType: activeMeta.assetType,
      totalCapitalRial: parseNum(capitalStr, 1_000_000_000),
      maxRiskPct: Number(maxRiskPct),
      entryPriceRial: parseNum(entryStr, lastClose),
      stopLossRial: parseNum(stopStr, lastClose > 0 ? Math.round(lastClose * 0.94) : 0),
      targetPriceRial: parseNum(targetStr, lastClose > 0 ? Math.round(lastClose * 1.15) : 0),
      avgDailyTradeValueRial: avgVal20,
      dailyPriceLimitPct: parseNum(dailyLimitStr, activeMeta.assetType.startsWith('fund_') ? 10 : 3),
      existingPortfolioExposurePct: parseNum(existingExpStr, 0),
      sameSectorExposurePct: 0,
      bearStrongerThanBull: (activeRuns.bear?.meta?.strengthScore ?? 0) >= (activeRuns.bull?.meta?.strengthScore ?? 0)
    };
  };

  const handleRunScannerAll = () => {
    const res = runMarketScanner({ datasets: state.datasets, documents: state.documents });
    setScannerResult(res);
  };

  const handleRunSingleAgent = async (agentId: DeskAgentId) => {
    if (runningAgent) return;
    setRunningAgent(agentId);
    try {
      let docsToUse = activeDocs;
      let liveToUse = activeLiveItem;
      if (!activeDataset && docsToUse.length === 0 && agentId !== 'backtester') {
        const auto = await fetchAutoMarketData();
        docsToUse = auto.docs;
        liveToUse = auto.liveItem;
      }
      const riskIn = buildRiskInput(liveToUse);
      const out = await runSingleDeskAgent(agentId, {
        symbol: selectedSymbol,
        nameFa: activeMeta.nameFa,
        assetType: activeMeta.assetType,
        dataset: activeDataset,
        documents: docsToUse,
        scannerSignals: scannerResult?.rows.filter((r) => r.symbol === selectedSymbol) ?? [],
        priorRuns: activeRuns,
        riskInput: riskIn,
        useGeminiIfAvailable: useGemini
      });
      if (agentId === 'risk_manager') {
        setManualRiskResult(evaluateTradeRisk(riskIn));
      }
      updateState((prev) => ({
        ...prev,
        agentRuns: {
          ...prev.agentRuns,
          [selectedSymbol]: { ...(prev.agentRuns[selectedSymbol] ?? {}), [agentId]: out }
        }
      }));
    } finally {
      setRunningAgent(null);
    }
  };

  const handleRunFullPipeline = async () => {
    if (runningAgent) return;
    setRunningAgent('full');
    try {
      let docsToUse = activeDocs;
      let liveToUse = activeLiveItem;
      // اگر فایل اکسل آپلود نشده، به‌طور خودکار دادهٔ زندهٔ نماد و صنعت را از سرور می‌گیرد
      if (!activeDataset && docsToUse.length === 0) {
        const auto = await fetchAutoMarketData();
        docsToUse = auto.docs;
        liveToUse = auto.liveItem;
      }
      const riskIn = buildRiskInput(liveToUse);
      const { report, runs, riskResult, backtestResult } = await runFullAnalysisPipeline({
        symbol: selectedSymbol,
        nameFa: activeMeta.nameFa,
        assetType: activeMeta.assetType,
        dataset: activeDataset,
        documents: docsToUse,
        scannerSignals: scannerResult?.rows.filter((r) => r.symbol === selectedSymbol) ?? [],
        priorRuns: activeRuns,
        riskInput: riskIn,
        useGeminiIfAvailable: useGemini
      });
      if (riskResult) setManualRiskResult(riskResult);
      updateState((prev) => ({
        ...prev,
        agentRuns: { ...prev.agentRuns, [selectedSymbol]: runs },
        reports: [report, ...prev.reports.filter((r) => r.id !== report.id)].slice(0, 30),
        backtests: backtestResult ? [backtestResult, ...prev.backtests].slice(0, 30) : prev.backtests
      }));
    } finally {
      setRunningAgent(null);
    }
  };

  return (
    <div className="space-y-4">
      <Surface variant="focal" className="relative overflow-hidden border border-accent/30 p-4 space-y-3">
        <div
          className="pointer-events-none absolute inset-0 bg-gradient-to-l from-indigo-500/[0.08] via-sky-500/[0.04] to-emerald-500/[0.08]"
          aria-hidden
        />
        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <IranInstrumentLogo
              item={activeLiveItem ?? { symbol: activeMeta.symbol, nameFa: activeMeta.nameFa }}
              size="lg"
            />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-extrabold text-ink">میز تحلیل هوشمند</h2>
                <span className="rounded-full bg-accent/12 px-2 py-0.5 text-xs font-bold text-accent">
                  {activeMeta.symbol}
                </span>
                <Badge tone="neutral">تیم ۶ نفره</Badge>
              </div>
              <p className="mt-0.5 text-xs text-muted">
                {activeMeta.nameFa} · غربالگر ۱۲ فیلتر، ۶ اندیکاتور، کدال، مدیریت ریسک و بکتست
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              aria-label="فیلتر سریع نماد"
              value={symbolFilter}
              onChange={(e) => setSymbolFilter(e.target.value)}
              placeholder="فیلتر نماد…"
              className="h-9 w-28 rounded-control border border-divider bg-card px-2.5 text-xs text-ink placeholder:text-subtle"
            />
            <select
              aria-label="انتخاب نماد یا صندوق"
              value={selectedSymbol}
              onChange={(e) => setSelectedSymbol(e.target.value)}
              className="h-9 max-w-[240px] rounded-control border border-divider bg-card px-3 text-xs font-bold text-ink"
            >
              {dropdownSymbols.map((s) => (
                <option key={s.symbol} value={s.symbol}>
                  {s.symbol} — {s.nameFa} {s.hasData ? '✓' : ''}
                </option>
              ))}
            </select>

            <Button
              size="sm"
              variant="outline"
              icon={<DownloadCloud className="h-3.5 w-3.5" />}
              loading={fetchingAuto}
              onClick={() => void fetchAutoMarketData()}
            >
              دریافت خودکار داده
            </Button>

            <Button
              size="sm"
              icon={<Sparkles className="h-3.5 w-3.5" />}
              loading={runningAgent === 'full'}
              onClick={() => void handleRunFullPipeline()}
            >
              تحلیل کامل با تیم هوشمند
            </Button>
          </div>
        </div>

        {fetchNotice && <p className="text-xs font-semibold text-accent">{fetchNotice}</p>}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-divider/60 pt-2.5 text-xs text-muted">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone={activeDataset || activeLiveItem ? 'gain' : 'neutral'}>
              {activeDataset
                ? `سابقه قیمت: ${toFaDigits(activeDataset.bars.length)} روز (${activeDataset.lastBarDate})`
                : activeLiveItem
                  ? `داده زنده دریافت‌شده (${toFaDigits(Math.round(activeLiveItem.lastPriceRial ?? 0).toLocaleString('en-US'))} ریال)`
                  : 'آماده دریافت خودکار یا آپلود فایل'}
            </Badge>
            <Badge tone={activeDocs.length > 0 ? 'gain' : 'neutral'}>
              {toFaDigits(activeDocs.length)} سند/شاخص بنیادی
            </Badge>
            <span>نوع: <strong className="text-ink">{ASSET_TYPE_LABELS[activeMeta.assetType]}</strong></span>
          </div>

          <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-ink">
            <input
              type="checkbox"
              checked={useGemini}
              onChange={(e) => setUseGemini(e.target.checked)}
              className="h-3.5 w-3.5 accent-[rgb(var(--c-brand-500))]"
            />
            <span>تحلیل عمیق با Google Gemini</span>
          </label>
        </div>
      </Surface>

      <Tabs<DeskSubTab>
        label="بخش‌های میز تحلیل هوشمند"
        value={subTab}
        onChange={setSubTab}
        options={[
          { value: 'overview', label: 'داشبورد و گزارش کامل', icon: <Activity /> },
          { value: 'scanner', label: 'اسکنر، ۶ اندیکاتور و ۱۲ فیلتر', icon: <Radar /> },
          { value: 'agents', label: 'تیم ۶ نفره و ریسک', icon: <Bot /> },
          { value: 'backtest', label: 'بکتست', icon: <TrendingUp /> },
          { value: 'journal', label: 'ژورنال و چک‌لیست', icon: <ShieldAlert /> },
          { value: 'data', label: 'داده‌ها و صندوق‌ها', icon: <Database /> }
        ]}
      />

      {subTab === 'overview' && (
        <div className="space-y-4">
          {latestReport ? (
            <Surface className="p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <IranInstrumentLogo
                    item={activeLiveItem ?? { symbol: latestReport.symbol, nameFa: latestReport.nameFa }}
                    size="md"
                  />
                  <div>
                    <h3 className="text-sm font-extrabold text-ink">
                      گزارش نهایی یکپارچه — {latestReport.symbol} ({latestReport.nameFa})
                    </h3>
                    <p className="text-xs text-muted">
                      کفایت داده: {latestReport.dataSufficiencyFa} · منابع: {latestReport.dataSources.join('، ') || 'ثبت نشده'}
                    </p>
                  </div>
                </div>
                <Badge tone={FINAL_VERDICT_META[latestReport.finalVerdict].tone}>
                  {latestReport.finalVerdictLabelFa}
                </Badge>
              </div>

              <p className="rounded-field bg-surface-2/60 p-3 text-xs leading-6 text-ink">
                {latestReport.executiveSummaryFa}
              </p>

              <div className="grid gap-3 md:grid-cols-2">
                {latestReport.bull && (
                  <div className="rounded-field border border-gain/30 bg-gain/5 p-3 text-xs space-y-1">
                    <p className="font-extrabold text-positive flex items-center gap-1">
                      <TrendingUp className="h-3.5 w-3.5" /> دیدگاه خوشبین (Bull)
                    </p>
                    <p className="text-ink">{latestReport.bull.summaryFa}</p>
                    <Disclosure summary="مشاهده جزئیات">
                      <pre className="whitespace-pre-wrap pt-2 font-sans text-xs leading-6 text-muted">
                        {latestReport.bull.detailsMarkdownFa}
                      </pre>
                    </Disclosure>
                  </div>
                )}

                {latestReport.bear && (
                  <div className="rounded-field border border-negative/30 bg-negative/5 p-3 text-xs space-y-1">
                    <p className="font-extrabold text-negative flex items-center gap-1">
                      <TrendingDown className="h-3.5 w-3.5" /> دیدگاه بدبین (Bear)
                    </p>
                    <p className="text-ink">{latestReport.bear.summaryFa}</p>
                    <Disclosure summary="مشاهده جزئیات">
                      <pre className="whitespace-pre-wrap pt-2 font-sans text-xs leading-6 text-muted">
                        {latestReport.bear.detailsMarkdownFa}
                      </pre>
                    </Disclosure>
                  </div>
                )}
              </div>

              {latestReport.risk && (
                <div
                  className={cn(
                    'rounded-field border p-3 text-xs space-y-1.5',
                    latestReport.risk.approved ? 'border-gain/40 bg-gain/10' : 'border-negative/40 bg-negative/10'
                  )}
                >
                  <p className="font-extrabold text-ink">{latestReport.risk.verdictTitleFa}</p>
                  <p className="text-muted">
                    نسبت ریسک به ریوارد: ۱ به {toFaDigits(latestReport.risk.riskRewardRatio)} · سهم از سبد: {toFaDigits(latestReport.risk.portfolioWeightPct)}٪
                  </p>
                  {latestReport.risk.warnings.map((w, i) => (
                    <p key={i} className="text-xs text-amber-700 dark:text-amber-300">⚠️ {w}</p>
                  ))}
                </div>
              )}

              {latestReport.uncertainties.length > 0 && (
                <div className="text-xs text-muted">
                  <strong className="text-ink">نقاط ابهام و داده‌های ناقص:</strong> {latestReport.uncertainties.join(' · ')}
                </div>
              )}
            </Surface>
          ) : (
            <EmptyState
              message="آماده تحلیل هوشمند بدون نیاز به فایل اکسل"
              hint="روی «تحلیل کامل با تیم هوشمند» کلیک کنید تا اطلاعات زندهٔ نماد و صنعت به‌طور خودکار دریافت و توسط تیم ۶ نفره بررسی شود."
            />
          )}
        </div>
      )}

      {subTab === 'scanner' && (
        <IranDeskScreenerPanel
          datasets={state.datasets}
          documents={state.documents}
          liveItems={liveItems}
          scannerResult={scannerResult}
          fetchingLive={fetchingAuto}
          onRefreshLive={() => void fetchAutoMarketData()}
          onRunCoreScan={handleRunScannerAll}
          onSelectSymbol={(sym) => {
            setSelectedSymbol(sym);
            setSubTab('agents');
          }}
        />
      )}

      {subTab === 'agents' && (
        <div className="space-y-4">
          <Surface className="p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-extrabold text-ink">مدیر ریسک (Risk Manager) — حجم مجاز، R:R ≥ ۱:۲، صف فروش و دامنه نوسان</h3>
              <Button size="sm" onClick={() => setManualRiskResult(evaluateTradeRisk(buildRiskInput()))}>
                محاسبه حکم مدیر ریسک
              </Button>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-7">
              <Field label="سرمایه کل (ریال)">
                <Input dir="ltr" inputMode="numeric" value={capitalStr} onChange={(e) => setCapitalStr(e.target.value)} />
              </Field>
              <Field label="حداکثر ریسک">
                <SegmentedControl<'1' | '2'>
                  label="درصد ریسک"
                  fill
                  size="sm"
                  value={maxRiskPct}
                  onChange={setMaxRiskPct}
                  options={[{ value: '1', label: '۱٪' }, { value: '2', label: '۲٪' }]}
                />
              </Field>
              <Field label="قیمت ورود (ریال)">
                <Input dir="ltr" inputMode="numeric" value={entryStr} onChange={(e) => setEntryStr(e.target.value)} />
              </Field>
              <Field label="حد ضرر (ریال)">
                <Input dir="ltr" inputMode="numeric" value={stopStr} onChange={(e) => setStopStr(e.target.value)} />
              </Field>
              <Field label="هدف قیمتی (ریال)">
                <Input dir="ltr" inputMode="numeric" value={targetStr} onChange={(e) => setTargetStr(e.target.value)} />
              </Field>
              <Field label="دامنه نوسان (%)">
                <Input dir="ltr" inputMode="decimal" value={dailyLimitStr} onChange={(e) => setDailyLimitStr(e.target.value)} suffix="٪" />
              </Field>
              <Field label="سهم فعلی نماد (%)">
                <Input dir="ltr" inputMode="decimal" value={existingExpStr} onChange={(e) => setExistingExpStr(e.target.value)} suffix="٪" />
              </Field>
            </div>

            {manualRiskResult && (
              <div
                className={cn(
                  'rounded-field border p-3 text-xs space-y-2',
                  manualRiskResult.approved ? 'border-gain/40 bg-gain/10' : 'border-negative/40 bg-negative/10'
                )}
              >
                <div className="flex items-center gap-2 font-extrabold text-ink">
                  {manualRiskResult.approved ? (
                    <CheckCircle2 className="h-4 w-4 text-positive" />
                  ) : (
                    <XCircle className="h-4 w-4 text-negative" />
                  )}
                  <span>{manualRiskResult.verdictTitleFa}</span>
                </div>
                <ul className="list-disc space-y-0.5 ps-4 text-xs text-muted">
                  {manualRiskResult.formulasFa.map((f, i) => (
                    <li key={i}>{f}</li>
                  ))}
                </ul>
                {manualRiskResult.warnings.map((w, i) => (
                  <p key={i} className="text-xs font-semibold text-amber-700 dark:text-amber-300">⚠️ {w}</p>
                ))}
              </div>
            )}
          </Surface>

          <div className="grid gap-3 md:grid-cols-2">
            {DESK_AGENTS.map((agent) => {
              const out = activeRuns[agent.id];
              const vis = AGENT_VISUALS[agent.id];
              return (
                <Surface
                  key={agent.id}
                  className="overflow-hidden border border-divider/85 transition duration-200 hover:shadow-md"
                >
                  <div className={cn('h-1 w-full bg-gradient-to-l', vis.bar)} aria-hidden />
                  <div className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={cn(
                              'inline-flex h-6 w-6 items-center justify-center rounded-lg text-xs font-black ring-1',
                              vis.badgeBg,
                              vis.badgeText
                            )}
                          >
                            {toFaDigits(agent.order)}
                          </span>
                          <h4 className="text-sm font-extrabold text-ink">{agent.nameFa}</h4>
                          {out && (
                            <Badge tone={out.provider === 'gemini' ? 'info' : 'neutral'}>
                              {out.provider === 'gemini' ? 'Gemini' : 'موتور محاسباتی'}
                            </Badge>
                          )}
                        </div>
                        <p className="mt-1 text-xs leading-5 text-muted">{agent.descriptionFa}</p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        icon={<Play className="h-3 w-3" />}
                        loading={runningAgent === agent.id}
                        onClick={() => void handleRunSingleAgent(agent.id)}
                      >
                        اجرا
                      </Button>
                    </div>

                    {out && (
                      <div className="space-y-1.5 rounded-field border border-divider/60 bg-surface-2/55 p-3 text-xs">
                        <p className="font-semibold leading-6 text-ink">{out.summaryFa}</p>
                        <Disclosure summary="مشاهده جزئیات">
                          <pre className="whitespace-pre-wrap pt-2 font-sans text-xs leading-6 text-muted">
                            {out.detailsMarkdownFa}
                          </pre>
                        </Disclosure>
                      </div>
                    )}
                  </div>
                </Surface>
              );
            })}
          </div>
        </div>
      )}

      {subTab === 'backtest' && (
        <IranDeskBacktestPanel
          dataset={activeDataset}
          savedBacktests={state.backtests}
          onSaveResult={(res) =>
            updateState((prev) => ({ ...prev, backtests: [res, ...prev.backtests].slice(0, 30) }))
          }
        />
      )}

      {subTab === 'journal' && (
        <IranDeskJournalPanel
          activeSymbol={selectedSymbol}
          activeAssetType={activeMeta.assetType}
          checklist={state.checklists[selectedSymbol]}
          onToggleCheck={(itemId, checked) =>
            updateState((prev) => ({
              ...prev,
              checklists: {
                ...prev.checklists,
                [selectedSymbol]: {
                  symbol: selectedSymbol,
                  updatedAt: Date.now(),
                  checks: { ...(prev.checklists[selectedSymbol]?.checks ?? {}), [itemId]: checked }
                }
              }
            }))
          }
          latestRisk={manualRiskResult ?? latestReport?.risk ?? null}
          latestThesis={activeRuns.fundamental?.summaryFa ?? ''}
          latestBull={activeRuns.bull?.summaryFa ?? ''}
          latestBear={activeRuns.bear?.summaryFa ?? ''}
          journal={state.journal}
          onAddJournalEntry={(entry) =>
            updateState((prev) => ({ ...prev, journal: [entry, ...prev.journal] }))
          }
        />
      )}

      {subTab === 'data' && (
        <IranDeskDataPanel
          datasets={state.datasets}
          documents={state.documents}
          onAddDataset={(ds) => {
            setSelectedSymbol(ds.symbol);
            updateState((prev) => ({
              ...prev,
              datasets: [ds, ...prev.datasets.filter((x) => x.symbol !== ds.symbol)]
            }));
          }}
          onDeleteDataset={(id) =>
            updateState((prev) => ({ ...prev, datasets: prev.datasets.filter((x) => x.id !== id) }))
          }
          onAddDocument={(doc) =>
            updateState((prev) => ({ ...prev, documents: [doc, ...prev.documents] }))
          }
          onDeleteDocument={(id) =>
            updateState((prev) => ({ ...prev, documents: prev.documents.filter((x) => x.id !== id) }))
          }
        />
      )}
    </div>
  );
}
