// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  bourseBridgeAuthorized,
  bourseBridgeEndpoint,
  getIranMarketSnapshot,
  sanitizeBridgeItem,
  _test
} from '../../api/_iranMarket';
// @ts-expect-error plain ESM script without type declarations
import {
  isMarketHoursTehran,
  mapFundRow,
  mapWatchRow,
  mergeFundsIntoWatch
} from '../../tools/bourse-bridge/bridge.mjs';

const KEY = 'b'.repeat(64);

beforeEach(() => {
  vi.stubEnv('BOURSE_BRIDGE_KEY', KEY);
  vi.stubEnv('BRSAPI_KEY', '');
  vi.stubEnv('DATABASE_URL', '');
  _test.reset();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('پل بورس ایران — سمت مک (TSETMC + صندوق‌ها)', () => {
  it('تبدیل دقیق ردیف GetMarketWatch + حقیقی/حقوقی + محاسبه درصد تغییر از قیمت دیروز', () => {
    const sectors = new Map([[27, 'فلزات اساسی']]);
    const clients = new Map([
      ['46348559193224090', { buy_I_Volume: 500000, sell_I_Volume: 200000, buy_CountI: 400, sell_CountI: 180, buy_N_Volume: 100000, sell_N_Volume: 400000 }]
    ]);
    const row = mapWatchRow(
      {
        insCode: '46348559193224090',
        insID: 'IRO1FOLD0001',
        lva: 'فولاد',
        lvc: 'فولاد مباركه اصفهان',
        csv: '27',
        flow: 1,
        yVal: 300,
        pdv: 4200,
        pcl: 4180,
        py: 4000,
        pf: 4050,
        pmx: 4220,
        pmn: 4040,
        qtc: 120_000_000,
        qtv: 5_040_000_000_000,
        pe: 6.2,
        eps: 680
      },
      sectors,
      clients
    );
    expect(row).toMatchObject({
      id: 'tsetmc-46348559193224090',
      symbol: 'فولاد',
      nameFa: 'فولاد مبارکه اصفهان',
      segment: 'tse',
      sectorFa: 'فلزات اساسی',
      lastPriceRial: 4200,
      closePriceRial: 4180,
      changePct: 5,
      realBuyVolume: 500000,
      pe: 6.2,
      officialUrl: 'https://www.tsetmc.com/instInfo/46348559193224090',
      live: true
    });
  });

  it('ادغام بدون تکرار رجیستری صندوق‌ها (ETF و صدور و ابطالی/بازنشستگی) با تابلوی بازار', () => {
    const sectors = new Map([[68, 'صندوق سرمایه‌گذاری قابل معامله']]);
    const watch = [
      mapWatchRow(
        { insCode: '11111111111111111', insID: 'IRT3AYAR0001', lva: 'عیار', lvc: 'صندوق طلای عیار مفید', csv: '68', flow: 7, yVal: 380, pdv: 250000, pcl: 249000, py: 245000, qtv: 8_000_000_000_000 },
        sectors,
        new Map()
      )
    ];
    const funds = [
      // همان ETF عیار در رجیستری GetFunds → نباید دوباره اضافه شود، باید بازده‌هایش ادغام شود
      mapFundRow({ regNo: 11800, mfName: 'صندوق س. کالای عیار مفید (عیار)', navRed: 249500, navSub: 250000, netAsset: 90_000_000_000_000, manager: 'سبدگردان مفید', day1Return: 2.04, day7Return: 4.5, day30Return: 12.2, day365Return: 85.4 }, 5),
      // صندوق بازنشستگی تکمیلی صدور و ابطالی → باید یک بار اضافه شود
      mapFundRow({ regNo: 12352, mfName: '>صندوق سرمایه‌گذاری بازنشستگی تکمیلی اندوخته آگاه', navRed: 34884, navSub: 35198, netAsset: 17_454_502_162_033, manager: 'سبدگردان آگاه', day1Return: 0.4, day7Return: -0.96, day30Return: 2.29, day365Return: 161.4 }, 25)
    ];

    const merged = mergeFundsIntoWatch(watch, funds);
    expect(merged).toHaveLength(2);
    const ayar = merged.find((x: { symbol: string }) => x.symbol === 'عیار');
    expect(ayar.change30dPct).toBe(12.2);
    expect(ayar.change365dPct).toBe(85.4);
    expect(ayar.managerFa).toBe('سبدگردان مفید');
    const pension = merged.find((x: { segment: string }) => x.segment === 'pension');
    expect(pension).toMatchObject({ segment: 'pension', fundSubtype: 'pension', tradeMode: 'issuance', lastPriceRial: 35198, change365dPct: 161.4 });
  });

  it('تشخیص دقیق ساعات بازار تهران (شنبه تا چهارشنبه ۰۸:۵۰ تا ۱۲:۴۵)', () => {
    // دوشنبه ساعت ۱۰:۳۰ به وقت تهران (UTC+3:30 => 07:00 UTC)
    expect(isMarketHoursTehran(new Date('2026-11-02T07:00:00Z'))).toBe(true);
    // دوشنبه ساعت ۱۶:۳۰ به وقت تهران (13:00 UTC) -> بازار بسته
    expect(isMarketHoursTehran(new Date('2026-11-02T13:00:00Z'))).toBe(false);
    // جمعه ساعت ۱۰:۳۰ به وقت تهران -> تعطیل
    expect(isMarketHoursTehran(new Date('2026-11-06T07:00:00Z'))).toBe(false);
  });
});

describe('پل بورس ایران — سمت سرور (Vercel / Neon)', () => {
  it('احراز هویت ثابت‌زمان Bearer با BOURSE_BRIDGE_KEY', () => {
    expect(bourseBridgeAuthorized(`Bearer ${KEY}`)).toBe(true);
    expect(bourseBridgeAuthorized(`Bearer ${'a'.repeat(64)}`)).toBe(false);
    expect(bourseBridgeAuthorized(KEY)).toBe(false);
    expect(bourseBridgeAuthorized(undefined)).toBe(false);
  });

  it('پاک‌سازی آدرس‌های ناامن و حذف تکراری هنگام POST به endpoint پل', async () => {
    const bad = sanitizeBridgeItem({ symbol: 'فولاد', officialUrl: 'javascript:alert(1)', lastPriceRial: 4200 }, 0);
    expect(bad?.officialUrl).toBe('https://www.tsetmc.com/');

    // شبیه‌سازی POST معتبر به bourseBridgeEndpoint
    const payload = JSON.stringify({
      updatedAt: 1_760_000_000_000,
      items: [
        { id: 'tsetmc-1', symbol: 'فولاد', nameFa: 'فولاد مبارکه اصفهان', segment: 'tse', sectorFa: 'فلزات اساسی', lastPriceRial: 4300, changePct: 2.5, tradeValueBillionToman: 520, officialUrl: 'https://www.tsetmc.com/instInfo/46348559193224090' },
        // نماد تکراری با حروف عربی/فارسی نباید دوباره ذخیره شود
        { id: 'tsetmc-1-dup', symbol: 'فولاد ', nameFa: 'تکراری', segment: 'tse', sectorFa: 'فلزات اساسی', lastPriceRial: 100 },
        { id: 'fund-reg-12352', symbol: 'اندوخته آگاه', nameFa: 'صندوق بازنشستگی تکمیلی اندوخته آگاه', segment: 'pension', fundSubtype: 'pension', tradeMode: 'issuance', lastPriceRial: 35198, change365dPct: 161.4 }
      ]
    });

    const req = {
      method: 'POST',
      headers: { authorization: `Bearer ${KEY}` },
      on(ev: string, cb: (chunk?: string) => void) {
        if (ev === 'data') cb(payload);
        if (ev === 'end') cb();
      }
    };
    const res = { statusCode: 0, body: '', setHeader() {}, end(b: string) { this.body = b; } };
    await bourseBridgeEndpoint(req as never, res as never);
    expect(res.statusCode).toBe(200);
    expect(JSON.parse(res.body)).toMatchObject({ ok: true, count: 2 });

    const snap = await getIranMarketSnapshot();
    expect(snap.source).toBe('bridge');
    expect(snap.items).toHaveLength(2);
    expect(snap.items[0].symbol).toBe('فولاد');
  });

  it('بدون کلید درست ۴۰۱ برمی‌گرداند', async () => {
    const res = { statusCode: 0, body: '', setHeader() {}, end(b: string) { this.body = b; } };
    await bourseBridgeEndpoint({ method: 'GET', headers: { authorization: `Bearer ${'x'.repeat(64)}` } } as never, res as never);
    expect(res.statusCode).toBe(401);
  });
});
