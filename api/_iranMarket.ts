import { createHash, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { IranFundSubtype, IranMarketSegment } from '../src/features/markets/data/iranMarketCatalog.js';
import { db, isDbConfigured, json, readBody } from './_neon.js';

export interface LiveIranInstrument {
  id: string;
  symbol: string;
  nameFa: string;
  segment: IranMarketSegment;
  sectorFa: string;
  fundSubtype?: IranFundSubtype;
  tradeMode: 'exchange' | 'issuance';
  managerFa?: string;
  lastPriceRial?: number | null;
  closePriceRial?: number | null;
  changePct?: number | null;
  change7dPct?: number | null;
  change30dPct?: number | null;
  change60dPct?: number | null;
  change90dPct?: number | null;
  change365dPct?: number | null;
  openPriceRial?: number | null;
  highPriceRial?: number | null;
  lowPriceRial?: number | null;
  yesterdayPriceRial?: number | null;
  volume?: number | null;
  realBuyVolume?: number | null;
  realSellVolume?: number | null;
  realBuyCount?: number | null;
  realSellCount?: number | null;
  legalBuyVolume?: number | null;
  legalSellVolume?: number | null;
  pe?: number | null;
  eps?: number | null;
  tradeValueBillionToman?: number | null;
  noteFa: string;
  officialUrl: string;
  live: true;
}

const BRIDGE_CACHE_KEY = 'iranmarket:bridge:v1';
const BRIDGE_PERSIST_TTL_MS = 14 * 24 * 3600_000; // آخرین اسنپ‌شات تا ۱۴ روز در Neon می‌ماند (حتی وقتی مک خاموش است)
const MEM_CACHE_TTL_MS = 30_000;
const BRS_CACHE_TTL_MS = 60_000;
const MAX_BRIDGE_ITEMS = 6_000;
const MAX_BRIDGE_BYTES = 3_800_000;

const VALID_SEGMENTS = new Set<IranMarketSegment>(['tse', 'ifb', 'ime', 'funds', 'pension']);
const VALID_SUBTYPES = new Set<IranFundSubtype>(['equity', 'leveraged', 'sector', 'index', 'gold', 'fixed_income', 'pension']);

let memBridge: { at: number; updatedAt: number; items: LiveIranInstrument[] } | null = null;
let brsCache: { at: number; items: LiveIranInstrument[] } | null = null;
/** ذخیرهٔ موقت در حافظه برای محیط dev/test بدون DATABASE_URL */
let memoryStore: { updatedAt: number; items: LiveIranInstrument[]; expiresAt: number } | null = null;

const numOrNull = (v: unknown): number | null => {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v.replace(/,/g, ''));
    return Number.isFinite(n) ? n : null;
  }
  return null;
};

const clean = (v: unknown, max = 140): string =>
  typeof v === 'string'
    ? v.replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/\s+/g, ' ').trim().slice(0, max)
    : '';

const normSymKey = (s: string): string =>
  clean(s)
    .replace(/\u200c/g, '')
    .replace(/[()[\]\-_./،,:*«»<>]/g, '')
    .replace(/\s+/g, '')
    .toLowerCase();

function safeOfficialUrl(raw: unknown): string {
  if (typeof raw !== 'string' || !raw.trim()) return 'https://www.tsetmc.com/';
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'https:') return 'https://www.tsetmc.com/';
    return u.toString();
  } catch {
    return 'https://www.tsetmc.com/';
  }
}

function detectFundSubtype(txt: string): IranFundSubtype {
  if (/بازنشست|آتیه|آتيه/.test(txt)) return 'pension';
  if (/طلا|سکه|شمش|عیار|لوتوس|کهربا|گنج|مثقال|زرفام|گوهر/.test(txt)) return 'gold';
  if (/اهرم|شتاب|موج|توان|نارنج|بیدار|جهش/.test(txt)) return 'leveraged';
  if (/درآمد\s*ثابت|ثابت|آوند|کارا|کمند|یاقوت|لبخند|کیان/.test(txt)) return 'fixed_income';
  if (/شاخص|همسنگ|هم[\s‌]*وزن/.test(txt)) return 'index';
  if (/بخشی|استیل|اکتان|خودران|سیمانو|دارونو|پالایش/.test(txt)) return 'sector';
  return 'equity';
}

function compactLive(item: LiveIranInstrument): LiveIranInstrument {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(item)) {
    if (v !== null && v !== undefined && v !== '') out[k] = v;
  }
  out.live = true;
  return out as unknown as LiveIranInstrument;
}

/** اعتبارسنجی و پاک‌سازی هر نماد ارسالی از پل مک (فقط فیلدهای مجاز، بدون اسکریپت یا آدرس ناامن) */
export function sanitizeBridgeItem(raw: unknown, idx: number): LiveIranInstrument | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const symbol = clean(r.symbol, 48);
  if (!symbol) return null;
  const nameFa = clean(r.nameFa, 140) || symbol;
  const segRaw = clean(r.segment, 16) as IranMarketSegment;
  const segment: IranMarketSegment = VALID_SEGMENTS.has(segRaw) ? segRaw : 'tse';
  const subRaw = clean(r.fundSubtype, 24) as IranFundSubtype;
  const fundSubtype: IranFundSubtype | undefined = VALID_SUBTYPES.has(subRaw)
    ? subRaw
    : segment === 'pension'
      ? 'pension'
      : segment === 'funds'
        ? detectFundSubtype(`${symbol} ${nameFa}`)
        : undefined;
  const sectorFa = clean(r.sectorFa, 80) || (segment === 'ime' ? 'بورس کالا' : 'بازار سرمایه');
  const managerFa = clean(r.managerFa, 80) || undefined;
  const idRaw = clean(r.id, 64);
  const id = idRaw && /^[a-zA-Z0-9_-]{3,64}$/.test(idRaw) ? idRaw : `bridge-${segment}-${idx}`;

  return compactLive({
    id,
    symbol,
    nameFa,
    segment,
    sectorFa,
    fundSubtype,
    tradeMode: r.tradeMode === 'issuance' || segment === 'pension' ? 'issuance' : 'exchange',
    managerFa,
    lastPriceRial: numOrNull(r.lastPriceRial),
    closePriceRial: numOrNull(r.closePriceRial),
    changePct: numOrNull(r.changePct),
    change7dPct: numOrNull(r.change7dPct),
    change30dPct: numOrNull(r.change30dPct),
    change60dPct: numOrNull(r.change60dPct),
    change90dPct: numOrNull(r.change90dPct),
    change365dPct: numOrNull(r.change365dPct),
    openPriceRial: numOrNull(r.openPriceRial),
    highPriceRial: numOrNull(r.highPriceRial),
    lowPriceRial: numOrNull(r.lowPriceRial),
    yesterdayPriceRial: numOrNull(r.yesterdayPriceRial),
    volume: numOrNull(r.volume),
    realBuyVolume: numOrNull(r.realBuyVolume),
    realSellVolume: numOrNull(r.realSellVolume),
    realBuyCount: numOrNull(r.realBuyCount),
    realSellCount: numOrNull(r.realSellCount),
    legalBuyVolume: numOrNull(r.legalBuyVolume),
    legalSellVolume: numOrNull(r.legalSellVolume),
    pe: numOrNull(r.pe),
    eps: numOrNull(r.eps),
    tradeValueBillionToman: numOrNull(r.tradeValueBillionToman),
    noteFa: clean(r.noteFa, 140) || sectorFa,
    officialUrl: safeOfficialUrl(r.officialUrl),
    live: true
  });
}

/* ---------- احراز هویت پل مک (BOURSE_BRIDGE_KEY) ---------- */

export function bourseBridgeConfigured(): boolean {
  return (process.env.BOURSE_BRIDGE_KEY ?? '').trim().length >= 32;
}

export function bourseBridgeAuthorized(header: string | undefined): boolean {
  const key = (process.env.BOURSE_BRIDGE_KEY ?? '').trim();
  const given = /^Bearer\s+(\S{32,200})$/.exec(header ?? '')?.[1];
  if (key.length < 32 || !given) return false;
  const a = createHash('sha256').update(key).digest();
  const b = createHash('sha256').update(given).digest();
  return timingSafeEqual(a, b);
}

async function saveBridgeSnapshot(items: LiveIranInstrument[], updatedAt: number): Promise<void> {
  const expiresAt = Date.now() + BRIDGE_PERSIST_TTL_MS;
  memBridge = { at: Date.now(), updatedAt, items };
  if (!isDbConfigured()) {
    memoryStore = { updatedAt, items, expiresAt };
    return;
  }
  const payload = JSON.stringify({ updatedAt, items });
  await db()`INSERT INTO "providerCache" ("key","payload","expiresAt")
    VALUES (${BRIDGE_CACHE_KEY},${payload}::jsonb,${expiresAt})
    ON CONFLICT ("key") DO UPDATE SET "payload"=EXCLUDED."payload","expiresAt"=EXCLUDED."expiresAt"`;
}

async function loadBridgeSnapshot(): Promise<{ updatedAt: number; items: LiveIranInstrument[] } | null> {
  if (memBridge && Date.now() - memBridge.at < MEM_CACHE_TTL_MS) {
    return { updatedAt: memBridge.updatedAt, items: memBridge.items };
  }
  if (!isDbConfigured()) {
    if (memoryStore && memoryStore.expiresAt > Date.now()) {
      memBridge = { at: Date.now(), updatedAt: memoryStore.updatedAt, items: memoryStore.items };
      return { updatedAt: memoryStore.updatedAt, items: memoryStore.items };
    }
    return null;
  }
  const rows = await db()`SELECT "payload" FROM "providerCache" WHERE "key"=${BRIDGE_CACHE_KEY} AND "expiresAt">${Date.now()} LIMIT 1`;
  const p = rows[0]?.payload as { updatedAt?: number; items?: LiveIranInstrument[] } | undefined;
  if (!p || !Array.isArray(p.items) || p.items.length === 0) return null;
  const updatedAt = typeof p.updatedAt === 'number' ? p.updatedAt : Date.now();
  memBridge = { at: Date.now(), updatedAt, items: p.items };
  return { updatedAt, items: p.items };
}

/**
 * /api/integrations?op=bourse-bridge — فقط برای پل مک (احراز با BOURSE_BRIDGE_KEY)
 * GET: بررسی وضعیت آخرین اسنپ‌شات · POST: ذخیرهٔ اسنپ‌شات کل بازار و صندوق‌ها در Neon
 */
export async function bourseBridgeEndpoint(req: IncomingMessage, res: ServerResponse): Promise<void> {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!bourseBridgeConfigured()) { json(res, 404, { error: 'not configured' }); return; }
  if (!bourseBridgeAuthorized(req.headers.authorization)) { json(res, 401, { error: 'unauthorized' }); return; }
  try {
    if (req.method === 'GET') {
      const snap = await loadBridgeSnapshot().catch(() => null);
      json(res, 200, { ok: true, count: snap?.items.length ?? 0, updatedAt: snap?.updatedAt ?? null });
      return;
    }
    if (req.method === 'POST') {
      const body = await readBody(req);
      const rawItems = Array.isArray(body.items) ? body.items : null;
      if (!rawItems || rawItems.length === 0) { json(res, 400, { error: 'items required' }); return; }
      const seen = new Set<string>();
      const cleanItems: LiveIranInstrument[] = [];
      for (let i = 0; i < rawItems.length && cleanItems.length < MAX_BRIDGE_ITEMS; i++) {
        const mapped = sanitizeBridgeItem(rawItems[i], i);
        if (!mapped) continue;
        const key = `${mapped.segment}:${normSymKey(mapped.symbol)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        cleanItems.push(mapped);
      }
      if (cleanItems.length === 0) { json(res, 400, { error: 'no valid items' }); return; }
      if (Buffer.byteLength(JSON.stringify(cleanItems), 'utf8') > MAX_BRIDGE_BYTES) {
        json(res, 413, { error: 'payload too large' });
        return;
      }
      cleanItems.sort((a, b) => (b.tradeValueBillionToman ?? -1) - (a.tradeValueBillionToman ?? -1));
      const updatedAt = typeof body.updatedAt === 'number' && Number.isFinite(body.updatedAt) ? body.updatedAt : Date.now();
      await saveBridgeSnapshot(cleanItems, updatedAt);
      json(res, 200, { ok: true, count: cleanItems.length, updatedAt });
      return;
    }
    json(res, 405, { error: 'method' });
  } catch {
    json(res, 500, { error: 'bridge storage unavailable' });
  }
}

/* ---------- Fallback اختیاری به BrsApi.ir (در صورت ثبت BRSAPI_KEY) ---------- */

function mapBrsRow(raw: Record<string, unknown>, idx: number, defaultSeg?: IranMarketSegment): LiveIranInstrument | null {
  const symbol = clean(raw.l18 ?? raw.symbol ?? raw.namad, 48);
  if (!symbol) return null;
  const nameFa = clean(raw.l30 ?? raw.name ?? raw.title, 140) || symbol;
  const sectorFa = clean(raw.cs ?? raw.sector ?? raw.industry, 80) || (defaultSeg === 'ime' ? 'بورس کالا' : 'بازار سرمایه');
  const marketRaw = clean(raw.market ?? raw.flow ?? raw.bourse, 32);
  const txt = `${symbol} ${nameFa} ${sectorFa}`;

  let segment: IranMarketSegment = defaultSeg ?? 'tse';
  let fundSubtype: IranFundSubtype | undefined;
  if (defaultSeg === 'ime' || /گواهی\s*سپرده|سلف\s*موازی|زعفران|پسته|شمش\s*نقره/.test(txt)) {
    segment = 'ime';
  } else if (/بازنشست/.test(txt)) {
    segment = 'pension';
    fundSubtype = 'pension';
  } else if (/صندوق/.test(sectorFa) || /صندوق/.test(nameFa) || marketRaw.includes('صندوق')) {
    segment = 'funds';
    fundSubtype = detectFundSubtype(txt);
  } else if (marketRaw.includes('فرابورس') || marketRaw === '2' || marketRaw === '4') {
    segment = 'ifb';
  }

  const lastPriceRial = numOrNull(raw.pl ?? raw.last_price ?? raw.price);
  const closePriceRial = numOrNull(raw.pc ?? raw.close_price ?? raw.final_price);
  const changePct = numOrNull(raw.plp ?? raw.pcp ?? raw.change_percent ?? raw.percent);
  const pe = numOrNull(raw.pe);
  const tval = numOrNull(raw.tval ?? raw.trade_value ?? raw.value);
  const tradeValueBillionToman = tval && tval > 0 ? Number((tval / 10_000_000_000).toFixed(2)) : null;
  const ins = clean(raw.isin ?? raw.id ?? raw.ins_code ?? raw.tsetmc_id, 32);

  return compactLive({
    id: `brs-${segment}-${ins || symbol}-${idx}`,
    symbol,
    nameFa,
    segment,
    sectorFa,
    fundSubtype,
    tradeMode: segment === 'pension' ? 'issuance' : 'exchange',
    lastPriceRial,
    closePriceRial,
    changePct,
    change7dPct: numOrNull(raw.r7 ?? raw.return_7d ?? raw.change_7d ?? raw.week_change),
    change30dPct: numOrNull(raw.r30 ?? raw.return_30d ?? raw.change_30d ?? raw.month_change),
    change60dPct: numOrNull(raw.r60 ?? raw.return_60d ?? raw.change_60d ?? raw.two_month_change),
    change90dPct: numOrNull(raw.r90 ?? raw.return_90d ?? raw.change_90d ?? raw.quarter_change),
    change365dPct: numOrNull(raw.r365 ?? raw.return_365d ?? raw.change_365d ?? raw.year_change),
    openPriceRial: numOrNull(raw.pf ?? raw.open ?? raw.first_price),
    highPriceRial: numOrNull(raw.pmax ?? raw.high ?? raw.max_price),
    lowPriceRial: numOrNull(raw.pmin ?? raw.low ?? raw.min_price),
    yesterdayPriceRial: numOrNull(raw.py ?? raw.yesterday_price ?? raw.prev_close),
    volume: numOrNull(raw.tvol ?? raw.vol ?? raw.volume),
    realBuyVolume: numOrNull(raw.Buy_I_Volume ?? raw.buy_i_volume ?? raw.real_buy_vol),
    realSellVolume: numOrNull(raw.Sell_I_Volume ?? raw.sell_i_volume ?? raw.real_sell_vol),
    realBuyCount: numOrNull(raw.Buy_CountI ?? raw.buy_count_i ?? raw.real_buy_count),
    realSellCount: numOrNull(raw.Sell_CountI ?? raw.sell_count_i ?? raw.real_sell_count),
    legalBuyVolume: numOrNull(raw.Buy_N_Volume ?? raw.buy_n_volume ?? raw.legal_buy_vol),
    legalSellVolume: numOrNull(raw.Sell_N_Volume ?? raw.sell_n_volume ?? raw.legal_sell_vol),
    pe,
    eps: numOrNull(raw.eps),
    tradeValueBillionToman,
    noteFa: [pe && pe > 0 && segment !== 'funds' ? `P/E: ${pe.toFixed(1)}` : null, tradeValueBillionToman ? `ارزش: ${tradeValueBillionToman} م.ت` : null].filter(Boolean).join(' · ') || sectorFa,
    officialUrl: segment === 'ime' ? 'https://www.ime.co.ir/' : /^\d{10,20}$/.test(ins) ? `https://www.tsetmc.com/instInfo/${ins}` : 'https://www.tsetmc.com/',
    live: true
  });
}

async function fetchBrsList(url: string): Promise<Record<string, unknown>[]> {
  const res = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(12_000) });
  if (!res.ok) return [];
  const d = (await res.json()) as unknown;
  if (Array.isArray(d)) return d as Record<string, unknown>[];
  if (d && typeof d === 'object') {
    for (const k of ['data', 'symbols', 'result', 'items']) {
      if (Array.isArray((d as Record<string, unknown>)[k])) return (d as Record<string, unknown>)[k] as Record<string, unknown>[];
    }
  }
  return [];
}

/**
 * دریافت آخرین اسنپ‌شات زندهٔ بورس ایران برای فرانت‌اند دارینو:
 *   ۱) اولویت اول: اسنپ‌شات پل مک (TSETMC + کل صندوق‌ها) از کش حافظه / Neon
 *   ۲) اولویت دوم: BrsApi.ir در صورت ثبت BRSAPI_KEY
 */
export async function getIranMarketSnapshot() {
  const bridged = await loadBridgeSnapshot().catch(() => null);
  if (bridged && bridged.items.length > 0) {
    return { items: bridged.items, updatedAt: bridged.updatedAt, configured: true, source: 'bridge' as const };
  }

  const key = (process.env.BRSAPI_KEY ?? '').trim();
  if (!key) {
    return { items: [], updatedAt: null, configured: bourseBridgeConfigured(), source: 'none' as const };
  }
  if (brsCache && Date.now() - brsCache.at < BRS_CACHE_TTL_MS) {
    return { items: brsCache.items, updatedAt: brsCache.at, configured: true, source: 'brsapi' as const };
  }

  const k = encodeURIComponent(key);
  const [tse, imeCert, imeFund] = await Promise.all([
    fetchBrsList(`https://BrsApi.ir/Api/Tsetmc/AllSymbols.php?key=${k}&type=1`).catch(() => []),
    fetchBrsList(`https://BrsApi.ir/Api/IME/Certificate.php?key=${k}`).catch(() => []),
    fetchBrsList(`https://BrsApi.ir/Api/IME/Fund.php?key=${k}`).catch(() => [])
  ]);

  const seen = new Set<string>();
  const items: LiveIranInstrument[] = [];
  const push = (rows: Record<string, unknown>[], seg?: IranMarketSegment) => {
    rows.forEach((r, i) => {
      const m = mapBrsRow(r, i, seg);
      if (m && !seen.has(`${m.segment}:${normSymKey(m.symbol)}`)) {
        seen.add(`${m.segment}:${normSymKey(m.symbol)}`);
        items.push(m);
      }
    });
  };
  push(tse);
  push(imeCert, 'ime');
  push(imeFund, 'funds');
  items.sort((a, b) => (b.tradeValueBillionToman ?? -1) - (a.tradeValueBillionToman ?? -1));

  const now = Date.now();
  if (items.length) brsCache = { at: now, items };
  return { items, updatedAt: items.length ? now : null, configured: true, source: 'brsapi' as const };
}

export const _test = {
  reset() {
    memBridge = null;
    brsCache = null;
    memoryStore = null;
  }
};
