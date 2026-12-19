import { describe, expect, it } from 'vitest';
import {
  ASSET_SOURCE_OPTIONS,
  buildAssistantPrompt,
  EMPLOYMENT_OPTIONS,
  generateDeepLocalAnalysis
} from './profileAnalyzer';

describe('profileAnalyzer', () => {
  it('تمام وضعیت‌های شغلی و منابع دارایی خواسته‌شده کاربر وجود دارند', () => {
    expect(EMPLOYMENT_OPTIONS.some((e) => e.id === 'low-salary-insured')).toBe(true);
    expect(EMPLOYMENT_OPTIONS.some((e) => e.id === 'contract-3m')).toBe(true);
    expect(EMPLOYMENT_OPTIONS.some((e) => e.id === 'contract-3m-expired')).toBe(true);
    expect(EMPLOYMENT_OPTIONS.some((e) => e.id === 'contract-6m-plus')).toBe(true);
    expect(EMPLOYMENT_OPTIONS.some((e) => e.id === 'no-job-self-insured')).toBe(true);
    expect(EMPLOYMENT_OPTIONS.some((e) => e.id === 'no-job-uninsured')).toBe(true);

    expect(ASSET_SOURCE_OPTIONS.some((a) => a.id === 'btc')).toBe(true);
    expect(ASSET_SOURCE_OPTIONS.some((a) => a.id === 'eth')).toBe(true);
    expect(ASSET_SOURCE_OPTIONS.some((a) => a.id === 'sol')).toBe(true);
    expect(ASSET_SOURCE_OPTIONS.some((a) => a.id === 'gold')).toBe(true);
    expect(ASSET_SOURCE_OPTIONS.some((a) => a.id === 'tokenized-stocks')).toBe(true);
    expect(ASSET_SOURCE_OPTIONS.some((a) => a.id === 'airdrop')).toBe(true);
  });

  it('ترکیب «قرارداد تمدیدنشده + بازار ریزشی + بی‌بیمه» امتیاز تاب‌آوری پایین‌تر از «تمدیدشده + صعودی» دارد', () => {
    const fragile = generateDeepLocalAnalysis({
      employmentId: 'contract-3m-expired',
      assetIds: ['btc', 'sol', 'perp-trade'],
      marketRegime: 'bear',
      monthlySalaryM: 0,
      monthlyMarketPnlM: -15,
      monthlyRewardM: 0
    });

    const strong = generateDeepLocalAnalysis({
      employmentId: 'contract-6m-plus',
      assetIds: ['gold', 'fixed-atiyeh', 'eth'],
      marketRegime: 'bull',
      monthlySalaryM: 25,
      monthlyMarketPnlM: 30,
      monthlyRewardM: 5
    });

    expect(fragile.resilienceScore).toBeLessThan(strong.resilienceScore);
    expect(fragile.estimatedNetMonthlyM).toBe(-15);
    expect(strong.estimatedNetMonthlyM).toBe(60);
    expect(fragile.actionPlan.length).toBeGreaterThanOrEqual(3);
  });

  it('پرامپت ارسالی به دستیار AI شامل وضعیت شغلی، دارایی‌ها و وضعیت بازار است', () => {
    const prompt = buildAssistantPrompt({
      employmentId: 'low-salary-insured',
      assetIds: ['btc', 'eth', 'airdrop'],
      marketRegime: 'range',
      monthlySalaryM: 18,
      monthlyMarketPnlM: 0,
      monthlyRewardM: 4
    });

    expect(prompt).toContain('حقوق ماهانه کم');
    expect(prompt).toContain('BTC');
    expect(prompt).toContain('ETH');
    expect(prompt).toContain('ایردراپ');
    expect(prompt).toContain('رنج');
  });
});
