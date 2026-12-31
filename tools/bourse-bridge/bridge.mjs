#!/usr/bin/env node
/** ============================================================
 * پل بورس ایران دارینو — روی مک خودتان، با مسیر اینترنت / VPN ایران
 *
 * امنیت:
 *  • هیچ پورتی باز نمی‌کند (فقط درخواست خروجی HTTPS).
 *  • فقط به ۲ مقصد ثابت وصل می‌شود: cdn.tsetmc.com و دامنهٔ دارینوی خودتان.
 *  • داخل sandbox کرنل مک اجرا می‌شود: دسترسی به کل پوشهٔ خانه (کروم، کیف‌پول‌ها،
 *    Keychain، .ssh، Documents، Desktop) و اجرای برنامهٔ دیگر ممنوع است.
 *  • هیچ پکیج خارجی ندارد (فقط Node.js خام).
 *
 * اجرا:
 *   node bridge.mjs --test   (آزمایش اتصال به TSETMC و نمایش آمار نمادها و صندوق‌ها)
 *   node bridge.mjs --once   (یک بار دریافت کل بازار و ارسال به دارینو)
 *   node bridge.mjs          (حلقهٔ دائمی؛ هوشمند بر اساس ساعت بازار تهران)
 * ============================================================ */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const CDN = 'https://cdn.tsetmc.com/api';
const WATCH_URL = `${CDN}/ClosingPrice/GetMarketWatch?market=0&industrialGroup=&showTraded=false&withBestLimits=true&hEven=0&RefID=0`;
const STATIC_URL = `${CDN}/StaticData/GetStaticData`;
const CLIENT_TYPE_URL = `${CDN}/ClientType/GetClientTypeAll`;
const FUND_URL = (typeId) => `${CDN}/Fund/GetFunds/${typeId}`;

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// ۱۵ کد رسمی انواع صندوق در رجیستری سازمان بورس (TSETMC Fund/GetFunds)
export const FUND_TYPE_IDS = [4, 5, 6, 7, 11, 12, 13, 16, 17, 18, 21, 22, 23, 24, 25];

const FUND_TYPE_META = {
  4: { segment: 'funds', subtype: 'fixed_income', sectorFa: 'صندوق درآمد ثابت' },
  5: { segment: 'funds', subtype: 'gold', sectorFa: 'صندوق کالایی / طلا' },
  6: { segment: 'funds', subtype: 'equity', sectorFa: 'صندوق در سهام' },
  7: { segment: 'funds', subtype: 'equity', sectorFa: 'صندوق مختلط' },
  11: { segment: 'funds', subtype: 'equity', sectorFa: 'صندوق بازارگردانی' },
  12: { segment: 'funds', subtype: 'equity', sectorFa: 'صندوق جسورانه' },
  13: { segment: 'funds', subtype: 'equity', sectorFa: 'صندوق پروژه‌ای' },
  16: { segment: 'funds', subtype: 'equity', sectorFa: 'صندوق خصوصی' },
  17: { segment: 'funds', subtype: 'equity', sectorFa: 'صندوق در صندوق' },
  18: { segment: 'funds', subtype: 'sector', sectorFa: 'صندوق املاک و مستغلات' },
  21: { segment: 'funds', subtype: 'sector', sectorFa: 'صندوق سهامی بخشی' },
  22: { segment: 'funds', subtype: 'leveraged', sectorFa: 'صندوق سهامی اهرمی' },
  23: { segment: 'funds', subtype: 'index', sectorFa: 'صندوق سهامی شاخصی' },
  24: { segment: 'funds', subtype: 'fixed_income', sectorFa: 'صندوق با تضمین اصل سرمایه' },
  25: { segment: 'pension', subtype: 'pension', sectorFa: 'بازنشستگی تکمیلی (آتیه)' }
};

const MARKET_OPEN_MS = 90_000;     // ساعات بازار تهران: هر ۹۰ ثانیه
const MARKET_CLOSED_MS = 1_800_000; // خارج از ساعت بازار: هر ۳۰ دقیقه
const FUNDS_TTL_MS = 30 * 60_000;  // NAV صندوق‌ها روزانه است؛ هر ۳۰ دقیقه تازه می‌شود
const STATIC_TTL_MS = 6 * 3600_000; // جدول نام صنایع هر ۶ ساعت

const log = (...a) => console.log(new Date().toISOString().slice(0, 19), ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function normalizeFa(raw) {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/ى/g, 'ی')
    .replace(/\u200c/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function normKey(raw) {
  return normalizeFa(raw)
    .replace(/[()[\]‌ـ\-_./،,:*«»<>]/g, '')
    .replace(/\s+/g, '')
    .toLowerCase();
}

const num = (v) => {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v.replace(/,/g, ''));
    return Number.isFinite(n) ? n : null;
  }
  return null;
};

const round2 = (v) => (v === null || v === undefined || !Number.isFinite(v) ? null : Math.round(v * 100) / 100);

export function detectFundSubtype(txt) {
  if (/بازنشست|آتیه/.test(txt)) return 'pension';
  if (/طلا|سکه|شمش|عیار|لوتوس|کهربا|گنج|مثقال|زرفام|گوهر|نفیس|آلتون|جواهر|زرین|ناب/.test(txt)) return 'gold';
  if (/اهرم|شتاب|موج|توان|نارنج|بیدار|جهش|پیشران|اهرام/.test(txt)) return 'leveraged';
  if (/درآمد\s*ثابت|ثابت|آوند|کارا|کمند|یاقوت|لبخند|کیان|اعتماد|سپهر|همای|فیروزا|مانا|افرا|ساحل|صایند|ارمغان|توسکا/.test(txt)) return 'fixed_income';
  if (/شاخص|همسنگ|هم\s*وزن/.test(txt)) return 'index';
  if (/بخشی|استیل|اکتان|خودران|سیمانو|دارونو|پالایش|پترو|فلز|بانکا|فارما/.test(txt)) return 'sector';
  return 'equity';
}

/**
 * دسته‌بندی دقیق هر ردیف GetMarketWatch به ۵ بخش دارینو:
 *   tse (بورس) · ifb (فرابورس) · ime (بورس کالا و انرژی) · funds (صندوق ETF) · pension (بازنشستگی)
 */
export function classifyWatchRow(raw, sectorFa) {
  const flow = num(raw.flow) ?? 0;
  const yVal = num(raw.yVal) ?? -1;
  const symbol = normalizeFa(raw.lva ?? raw.l18 ?? '');
  const nameFa = normalizeFa(raw.lvc ?? raw.l30 ?? '') || symbol;
  const txt = `${symbol} ${nameFa} ${sectorFa}`;

  if (/بازنشست/.test(txt)) {
    return { segment: 'pension', fundSubtype: 'pension' };
  }
  // صندوق‌های قابل معامله (ETF سهامی/درآمدثابت/اهرم/بخشی = 305، صندوق‌های کالایی طلا/نقره = 380)
  if (yVal === 305 || yVal === 380 || /^IRT/.test(String(raw.insID ?? '')) || /صندوق/.test(sectorFa) || /^صندوق\s/.test(nameFa)) {
    return { segment: 'funds', fundSubtype: detectFundSubtype(txt) };
  }
  // بورس کالا (flow 7، گواهی سپرده 701، سلف موازی 308) و بورس انرژی (flow 6)
  if (flow === 7 || flow === 6 || yVal === 308 || yVal === 701 || /^IR[KE]/.test(String(raw.insID ?? '')) || /گواهی\s*سپرده|سلف\s*موازی|شمش\s*طلا|شمش\s*نقره|سکه\s*تمام/.test(txt)) {
    return { segment: 'ime', fundSubtype: undefined };
  }
  // فرابورس (flow 2، بازار پایه 4، مشتقه غیربورس)
  if (flow === 2 || flow === 4 || (flow === 3 && ![320, 321, 602, 603].includes(yVal))) {
    return { segment: 'ifb', fundSubtype: undefined };
  }
  return { segment: 'tse', fundSubtype: undefined };
}

/** تبدیل ردیف خام GetMarketWatch + اطلاعات حقیقی/حقوقی به فرمت فشردهٔ دارینو */
export function mapWatchRow(raw, sectorsByCode, clientByIns) {
  const ins = String(raw.insCode ?? '').trim();
  const symbol = normalizeFa(raw.lva ?? raw.l18 ?? '');
  if (!symbol || !ins) return null;

  const nameFa = normalizeFa(raw.lvc ?? raw.l30 ?? '') || symbol;
  const csvNum = Number.parseInt(String(raw.csv ?? '').trim(), 10);
  const sectorFa = (Number.isFinite(csvNum) ? sectorsByCode.get(csvNum) : null) || 'بازار سرمایه';
  const { segment, fundSubtype } = classifyWatchRow(raw, sectorFa);

  const lastPriceRial = num(raw.pdv ?? raw.pDrCotVal ?? raw.pl);
  const closePriceRial = num(raw.pcl ?? raw.pClosing ?? raw.pc);
  const yesterdayPriceRial = num(raw.py ?? raw.priceYesterday);
  const openPriceRial = num(raw.pf ?? raw.priceFirst);
  const highPriceRial = num(raw.pmx ?? raw.priceMax);
  const lowPriceRial = num(raw.pmn ?? raw.priceMin);
  const volume = num(raw.qtc ?? raw.qTotTran5J ?? raw.tvol);
  const tradeValueRial = num(raw.qtv ?? raw.qTotCap ?? raw.tval);
  const tradeValueBillionToman = tradeValueRial && tradeValueRial > 0 ? round2(tradeValueRial / 10_000_000_000) : null;

  // طبق نکتهٔ ۱ TSETMC، درصد تغییر را مستقیماً از آخرین معامله / پایانی نسبت به قیمت دیروز محاسبه می‌کنیم
  const refPx = lastPriceRial && lastPriceRial > 0 ? lastPriceRial : closePriceRial;
  const changePct =
    refPx && refPx > 0 && yesterdayPriceRial && yesterdayPriceRial > 0
      ? round2(((refPx - yesterdayPriceRial) / yesterdayPriceRial) * 100)
      : null;

  const peRaw = num(raw.pe);
  const pe = peRaw !== null && peRaw > 0 && peRaw < 1000 ? round2(peRaw) : null;
  const eps = num(raw.eps);

  const ct = clientByIns.get(ins);
  const realBuyVolume = ct ? num(ct.buy_I_Volume) : null;
  const realSellVolume = ct ? num(ct.sell_I_Volume) : null;
  const realBuyCount = ct ? num(ct.buy_CountI) : null;
  const realSellCount = ct ? num(ct.sell_CountI) : null;
  const legalBuyVolume = ct ? num(ct.buy_N_Volume) : null;
  const legalSellVolume = ct ? num(ct.sell_N_Volume) : null;

  const navRial = segment === 'funds' ? num(raw.pRedTran) : null;
  const noteParts = [];
  if (pe && segment !== 'funds') noteParts.push(`P/E: ${pe}`);
  if (navRial && navRial > 0) noteParts.push(`NAV: ${Math.round(navRial).toLocaleString('en-US')}`);
  if (tradeValueBillionToman && tradeValueBillionToman > 0) noteParts.push(`ارزش: ${tradeValueBillionToman} م.ت`);

  const item = {
    id: `tsetmc-${ins}`,
    symbol,
    nameFa,
    segment,
    sectorFa,
    tradeMode: segment === 'pension' ? 'issuance' : 'exchange',
    lastPriceRial: lastPriceRial && lastPriceRial > 0 ? lastPriceRial : closePriceRial,
    closePriceRial: closePriceRial && closePriceRial > 0 ? closePriceRial : null,
    changePct,
    openPriceRial: openPriceRial && openPriceRial > 0 ? openPriceRial : null,
    highPriceRial: highPriceRial && highPriceRial > 0 ? highPriceRial : null,
    lowPriceRial: lowPriceRial && lowPriceRial > 0 ? lowPriceRial : null,
    yesterdayPriceRial: yesterdayPriceRial && yesterdayPriceRial > 0 ? yesterdayPriceRial : null,
    volume: volume && volume > 0 ? volume : null,
    realBuyVolume,
    realSellVolume,
    realBuyCount,
    realSellCount,
    legalBuyVolume,
    legalSellVolume,
    pe,
    eps,
    tradeValueBillionToman,
    noteFa: noteParts.join(' · ') || sectorFa,
    officialUrl: /^\d{10,20}$/.test(ins) ? `https://www.tsetmc.com/instInfo/${ins}` : 'https://www.tsetmc.com/',
    live: true
  };
  if (fundSubtype) item.fundSubtype = fundSubtype;
  return compactItem(item);
}

/** استخراج نام کوتاه صندوق از عنوان رسمی رجیستری (مثلاً «صندوق س. کالای دیبای معیار1 (سیان)» → «سیان») */
function extractFundShortSymbol(mfName) {
  const cleaned = normalizeFa(mfName)
    .replace(/^>+/, '')
    .replace(/^صندوق\s+سرمایه\s*گذاری\s+/u, '')
    .replace(/^صندوق\s+س\.\s*/u, '')
    .replace(/^بازنشستگی\s+تکمیلی\s+/u, '')
    .trim();
  const paren = /\(([^()]{2,24})\)\s*$/.exec(cleaned);
  if (paren) return paren[1].trim();
  return cleaned.slice(0, 32);
}

/** تبدیل ردیف Fund/GetFunds/{type} به فرمت دارینو (شامل صندوق‌های صدور و ابطالی و بازنشستگی آتیه) */
export function mapFundRow(raw, typeId) {
  const mfName = normalizeFa(String(raw.mfName ?? '')).replace(/^>+/, '').trim();
  if (!mfName) return null;
  const navRed = num(raw.navRed);
  const navSub = num(raw.navSub);
  const netAsset = num(raw.netAsset);
  // حذف صندوق‌های غیرفعال/منحل‌شده بدون NAV و دارایی
  if ((!navRed || navRed <= 0) && (!netAsset || netAsset <= 0)) return null;

  const meta = FUND_TYPE_META[typeId] ?? { segment: 'funds', subtype: 'equity', sectorFa: 'صندوق سرمایه‌گذاری' };
  const symbol = extractFundShortSymbol(mfName);
  const regNo = raw.regNo ? String(Math.round(Number(raw.regNo))) : normKey(mfName).slice(0, 16);
  const managerFa = normalizeFa(String(raw.manager ?? raw.investmentManager ?? ''));
  const aumBillionToman = netAsset && netAsset > 0 ? round2(netAsset / 10_000_000_000) : null;

  const item = {
    id: `fund-reg-${regNo}`,
    symbol,
    nameFa: mfName,
    segment: meta.segment,
    fundSubtype: meta.subtype,
    sectorFa: meta.sectorFa,
    tradeMode: 'issuance',
    managerFa: managerFa || undefined,
    lastPriceRial: navSub && navSub > 0 ? navSub : navRed,
    closePriceRial: navRed && navRed > 0 ? navRed : null,
    changePct: round2(num(raw.day1Return)),
    change7dPct: round2(num(raw.day7Return)),
    change30dPct: round2(num(raw.day30Return)),
    change90dPct: round2(num(raw.day90Return)),
    change365dPct: round2(num(raw.day365Return)),
    tradeValueBillionToman: aumBillionToman,
    noteFa: [
      aumBillionToman ? `دارایی: ${aumBillionToman} م.ت` : null,
      managerFa || null
    ].filter(Boolean).join(' · ') || meta.sectorFa,
    officialUrl: typeof raw.webSite === 'string' && /^https?:\/\/[a-zA-Z0-9.-]+/.test(raw.webSite.trim())
      ? raw.webSite.trim().replace(/^http:\/\//, 'https://')
      : 'https://www.tsetmc.com/',
    live: true
  };
  return compactItem(item);
}

/** حذف فیلدهای null/undefined برای کوچک و سریع ماندن Payload */
export function compactItem(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== null && v !== undefined && v !== '') out[k] = v;
  }
  return out;
}

/**
 * ادغام بدون تکرار رجیستری صندوق‌ها (GetFunds) با تابلوی بورس (GetMarketWatch):
 *  - اگر صندوقی از قبل به عنوان ETF در تابلو هست، بازده‌های ۷/۳۰/۹۰/۳۶۵ روزه و مدیرش را به همان ردیف اضافه می‌کند.
 *  - اگر صدور و ابطالی (یا بازنشستگی تکمیلی) است و در تابلو نیست، یک بار بدون تکرار اضافه می‌شود.
 */
export function mergeFundsIntoWatch(watchItems, fundItems) {
  const bySymbol = new Map();
  const byName = new Map();
  const out = [];

  for (const item of watchItems) {
    const sk = normKey(item.symbol);
    if (!sk || bySymbol.has(sk)) continue;
    bySymbol.set(sk, item);
    byName.set(normKey(item.nameFa), item);
    out.push(item);
  }

  for (const fund of fundItems) {
    const fk = normKey(fund.symbol);
    const fn = normKey(fund.nameFa);
    const existing = bySymbol.get(fk) || byName.get(fn);
    if (existing) {
      if (existing.change7dPct == null && fund.change7dPct != null) existing.change7dPct = fund.change7dPct;
      if (existing.change30dPct == null && fund.change30dPct != null) existing.change30dPct = fund.change30dPct;
      if (existing.change90dPct == null && fund.change90dPct != null) existing.change90dPct = fund.change90dPct;
      if (existing.change365dPct == null && fund.change365dPct != null) existing.change365dPct = fund.change365dPct;
      if (!existing.managerFa && fund.managerFa) existing.managerFa = fund.managerFa;
      if (fund.segment === 'pension') {
        existing.segment = 'pension';
        existing.fundSubtype = 'pension';
      }
      continue;
    }
    if (!fk || bySymbol.has(fk) || byName.has(fn)) continue;
    bySymbol.set(fk, fund);
    byName.set(fn, fund);
    out.push(fund);
  }

  out.sort((a, b) => (b.tradeValueBillionToman ?? -1) - (a.tradeValueBillionToman ?? -1));
  return out;
}

/** آیا الان داخل پنجرهٔ ساعات معاملاتی بازار تهران (شنبه تا چهارشنبه ۰۸:۵۰ تا ۱۲:۴۵ به وقت تهران) هستیم؟ */
export function isMarketHoursTehran(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Tehran',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  }).formatToParts(now);
  const weekday = parts.find((p) => p.type === 'weekday')?.value ?? '';
  if (weekday === 'Thu' || weekday === 'Fri') return false;
  const h = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
  const m = Number(parts.find((p) => p.type === 'minute')?.value ?? 0);
  const mins = h * 60 + m;
  return mins >= 8 * 60 + 50 && mins <= 12 * 60 + 45;
}

async function fetchJson(url, retries = 3) {
  let lastErr;
  for (let i = 0; i < retries; i++) {
    try {
      const r = await fetch(url, {
        headers: {
          'User-Agent': UA,
          Accept: 'application/json, text/plain, */*',
          'Accept-Language': 'fa-IR,fa;q=0.9,en;q=0.5'
        },
        signal: AbortSignal.timeout(20_000),
        redirect: 'error'
      });
      if (r.status === 403) throw Object.assign(new Error('TSETMC HTTP 403 (نیاز به IP ایران)'), { code: 'blocked' });
      if (r.status === 429) {
        await sleep(2000 * (i + 1));
        lastErr = new Error('TSETMC HTTP 429');
        continue;
      }
      if (!r.ok) {
        lastErr = new Error(`HTTP ${r.status}`);
        await sleep(600 * (i + 1));
        continue;
      }
      return await r.json();
    } catch (e) {
      if (e.code === 'blocked') throw e;
      lastErr = e;
      await sleep(700 * (i + 1));
    }
  }
  throw lastErr ?? new Error('fetch failed');
}

let cachedSectors = { at: 0, map: new Map() };
let cachedFunds = { at: 0, items: [] };

async function getSectors() {
  if (cachedSectors.map.size > 0 && Date.now() - cachedSectors.at < STATIC_TTL_MS) {
    return cachedSectors.map;
  }
  const d = await fetchJson(STATIC_URL).catch(() => null);
  const map = new Map();
  for (const row of Array.isArray(d?.staticData) ? d.staticData : []) {
    if (row.type === 'IndustrialGroup' && row.code != null) {
      const c = Number.parseInt(String(row.code), 10);
      const name = normalizeFa(row.name ?? '');
      if (Number.isFinite(c) && name) map.set(c, name);
    }
  }
  if (map.size > 0) cachedSectors = { at: Date.now(), map };
  return map;
}

async function getFunds(force = false) {
  if (!force && cachedFunds.items.length > 0 && Date.now() - cachedFunds.at < FUNDS_TTL_MS) {
    return cachedFunds.items;
  }
  const items = [];
  for (const typeId of FUND_TYPE_IDS) {
    try {
      const d = await fetchJson(FUND_URL(typeId), 2);
      const list = Array.isArray(d?.funds) ? d.funds : [];
      for (const raw of list) {
        const mapped = mapFundRow(raw, typeId);
        if (mapped) items.push(mapped);
      }
      await sleep(150);
    } catch (e) {
      if (e.code === 'blocked') throw e;
    }
  }
  if (items.length > 0) cachedFunds = { at: Date.now(), items };
  return items;
}

/** دریافت کامل تابلوی زنده + حقیقی/حقوقی + کل صندوق‌ها */
export async function buildSnapshot({ forceFunds = false } = {}) {
  const [watchData, clientData, sectors] = await Promise.all([
    fetchJson(WATCH_URL),
    fetchJson(CLIENT_TYPE_URL).catch(() => null),
    getSectors()
  ]);

  const clientByIns = new Map();
  for (const row of Array.isArray(clientData?.clientTypeAllDto) ? clientData.clientTypeAllDto : []) {
    const ins = String(row.insCode ?? '').trim();
    if (ins) clientByIns.set(ins, row);
  }

  const watchRows = Array.isArray(watchData?.marketwatch) ? watchData.marketwatch : [];
  const watchItems = [];
  for (const raw of watchRows) {
    const mapped = mapWatchRow(raw, sectors, clientByIns);
    if (mapped) watchItems.push(mapped);
  }

  const fundItems = await getFunds(forceFunds);
  const items = mergeFundsIntoWatch(watchItems, fundItems);

  const counts = { total: items.length, tse: 0, ifb: 0, ime: 0, funds: 0, pension: 0 };
  for (const it of items) {
    if (it.segment in counts) counts[it.segment]++;
  }
  return { items, counts, updatedAt: Date.now() };
}

export function loadConfig() {
  const dir = dirname(fileURLToPath(import.meta.url));
  const c = JSON.parse(readFileSync(join(dir, 'config.json'), 'utf8'));
  if (!/^https:\/\/[a-zA-Z0-9.-]+$/.test(c.url ?? '') || !/^[0-9a-f]{64}$/.test(c.key ?? '')) {
    throw new Error('config.json نامعتبر است (url باید https و key باید ۶۴ رقم hex باشد)');
  }
  return c;
}

async function pushSnapshot(cfg, snapshot) {
  const endpoint = `${cfg.url}/api/integrations?op=bourse-bridge`;
  const payload = JSON.stringify({ updatedAt: snapshot.updatedAt, items: snapshot.items });
  const r = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${cfg.key}`,
      'Content-Type': 'application/json'
    },
    body: payload,
    signal: AbortSignal.timeout(30_000),
    redirect: 'error'
  });
  if (!r.ok) {
    const txt = await r.text().catch(() => '');
    throw new Error(`Darino HTTP ${r.status}: ${txt.slice(0, 120)}`);
  }
  return { bytes: payload.length, status: r.status };
}

async function main() {
  const args = new Set(process.argv.slice(2));
  if (args.has('--test')) {
    log('آزمایش اتصال مستقیم به TSETMC (تابلوی کل بازار + حقیقی/حقوقی + ۱۵ دسته صندوق)...');
    const snap = await buildSnapshot({ forceFunds: true });
    const bytes = Buffer.byteLength(JSON.stringify(snap.items), 'utf8');
    const sample = snap.items.slice(0, 5).map((x) => `${x.symbol} (${x.lastPriceRial ?? '—'} ریال)`).join(' · ');
    log(`✅ مسیر ایران درست است — ${snap.counts.total} نماد و صندوق (${Math.round(bytes / 1024)} KB)`);
    log(`   تفکیک: بورس=${snap.counts.tse} | فرابورس=${snap.counts.ifb} | کالا=${snap.counts.ime} | صندوق=${snap.counts.funds} | بازنشستگی=${snap.counts.pension}`);
    log(`   نمونه: ${sample}`);
    return;
  }

  const cfg = loadConfig();
  if (args.has('--once')) {
    const snap = await buildSnapshot({ forceFunds: true });
    const res = await pushSnapshot(cfg, snap);
    log(`✅ ارسال موفق به ${cfg.url}: ${snap.counts.total} نماد (${Math.round(res.bytes / 1024)} KB)`);
    return;
  }

  log(`پل بورس ایران دارینو روشن شد → ${cfg.url}`);
  let lastHash = '';
  let lastPushAt = 0;

  while (true) {
    try {
      const snap = await buildSnapshot();
      const digest = createHash('sha256').update(JSON.stringify(snap.items)).digest('hex');
      // وقتی بازار بسته است و داده هیچ تغییری نکرده، فقط هر ۶ ساعت یک ضربان تازه‌سازی بفرست
      if (digest !== lastHash || Date.now() - lastPushAt > 6 * 3600_000) {
        const res = await pushSnapshot(cfg, snap);
        lastHash = digest;
        lastPushAt = Date.now();
        log(`✅ همگام‌سازی: ${snap.counts.total} نماد (بورس:${snap.counts.tse} فرابورس:${snap.counts.ifb} کالا:${snap.counts.ime} صندوق:${snap.counts.funds} آتیه:${snap.counts.pension}) — ${Math.round(res.bytes / 1024)} KB`);
      } else {
        log(`⏸ بدون تغییر (${snap.counts.total} نماد) — ارسال تکراری رد شد`);
      }
    } catch (e) {
      log(`❌ خطا: ${e.message}`);
    }
    const waitMs = isMarketHoursTehran() ? MARKET_OPEN_MS : MARKET_CLOSED_MS;
    await sleep(waitMs);
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch((e) => {
    log('❌', e.message);
    process.exit(1);
  });
}
