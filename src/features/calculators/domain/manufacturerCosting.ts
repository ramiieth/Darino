/**
 * موتور محاسبهٔ «بهای تمام‌شدهٔ تولیدکننده (BOM + دستمزد + سربار کارگاه)»
 * مطابق اکسل «بهای تمام شده-تولید کننده.xlsx» به همراه اصلاحات لوپ نقد:
 * ۱) حذف رانش رند کردن سربار (۴۰,۰۰۰,۱۰۰ به جای ۴۰,۰۰۰,۰۰۰) با تقسیم دقیق decimal.js برای محاسبهٔ بهای تمام‌شده،
 * ۲) حذف محدودیت ۲۰ ماده اولیه و ۷ محصول و کپی-پیست دستی نتایج تخمینی،
 * ۳) محاسبهٔ بهای تمام‌شده حتی زمانی که هزینه مستقیم صفر است (فقط سربار)،
 * ۴) نرمال‌سازی نام مواد اولیه (ی/ک فارسی و عربی، نیم‌فاصله و فاصله) و هشدار نام تکراری یا ناموجود،
 * ۵) گارد ممیز شناور (ROUND تا ۶ رقم اعشار) قبل از رند رو به بالا،
 * ۶) هشدار تیراژ صفر در حالت واقعی و هشدار کوچک‌بودن تیراژ تخمینی نسبت به جمع تیراژ محصولات،
 * ۷) تفکیک شفاف درصد سود روی بهای تمام‌شده (Markup) و حاشیه سود روی قیمت فروش (Margin).
 */
import Decimal from 'decimal.js';

export type OverheadAllocationMode =
  | 'direct_cost_ratio'
  | 'equal_per_unit'
  | 'estimated_total_units';

export interface ManufacturerMaterialInput {
  id: string;
  name: string;
  unit: string;
  /** قیمت هر واحد ماده اولیه (تومان) */
  unitPrice: number;
}

export interface ManufacturerOverheadItem {
  id: string;
  name: string;
  /** مبلغ ثابت ماهانه (تومان) */
  monthlyAmount: number;
}

export interface ManufacturerBomLine {
  id: string;
  materialName: string;
  /** مقدار مصرف در هر واحد محصول */
  quantity: number;
}

export interface ManufacturerProductInput {
  id: string;
  name: string;
  bom: ManufacturerBomLine[];
  /** دستمزد مستقیم هر واحد (تومان) */
  laborCost: number;
  /** بسته‌بندی هر واحد (تومان) */
  packagingCost: number;
  /** سایر هزینه‌های مستقیم هر واحد (تومان) */
  otherDirectCost: number;
  /** تیراژ / تعداد تولید ماهانه */
  monthlyQty: number;
  /** درصد سود دلخواه روی بهای تمام‌شده (Markup %) */
  desiredProfitPercent: number;
}

export interface ManufacturerCostingInput {
  materials: ManufacturerMaterialInput[];
  overheadItems: ManufacturerOverheadItem[];
  products: ManufacturerProductInput[];
  allocationMode: OverheadAllocationMode;
  /** تیراژ کل تخمینی کارگاه در ماه (فقط در حالت estimated_total_units) */
  estimatedTotalMonthlyUnits: number;
  /** گام رند کردن قیمت فروش رو به بالا (پیش‌فرض ۱٬۰۰۰ تومان) */
  roundStep?: number;
}

export interface ManufacturerBomLineResult {
  id: string;
  materialName: string;
  unit: string | null;
  unitPrice: number;
  quantity: number;
  lineCost: number;
  found: boolean;
  isValid: boolean;
}

export interface ManufacturerProductResult {
  id: string;
  name: string;
  bomLines: ManufacturerBomLineResult[];
  missingMaterials: string[];
  materialsCost: number;
  laborCost: number;
  packagingCost: number;
  otherDirectCost: number;
  directUnitCost: number;
  monthlyQty: number;
  desiredProfitPercent: number;
  /** سهم سربار دقیق هر واحد (تومان) */
  exactOverheadPerUnit: number;
  /** سهم سربار رندشده هر واحد (معادل ROUND در اکسل) */
  roundedOverheadPerUnit: number;
  /** بهای تمام‌شدهٔ دقیق هر واحد (مستقیم + سربار دقیق) */
  exactTotalUnitCost: number;
  /** بهای تمام‌شدهٔ رندشده هر واحد */
  roundedTotalUnitCost: number;
  /** قیمت فروش پیشنهادی رند رو به بالا */
  sellingPrice: number;
  /** سود دقیق هر واحد در قیمت فروش پیشنهادی */
  unitProfit: number;
  /** درصد سود واقعی روی بهای تمام‌شده (Markup %) */
  actualMarkupPercent: number;
  /** حاشیه سود روی قیمت فروش (Margin %) */
  grossMarginPercent: number;
  /** درآمد ماهانه این محصول */
  monthlyRevenue: number;
  /** هزینه مستقیم ماهانه این محصول */
  monthlyDirectCost: number;
  /** سهم سربار ماهانه دقیق این محصول */
  monthlyAllocatedOverhead: number;
  /** سود خالص ماهانه این محصول */
  monthlyProfit: number;
  isValid: boolean;
  warnings: string[];
}

export interface ManufacturerCostingResult {
  products: ManufacturerProductResult[];
  totalMonthlyOverhead: number;
  /** جمع سربار تخصیص‌یافته با محاسبهٔ دقیق */
  allocatedOverheadExact: number;
  /** جمع سربار تخصیص‌یافته در صورت رند کردن تک‌تک واحدها (برای مقایسه با اکسل) */
  allocatedOverheadRoundedUnits: number;
  /** اختلاف ناشی از رند کردن تک‌تک واحدها */
  excelRoundingDrift: number;
  totalMonthlyUnits: number;
  totalMonthlyDirectCost: number;
  totalMonthlyCost: number;
  totalMonthlyRevenue: number;
  totalMonthlyProfit: number;
  duplicateMaterialNames: string[];
  warnings: string[];
}

export const DEFAULT_MANUFACTURER_ROUND_STEP = 1_000;

export const DEFAULT_MANUFACTURER_MATERIALS: ManufacturerMaterialInput[] = [
  { id: 'mat-1', name: 'ریسه', unit: 'متر', unitPrice: 150_000 },
  { id: 'mat-2', name: 'رنگ', unit: 'لیتر', unitPrice: 200_000 },
  { id: 'mat-3', name: 'کاموا', unit: 'متر مربع', unitPrice: 100_000 },
  { id: 'mat-4', name: 'نخ', unit: 'متر', unitPrice: 100_000 },
  { id: 'mat-5', name: 'پارچه مخمل', unit: 'متر', unitPrice: 450_000 },
  { id: 'mat-6', name: 'اسفنج', unit: 'کیلوگرم', unitPrice: 300_000 },
  { id: 'mat-7', name: 'چسب', unit: 'عدد', unitPrice: 85_000 },
  { id: 'mat-8', name: 'دکمه', unit: 'عدد', unitPrice: 5_000 },
  { id: 'mat-9', name: 'زیپ', unit: 'عدد', unitPrice: 30_000 },
  { id: 'mat-10', name: 'کارتن بسته‌بندی', unit: 'عدد', unitPrice: 25_000 }
];

export const DEFAULT_MANUFACTURER_OVERHEAD_ITEMS: ManufacturerOverheadItem[] = [
  { id: 'ovh-1', name: 'اجاره کارگاه', monthlyAmount: 15_000_000 },
  { id: 'ovh-2', name: 'حقوق ثابت ماهانه', monthlyAmount: 20_000_000 },
  { id: 'ovh-3', name: 'قبض برق، گاز و آب', monthlyAmount: 3_000_000 },
  { id: 'ovh-4', name: 'استهلاک و تعمیر ابزار و دستگاه', monthlyAmount: 1_000_000 },
  { id: 'ovh-5', name: 'اینترنت، تلفن و نرم‌افزار', monthlyAmount: 500_000 },
  { id: 'ovh-6', name: 'سایر هزینه‌های ماهانه', monthlyAmount: 500_000 }
];

export const DEFAULT_MANUFACTURER_PRODUCTS: ManufacturerProductInput[] = [
  {
    id: 'prod-1',
    name: 'عروسک بافتنی',
    bom: [
      { id: 'b1-1', materialName: 'کاموا', quantity: 0.4 },
      { id: 'b1-2', materialName: 'نخ', quantity: 0.5 },
      { id: 'b1-3', materialName: 'ریسه', quantity: 0.5 },
      { id: 'b1-4', materialName: 'رنگ', quantity: 0.05 },
      { id: 'b1-5', materialName: 'اسفنج', quantity: 0.2 },
      { id: 'b1-6', materialName: 'دکمه', quantity: 2 }
    ],
    laborCost: 150_000,
    packagingCost: 25_000,
    otherDirectCost: 0,
    monthlyQty: 400,
    desiredProfitPercent: 30
  },
  {
    id: 'prod-2',
    name: 'کیف پارچه‌ای',
    bom: [
      { id: 'b2-1', materialName: 'پارچه مخمل', quantity: 0.6 },
      { id: 'b2-2', materialName: 'نخ', quantity: 0.3 },
      { id: 'b2-3', materialName: 'زیپ', quantity: 1 },
      { id: 'b2-4', materialName: 'دکمه', quantity: 2 }
    ],
    laborCost: 120_000,
    packagingCost: 25_000,
    otherDirectCost: 0,
    monthlyQty: 150,
    desiredProfitPercent: 30
  }
];

/** نرمال‌سازی حروف فارسی/عربی و فاصله‌ها برای تطبیق مطمئن مواد اولیه */
export function normalizeMaterialName(name: string): string {
  return name
    .replace(/ي/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/\u200c/g, ' ')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function ceilToStep(value: Decimal, step: number): Decimal {
  if (step <= 1) {
    return value.toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
  }
  const dStep = new Decimal(step);
  // گارد ممیز شناور معادل ROUND(..., 6) قبل از ROUNDUP
  const units = value.div(dStep).toDecimalPlaces(6, Decimal.ROUND_HALF_UP);
  return units.ceil().mul(dStep);
}

export function evaluateManufacturerCosting(
  input: ManufacturerCostingInput
): ManufacturerCostingResult {
  const safeRoundStep =
    input.roundStep !== undefined && Number.isFinite(input.roundStep) && input.roundStep >= 1
      ? input.roundStep
      : DEFAULT_MANUFACTURER_ROUND_STEP;

  const warnings: string[] = [];

  // ۱. ساخت فهرست مواد اولیه و تشخیص نام‌های تکراری
  const materialMap = new Map<string, ManufacturerMaterialInput>();
  const duplicateMaterialNames: string[] = [];

  for (const mat of input.materials) {
    const key = normalizeMaterialName(mat.name);
    if (!key) continue;
    if (materialMap.has(key)) {
      duplicateMaterialNames.push(mat.name.trim());
    } else {
      materialMap.set(key, mat);
    }
  }

  if (duplicateMaterialNames.length > 0) {
    warnings.push(
      `نام ماده اولیه تکراری در لیست وجود دارد (${duplicateMaterialNames.join('، ')})؛ اولین مورد مبنا قرار گرفت.`
    );
  }

  // ۲. جمع کل هزینه‌های ثابت ماهانه
  let dTotalMonthlyOverhead = new Decimal(0);
  for (const item of input.overheadItems) {
    if (Number.isFinite(item.monthlyAmount) && item.monthlyAmount > 0) {
      dTotalMonthlyOverhead = dTotalMonthlyOverhead.plus(item.monthlyAmount);
    }
  }

  // ۳. محاسبه BOM و هزینه مستقیم هر محصول
  interface IntermediateProduct {
    input: ManufacturerProductInput;
    bomLines: ManufacturerBomLineResult[];
    missingMaterials: string[];
    dMaterialsCost: Decimal;
    dDirectUnitCost: Decimal;
    monthlyQty: number;
    isValid: boolean;
    warnings: string[];
  }

  const intermediates: IntermediateProduct[] = input.products.map((prod) => {
    const prodWarnings: string[] = [];
    const missingMaterials: string[] = [];
    let dMaterialsCost = new Decimal(0);

    const bomLines: ManufacturerBomLineResult[] = prod.bom
      .filter((line) => line.materialName.trim() !== '' || line.quantity > 0)
      .map((line) => {
        const key = normalizeMaterialName(line.materialName);
        const foundMat = key ? materialMap.get(key) : undefined;

        if (!Number.isFinite(line.quantity) || line.quantity < 0) {
          prodWarnings.push(`مقدار مصرف «${line.materialName || 'نامشخص'}» نامعتبر است.`);
          return {
            id: line.id,
            materialName: line.materialName,
            unit: foundMat?.unit ?? null,
            unitPrice: foundMat?.unitPrice ?? 0,
            quantity: line.quantity,
            lineCost: 0,
            found: Boolean(foundMat),
            isValid: false
          };
        }

        if (!foundMat) {
          if (line.materialName.trim()) {
            missingMaterials.push(line.materialName.trim());
          }
          return {
            id: line.id,
            materialName: line.materialName,
            unit: null,
            unitPrice: 0,
            quantity: line.quantity,
            lineCost: 0,
            found: false,
            isValid: false
          };
        }

        const unitPrice = Math.max(0, Number.isFinite(foundMat.unitPrice) ? foundMat.unitPrice : 0);
        const dLineCost = new Decimal(unitPrice).mul(line.quantity);
        dMaterialsCost = dMaterialsCost.plus(dLineCost);

        return {
          id: line.id,
          materialName: foundMat.name,
          unit: foundMat.unit,
          unitPrice,
          quantity: line.quantity,
          lineCost: dLineCost.toNumber(),
          found: true,
          isValid: true
        };
      });

    if (missingMaterials.length > 0) {
      prodWarnings.push(`ماده اولیه در لیست پیدا نشد: ${missingMaterials.join('، ')}`);
    }

    const labor = Math.max(0, Number.isFinite(prod.laborCost) ? prod.laborCost : 0);
    const packaging = Math.max(0, Number.isFinite(prod.packagingCost) ? prod.packagingCost : 0);
    const other = Math.max(0, Number.isFinite(prod.otherDirectCost) ? prod.otherDirectCost : 0);
    const qty = Math.max(0, Number.isFinite(prod.monthlyQty) ? prod.monthlyQty : 0);

    const dDirectUnitCost = dMaterialsCost.plus(labor).plus(packaging).plus(other);

    const isValid =
      prod.name.trim() !== '' &&
      Number.isFinite(prod.desiredProfitPercent) &&
      prod.desiredProfitPercent > -100;

    if (!prod.name.trim()) {
      prodWarnings.push('نام محصول وارد نشده است.');
    }

    return {
      input: prod,
      bomLines,
      missingMaterials,
      dMaterialsCost,
      dDirectUnitCost,
      monthlyQty: qty,
      isValid,
      warnings: prodWarnings
    };
  });

  // ۴. محاسبه مخرج تقسیم سربار بر اساس حالت انتخابی
  let dTotalWeight = new Decimal(0);
  let totalActiveUnits = 0;

  for (const item of intermediates) {
    if (!item.isValid) continue;
    if (item.monthlyQty > 0) {
      totalActiveUnits += item.monthlyQty;
      if (item.dDirectUnitCost.gt(0)) {
        dTotalWeight = dTotalWeight.plus(item.dDirectUnitCost.mul(item.monthlyQty));
      }
    }
  }

  const totalEnteredUnits = intermediates.reduce((acc, it) => acc + (it.isValid ? it.monthlyQty : 0), 0);

  if (input.allocationMode === 'estimated_total_units') {
    if (!Number.isFinite(input.estimatedTotalMonthlyUnits) || input.estimatedTotalMonthlyUnits <= 0) {
      if (dTotalMonthlyOverhead.gt(0)) {
        warnings.push('در حالت تخمینی، تیراژ کل ماهانهٔ کارگاه باید بیشتر از صفر باشد تا سربار تقسیم شود.');
      }
    } else if (totalEnteredUnits > input.estimatedTotalMonthlyUnits) {
      warnings.push(
        `جمع تیراژ محصولات (${totalEnteredUnits.toLocaleString('en-US')}) از تیراژ تخمینی کل کارگاه (${input.estimatedTotalMonthlyUnits.toLocaleString('en-US')}) بیشتر است؛ سربار بیش از ۱۰۰٪ سرشکن می‌شود.`
      );
    }
  } else if (dTotalMonthlyOverhead.gt(0)) {
    for (const item of intermediates) {
      if (!item.isValid) continue;
      if (item.dDirectUnitCost.gt(0) && item.monthlyQty <= 0) {
        warnings.push(
          `محصول «${item.input.name}» هزینه مستقیم دارد ولی تیراژ ماهانه آن صفر است؛ در این حالت سربار آن روی سایر محصولات سرشکن می‌شود.`
        );
      }
      if (
        input.allocationMode === 'direct_cost_ratio' &&
        item.monthlyQty > 0 &&
        item.dDirectUnitCost.lte(0)
      ) {
        warnings.push(
          `محصول «${item.input.name}» هزینه مستقیم صفر دارد؛ در روش «به نسبت هزینه مستقیم» سهم سربار آن صفر می‌شود (می‌توانید روش «مساوی برای هر عدد» را انتخاب کنید).`
        );
      }
    }
  }

  // ۵. محاسبه نتایج نهایی هر محصول
  let dAllocatedExactSum = new Decimal(0);
  let dAllocatedRoundedUnitsSum = new Decimal(0);
  let dTotalMonthlyDirectCost = new Decimal(0);
  let dTotalMonthlyRevenue = new Decimal(0);
  let dTotalMonthlyProfit = new Decimal(0);

  const products: ManufacturerProductResult[] = intermediates.map((item) => {
    const p = item.input;
    let dExactOverheadPerUnit = new Decimal(0);

    if (item.isValid && dTotalMonthlyOverhead.gt(0)) {
      if (input.allocationMode === 'estimated_total_units') {
        if (Number.isFinite(input.estimatedTotalMonthlyUnits) && input.estimatedTotalMonthlyUnits > 0) {
          dExactOverheadPerUnit = dTotalMonthlyOverhead.div(input.estimatedTotalMonthlyUnits);
        }
      } else if (input.allocationMode === 'equal_per_unit') {
        if (item.monthlyQty > 0 && totalActiveUnits > 0) {
          dExactOverheadPerUnit = dTotalMonthlyOverhead.div(totalActiveUnits);
        }
      } else {
        // direct_cost_ratio
        if (item.monthlyQty > 0 && item.dDirectUnitCost.gt(0) && dTotalWeight.gt(0)) {
          dExactOverheadPerUnit = dTotalMonthlyOverhead.mul(item.dDirectUnitCost).div(dTotalWeight);
        }
      }
    }

    const dRoundedOverheadPerUnit = dExactOverheadPerUnit.toDecimalPlaces(0, Decimal.ROUND_HALF_UP);
    const dExactTotalUnitCost = item.dDirectUnitCost.plus(dExactOverheadPerUnit);
    const dRoundedTotalUnitCost = dExactTotalUnitCost.toDecimalPlaces(0, Decimal.ROUND_HALF_UP);

    const dProfitRatio = new Decimal(
      Number.isFinite(p.desiredProfitPercent) ? p.desiredProfitPercent : 0
    ).div(100);

    const dSellingPrice = item.isValid
      ? ceilToStep(dExactTotalUnitCost.mul(new Decimal(1).plus(dProfitRatio)), safeRoundStep)
      : new Decimal(0);

    const dUnitProfit = dSellingPrice.minus(dExactTotalUnitCost);
    const dActualMarkupPct = dExactTotalUnitCost.gt(0)
      ? dUnitProfit.div(dExactTotalUnitCost).mul(100)
      : new Decimal(0);
    const dGrossMarginPct = dSellingPrice.gt(0)
      ? dUnitProfit.div(dSellingPrice).mul(100)
      : new Decimal(0);

    const dQty = new Decimal(item.monthlyQty);
    const dMonthlyDirect = item.dDirectUnitCost.mul(dQty);
    const dMonthlyOverheadExact = dExactOverheadPerUnit.mul(dQty);
    const dMonthlyOverheadRounded = dRoundedOverheadPerUnit.mul(dQty);
    const dMonthlyRevenue = dSellingPrice.mul(dQty);
    const dMonthlyProfit = dMonthlyRevenue.minus(dMonthlyDirect).minus(dMonthlyOverheadExact);

    if (item.isValid) {
      dAllocatedExactSum = dAllocatedExactSum.plus(dMonthlyOverheadExact);
      dAllocatedRoundedUnitsSum = dAllocatedRoundedUnitsSum.plus(dMonthlyOverheadRounded);
      dTotalMonthlyDirectCost = dTotalMonthlyDirectCost.plus(dMonthlyDirect);
      dTotalMonthlyRevenue = dTotalMonthlyRevenue.plus(dMonthlyRevenue);
      dTotalMonthlyProfit = dTotalMonthlyProfit.plus(dMonthlyProfit);
    }

    return {
      id: p.id,
      name: p.name,
      bomLines: item.bomLines,
      missingMaterials: item.missingMaterials,
      materialsCost: item.dMaterialsCost.toNumber(),
      laborCost: Math.max(0, Number.isFinite(p.laborCost) ? p.laborCost : 0),
      packagingCost: Math.max(0, Number.isFinite(p.packagingCost) ? p.packagingCost : 0),
      otherDirectCost: Math.max(0, Number.isFinite(p.otherDirectCost) ? p.otherDirectCost : 0),
      directUnitCost: item.dDirectUnitCost.toNumber(),
      monthlyQty: item.monthlyQty,
      desiredProfitPercent: p.desiredProfitPercent,
      exactOverheadPerUnit: dExactOverheadPerUnit.toNumber(),
      roundedOverheadPerUnit: dRoundedOverheadPerUnit.toNumber(),
      exactTotalUnitCost: dExactTotalUnitCost.toNumber(),
      roundedTotalUnitCost: dRoundedTotalUnitCost.toNumber(),
      sellingPrice: dSellingPrice.toNumber(),
      unitProfit: dUnitProfit.toNumber(),
      actualMarkupPercent: dActualMarkupPct.toNumber(),
      grossMarginPercent: dGrossMarginPct.toNumber(),
      monthlyRevenue: dMonthlyRevenue.toNumber(),
      monthlyDirectCost: dMonthlyDirect.toNumber(),
      monthlyAllocatedOverhead: dMonthlyOverheadExact.toNumber(),
      monthlyProfit: dMonthlyProfit.toNumber(),
      isValid: item.isValid,
      warnings: item.warnings
    };
  });

  const dTotalMonthlyCost = dTotalMonthlyDirectCost.plus(dAllocatedExactSum);
  const dExcelRoundingDrift = dAllocatedRoundedUnitsSum.minus(dTotalMonthlyOverhead);

  return {
    products,
    totalMonthlyOverhead: dTotalMonthlyOverhead.toNumber(),
    allocatedOverheadExact: dAllocatedExactSum.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber(),
    allocatedOverheadRoundedUnits: dAllocatedRoundedUnitsSum.toNumber(),
    excelRoundingDrift: dExcelRoundingDrift.toNumber(),
    totalMonthlyUnits: totalEnteredUnits,
    totalMonthlyDirectCost: dTotalMonthlyDirectCost.toNumber(),
    totalMonthlyCost: dTotalMonthlyCost.toNumber(),
    totalMonthlyRevenue: dTotalMonthlyRevenue.toNumber(),
    totalMonthlyProfit: dTotalMonthlyProfit.toNumber(),
    duplicateMaterialNames,
    warnings
  };
}
