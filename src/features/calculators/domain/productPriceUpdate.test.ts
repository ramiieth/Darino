import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PRICE_UPDATE_OPTIONS,
  DEFAULT_PRICE_UPDATE_PRODUCTS,
  DEFAULT_PRICE_UPDATE_RULES,
  evaluateProductPriceUpdates,
  normalizeProductKey,
  parseJalaliDateKey
} from './productPriceUpdate';

describe('productPriceUpdate', () => {
  it('parses valid Jalali dates and rejects invalid ones instead of using 99999999', () => {
    expect(parseJalaliDateKey('1405/08/01')).toBe(14050801);
    expect(parseJalaliDateKey('۱۴۰۵-۰۸-۱۰')).toBe(14050810);
    expect(parseJalaliDateKey('1405/13/01')).toBeNull();
    expect(parseJalaliDateKey('05/08/01')).toBeNull();
    expect(parseJalaliDateKey('')).toBeNull();
  });

  it('normalizes Persian/Arabic characters and ZWNJ for product matching', () => {
    expect(normalizeProductKey('سرمه‌ای')).toBe(normalizeProductKey('سرمه ای'));
    expect(normalizeProductKey('گوشي سامسونگ ك')).toBe(normalizeProductKey('گوشی سامسونگ ک'));
  });

  it('fixes the Excel (I + S) * EXP(T) chronological distortion bug', () => {
    // روی کالای ردیف ۱ نمونه: تاریخ خرید 1405/08/01
    // رویداد ۱ (1405/08/05): همه کالاها +5% => 227,999,000 * 1.05 = 239,398,950
    // رویداد ۲ (1405/08/10): همین کالا +2,000,000 => 239,398,950 + 2,000,000 = 241,398,950
    // اکسل با فرمول (I + S) * EXP(T) عدد اشتباه 241,498,950 را می‌داد (۱۰۰ هزار تومان بیشتر!)
    const summary = evaluateProductPriceUpdates(
      [DEFAULT_PRICE_UPDATE_PRODUCTS[0]],
      DEFAULT_PRICE_UPDATE_RULES,
      DEFAULT_PRICE_UPDATE_OPTIONS
    );
    const row = summary.rows[0];
    expect(row.isValid).toBe(true);
    expect(row.todayBuyPrice).toBe(241_398_950);
    expect(row.appliedRulesCount).toBe(2);
    // قیمت فروش با سود ۵٪ و رند رو به بالا به ۱۰,۰۰۰ تومان:
    // 241,398,950 * 1.05 = 253,468,897.5 => 253,470,000
    expect(row.sellPrice).toBe(253_470_000);
  });

  it('applies chronological order when a fixed increase happens BEFORE a percentage increase', () => {
    const summary = evaluateProductPriceUpdates(
      [
        {
          id: 'p1',
          name: 'کالای تست',
          baseBuyPrice: 100_000_000,
          purchaseDate: '1405/08/01',
          customProfitPercent: null
        }
      ],
      [
        { id: 'r1', date: '1405/08/02', target: 'کالای تست', percentChange: 0, fixedChange: 10_000_000 },
        { id: 'r2', date: '1405/08/05', target: 'همه کالاها', percentChange: 10, fixedChange: 0 }
      ],
      { globalProfitPercent: 5, roundStep: 10_000, includeSameDayUpdates: true }
    );
    // (100,000,000 + 10,000,000) * 1.10 = 121,000,000
    expect(summary.rows[0].todayBuyPrice).toBe(121_000_000);
  });

  it('respects custom profit override and exact Excel values for percentage-only sample rows', () => {
    const summary = evaluateProductPriceUpdates(
      DEFAULT_PRICE_UPDATE_PRODUCTS,
      DEFAULT_PRICE_UPDATE_RULES,
      DEFAULT_PRICE_UPDATE_OPTIONS
    );
    // ردیف ۲: S25 FE مشکی براق (224,000,000 با سود اختصاصی 7% و افزایش 5%)
    const row2 = summary.rows[1];
    expect(row2.todayBuyPrice).toBe(235_200_000);
    expect(row2.effectiveProfitPercent).toBe(7);
    expect(row2.sellPrice).toBe(251_670_000);

    // ردیف آخر: A26 سفید (102,500,000 با سود عمومی 5% و افزایش 5%)
    const last = summary.rows[summary.rows.length - 1];
    expect(last.todayBuyPrice).toBe(107_625_000);
    expect(last.sellPrice).toBe(113_010_000);
  });

  it('rejects <= -100% percentage changes instead of silently converting to 0% like Excel IFERROR(LN)', () => {
    const summary = evaluateProductPriceUpdates(
      [
        {
          id: 'p1',
          name: 'کالای تست',
          baseBuyPrice: 50_000_000,
          purchaseDate: '1405/08/01',
          customProfitPercent: null
        }
      ],
      [{ id: 'r-bad', date: '1405/08/05', target: 'همه کالاها', percentChange: -100, fixedChange: 0 }],
      DEFAULT_PRICE_UPDATE_OPTIONS
    );
    expect(summary.invalidRuleCount).toBe(1);
    expect(summary.ruleStatuses[0].isValid).toBe(false);
    expect(summary.rows[0].todayBuyPrice).toBe(50_000_000);
  });

  it('ignores invalid-date rules instead of applying them universally', () => {
    const summary = evaluateProductPriceUpdates(
      [
        {
          id: 'p1',
          name: 'کالای تست',
          baseBuyPrice: 50_000_000,
          purchaseDate: '1405/08/01',
          customProfitPercent: null
        }
      ],
      [{ id: 'r-bad-date', date: 'نامعتبر', target: 'همه کالاها', percentChange: 20, fixedChange: 0 }],
      DEFAULT_PRICE_UPDATE_OPTIONS
    );
    expect(summary.invalidRuleCount).toBe(1);
    expect(summary.rows[0].todayBuyPrice).toBe(50_000_000);
  });

  it('supports excluding same-day price updates when includeSameDayUpdates is false', () => {
    const product = [
      {
        id: 'p1',
        name: 'کالای تست',
        baseBuyPrice: 100_000_000,
        purchaseDate: '1405/08/05',
        customProfitPercent: null
      }
    ];
    const rules = [
      { id: 'r1', date: '1405/08/05', target: 'همه کالاها', percentChange: 5, fixedChange: 0 }
    ];

    const inclusive = evaluateProductPriceUpdates(product, rules, {
      ...DEFAULT_PRICE_UPDATE_OPTIONS,
      includeSameDayUpdates: true
    });
    expect(inclusive.rows[0].todayBuyPrice).toBe(105_000_000);

    const strictlyAfter = evaluateProductPriceUpdates(product, rules, {
      ...DEFAULT_PRICE_UPDATE_OPTIONS,
      includeSameDayUpdates: false
    });
    expect(strictlyAfter.rows[0].todayBuyPrice).toBe(100_000_000);
  });
});
