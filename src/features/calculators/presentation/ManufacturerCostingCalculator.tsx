/**
 * ماشین‌حساب «بهای تمام‌شدهٔ تولیدکننده (BOM + دستمزد + سربار کارگاه)» — گام نهم در گروه کسب‌وکار.
 * مطابق اکسل «بهای تمام شده-تولید کننده.xlsx» با تمام اصلاحات لوپ نقد:
 *   - بانک نامحدود مواد اولیه (افزودن/ویرایش/حذف آنی با به‌روزرسانی خودکار همه محصولات)
 *   - هزینه‌های ثابت ماهانه و انتخاب ۳ روش تقسیم سربار (نسبت هزینه مستقیم، مساوی برای هر عدد، حالت تخمینی کارگاه)
 *   - محصولات نامحدود با جدول فرمول ساخت (BOM)، دستمزد، بسته‌بندی، تیراژ ماهانه و سود دلخواه
 *   - تمام ارقام با اعداد فارسی (toFaDigits) + ذخیرهٔ خودکار در localStorage + چیدمان PWA موبایل و دسکتاپ
 */
import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Factory,
  Layers,
  Package,
  Plus,
  RotateCcw,
  Trash2,
  Wallet
} from 'lucide-react';
import { Surface } from '@/shared/components/ui/GlassCard';
import { Field, Input } from '@/shared/components/ui/Input';
import { Badge } from '@/shared/components/ui/Badge';
import { Button } from '@/shared/components/ui/Button';
import { Metric, MetricGrid } from '@/shared/components/ui/FinancialValue';
import { Notice } from '@/shared/components/ui/StateViews';
import { SegmentedControl } from '@/shared/components/ui/SegmentedControl';
import { cn } from '@/shared/lib/cn';
import { toEnDigits, toFaDigits } from '@/shared/utils/formatters';
import {
  DEFAULT_MANUFACTURER_MATERIALS,
  DEFAULT_MANUFACTURER_OVERHEAD_ITEMS,
  DEFAULT_MANUFACTURER_PRODUCTS,
  DEFAULT_MANUFACTURER_ROUND_STEP,
  evaluateManufacturerCosting,
  type ManufacturerMaterialInput,
  type ManufacturerOverheadItem,
  type ManufacturerProductInput,
  type OverheadAllocationMode
} from '@/features/calculators/domain';
import { ResultHero } from './StatCard';
import { numOr } from './parse';

const STORAGE_KEY = 'darino_manufacturer_costing_v1';

interface PersistedManufacturerCostingState {
  materials: ManufacturerMaterialInput[];
  overheadItems: ManufacturerOverheadItem[];
  products: ManufacturerProductInput[];
  allocationMode: OverheadAllocationMode;
  estimatedTotalMonthlyUnits: string;
  roundStep: number;
}

function groupFaDigits(raw: string): string {
  const en = toEnDigits(raw).replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '');
  if (en === '') return '';
  return toFaDigits(Number(en).toLocaleString('en-US'));
}

function groupFaDecimal(raw: string): string {
  const en = toEnDigits(raw)
    .replace(/[٫،/]/g, '.')
    .replace(/[^\d.]/g, '');
  const parts = en.split('.');
  const clean = parts.length > 1 ? `${parts[0]}.${parts.slice(1).join('')}` : en;
  return toFaDigits(clean);
}

const tomanExact = (v: number | null) =>
  v === null || !Number.isFinite(v) ? '—' : `${toFaDigits(Math.round(v).toLocaleString('en-US'))} تومان`;

const tomanSigned = (v: number | null) => {
  if (v === null || !Number.isFinite(v)) return '—';
  const rounded = Math.round(v);
  const absFa = toFaDigits(Math.abs(rounded).toLocaleString('en-US'));
  if (rounded > 0) return `+${absFa} تومان`;
  if (rounded < 0) return `-${absFa} تومان`;
  return '۰ تومان';
};

const faPct = (v: number | null, digits = 1) => {
  if (v === null || !Number.isFinite(v)) return '—';
  const rounded = Number(v.toFixed(digits));
  const absFa = toFaDigits(Math.abs(rounded).toLocaleString('en-US', { maximumFractionDigits: digits }));
  if (rounded < 0) return `\u2066-${absFa}٪\u2069`;
  return `${absFa}٪`;
};

function loadInitialState(): PersistedManufacturerCostingState {
  const fallback: PersistedManufacturerCostingState = {
    materials: DEFAULT_MANUFACTURER_MATERIALS,
    overheadItems: DEFAULT_MANUFACTURER_OVERHEAD_ITEMS,
    products: DEFAULT_MANUFACTURER_PRODUCTS,
    allocationMode: 'direct_cost_ratio',
    estimatedTotalMonthlyUnits: groupFaDigits('600'),
    roundStep: DEFAULT_MANUFACTURER_ROUND_STEP
  };
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedManufacturerCostingState>;
    if (!Array.isArray(parsed.materials) || !Array.isArray(parsed.overheadItems) || !Array.isArray(parsed.products)) {
      return fallback;
    }
    return {
      materials: parsed.materials,
      overheadItems: parsed.overheadItems,
      products: parsed.products,
      allocationMode:
        parsed.allocationMode === 'equal_per_unit' ||
        parsed.allocationMode === 'estimated_total_units' ||
        parsed.allocationMode === 'direct_cost_ratio'
          ? parsed.allocationMode
          : fallback.allocationMode,
      estimatedTotalMonthlyUnits:
        typeof parsed.estimatedTotalMonthlyUnits === 'string'
          ? parsed.estimatedTotalMonthlyUnits
          : fallback.estimatedTotalMonthlyUnits,
      roundStep: typeof parsed.roundStep === 'number' ? parsed.roundStep : fallback.roundStep
    };
  } catch {
    return fallback;
  }
}

export function ManufacturerCostingCalculator() {
  const initial = useMemo(() => loadInitialState(), []);
  const [materials, setMaterials] = useState<ManufacturerMaterialInput[]>(initial.materials);
  const [overheadItems, setOverheadItems] = useState<ManufacturerOverheadItem[]>(initial.overheadItems);
  const [products, setProducts] = useState<ManufacturerProductInput[]>(initial.products);
  const [allocationMode, setAllocationMode] = useState<OverheadAllocationMode>(initial.allocationMode);
  const [estimatedTotalMonthlyUnits, setEstimatedTotalMonthlyUnits] = useState<string>(
    initial.estimatedTotalMonthlyUnits
  );
  const [roundStep, setRoundStep] = useState<number>(initial.roundStep);

  const [showMaterialsSection, setShowMaterialsSection] = useState(false);
  const [showOverheadSection, setShowOverheadSection] = useState(false);
  const [expandedProductIds, setExpandedProductIds] = useState<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    if (initial.products[0]) map[initial.products[0].id] = true;
    return map;
  });

  // فرم افزودن ماده اولیه
  const [newMatName, setNewMatName] = useState('');
  const [newMatUnit, setNewMatUnit] = useState('عدد');
  const [newMatPrice, setNewMatPrice] = useState('');

  // فرم افزودن هزینه سربار
  const [newOvhName, setNewOvhName] = useState('');
  const [newOvhAmount, setNewOvhAmount] = useState('');

  // فرم افزودن محصول
  const [newProdName, setNewProdName] = useState('');

  useEffect(() => {
    try {
      const payload: PersistedManufacturerCostingState = {
        materials,
        overheadItems,
        products,
        allocationMode,
        estimatedTotalMonthlyUnits,
        roundStep
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // نادیده گرفتن خطای ذخیره
    }
  }, [materials, overheadItems, products, allocationMode, estimatedTotalMonthlyUnits, roundStep]);

  const result = useMemo(
    () =>
      evaluateManufacturerCosting({
        materials,
        overheadItems,
        products,
        allocationMode,
        estimatedTotalMonthlyUnits: numOr(estimatedTotalMonthlyUnits),
        roundStep
      }),
    [materials, overheadItems, products, allocationMode, estimatedTotalMonthlyUnits, roundStep]
  );

  function handleResetSample() {
    setMaterials(DEFAULT_MANUFACTURER_MATERIALS);
    setOverheadItems(DEFAULT_MANUFACTURER_OVERHEAD_ITEMS);
    setProducts(DEFAULT_MANUFACTURER_PRODUCTS);
    setAllocationMode('direct_cost_ratio');
    setEstimatedTotalMonthlyUnits(groupFaDigits('600'));
    setRoundStep(DEFAULT_MANUFACTURER_ROUND_STEP);
    setExpandedProductIds({ [DEFAULT_MANUFACTURER_PRODUCTS[0].id]: true });
  }

  function handleAddMaterial(e: React.FormEvent) {
    e.preventDefault();
    if (!newMatName.trim()) return;
    setMaterials((prev) => [
      ...prev,
      {
        id: `mat-${Date.now()}`,
        name: newMatName.trim(),
        unit: newMatUnit.trim() || 'عدد',
        unitPrice: numOr(newMatPrice)
      }
    ]);
    setNewMatName('');
    setNewMatUnit('عدد');
    setNewMatPrice('');
  }

  function handleUpdateMaterial(id: string, patch: Partial<ManufacturerMaterialInput>) {
    setMaterials((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  }

  function handleDeleteMaterial(id: string) {
    setMaterials((prev) => prev.filter((m) => m.id !== id));
  }

  function handleAddOverhead(e: React.FormEvent) {
    e.preventDefault();
    if (!newOvhName.trim()) return;
    setOverheadItems((prev) => [
      ...prev,
      {
        id: `ovh-${Date.now()}`,
        name: newOvhName.trim(),
        monthlyAmount: numOr(newOvhAmount)
      }
    ]);
    setNewOvhName('');
    setNewOvhAmount('');
  }

  function handleUpdateOverhead(id: string, patch: Partial<ManufacturerOverheadItem>) {
    setOverheadItems((prev) => prev.map((o) => (o.id === id ? { ...o, ...patch } : o)));
  }

  function handleDeleteOverhead(id: string) {
    setOverheadItems((prev) => prev.filter((o) => o.id !== id));
  }

  function handleAddProduct(e: React.FormEvent) {
    e.preventDefault();
    const title = newProdName.trim();
    if (!title) return;
    const id = `prod-${Date.now()}`;
    const defaultMat = materials[0]?.name ?? '';
    setProducts((prev) => [
      ...prev,
      {
        id,
        name: title,
        bom: defaultMat ? [{ id: `bom-${Date.now()}`, materialName: defaultMat, quantity: 1 }] : [],
        laborCost: 0,
        packagingCost: 0,
        otherDirectCost: 0,
        monthlyQty: 100,
        desiredProfitPercent: 30
      }
    ]);
    setNewProdName('');
    setExpandedProductIds((prev) => ({ ...prev, [id]: true }));
  }

  function handleUpdateProduct(id: string, patch: Partial<ManufacturerProductInput>) {
    setProducts((prev) => prev.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  }

  function handleDeleteProduct(id: string) {
    setProducts((prev) => prev.filter((p) => p.id !== id));
  }

  function handleAddBomLine(productId: string) {
    const defaultMat = materials[0]?.name ?? '';
    setProducts((prev) =>
      prev.map((p) =>
        p.id === productId
          ? {
              ...p,
              bom: [...p.bom, { id: `bom-${Date.now()}-${Math.random()}`, materialName: defaultMat, quantity: 1 }]
            }
          : p
      )
    );
  }

  function handleUpdateBomLine(
    productId: string,
    lineId: string,
    patch: { materialName?: string; quantity?: number }
  ) {
    setProducts((prev) =>
      prev.map((p) =>
        p.id === productId
          ? {
              ...p,
              bom: p.bom.map((b) => (b.id === lineId ? { ...b, ...patch } : b))
            }
          : p
      )
    );
  }

  function handleDeleteBomLine(productId: string, lineId: string) {
    setProducts((prev) =>
      prev.map((p) =>
        p.id === productId
          ? {
              ...p,
              bom: p.bom.filter((b) => b.id !== lineId)
            }
          : p
      )
    );
  }

  return (
    <div className="space-y-4">
      {/* نوار معرفی و کنترل‌ها */}
      <Surface className="space-y-3.5 rounded-2xl border border-white/85 bg-card/90 shadow-[0_1px_12px_rgba(15,23,42,0.04)] dark:border-white/10 dark:bg-card/80 p-3.5 sm:p-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-ink sm:text-sm">
              بهای تمام‌شده تولیدکننده (مواد اولیه + دستمزد + هزینه‌های ثابت کارگاه)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="گام رند کردن قیمت فروش"
              value={roundStep}
              onChange={(e) => setRoundStep(Number(e.target.value))}
              className="h-9 rounded-xl border border-divider bg-surface-2/60 px-3 text-xs font-semibold text-ink outline-none transition focus:border-accent"
            >
              <option value={1000}>رند به {toFaDigits('1,000')} تومان</option>
              <option value={5000}>رند به {toFaDigits('5,000')} تومان</option>
              <option value={10000}>رند به {toFaDigits('10,000')} تومان</option>
              <option value={50000}>رند به {toFaDigits('50,000')} تومان</option>
              <option value={1}>بدون رند کردن</option>
            </select>
            <Button type="button" variant="outline" size="sm" onClick={handleResetSample}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden />
              بازنشانی به نمونه
            </Button>
          </div>
        </div>

        {/* روش تقسیم سربار */}
        <div className="flex flex-col gap-3 border-t border-divider/60 pt-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-1.5">
            <p className="text-xs font-bold text-muted">هزینه‌های ثابت ماهانه (سربار) چطور بین محصولات تقسیم شود؟</p>
            <SegmentedControl<OverheadAllocationMode>
              label="روش تقسیم هزینه‌های ثابت"
              size="sm"
              value={allocationMode}
              onChange={setAllocationMode}
              options={[
                { value: 'direct_cost_ratio', label: 'به نسبت هزینه مستقیم (پیشنهادی)' },
                { value: 'equal_per_unit', label: 'مساوی برای هر عدد' },
                { value: 'estimated_total_units', label: 'بر اساس تیراژ کل تخمینی کارگاه' }
              ]}
            />
          </div>

          {allocationMode === 'estimated_total_units' && (
            <div className="sm:w-64">
              <Field label="تیراژ کل تخمینی کارگاه در ماه">
                <Input
                  dir="ltr"
                  inputMode="numeric"
                  value={estimatedTotalMonthlyUnits}
                  onChange={(e) => setEstimatedTotalMonthlyUnits(groupFaDigits(e.target.value))}
                  suffix="عدد"
                />
              </Field>
            </div>
          )}
        </div>
      </Surface>

      {/* خلاصه KPI کارگاه */}
      <ResultHero
        label="سود خالص ماهانهٔ کل کارگاه (در قیمت پیشنهادی)"
        value={
          <span className={cn(
              'num-ltr',
              result.totalMonthlyProfit >= 0 ? 'text-positive' : 'text-negative'
            )}><span dir="rtl" className="persian-amount inline-flex items-baseline gap-1 whitespace-nowrap"><bdi dir="ltr" className="num-ltr">{tomanSigned(result.totalMonthlyProfit).replace(/ تومان$/, '')}</bdi>{tomanSigned(result.totalMonthlyProfit).endsWith(' تومان') && <span className="text-[0.76em] font-medium opacity-80">تومان</span>}</span></span>
        }
        sub={
          <>
            فروش ماهانه:{' '}
            <span className="font-bold text-ink">{tomanExact(result.totalMonthlyRevenue)}</span> برای{' '}
            <span className="font-bold text-ink">
              {toFaDigits(result.totalMonthlyUnits.toLocaleString('en-US'))} عدد
            </span>{' '}
            تولید در{' '}
            <span className="font-bold text-ink">{toFaDigits(result.products.length)} محصول</span>
          </>
        }
      >
        <MetricGrid cols={4} className="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          <Metric
            label="هزینه ثابت ماهانه (سربار)"
            value={tomanExact(result.totalMonthlyOverhead)}
            sub={`هزینه ثابت تقسیم‌شده دقیق: ${tomanExact(result.allocatedOverheadExact)}`}
          />
          <Metric
            label="هزینه مستقیم کل تولید ماهانه"
            value={tomanExact(result.totalMonthlyDirectCost)}
            sub="مواد اولیه + دستمزد + بسته‌بندی"
          />
          <Metric
            label="بهای تمام‌شده کل ماهانه"
            value={tomanExact(result.totalMonthlyCost)}
            sub="هزینه مستقیم + سهم هزینه ثابت"
          />
          <Metric
            label="دقت تقسیم هزینه‌های ثابت"
            value={
              result.excelRoundingDrift !== 0 ? (
                <Badge tone="brand" className="max-w-full whitespace-normal text-start leading-snug">
                  اصلاح رند: {toFaDigits(Math.abs(result.excelRoundingDrift).toLocaleString('en-US'))} تومان
                </Badge>
              ) : (
                <Badge tone="gain">دقیق ۱۰۰٪</Badge>
              )
            }
            sub="محاسبه دقیق بدون خطای رند کردن"
          />
        </MetricGrid>
      </ResultHero>

      {result.warnings.map((w, idx) => (
        <Notice key={idx} tone="warn">
          {w}
        </Notice>
      ))}

      {/* بخش ۱ و ۲: بانک مواد اولیه و هزینه‌های ثابت ماهانه (باز/بسته‌شونده) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* بانک مواد اولیه */}
        <Surface className="space-y-3 rounded-2xl border border-white/85 bg-card/90 shadow-[0_1px_12px_rgba(15,23,42,0.04)] dark:border-white/10 dark:bg-card/80 p-4">
          <button
            type="button"
            onClick={() => setShowMaterialsSection((v) => !v)}
            className="flex w-full items-center justify-between text-right"
          >
            <span className="flex items-center gap-2 text-sm font-bold text-ink">
              <Layers className="h-4 w-4 text-accent" aria-hidden />
              بانک مواد اولیه ({toFaDigits(materials.length)} قلم)
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent">
              {showMaterialsSection ? 'بستن لیست' : 'مشاهده و ویرایش قیمت‌ها'}
              {showMaterialsSection ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </span>
          </button>

          {showMaterialsSection && (
            <div className="space-y-3 border-t border-divider/60 pt-3">
              <div className="max-h-72 space-y-2 overflow-y-auto pe-1">
                {materials.map((mat) => (
                  <div
                    key={mat.id}
                    className="grid grid-cols-1 items-center gap-2 rounded-xl border border-divider/70 bg-surface-2/30 p-2.5 text-xs sm:grid-cols-12 sm:p-2"
                  >
                    <div className="sm:col-span-5">
                      <Input
                        value={mat.name}
                        aria-label="نام ماده اولیه"
                        onChange={(e) => handleUpdateMaterial(mat.id, { name: e.target.value })}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <Input
                        value={mat.unit}
                        aria-label="واحد"
                        onChange={(e) => handleUpdateMaterial(mat.id, { unit: e.target.value })}
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <Input
                        dir="ltr"
                        inputMode="numeric"
                        aria-label="قیمت واحد"
                        value={groupFaDigits(String(mat.unitPrice))}
                        onChange={(e) => handleUpdateMaterial(mat.id, { unitPrice: numOr(e.target.value) })}
                        suffix="تومان"
                      />
                    </div>
                    <div className="flex justify-end sm:col-span-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        title="حذف ماده اولیه"
                        onClick={() => handleDeleteMaterial(mat.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-negative" aria-hidden />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              <form onSubmit={handleAddMaterial} className="grid grid-cols-1 items-end gap-2 border-t border-divider/60 pt-2.5 sm:grid-cols-12">
                <div className="sm:col-span-5">
                  <Field label="ماده جدید">
                    <Input
                      value={newMatName}
                      placeholder="مثلاً چرم"
                      onChange={(e) => setNewMatName(e.target.value)}
                      required
                    />
                  </Field>
                </div>
                <div className="sm:col-span-2">
                  <Field label="واحد">
                    <Input value={newMatUnit} onChange={(e) => setNewMatUnit(e.target.value)} />
                  </Field>
                </div>
                <div className="sm:col-span-3">
                  <Field label="قیمت واحد">
                    <Input
                      dir="ltr"
                      inputMode="numeric"
                      value={newMatPrice}
                      placeholder="۰"
                      onChange={(e) => setNewMatPrice(groupFaDigits(e.target.value))}
                    />
                  </Field>
                </div>
                <div className="sm:col-span-2">
                  <Button type="submit" variant="primary" size="sm" className="w-full">
                    <Plus className="h-3.5 w-3.5" aria-hidden />
                  </Button>
                </div>
              </form>
            </div>
          )}
        </Surface>

        {/* هزینه‌های ثابت ماهانه (سربار) */}
        <Surface className="space-y-3 rounded-2xl border border-white/85 bg-card/90 shadow-[0_1px_12px_rgba(15,23,42,0.04)] dark:border-white/10 dark:bg-card/80 p-4">
          <button
            type="button"
            onClick={() => setShowOverheadSection((v) => !v)}
            className="flex w-full items-center justify-between text-right"
          >
            <span className="flex items-center gap-2 text-sm font-bold text-ink">
              <Wallet className="h-4 w-4 text-accent" aria-hidden />
              هزینه‌های ثابت ماهانه ({tomanExact(result.totalMonthlyOverhead)})
            </span>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent">
              {showOverheadSection ? 'بستن لیست' : 'مشاهده و ویرایش هزینه‌های ثابت'}
              {showOverheadSection ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </span>
          </button>

          {showOverheadSection && (
            <div className="space-y-3 border-t border-divider/60 pt-3">
              <div className="max-h-72 space-y-2 overflow-y-auto pe-1">
                {overheadItems.map((ovh) => (
                  <div
                    key={ovh.id}
                    className="grid grid-cols-1 items-center gap-2 rounded-xl border border-divider/70 bg-surface-2/30 p-2.5 text-xs sm:grid-cols-12 sm:p-2"
                  >
                    <div className="sm:col-span-6">
                      <Input
                        value={ovh.name}
                        aria-label="عنوان هزینه ماهانه"
                        onChange={(e) => handleUpdateOverhead(ovh.id, { name: e.target.value })}
                      />
                    </div>
                    <div className="sm:col-span-5">
                      <Input
                        dir="ltr"
                        inputMode="numeric"
                        aria-label="مبلغ ماهانه"
                        value={groupFaDigits(String(ovh.monthlyAmount))}
                        onChange={(e) => handleUpdateOverhead(ovh.id, { monthlyAmount: numOr(e.target.value) })}
                        suffix="تومان"
                      />
                    </div>
                    <div className="flex justify-end sm:col-span-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        title="حذف هزینه"
                        onClick={() => handleDeleteOverhead(ovh.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-negative" aria-hidden />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              <form onSubmit={handleAddOverhead} className="grid grid-cols-1 items-end gap-2 border-t border-divider/60 pt-2.5 sm:grid-cols-12">
                <div className="sm:col-span-6">
                  <Field label="عنوان هزینه جدید">
                    <Input
                      value={newOvhName}
                      placeholder="مثلاً بیمه یا مالیات ثابت"
                      onChange={(e) => setNewOvhName(e.target.value)}
                      required
                    />
                  </Field>
                </div>
                <div className="sm:col-span-4">
                  <Field label="مبلغ ماهانه">
                    <Input
                      dir="ltr"
                      inputMode="numeric"
                      value={newOvhAmount}
                      placeholder="۰"
                      onChange={(e) => setNewOvhAmount(groupFaDigits(e.target.value))}
                    />
                  </Field>
                </div>
                <div className="sm:col-span-2">
                  <Button type="submit" variant="primary" size="sm" className="w-full">
                    <Plus className="h-3.5 w-3.5" aria-hidden />
                  </Button>
                </div>
              </form>
            </div>
          )}
        </Surface>
      </div>

      {/* بخش ۳: محصولات و فرمول ساخت (BOM) */}
      <Surface className="space-y-4 rounded-2xl border border-white/85 bg-card/90 shadow-[0_1px_12px_rgba(15,23,42,0.04)] dark:border-white/10 dark:bg-card/80 p-4 md:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="flex min-w-0 items-center gap-2 text-sm font-extrabold leading-snug text-ink [&_svg]:shrink-0">
            <Factory className="h-4 w-4 text-accent" aria-hidden />
            محصولات و فرمول ساخت ({toFaDigits(products.length)} محصول)
          </h3>

          <form onSubmit={handleAddProduct} className="flex items-center gap-2">
            <Input
              value={newProdName}
              placeholder="نام محصول جدید..."
              className="sm:w-52"
              onChange={(e) => setNewProdName(e.target.value)}
            />
            <Button type="submit" variant="primary" size="sm">
              <Plus className="h-3.5 w-3.5" aria-hidden />
              افزودن محصول
            </Button>
          </form>
        </div>

        <div className="space-y-3">
          {products.map((prod, idx) => {
            const resProd = result.products[idx];
            const isOpen = Boolean(expandedProductIds[prod.id]);

            return (
              <div
                key={prod.id}
                className="overflow-hidden rounded-2xl border border-divider/80 bg-surface-2/25"
              >
                {/* هدر محصول */}
                <div className="flex flex-col gap-2.5 p-3.5 sm:flex-row sm:items-center sm:justify-between">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedProductIds((prev) => ({ ...prev, [prod.id]: !prev[prod.id] }))
                    }
                    className="flex flex-1 items-center gap-2.5 text-right"
                  >
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-xs font-extrabold text-accent">
                      {toFaDigits(idx + 1)}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold text-ink">{prod.name || 'محصول بدون نام'}</p>
                      <p className="mt-0.5 text-xs text-muted">
                        تیراژ: {toFaDigits(prod.monthlyQty.toLocaleString('en-US'))} عدد · بهای تمام‌شده واحد:{' '}
                        <span className="font-bold text-ink">{tomanExact(resProd?.roundedTotalUnitCost ?? 0)}</span>
                      </p>
                    </div>
                  </button>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="rounded-xl bg-accent/10 px-3 py-1.5 text-xs">
                      <span className="text-muted">قیمت فروش پیشنهادی: </span>
                      <span className="font-extrabold text-accent">
                        {tomanExact(resProd?.sellingPrice ?? 0)}
                      </span>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setExpandedProductIds((prev) => ({ ...prev, [prod.id]: !prev[prod.id] }))
                      }
                    >
                      {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      title="حذف محصول"
                      onClick={() => handleDeleteProduct(prod.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-negative" aria-hidden />
                    </Button>
                  </div>
                </div>

                {/* بدنه بازشونده محصول */}
                {isOpen && resProd && (
                  <div className="space-y-4 border-t border-divider/60 bg-card/40 p-3.5 sm:p-4">
                    {resProd.warnings.map((w, wIdx) => (
                      <Notice key={wIdx} tone="warn">
                        {w}
                      </Notice>
                    ))}

                    {/* مشخصات عددی محصول */}
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
                      <Field label="نام محصول">
                        <Input
                          value={prod.name}
                          onChange={(e) => handleUpdateProduct(prod.id, { name: e.target.value })}
                        />
                      </Field>
                      <Field label="دستمزد مستقیم (واحد)">
                        <Input
                          dir="ltr"
                          inputMode="numeric"
                          value={groupFaDigits(String(prod.laborCost))}
                          onChange={(e) => handleUpdateProduct(prod.id, { laborCost: numOr(e.target.value) })}
                          suffix="تومان"
                        />
                      </Field>
                      <Field label="بسته‌بندی (واحد)">
                        <Input
                          dir="ltr"
                          inputMode="numeric"
                          value={groupFaDigits(String(prod.packagingCost))}
                          onChange={(e) => handleUpdateProduct(prod.id, { packagingCost: numOr(e.target.value) })}
                          suffix="تومان"
                        />
                      </Field>
                      <Field label="سایر هزینه‌های مستقیم">
                        <Input
                          dir="ltr"
                          inputMode="numeric"
                          value={groupFaDigits(String(prod.otherDirectCost))}
                          onChange={(e) => handleUpdateProduct(prod.id, { otherDirectCost: numOr(e.target.value) })}
                          suffix="تومان"
                        />
                      </Field>
                      <Field label="تیراژ تولید ماهانه">
                        <Input
                          dir="ltr"
                          inputMode="numeric"
                          value={groupFaDigits(String(prod.monthlyQty))}
                          onChange={(e) => handleUpdateProduct(prod.id, { monthlyQty: numOr(e.target.value) })}
                          suffix="عدد"
                        />
                      </Field>
                      <Field label="درصد سود روی هزینه (Markup)">
                        <Input
                          dir="ltr"
                          inputMode="decimal"
                          value={groupFaDecimal(String(prod.desiredProfitPercent))}
                          onChange={(e) =>
                            handleUpdateProduct(prod.id, { desiredProfitPercent: numOr(e.target.value) })
                          }
                          suffix="٪"
                        />
                      </Field>
                    </div>

                    {/* جدول BOM مواد اولیه محصول */}
                    <div className="space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-bold text-ink">
                          مواد اولیه مصرفی در هر واحد ({tomanExact(resProd.materialsCost)})
                        </p>
                        <Button type="button" variant="outline" size="sm" onClick={() => handleAddBomLine(prod.id)}>
                          <Plus className="h-3.5 w-3.5" aria-hidden />
                          افزودن ماده به فرمول
                        </Button>
                      </div>

                      <div className="space-y-2">
                        {prod.bom.map((line, lIdx) => {
                          const lineRes = resProd.bomLines[lIdx];
                          return (
                            <div
                              key={line.id}
                              className="grid grid-cols-1 items-center gap-2 rounded-xl border border-divider/60 bg-surface-2/30 p-2.5 text-xs sm:grid-cols-12 sm:p-2"
                            >
                              <div className="sm:col-span-5">
                                <select
                                  aria-label="انتخاب ماده اولیه"
                                  value={line.materialName}
                                  onChange={(e) =>
                                    handleUpdateBomLine(prod.id, line.id, { materialName: e.target.value })
                                  }
                                  className="h-9 w-full rounded-xl border border-divider bg-card px-2.5 text-xs font-semibold text-ink outline-none focus:border-accent"
                                >
                                  {!materials.some((m) => m.name === line.materialName) && line.materialName && (
                                    <option value={line.materialName}>{line.materialName} (ناموجود)</option>
                                  )}
                                  {materials.map((m) => (
                                    <option key={m.id} value={m.name}>
                                      {m.name} ({m.unit} - {tomanExact(m.unitPrice)})
                                    </option>
                                  ))}
                                </select>
                              </div>
                              <div className="sm:col-span-3">
                                <Input
                                  dir="ltr"
                                  inputMode="decimal"
                                  aria-label="مقدار مصرف"
                                  value={groupFaDecimal(String(line.quantity))}
                                  onChange={(e) =>
                                    handleUpdateBomLine(prod.id, line.id, { quantity: numOr(e.target.value) })
                                  }
                                  suffix={lineRes?.unit ?? ''}
                                />
                              </div>
                              <div className="flex items-center justify-between text-start font-bold text-ink sm:col-span-3 sm:justify-end sm:text-left">
                                {lineRes?.found ? (
                                  tomanExact(lineRes.lineCost)
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-negative">
                                    <AlertTriangle className="h-3.5 w-3.5" />
                                    ناموجود
                                  </span>
                                )}
                              </div>
                              <div className="col-span-1 flex justify-end">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleDeleteBomLine(prod.id, line.id)}
                                >
                                  <Trash2 className="h-3.5 w-3.5 text-negative" aria-hidden />
                                </Button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* خروجی‌های دقیق محصول */}
                    <MetricGrid cols={4} className="grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
                      <Metric
                        label="هزینه مستقیم هر واحد"
                        value={tomanExact(resProd.directUnitCost)}
                        sub={`مواد: ${tomanExact(resProd.materialsCost)}`}
                      />
                      <Metric
                        label="سهم هزینه ثابت هر عدد (سربار)"
                        value={tomanExact(resProd.roundedOverheadPerUnit)}
                        sub={`سهم ماهانه: ${tomanExact(resProd.monthlyAllocatedOverhead)}`}
                      />
                      <Metric
                        label="بهای تمام‌شده کل هر واحد"
                        value={tomanExact(resProd.roundedTotalUnitCost)}
                        sub={`سود واقعی روی هزینه (Markup): ${faPct(resProd.actualMarkupPercent, 1)}`}
                      />
                      <Metric
                        label="سود هر عدد و حاشیه سود فروش (Margin)"
                        value={
                          <span className="num-ltr text-positive"><span dir="rtl" className="persian-amount inline-flex items-baseline gap-1 whitespace-nowrap"><bdi dir="ltr" className="num-ltr">{tomanSigned(resProd.unitProfit).replace(/ تومان$/, '')}</bdi>{tomanSigned(resProd.unitProfit).endsWith(' تومان') && <span className="text-[0.76em] font-medium opacity-80">تومان</span>}</span></span>
                        }
                        sub={`حاشیه سود فروش (Margin): ${faPct(resProd.grossMarginPercent, 1)}`}
                      />
                    </MetricGrid>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Surface>

      {/* بخش ۴: جدول خلاصه مقایسه همه محصولات */}
      {result.products.length > 0 && (
        <Surface className="space-y-3 rounded-2xl border border-white/85 bg-card/90 shadow-[0_1px_12px_rgba(15,23,42,0.04)] dark:border-white/10 dark:bg-card/80 p-4 md:p-5">
          <h3 className="flex min-w-0 items-center gap-2 text-sm font-extrabold leading-snug text-ink [&_svg]:shrink-0">
            <Package className="h-4 w-4 text-accent" aria-hidden />
            خلاصه بهای تمام‌شده و سودآوری محصولات ({toFaDigits(result.products.length)})
          </h3>

          {/* موبایل */}
          <ul className="space-y-2.5 md:hidden">
            {result.products.map((p) => (
              <li key={p.id} className="space-y-2 rounded-xl border border-divider/80 bg-surface-2/30 p-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-ink">{p.name}</span>
                  <Badge tone="neutral">{toFaDigits(p.monthlyQty.toLocaleString('en-US'))} عدد/ماه</Badge>
                </div>
                <div className="grid grid-cols-2 gap-2 border-t border-divider/50 pt-2 text-xs">
                  <div>
                    <p className="text-muted">هزینه مستقیم</p>
                    <p className="font-semibold text-ink">{tomanExact(p.directUnitCost)}</p>
                  </div>
                  <div>
                    <p className="text-muted">سهم هزینه ثابت</p>
                    <p className="font-semibold text-ink">{tomanExact(p.roundedOverheadPerUnit)}</p>
                  </div>
                  <div>
                    <p className="text-muted">بهای تمام‌شده واحد</p>
                    <p className="font-bold text-ink">{tomanExact(p.roundedTotalUnitCost)}</p>
                  </div>
                  <div>
                    <p className="text-muted">قیمت فروش پیشنهادی</p>
                    <p className="font-extrabold text-accent">{tomanExact(p.sellingPrice)}</p>
                  </div>
                  <div className="col-span-2 flex items-center justify-between border-t border-divider/50 pt-1.5">
                    <span className="text-muted">سود خالص ماهانه:</span>
                    <span className={cn('num-ltr font-extrabold', p.monthlyProfit >= 0 ? 'text-positive' : 'text-negative')}><span dir="rtl" className="persian-amount inline-flex items-baseline gap-1 whitespace-nowrap"><bdi dir="ltr" className="num-ltr">{tomanSigned(p.monthlyProfit).replace(/ تومان$/, '')}</bdi>{tomanSigned(p.monthlyProfit).endsWith(' تومان') && <span className="text-[0.76em] font-medium opacity-80">تومان</span>}</span></span>
                  </div>
                </div>
              </li>
            ))}
          </ul>

          {/* دسکتاپ */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="border-b border-divider text-right text-xs font-bold text-muted">
                  <th className="py-2 pe-3">محصول</th>
                  <th className="py-2 pe-3">تیراژ ماهانه</th>
                  <th className="py-2 pe-3">هزینه مستقیم</th>
                  <th className="py-2 pe-3">سهم هزینه ثابت</th>
                  <th className="py-2 pe-3">بهای تمام‌شده واحد</th>
                  <th className="py-2 pe-3">قیمت فروش پیشنهادی</th>
                  <th className="py-2 pe-3">سود واحد / Margin</th>
                  <th className="py-2">سود ماهانه</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/60">
                {result.products.map((p) => (
                  <tr key={p.id} className="hover:bg-surface-2/30">
                    <td className="py-2.5 pe-3 font-bold text-ink">{p.name}</td>
                    <td className="py-2.5 pe-3 text-ink">{toFaDigits(p.monthlyQty.toLocaleString('en-US'))}</td>
                    <td className="py-2.5 pe-3 text-ink">{tomanExact(p.directUnitCost)}</td>
                    <td className="py-2.5 pe-3 text-muted">{tomanExact(p.roundedOverheadPerUnit)}</td>
                    <td className="py-2.5 pe-3 font-bold text-ink">{tomanExact(p.roundedTotalUnitCost)}</td>
                    <td className="py-2.5 pe-3 font-extrabold text-accent">{tomanExact(p.sellingPrice)}</td>
                    <td className="py-2.5 pe-3">
                      <span className="num-ltr font-bold text-positive"><span dir="rtl" className="persian-amount inline-flex items-baseline gap-1 whitespace-nowrap"><bdi dir="ltr" className="num-ltr">{tomanSigned(p.unitProfit).replace(/ تومان$/, '')}</bdi>{tomanSigned(p.unitProfit).endsWith(' تومان') && <span className="text-[0.76em] font-medium opacity-80">تومان</span>}</span></span>
                      <span className="ms-1 text-xs text-muted">({faPct(p.grossMarginPercent, 1)})</span>
                    </td>
                    <td className="py-2.5">
                      <span className={cn('num-ltr font-extrabold', p.monthlyProfit >= 0 ? 'text-positive' : 'text-negative')}><span dir="rtl" className="persian-amount inline-flex items-baseline gap-1 whitespace-nowrap"><bdi dir="ltr" className="num-ltr">{tomanSigned(p.monthlyProfit).replace(/ تومان$/, '')}</bdi>{tomanSigned(p.monthlyProfit).endsWith(' تومان') && <span className="text-[0.76em] font-medium opacity-80">تومان</span>}</span></span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Surface>
      )}
    </div>
  );
}
