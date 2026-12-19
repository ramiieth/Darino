import { describe, expect, it } from 'vitest';
import {
  ATIYEH_ALLOCATION,
  calcFisherRealReturn,
  calcRedemptionSplit,
  FUND_RETURNS,
  INCOME_CLASSIFICATIONS,
  QUICK_SCENARIOS,
  REALITY_CHECK_ROWS,
  REDEMPTION_SCENARIOS,
  WORKFORCE_SLICES,
  WORKFORCE_TOTAL_MILLIONS
} from './taxGuideData';

describe('taxGuideData', () => {
  it('جمع جمعیت در سن کار ایران و درصدها با آمار تابستان ۱۴۰۴ همخوان است', () => {
    const sumMillions = WORKFORCE_SLICES.reduce((acc, s) => acc + s.millions, 0);
    const sumPercent = WORKFORCE_SLICES.reduce((acc, s) => acc + s.percent, 0);
    expect(sumMillions).toBeCloseTo(WORKFORCE_TOTAL_MILLIONS, 2);
    expect(sumPercent).toBeCloseTo(100, 1);
  });

  it('جمع ترکیب دارایی صندوق آتیه مفید دقیقاً ۱۰۰٪ است', () => {
    const sum = ATIYEH_ALLOCATION.reduce((acc, s) => acc + s.percent, 0);
    expect(sum).toBeCloseTo(100, 2);
  });

  it('معادله فیشر برای تورم ۹۵٪ با ارقام صندوق‌های لوتوس، آوند، افرا و آتیه مفید دقیق محاسبه می‌شود', () => {
    expect(calcFisherRealReturn(35.12, 95)).toBeCloseTo(-30.7, 1);
    expect(calcFisherRealReturn(37.15, 95)).toBeCloseTo(-29.7, 1);
    expect(calcFisherRealReturn(42.5, 95)).toBeCloseTo(-26.9, 1);
    expect(calcFisherRealReturn(164.1, 95)).toBeCloseTo(35.4, 1);
    const lotus = FUND_RETURNS.find((f) => f.id === 'lotus');
    expect(lotus?.hasPdfDiscrepancyNote).toBe(true);
  });

  it('شبیه‌ساز برداشت ابطال واحد جمع اصل سرمایه و عایدی را دقیقاً حفظ می‌کند', () => {
    const split = calcRedemptionSplit(100, 164);
    expect(split.principalAmount + split.gainAmount).toBeCloseTo(100, 6);
    expect(split.principalPct).toBeCloseTo(37.9, 1);
    expect(split.gainPct).toBeCloseTo(62.1, 1);

    for (const sc of REDEMPTION_SCENARIOS) {
      expect(sc.principalShare + sc.gainShare).toBeCloseTo(100, 1);
    }
  });

  it('تعداد اقلام مرزبندی قطعی دقیقاً ۵ مورد درآمد و ۷ مورد غیردرآمد است', () => {
    expect(INCOME_CLASSIFICATIONS.filter((i) => i.isIncome)).toHaveLength(5);
    expect(INCOME_CLASSIFICATIONS.filter((i) => !i.isIncome)).toHaveLength(7);
  });

  it('سناریوهای تشخیص سریع و لوپ نقد شامل رمزارزها، طلا، سهام توکنایزشده و مزایای کارمندی هستند', () => {
    expect(QUICK_SCENARIOS.length).toBeGreaterThanOrEqual(8);
    expect(QUICK_SCENARIOS.some((s) => s.label.includes('بیت‌کوین'))).toBe(true);
    expect(QUICK_SCENARIOS.some((s) => s.label.includes('طلا'))).toBe(true);
    expect(REALITY_CHECK_ROWS.some((r) => r.aspect.includes('بیمه'))).toBe(true);
  });
});
