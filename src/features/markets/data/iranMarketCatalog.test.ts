import { describe, expect, it } from 'vitest';
import {
  IRAN_MARKET_CATALOG,
  IRAN_MARKET_SEGMENTS,
  filterIranMarketInstruments,
  mergeIranMarketItems,
  type IranMarketInstrument
} from './iranMarketCatalog';
import { resolveOfficialIranLogoUrl } from '../presentation/IranInstrumentLogo';

describe('iranMarketCatalog', () => {
  it('includes all 5 Iranian market segments including TSE, IFB, IME, ETF funds, and Pension/Atiyeh funds', () => {
    expect(IRAN_MARKET_SEGMENTS.map((s) => s.id)).toEqual(['tse', 'ifb', 'ime', 'funds', 'pension']);
    for (const seg of IRAN_MARKET_SEGMENTS) {
      const items = filterIranMarketInstruments({ items: IRAN_MARKET_CATALOG, segment: seg.id });
      expect(items.length).toBeGreaterThan(0);
    }
  });

  it('includes Mofid Atiyeh and other supplementary retirement funds under pension segment', () => {
    const pension = filterIranMarketInstruments({ items: IRAN_MARKET_CATALOG, segment: 'pension' });
    expect(pension.some((p) => p.symbol.includes('آتیه مفید'))).toBe(true);
    expect(pension.some((p) => p.symbol.includes('اندوخته آگاه'))).toBe(true);
    expect(pension.some((p) => p.symbol.includes('کاریز'))).toBe(true);
  });

  it('filters accurately by Persian/Arabic normalized search and fund subtype', () => {
    const byQuery = filterIranMarketInstruments({
      items: IRAN_MARKET_CATALOG,
      segment: 'all',
      query: 'آتيه مفيد' // با حروف عربی ي
    });
    expect(byQuery).toHaveLength(1);
    expect(byQuery[0].id).toBe('pension-atieh-mofid');

    const leveraged = filterIranMarketInstruments({
      items: IRAN_MARKET_CATALOG,
      segment: 'funds',
      fundSubtype: 'leveraged'
    });
    expect(leveraged.length).toBeGreaterThanOrEqual(3);
    expect(leveraged.every((f) => f.fundSubtype === 'leveraged')).toBe(true);
  });

  it('merges live items without duplicating existing Darino catalog symbols and preserves stable IDs', () => {
    const liveItems: IranMarketInstrument[] = [
      {
        id: 'tsetmc-46348559193224090',
        symbol: 'فولاد',
        nameFa: 'فولاد مبارکه اصفهان',
        segment: 'tse',
        sectorFa: 'فلزات اساسی',
        tradeMode: 'exchange',
        lastPriceRial: 4250,
        changePct: 3.1,
        noteFa: 'P/E: 6.1',
        officialUrl: 'https://www.tsetmc.com/instInfo/46348559193224090',
        live: true
      },
      {
        id: 'fund-reg-12352',
        symbol: 'اندوخته آگاه',
        nameFa: 'صندوق سرمایه‌گذاری بازنشستگی تکمیلی اندوخته آگاه',
        segment: 'pension',
        sectorFa: 'بازنشستگی تکمیلی',
        fundSubtype: 'pension',
        tradeMode: 'issuance',
        lastPriceRial: 35198,
        change365dPct: 161.4,
        noteFa: 'بازنشستگی تکمیلی',
        officialUrl: 'https://www.tsetmc.com/',
        live: true
      },
      {
        id: 'tsetmc-99999999999999999',
        symbol: 'شبریز',
        nameFa: 'پالایش نفت تبریز',
        segment: 'tse',
        sectorFa: 'فرآورده‌های نفتی',
        tradeMode: 'exchange',
        lastPriceRial: 18500,
        changePct: 1.8,
        noteFa: 'ارزش: ۱۲۰ م.ت',
        officialUrl: 'https://www.tsetmc.com/instInfo/99999999999999999',
        live: true
      }
    ];

    const merged = mergeIranMarketItems(liveItems, IRAN_MARKET_CATALOG);
    // فقط ۱ نماد جدید (شبریز) اضافه شده؛ فولاد و اندوخته آگاه تکراری نشده‌اند
    expect(merged).toHaveLength(IRAN_MARKET_CATALOG.length + 1);

    const foolads = merged.filter((x) => x.symbol === 'فولاد');
    expect(foolads).toHaveLength(1);
    expect(foolads[0].id).toBe('tse-foolad'); // id ثابت برای حفظ دیده‌بان
    expect(foolads[0].lastPriceRial).toBe(4250);
    expect(foolads[0].live).toBe(true);

    const agahPensions = merged.filter((x) => x.symbol.includes('اندوخته آگاه'));
    expect(agahPensions).toHaveLength(1);
    expect(agahPensions[0].id).toBe('pension-andoukhteh-agah');
    expect(agahPensions[0].change365dPct).toBe(161.4);
  });

  it('filters 4,000+ live instruments fast with cached normalized search index', () => {
    const big: IranMarketInstrument[] = Array.from({ length: 4200 }, (_, i) => ({
      id: `tsetmc-${i}`,
      symbol: i === 3500 ? 'فولاد' : `نماد${i}`,
      nameFa: `شرکت شماره ${i}`,
      segment: i % 5 === 0 ? 'funds' : 'tse',
      sectorFa: 'فلزات اساسی',
      tradeMode: 'exchange',
      noteFa: 'فعال',
      officialUrl: 'https://www.tsetmc.com/',
      live: true
    }));
    // گرم کردن کش و اندازه‌گیری جستجو روی ۴۲۰۰ نماد
    filterIranMarketInstruments({ items: big, segment: 'all', query: 'نماد10' });
    const t0 = performance.now();
    const hits = filterIranMarketInstruments({ items: big, segment: 'all', query: 'فولاد' });
    const elapsedMs = performance.now() - t0;
    expect(hits).toHaveLength(1);
    expect(elapsedMs).toBeLessThan(30);
  });

  it('resolves verified official logos without fabricating fake SVG logos', () => {
    expect(resolveOfficialIranLogoUrl({ symbol: 'فولاد' })).toBe('/logos/iran/foolad.jpg');
    expect(resolveOfficialIranLogoUrl({ symbol: 'وبملت' })).toBe('/logos/iran/webmellat.jpg');
    // سایر نمادهای بورس از منبع رسمی databourse.ir لود می‌شوند
    expect(resolveOfficialIranLogoUrl({ symbol: 'شبریز', segment: 'tse' })).toBe(
      `https://databourse.ir/images/symslogo/${encodeURIComponent('شبریز')}.jpg`
    );
    // گواهی سپرده طولانی یا بازنشستگی لوگوی جعلی نمی‌سازد
    expect(resolveOfficialIranLogoUrl({ symbol: 'شمش طلا (گواهی سپرده)', segment: 'ime' })).toBeNull();
  });
});
