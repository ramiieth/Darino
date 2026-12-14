import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MANUFACTURER_MATERIALS,
  DEFAULT_MANUFACTURER_OVERHEAD_ITEMS,
  DEFAULT_MANUFACTURER_PRODUCTS,
  evaluateManufacturerCosting,
  normalizeMaterialName
} from './manufacturerCosting';

describe('manufacturerCosting', () => {
  it('تطابق کامل با ارقام اکسل نمونه (عروسک بافتنی و کیف پارچه‌ای) و حفظ دقیق جمع سربار ۴۰٬۰۰۰٬۰۰۰', () => {
    const res = evaluateManufacturerCosting({
      materials: DEFAULT_MANUFACTURER_MATERIALS,
      overheadItems: DEFAULT_MANUFACTURER_OVERHEAD_ITEMS,
      products: DEFAULT_MANUFACTURER_PRODUCTS,
      allocationMode: 'direct_cost_ratio',
      estimatedTotalMonthlyUnits: 0
    });

    expect(res.totalMonthlyOverhead).toBe(40_000_000);
    // رفع رانش +۱۰۰ تومانی اکسل: جمع دقیق سربار تخصیص‌یافته دقیقاً ۴۰٬۰۰۰٬۰۰۰ است
    expect(res.allocatedOverheadExact).toBe(40_000_000);
    expect(res.allocatedOverheadRoundedUnits).toBe(40_000_100);
    expect(res.excelRoundingDrift).toBe(100);

    const doll = res.products[0];
    expect(doll.materialsCost).toBe(245_000);
    expect(doll.directUnitCost).toBe(420_000);
    expect(doll.roundedOverheadPerUnit).toBe(69_782);
    expect(doll.roundedTotalUnitCost).toBe(489_782);
    expect(doll.sellingPrice).toBe(637_000);

    const bag = res.products[1];
    expect(bag.materialsCost).toBe(340_000);
    expect(bag.directUnitCost).toBe(485_000);
    expect(bag.roundedOverheadPerUnit).toBe(80_582);
    expect(bag.roundedTotalUnitCost).toBe(565_582);
    expect(bag.sellingPrice).toBe(736_000);
  });

  it('روش تقسیم مساوی برای هر عدد (equal_per_unit)', () => {
    const res = evaluateManufacturerCosting({
      materials: DEFAULT_MANUFACTURER_MATERIALS,
      overheadItems: DEFAULT_MANUFACTURER_OVERHEAD_ITEMS,
      products: DEFAULT_MANUFACTURER_PRODUCTS,
      allocationMode: 'equal_per_unit',
      estimatedTotalMonthlyUnits: 0
    });

    // ۴۰,۰۰۰,۰۰۰ / ۵۵۰ = ۷۲,۷۲۷.۲۷...
    expect(res.products[0].roundedOverheadPerUnit).toBe(72_727);
    expect(res.products[1].roundedOverheadPerUnit).toBe(72_727);
    expect(res.allocatedOverheadExact).toBe(40_000_000);
  });

  it('حالت تخمینی با تیراژ کل کارگاه (estimated_total_units) و هشدار کم‌بودن تیراژ تخمینی', () => {
    const res = evaluateManufacturerCosting({
      materials: DEFAULT_MANUFACTURER_MATERIALS,
      overheadItems: DEFAULT_MANUFACTURER_OVERHEAD_ITEMS,
      products: DEFAULT_MANUFACTURER_PRODUCTS,
      allocationMode: 'estimated_total_units',
      estimatedTotalMonthlyUnits: 1_000
    });

    // ۴۰,۰۰۰,۰۰۰ / ۱,۰۰۰ = ۴۰,۰۰۰
    expect(res.products[0].exactOverheadPerUnit).toBe(40_000);
    expect(res.products[1].exactOverheadPerUnit).toBe(40_000);
    expect(res.products[0].sellingPrice).toBe(Math.ceil((460_000 * 1.3) / 1000) * 1000); // 598,000

    const overRes = evaluateManufacturerCosting({
      materials: DEFAULT_MANUFACTURER_MATERIALS,
      overheadItems: DEFAULT_MANUFACTURER_OVERHEAD_ITEMS,
      products: DEFAULT_MANUFACTURER_PRODUCTS,
      allocationMode: 'estimated_total_units',
      estimatedTotalMonthlyUnits: 300 // کمتر از ۴۰۰ + ۱۵۰ = ۵۵۰
    });
    expect(overRes.warnings.some((w) => w.includes('بیشتر است'))).toBe(true);
  });

  it('محاسبه صحیح وقتی هزینه مستقیم صفر است (فقط سربار) در حالت مساوی و تخمینی', () => {
    const res = evaluateManufacturerCosting({
      materials: [],
      overheadItems: [{ id: 'o1', name: 'اجاره', monthlyAmount: 10_000_000 }],
      products: [
        {
          id: 'p1',
          name: 'خدمت بدون ماده اولیه',
          bom: [],
          laborCost: 0,
          packagingCost: 0,
          otherDirectCost: 0,
          monthlyQty: 100,
          desiredProfitPercent: 25
        }
      ],
      allocationMode: 'equal_per_unit',
      estimatedTotalMonthlyUnits: 0
    });

    expect(res.products[0].directUnitCost).toBe(0);
    expect(res.products[0].exactOverheadPerUnit).toBe(100_000);
    expect(res.products[0].sellingPrice).toBe(125_000);
  });

  it('نرمال‌سازی حروف فارسی/عربی و تشخیص ماده تکراری یا ناموجود', () => {
    expect(normalizeMaterialName('  پارچه   مخمل  ')).toBe('پارچه مخمل');
    expect(normalizeMaterialName('كارتن بسته‌بندي')).toBe('کارتن بسته بندی');

    const res = evaluateManufacturerCosting({
      materials: [
        { id: 'm1', name: 'كاموا', unit: 'متر', unitPrice: 100_000 },
        { id: 'm2', name: 'کاموا', unit: 'متر', unitPrice: 999_000 }
      ],
      overheadItems: [],
      products: [
        {
          id: 'p1',
          name: 'محصول تست',
          bom: [
            { id: 'b1', materialName: 'کاموا', quantity: 2 },
            { id: 'b2', materialName: 'ماده ناموجود', quantity: 1 }
          ],
          laborCost: 0,
          packagingCost: 0,
          otherDirectCost: 0,
          monthlyQty: 10,
          desiredProfitPercent: 0
        }
      ],
      allocationMode: 'direct_cost_ratio',
      estimatedTotalMonthlyUnits: 0
    });

    expect(res.duplicateMaterialNames).toHaveLength(1);
    expect(res.products[0].materialsCost).toBe(200_000);
    expect(res.products[0].missingMaterials).toEqual(['ماده ناموجود']);
  });

  it('گارد ممیز شناور قبل از رند رو به بالا', () => {
    const res = evaluateManufacturerCosting({
      materials: [],
      overheadItems: [],
      products: [
        {
          id: 'p1',
          name: 'مضرب دقیق',
          bom: [],
          laborCost: 100_000,
          packagingCost: 0,
          otherDirectCost: 0,
          monthlyQty: 10,
          desiredProfitPercent: 10 // ۱۰۰,۰۰۰ * ۱.۱ = ۱۱۰,۰۰۰ دقیق
        }
      ],
      allocationMode: 'direct_cost_ratio',
      estimatedTotalMonthlyUnits: 0,
      roundStep: 1_000
    });

    expect(res.products[0].sellingPrice).toBe(110_000);
  });
});
