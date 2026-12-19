/**
 * نمودارهای تعاملی و رنگی بخش «راهنمای حقوقی و مالیاتی تریدرها» با Chart.js
 * هماهنگ با فونت Vazirmatn FD، اعداد فارسی و تم روشن/تاریک دارینو.
 */
import { useEffect, useMemo, useState } from 'react';
import {
  ArcElement,
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Tooltip,
  type ChartOptions
} from 'chart.js';
import { Bar, Doughnut } from 'react-chartjs-2';
import { toFaDigits } from '@/shared/utils/formatters';
import {
  ATIYEH_ALLOCATION,
  FUND_RETURNS,
  REDEMPTION_SCENARIOS,
  TAX_RATE_COMPARISON,
  WORKFORCE_SLICES
} from '../domain/taxGuideData';

ChartJS.register(ArcElement, BarElement, CategoryScale, LinearScale, Tooltip, Legend);

const FONT_FAMILY = "'Vazirmatn FD', Vazirmatn, sans-serif";

function useIsDark(): boolean {
  const [dark, setDark] = useState(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : false
  );
  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    const obs = new MutationObserver(() => {
      setDark(document.documentElement.classList.contains('dark'));
    });
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);
  return dark;
}

/** نمودار دونات صفحه ۴: جایگاه تریدر در جمعیت در سن کار ایران */
export function WorkforceDoughnutChart() {
  const isDark = useIsDark();
  const data = useMemo(
    () => ({
      labels: WORKFORCE_SLICES.map((s) => s.label),
      datasets: [
        {
          data: WORKFORCE_SLICES.map((s) => s.percent),
          backgroundColor: WORKFORCE_SLICES.map((s) => s.color),
          borderColor: isDark ? '#10162A' : '#FFFFFF',
          borderWidth: 3,
          hoverOffset: 8
        }
      ]
    }),
    [isDark]
  );

  const options = useMemo<ChartOptions<'doughnut'>>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      cutout: '64%',
      plugins: {
        legend: { display: false },
        tooltip: {
          rtl: true,
          titleFont: { family: FONT_FAMILY, weight: 'bold', size: 12 },
          bodyFont: { family: FONT_FAMILY, size: 12 },
          callbacks: {
            label: (ctx) => {
              const slice = WORKFORCE_SLICES[ctx.dataIndex];
              return ` ${toFaDigits(slice.millions.toFixed(2))} میلیون نفر (${toFaDigits(slice.percent.toFixed(1))}٪)`;
            }
          }
        }
      }
    }),
    []
  );

  return (
    <div className="relative mx-auto h-56 w-56 sm:h-60 sm:w-60">
      <Doughnut data={data} options={options} />
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-[11px] font-semibold text-muted">جمعیت در سن کار</span>
        <span className="mt-0.5 text-xl font-extrabold text-ink">{toFaDigits('66.09')}</span>
        <span className="text-[11px] font-semibold text-muted">میلیون نفر</span>
      </div>
    </div>
  );
}

/** نمودار میله‌ای صفحه ۷: مقایسه حداکثر نرخ‌های مالیاتی ایران، آمریکا و آلمان */
export function TaxRatesBarChart() {
  const isDark = useIsDark();
  const gridColor = isDark ? 'rgba(160, 168, 192, 0.14)' : 'rgba(14, 21, 48, 0.08)';
  const tickColor = isDark ? '#A0A8C0' : '#5B6480';

  const data = useMemo(
    () => ({
      labels: TAX_RATE_COMPARISON.labels,
      datasets: [
        {
          label: 'ایران (قانون ۱۴۰۴)',
          data: TAX_RATE_COMPARISON.iran,
          backgroundColor: '#1E3A8A',
          borderRadius: 8,
          maxBarThickness: 46
        },
        {
          label: 'آمریکا (فدرال)',
          data: TAX_RATE_COMPARISON.usa,
          backgroundColor: '#06B6D4',
          borderRadius: 8,
          maxBarThickness: 46
        },
        {
          label: 'آلمان',
          data: TAX_RATE_COMPARISON.germany,
          backgroundColor: '#F59E0B',
          borderRadius: 8,
          maxBarThickness: 46
        }
      ]
    }),
    []
  );

  const options = useMemo<ChartOptions<'bar'>>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'top',
          rtl: true,
          labels: {
            color: tickColor,
            font: { family: FONT_FAMILY, weight: 'bold', size: 12 },
            usePointStyle: true,
            pointStyle: 'circle',
            padding: 16
          }
        },
        tooltip: {
          rtl: true,
          titleFont: { family: FONT_FAMILY, weight: 'bold', size: 12 },
          bodyFont: { family: FONT_FAMILY, size: 12 },
          callbacks: {
            label: (ctx) => {
              const v = ctx.parsed.y ?? 0;
              return ` ${ctx.dataset.label}: ${ctx.dataIndex === 0 && ctx.datasetIndex === 1 ? 'تا ' : ''}${toFaDigits(String(v))}٪`;
            }
          }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { color: tickColor, font: { family: FONT_FAMILY, weight: 'bold', size: 12 } }
        },
        y: {
          min: 0,
          max: 50,
          grid: { color: gridColor },
          ticks: {
            stepSize: 10,
            color: tickColor,
            font: { family: FONT_FAMILY, size: 11 },
            callback: (v) => `${toFaDigits(String(v))}٪`
          }
        }
      }
    }),
    [gridColor, tickColor]
  );

  return (
    <div className="h-64 w-full sm:h-72">
      <Bar data={data} options={options} />
    </div>
  );
}

/** نمودار میله‌ای افقی صفحه ۹: بازدهی اسمی در برابر واقعی تعدیل‌شده با تورم ۹۵٪ */
export function RealReturnBarChart({ useExactFisher }: { useExactFisher: boolean }) {
  const isDark = useIsDark();
  const gridColor = isDark ? 'rgba(160, 168, 192, 0.14)' : 'rgba(14, 21, 48, 0.08)';
  const tickColor = isDark ? '#E7EBF5' : '#0E1530';
  const mutedColor = isDark ? '#A0A8C0' : '#5B6480';

  const realValues = FUND_RETURNS.map((f) => (useExactFisher ? f.fisherRealPct : f.pdfRealPct));

  const data = useMemo(
    () => ({
      labels: FUND_RETURNS.map((f) => f.name),
      datasets: [
        {
          label: 'بازدهی اسمی سالانه (٪)',
          data: FUND_RETURNS.map((f) => f.nominalPct),
          backgroundColor: '#2E5BFF',
          borderRadius: 6,
          barThickness: 16
        },
        {
          label: useExactFisher ? 'بازدهی واقعی (تورم ۹۵٪)' : 'بازدهی واقعی (عدد PDF با تورم ۷۴.۵٪)',
          data: realValues,
          backgroundColor: realValues.map((v) => (v >= 0 ? '#0F9D6B' : '#E11D48')),
          borderRadius: 6,
          barThickness: 16
        }
      ]
    }),
    [realValues]
  );

  const options = useMemo<ChartOptions<'bar'>>(
    () => ({
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'top',
          rtl: true,
          labels: {
            color: mutedColor,
            font: { family: FONT_FAMILY, weight: 'bold', size: 12 },
            usePointStyle: true,
            pointStyle: 'circle',
            padding: 14
          }
        },
        tooltip: {
          rtl: true,
          titleFont: { family: FONT_FAMILY, weight: 'bold', size: 12 },
          bodyFont: { family: FONT_FAMILY, size: 12 },
          callbacks: {
            label: (ctx) => {
              const v = ctx.parsed.x ?? 0;
              const prefix = v > 0 ? '+' : '';
              return ` ${ctx.dataset.label}: ${prefix}${toFaDigits(v.toFixed(1))}٪`;
            }
          }
        }
      },
      scales: {
        x: {
          min: -40,
          max: 190,
          grid: { color: gridColor },
          ticks: {
            color: mutedColor,
            font: { family: FONT_FAMILY, size: 11 },
            callback: (v) => {
              const num = Number(v);
              return `${num > 0 ? '+' : ''}${toFaDigits(String(num))}٪`;
            }
          }
        },
        y: {
          grid: { display: false },
          ticks: { color: tickColor, font: { family: FONT_FAMILY, weight: 'bold', size: 12 } }
        }
      }
    }),
    [gridColor, mutedColor, tickColor]
  );

  return (
    <div className="h-72 w-full sm:h-80">
      <Bar data={data} options={options} />
    </div>
  );
}

/** نمودار دونات صفحه ۱۰: ترکیب دارایی صندوق بازنشستگی آتیه مفید */
export function AtiyehAllocationDoughnutChart() {
  const isDark = useIsDark();
  const data = useMemo(
    () => ({
      labels: ATIYEH_ALLOCATION.map((s) => s.label),
      datasets: [
        {
          data: ATIYEH_ALLOCATION.map((s) => s.percent),
          backgroundColor: ATIYEH_ALLOCATION.map((s) => s.color),
          borderColor: isDark ? '#10162A' : '#FFFFFF',
          borderWidth: 3,
          hoverOffset: 8
        }
      ]
    }),
    [isDark]
  );

  const options = useMemo<ChartOptions<'doughnut'>>(
    () => ({
      responsive: true,
      maintainAspectRatio: false,
      cutout: '62%',
      plugins: {
        legend: { display: false },
        tooltip: {
          rtl: true,
          titleFont: { family: FONT_FAMILY, weight: 'bold', size: 12 },
          bodyFont: { family: FONT_FAMILY, size: 12 },
          callbacks: {
            label: (ctx) => ` ${toFaDigits(String(ctx.parsed))}٪`
          }
        }
      }
    }),
    []
  );

  return (
    <div className="relative mx-auto h-56 w-56 sm:h-60 sm:w-60">
      <Doughnut data={data} options={options} />
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
        <span className="text-[11px] font-semibold text-muted">صندوق آتیه مفید</span>
        <span className="mt-0.5 text-lg font-extrabold text-ink">صدور و ابطال</span>
        <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">مالیات ۰٪</span>
      </div>
    </div>
  );
}

/** نمودار پشته‌ای افقی صفحه ۱۱: شبیه‌سازی برداشت ۱۰۰ میلیون تومانی */
export function RedemptionStackedBarChart() {
  const isDark = useIsDark();
  const gridColor = isDark ? 'rgba(160, 168, 192, 0.14)' : 'rgba(14, 21, 48, 0.08)';
  const tickColor = isDark ? '#E7EBF5' : '#0E1530';
  const mutedColor = isDark ? '#A0A8C0' : '#5B6480';

  const data = useMemo(
    () => ({
      labels: REDEMPTION_SCENARIOS.map((s) => s.label),
      datasets: [
        {
          label: 'عایدی سرمایه تحقق‌یافته (درآمد معاف)',
          data: REDEMPTION_SCENARIOS.map((s) => s.gainShare),
          backgroundColor: '#0F9D6B',
          borderRadius: 6,
          barThickness: 28
        },
        {
          label: 'استرداد اصل سرمایه (درآمد نیست)',
          data: REDEMPTION_SCENARIOS.map((s) => s.principalShare),
          backgroundColor: isDark ? '#475569' : '#64748B',
          borderRadius: 6,
          barThickness: 28
        }
      ]
    }),
    [isDark]
  );

  const options = useMemo<ChartOptions<'bar'>>(
    () => ({
      indexAxis: 'y',
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: {
          position: 'top',
          rtl: true,
          labels: {
            color: mutedColor,
            font: { family: FONT_FAMILY, weight: 'bold', size: 12 },
            usePointStyle: true,
            pointStyle: 'circle',
            padding: 14
          }
        },
        tooltip: {
          rtl: true,
          titleFont: { family: FONT_FAMILY, weight: 'bold', size: 12 },
          bodyFont: { family: FONT_FAMILY, size: 12 },
          callbacks: {
            label: (ctx) => ` ${ctx.dataset.label}: ${toFaDigits(String(ctx.parsed.x ?? 0))} میلیون تومان`
          }
        }
      },
      scales: {
        x: {
          stacked: true,
          min: 0,
          max: 100,
          grid: { color: gridColor },
          ticks: {
            color: mutedColor,
            font: { family: FONT_FAMILY, size: 11 },
            callback: (v) => `${toFaDigits(String(v))} م.ت`
          }
        },
        y: {
          stacked: true,
          grid: { display: false },
          ticks: { color: tickColor, font: { family: FONT_FAMILY, weight: 'bold', size: 12 } }
        }
      }
    }),
    [gridColor, mutedColor, tickColor]
  );

  return (
    <div className="h-56 w-full sm:h-60">
      <Bar data={data} options={options} />
    </div>
  );
}
