import { describe, expect, it } from 'vitest';
import {
  DEFAULT_GOLD_BASE_RATES,
  DEFAULT_MELTED_GOLD_INPUT,
  DEFAULT_NEW_GOLD_INPUT,
  DEFAULT_USED_GOLD_INPUT,
  evaluateBullionOrUsedGold,
  evaluateNewGold,
  toGrams
} from './goldPricing';

describe('evaluateNewGold', () => {
  it('مطابقت دقیق با فرمول قانونی محاسبه-طلا-موبایل.xlsx (مالیات فقط روی اجرت + سود)', () => {
    const res = evaluateNewGold(DEFAULT_GOLD_BASE_RATES, DEFAULT_NEW_GOLD_INPUT);

    expect(res.isValid).toBe(true);
    expect(res.rawGoldPrice).toBe(25_762_000);
    expect(res.wageAmount).toBe(3_864_300);
    expect(res.sellerProfit).toBe(2_073_841);
    expect(res.vatAmount).toBeCloseTo(593_814.1, 4);
    expect(res.exactTotal).toBeCloseTo(32_293_955.1, 4);
    expect(res.finalTotal).toBe(32_293_955);
  });

  it('رد کردن وزن صفر یا قیمت مبنای منفی', () => {
    const res = evaluateNewGold({ ...DEFAULT_GOLD_BASE_RATES, sellPrice18k: 0 }, DEFAULT_NEW_GOLD_INPUT);
    expect(res.isValid).toBe(false);
  });
});

describe('evaluateBullionOrUsedGold', () => {
  it('مطابقت دقیق با طلای مستعمل و آب‌شده در حالت فروش (۲۶٬۰۴۵٬۳۸۲ تومان)', () => {
    const used = evaluateBullionOrUsedGold(DEFAULT_GOLD_BASE_RATES, DEFAULT_USED_GOLD_INPUT);
    const melted = evaluateBullionOrUsedGold(DEFAULT_GOLD_BASE_RATES, DEFAULT_MELTED_GOLD_INPUT);

    expect(used.isValid).toBe(true);
    expect(used.rawGoldValue).toBe(25_762_000);
    expect(used.feeOrDeductionAmount).toBe(257_620);
    expect(used.vatAmount).toBe(25_762);
    expect(used.finalTotal).toBe(26_045_382);
    expect(melted.finalTotal).toBe(26_045_382);
  });

  it('محاسبه حالت خرید بدون مالیات و با کسر درصد از ارزش طلا', () => {
    const res = evaluateBullionOrUsedGold(DEFAULT_GOLD_BASE_RATES, {
      side: 'buy',
      weightGrams: 2,
      karat: 750,
      ratePercent: 1.5
    });

    expect(res.isValid).toBe(true);
    expect(res.rawGoldValue).toBe(51_524_000);
    expect(res.feeOrDeductionAmount).toBe(772_860);
    expect(res.vatAmount).toBe(0);
    expect(res.finalTotal).toBe(50_751_140);
  });

  it('تبدیل عیار (مثلاً ۲۴ عیار ۹۹۵) و گارد عیار نامعتبر', () => {
    const res995 = evaluateBullionOrUsedGold(DEFAULT_GOLD_BASE_RATES, {
      side: 'sell',
      weightGrams: 1,
      karat: 995,
      ratePercent: 0,
      applyVatOnFee: false
    });
    expect(res995.isValid).toBe(true);
    expect(res995.finalTotal).toBe(Math.round((995 / 750) * 25_762_000));

    const badKarat = evaluateBullionOrUsedGold(DEFAULT_GOLD_BASE_RATES, {
      side: 'sell',
      weightGrams: 1,
      karat: 1200,
      ratePercent: 1
    });
    expect(badKarat.isValid).toBe(false);

    const badVat = evaluateBullionOrUsedGold(
      { ...DEFAULT_GOLD_BASE_RATES, vatPercent: -1 },
      DEFAULT_USED_GOLD_INPUT
    );
    expect(badVat.isValid).toBe(false);
  });

  it('پشتیبانی از اجرت ثابت تومانی به ازای هر گرم در طلای نو', () => {
    const res = evaluateNewGold(DEFAULT_GOLD_BASE_RATES, {
      weightGrams: 2,
      wageMode: 'perGram',
      wagePercent: 0,
      wagePerGram: 500_000,
      profitPercent: 7
    });

    expect(res.isValid).toBe(true);
    expect(res.rawGoldPrice).toBe(51_524_000);
    expect(res.wageAmount).toBe(1_000_000);
    expect(res.sellerProfit).toBe(3_676_680);
    expect(res.vatAmount).toBe(467_668);
    expect(res.finalTotal).toBe(56_668_348);
  });

  it('محاسبه دقیق وزن‌های زیر یک گرم (سوت) برای طلای نو و مستعمل', () => {
    // ۲۵۰ سوت = ۰.۲۵ گرم
    const grams = toGrams(250, 'soot');
    expect(grams).toBe(0.25);

    const newRes = evaluateNewGold(DEFAULT_GOLD_BASE_RATES, {
      ...DEFAULT_NEW_GOLD_INPUT,
      weightGrams: grams
    });
    expect(newRes.isValid).toBe(true);
    expect(newRes.rawGoldPrice).toBe(6_440_500);
    expect(newRes.finalTotal).toBe(8_073_489);

    // ۵۰ سوت طلای مستعمل = ۰.۰۵ گرم
    const usedRes = evaluateBullionOrUsedGold(DEFAULT_GOLD_BASE_RATES, {
      ...DEFAULT_USED_GOLD_INPUT,
      weightGrams: toGrams(50, 'soot')
    });
    expect(usedRes.isValid).toBe(true);
    expect(usedRes.rawGoldValue).toBe(1_288_100);
    expect(usedRes.finalTotal).toBe(1_302_269);
  });
});
