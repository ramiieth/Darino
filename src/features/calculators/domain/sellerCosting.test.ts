import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SELLER_COSTING_PRODUCTS,
  DEFAULT_SELLER_PERIOD_COGS,
  evaluateSellerCostingProducts,
  evaluateSellerPeriodCogs
} from './sellerCosting';

describe('evaluateSellerCostingProducts', () => {
  it('مطابقت دقیق با ۵ ردیف نمونهٔ اکسل بهای تمام شده-فروشنده.xlsx', () => {
    const summary = evaluateSellerCostingProducts(DEFAULT_SELLER_COSTING_PRODUCTS, 1_000);

    expect(summary.validCount).toBe(5);
    expect(summary.invalidCount).toBe(0);

    // ۱. کفش ورزشی: (1850000*40 + 2400000 + 1000000) / 40 = 1,935,000 | *1.3 = 2,515,500 -> 2,516,000
    expect(summary.rows[0].netQty).toBe(40);
    expect(summary.rows[0].roundedUnitCost).toBe(1_935_000);
    expect(summary.rows[0].minSellingPrice).toBe(2_516_000);

    // ۲. تی‌شرت نخی: (320000*110 + 1800000 + 600000 - 1200000) / 110 = 330,909.09 -> 330,909 | *1.3 -> 431,000
    expect(summary.rows[1].netQty).toBe(110);
    expect(summary.rows[1].roundedUnitCost).toBe(330_909);
    expect(summary.rows[1].minSellingPrice).toBe(431_000);

    // ۳. شلوار جین: (980000*60 + 1500000 + 900000) / 60 = 1,020,000 | *1.3 = 1,326,000
    expect(summary.rows[2].netQty).toBe(60);
    expect(summary.rows[2].roundedUnitCost).toBe(1_020_000);
    expect(summary.rows[2].minSellingPrice).toBe(1_326_000);

    // ۴. هودی: (1250000*45 + 1200000 + 500000 - 2500000) / 45 = 1,232,222.22 -> 1,232,222 | *1.3 -> 1,602,000
    expect(summary.rows[3].netQty).toBe(45);
    expect(summary.rows[3].roundedUnitCost).toBe(1_232_222);
    expect(summary.rows[3].minSellingPrice).toBe(1_602_000);

    // ۵. جوراب: (145000*200 + 800000) / 200 = 149,000 | *1.3 = 193,700 -> 194,000
    expect(summary.rows[4].netQty).toBe(200);
    expect(summary.rows[4].roundedUnitCost).toBe(149_000);
    expect(summary.rows[4].minSellingPrice).toBe(194_000);
  });

  it('جلوگیری از خطای برگشتی مساوی/بیشتر از خرید و تخفیف بیشتر از بهای کل', () => {
    const summary = evaluateSellerCostingProducts([
      {
        id: 'err-ret',
        name: 'کالای برگشتی کامل',
        unitBuyPrice: 100_000,
        purchasedQty: 10,
        returnedQty: 10,
        shippingCost: 50_000,
        otherCosts: 0,
        purchaseDiscount: 0,
        desiredProfitPercent: 30
      },
      {
        id: 'err-disc',
        name: 'کالای تخفیف بیش‌ازحد',
        unitBuyPrice: 100_000,
        purchasedQty: 5,
        returnedQty: 0,
        shippingCost: 0,
        otherCosts: 0,
        purchaseDiscount: 600_000,
        desiredProfitPercent: 30
      }
    ]);

    expect(summary.validCount).toBe(0);
    expect(summary.invalidCount).toBe(2);
    expect(summary.rows[0].isValid).toBe(false);
    expect(summary.rows[0].errorReason).toContain('برگشتی زیاده');
    expect(summary.rows[1].isValid).toBe(false);
    expect(summary.rows[1].errorReason).toContain('تخفیف خرید');
  });

  it('جلوگیری از پرش ۱۰۰۰ تومانی ممیز شناور در رند کردن به بالا', () => {
    // 100,000 * 1.3 = 130,000 دقیق — نباید به 131,000 بپرد
    const summary = evaluateSellerCostingProducts([
      {
        id: 'fp',
        name: 'تست ممیز شناور',
        unitBuyPrice: 100_000,
        purchasedQty: 10,
        returnedQty: 0,
        shippingCost: 0,
        otherCosts: 0,
        purchaseDiscount: 0,
        desiredProfitPercent: 30
      }
    ]);
    expect(summary.rows[0].minSellingPrice).toBe(130_000);
  });

  it('اولویت بهای جایگزینی واردشده توسط کاربر نسبت به بهای تاریخی برای قیمت پیشنهادی', () => {
    const summary = evaluateSellerCostingProducts(
      [
        {
          id: 'rep',
          name: 'کالای حساس به نرخ ارز',
          unitBuyPrice: 1_000_000,
          purchasedQty: 10,
          returnedQty: 0,
          shippingCost: 0,
          otherCosts: 0,
          purchaseDiscount: 0,
          desiredProfitPercent: 20,
          replacementUnitCost: 1_500_000
        }
      ],
      1_000
    );

    expect(summary.rows[0].costBasisUsed).toBe('replacement');
    expect(summary.rows[0].replacementUnitCost).toBe(1_500_000);
    expect(summary.rows[0].roundedUnitCost).toBe(1_000_000);
    // 1,500,000 * 1.2 = 1,800,000
    expect(summary.rows[0].minSellingPrice).toBe(1_800_000);
  });
});

describe('evaluateSellerPeriodCogs', () => {
  it('مطابقت دقیق با اعداد نمونهٔ بخش دوم اکسل (۲۶۴ / ۳۸۴ / ۲۴۴ میلیون)', () => {
    const res = evaluateSellerPeriodCogs(DEFAULT_SELLER_PERIOD_COGS);

    expect(res.netPurchases).toBe(264_000_000);
    expect(res.goodsAvailableForSale).toBe(384_000_000);
    expect(res.cogs).toBe(244_000_000);
    expect(res.warnings).toHaveLength(0);
  });

  it('هشدار هنگام بزرگ‌تر بودن موجودی پایان دوره از کالای آماده برای فروش', () => {
    const res = evaluateSellerPeriodCogs({
      ...DEFAULT_SELLER_PERIOD_COGS,
      endingInventory: 400_000_000
    });

    expect(res.cogs).toBe(-16_000_000);
    expect(res.warnings.length).toBeGreaterThan(0);
  });
});
