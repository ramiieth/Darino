import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CREDIT_LEDGER_ITEMS,
  evaluateCreditLedger,
  gregorianToJalali,
  jalaliToSerial
} from './creditLedger';

describe('creditLedger domain', () => {
  it('تبدیل دقیق تاریخ شمسی با لحاظ سال کبیسه', () => {
    // سال 1403 کبیسه است (اسفند 30 روزه) -> فاصله 1403/12/29 تا 1404/01/01 برابر 2 روز
    const d1 = jalaliToSerial(1403, 12, 29);
    const d2 = jalaliToSerial(1404, 1, 1);
    expect(d2 - d1).toBe(2);

    // سال 1404 عادی است (اسفند 29 روزه) -> فاصله 1404/12/29 تا 1405/01/01 برابر 1 روز
    const d3 = jalaliToSerial(1404, 12, 29);
    const d4 = jalaliToSerial(1405, 1, 1);
    expect(d4 - d3).toBe(1);

    const j = gregorianToJalali(2026, 3, 21);
    expect(j).toEqual({ y: 1405, m: 1, d: 1 });
  });

  it('تطابق کامل با ۶ ردیف نمونهٔ اکسل «فروش چکی و نسیه» در تاریخ ۱۴۰۵/۰۸/۱۹ و تورم ۸۰٪', () => {
    const res = evaluateCreditLedger({
      annualInflationPercent: 80,
      referenceDate: '1405/08/19',
      items: DEFAULT_CREDIT_LEDGER_ITEMS
    });

    // شاخص‌های بالای صفحهٔ اکسل
    expect(res.totalReceivable).toBe(97_500_000);
    expect(res.dueTodayCount).toBe(2);
    expect(res.overdueCount).toBe(2);
    expect(res.overdueAmount).toBe(46_000_000);
    expect(res.totalInflationLossSoFar).toBe(7_669_811);
    expect(res.totalReplacementCostExtraSoFar).toBe(7_669_811);
    expect(res.totalPurchasingPowerLossSoFar).toBeGreaterThan(0);
    // کاهش قدرت خرید فعلی (remaining − PV) همیشه از هزینه جایگزینی اضافی کوچک‌تر یا مساوی است
    expect(res.totalPurchasingPowerLossSoFar).toBeLessThan(res.totalReplacementCostExtraSoFar);

    // ردیف ۱ (آقای کریمی): ۹ روز تاخیر و ضرر ۳٬۳۴۱٬۱۱۲
    expect(res.rows[0].remainingAmount).toBe(28_000_000);
    expect(res.rows[0].status).toBe('overdue');
    expect(res.rows[0].daysOverdue).toBe(9);
    expect(res.rows[0].inflationLossSoFar).toBe(3_341_112);
    expect(res.rows[0].replacementCostExtraSoFar).toBe(3_341_112);
    expect(res.rows[0].purchasingPowerLossSoFar).toBe(
      Math.round(res.rows[0].remainingAmount - res.rows[0].realPresentValueToday)
    );

    // صف پیگیری امروز: ۴ فاکتور باز (۹۰ میلیون) به ترتیب بیشترین روز تاخیر
    expect(res.todayFollowUps).toHaveLength(4);
    expect(res.todayFollowUps.map((r) => r.id)).toEqual(['row-1', 'row-4', 'row-2', 'row-6']);
    const queueSum = res.todayFollowUps.reduce((acc, r) => acc + r.remainingAmount, 0);
    expect(queueSum).toBe(90_000_000);

    // جمع هر مشتری
    expect(res.customerSummaries).toHaveLength(4);
    expect(res.customerSummaries[0].customerName).toBe('آقای کریمی');
    expect(res.customerSummaries[0].totalRemainingAmount).toBe(46_000_000);
    expect(res.customerSummaries[0].totalInflationLossSoFar).toBe(4_354_141);
    expect(res.customerSummaries[1].customerName).toBe('فروشگاه ستاره');
    expect(res.customerSummaries[1].totalRemainingAmount).toBe(44_000_000);
    expect(res.customerSummaries[1].totalInflationLossSoFar).toBe(2_957_106);
  });

  it('پشتیبانی از چک برگشتی، ضرر پیش‌بینی‌شده تا سررسید و اصلاح باگ نرخ تورم ۲٪', () => {
    const res = evaluateCreditLedger({
      annualInflationPercent: 2, // در اکسل باگ IF(E4>3) این را ۲۰۰٪ حساب می‌کرد
      referenceDate: '1405/08/19',
      items: [
        {
          id: 'c-1',
          customerName: 'شرکت بهار',
          phone: '09120000001',
          description: 'چک صیادی',
          paymentMethod: 'check',
          checkNumber: '۱۲۳۴۵۶',
          bankName: 'سامان',
          bounced: true,
          invoiceAmount: 100_000_000,
          paidAmount: 0,
          saleDate: '1405/07/19',
          followUpDate: '1405/08/15'
        },
        {
          id: 'c-2',
          customerName: 'شرکت بهار',
          phone: '09120000002',
          description: 'نسیه جدید',
          paymentMethod: 'credit',
          invoiceAmount: 50_000_000,
          paidAmount: 0,
          saleDate: '1405/08/19',
          followUpDate: '1405/09/19'
        }
      ]
    });

    expect(res.bouncedCount).toBe(1);
    expect(res.bouncedAmount).toBe(100_000_000);
    expect(res.todayFollowUps[0].status).toBe('bounced');
    // با تورم ۲٪ در ۳۰ روز، ضرر باید حدود ۱۶۳ هزار تومان باشد نه ۱۰+ میلیون
    expect(res.rows[0].inflationLossSoFar).toBeLessThan(200_000);
    // ردیف دوم هنوز سررسید نشده پس تا امروز ضرر ۰ است ولی ضرر پیش‌بینی‌شده تا سررسید > ۰
    expect(res.rows[1].inflationLossSoFar).toBe(0);
    expect(res.rows[1].projectedTotalInflationLoss).toBeGreaterThan(0);
    // هشدار چند شماره برای یک نام مشتری
    expect(res.customerSummaries[0].hasMultiplePhones).toBe(true);
    expect(res.customerSummaries[0].phones).toHaveLength(2);
  });
});
