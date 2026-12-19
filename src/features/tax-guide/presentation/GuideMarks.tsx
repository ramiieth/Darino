/**
 * سیستم دیزاین نشان‌ها و آیکون‌های مینیمال و غیرکارتونی برای بخش «راهنمای حقوقی و مالیاتی تریدرها».
 * همه لوگوها برداری (SVG)، هندسی، رنگی و هماهنگ با تم روشن و تاریک دارینو هستند.
 */
import type { ReactNode } from 'react';
import { cn } from '@/shared/lib/cn';
import type { GuideTone, JurisdictionCode } from '../domain/taxGuideData';

export const GUIDE_TONE_STYLES: Record<
  GuideTone,
  {
    tile: string;
    card: string;
    borderAccent: string;
    pill: string;
    text: string;
    bar: string;
    gradient: string;
  }
> = {
  emerald: {
    tile: 'bg-emerald-500/12 text-emerald-700 border-emerald-500/25 dark:bg-emerald-400/15 dark:text-emerald-300 dark:border-emerald-400/25',
    card: 'bg-emerald-500/[0.04] border-emerald-500/20 dark:bg-emerald-400/[0.06] dark:border-emerald-400/20',
    borderAccent: 'border-s-4 border-s-emerald-500',
    pill: 'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-400/15 dark:text-emerald-300',
    text: 'text-emerald-700 dark:text-emerald-300',
    bar: 'bg-emerald-500',
    gradient: 'from-emerald-500 to-teal-500'
  },
  blue: {
    tile: 'bg-blue-600/10 text-blue-700 border-blue-600/25 dark:bg-blue-400/15 dark:text-blue-300 dark:border-blue-400/25',
    card: 'bg-blue-600/[0.04] border-blue-600/20 dark:bg-blue-400/[0.06] dark:border-blue-400/20',
    borderAccent: 'border-s-4 border-s-blue-600 dark:border-s-blue-400',
    pill: 'bg-blue-600/10 text-blue-700 dark:bg-blue-400/15 dark:text-blue-300',
    text: 'text-blue-700 dark:text-blue-300',
    bar: 'bg-blue-600 dark:bg-blue-400',
    gradient: 'from-blue-600 to-indigo-600'
  },
  amber: {
    tile: 'bg-amber-500/12 text-amber-700 border-amber-500/25 dark:bg-amber-400/15 dark:text-amber-300 dark:border-amber-400/25',
    card: 'bg-amber-500/[0.05] border-amber-500/25 dark:bg-amber-400/[0.06] dark:border-amber-400/20',
    borderAccent: 'border-s-4 border-s-amber-500',
    pill: 'bg-amber-500/14 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300',
    text: 'text-amber-700 dark:text-amber-300',
    bar: 'bg-amber-500',
    gradient: 'from-amber-500 to-orange-500'
  },
  cyan: {
    tile: 'bg-cyan-500/12 text-cyan-700 border-cyan-500/25 dark:bg-cyan-400/15 dark:text-cyan-300 dark:border-cyan-400/25',
    card: 'bg-cyan-500/[0.04] border-cyan-500/20 dark:bg-cyan-400/[0.06] dark:border-cyan-400/20',
    borderAccent: 'border-s-4 border-s-cyan-500',
    pill: 'bg-cyan-500/12 text-cyan-800 dark:bg-cyan-400/15 dark:text-cyan-300',
    text: 'text-cyan-700 dark:text-cyan-300',
    bar: 'bg-cyan-500',
    gradient: 'from-cyan-500 to-blue-500'
  },
  violet: {
    tile: 'bg-violet-600/10 text-violet-700 border-violet-600/25 dark:bg-violet-400/15 dark:text-violet-300 dark:border-violet-400/25',
    card: 'bg-violet-600/[0.04] border-violet-600/20 dark:bg-violet-400/[0.06] dark:border-violet-400/20',
    borderAccent: 'border-s-4 border-s-violet-600 dark:border-s-violet-400',
    pill: 'bg-violet-600/12 text-violet-700 dark:bg-violet-400/15 dark:text-violet-300',
    text: 'text-violet-700 dark:text-violet-300',
    bar: 'bg-violet-600 dark:bg-violet-400',
    gradient: 'from-violet-600 to-indigo-600'
  },
  rose: {
    tile: 'bg-rose-500/10 text-rose-700 border-rose-500/25 dark:bg-rose-400/15 dark:text-rose-300 dark:border-rose-400/25',
    card: 'bg-rose-500/[0.04] border-rose-500/20 dark:bg-rose-400/[0.06] dark:border-rose-400/20',
    borderAccent: 'border-s-4 border-s-rose-500',
    pill: 'bg-rose-500/12 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300',
    text: 'text-rose-700 dark:text-rose-300',
    bar: 'bg-rose-500',
    gradient: 'from-rose-500 to-red-600'
  },
  slate: {
    tile: 'bg-surface-2 text-muted border-divider-strong',
    card: 'bg-surface-2/40 border-divider',
    borderAccent: 'border-s-4 border-s-slate-400 dark:border-s-slate-500',
    pill: 'bg-surface-2 text-muted',
    text: 'text-muted',
    bar: 'bg-slate-400',
    gradient: 'from-slate-500 to-slate-700'
  }
};

/** قاب مشترک آیکون‌های مینیمال */
export function IconTile({
  tone,
  size = 'md',
  className,
  children
}: {
  tone: GuideTone;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  children: ReactNode;
}) {
  const sizes = {
    sm: 'h-8 w-8 rounded-lg [&_svg]:h-4 [&_svg]:w-4',
    md: 'h-10 w-10 rounded-xl [&_svg]:h-5 [&_svg]:w-5',
    lg: 'h-12 w-12 rounded-2xl [&_svg]:h-6 [&_svg]:w-6'
  };
  return (
    <span
      className={cn(
        'inline-flex shrink-0 items-center justify-center border',
        GUIDE_TONE_STYLES[tone].tile,
        sizes[size],
        className
      )}
    >
      {children}
    </span>
  );
}

/** لوگوی مینیمال و هندسی بخش راهنمای حقوقی و مالیاتی */
export function MarkTaxGuide({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" className={cn('h-12 w-12 shrink-0', className)} aria-hidden>
      <defs>
        <linearGradient id="tg-hero-grad" x1="0" y1="0" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop stopColor="#2E5BFF" />
          <stop offset="0.55" stopColor="#0891B2" />
          <stop offset="1" stopColor="#0F9D6B" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="14" fill="url(#tg-hero-grad)" />
      <rect x="0.75" y="0.75" width="46.5" height="46.5" rx="13.25" stroke="white" strokeOpacity="0.24" strokeWidth="1.5" />
      <path d="M24 11V35" stroke="white" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M16 35H32" stroke="white" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M12 18L24 14L36 18" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12 18L9.5 26C10.5 27.5 13.5 27.5 14.5 26L12 18Z" fill="white" fillOpacity="0.92" />
      <path d="M36 18L33.5 26C34.5 27.5 37.5 27.5 38.5 26L36 18Z" fill="white" fillOpacity="0.92" />
    </svg>
  );
}

/** لوگوی مینیمال فارکس (حلقه‌های متقاطع ارزی) */
export function MarkForex({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={cn('h-9 w-9 shrink-0', className)} aria-hidden>
      <rect width="36" height="36" rx="10" fill="#2E5BFF" fillOpacity="0.12" />
      <rect x="0.5" y="0.5" width="35" height="35" rx="9.5" stroke="#2E5BFF" strokeOpacity="0.28" />
      <circle cx="14.5" cy="18" r="6.25" stroke="#2E5BFF" strokeWidth="2" />
      <circle cx="21.5" cy="18" r="6.25" stroke="#0891B2" strokeWidth="2" />
      <path d="M18 11.5L19.5 13L18 14.5" stroke="#0F9D6B" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** لوگوی مینیمال Lighter.xyz (مکعب هندسی L-Mark) */
export function MarkLighter({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={cn('h-9 w-9 shrink-0', className)} aria-hidden>
      <defs>
        <linearGradient id="tg-lighter" x1="0" y1="0" x2="36" y2="36" gradientUnits="userSpaceOnUse">
          <stop stopColor="#0F172A" />
          <stop offset="1" stopColor="#1E3A8A" />
        </linearGradient>
      </defs>
      <rect width="36" height="36" rx="10" fill="url(#tg-lighter)" />
      <path d="M13 10.5V24.5H24" stroke="#38BDF8" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="24" cy="12" r="2.6" fill="#34D399" />
    </svg>
  );
}

/** لوگوی مینیمال Robinhood Chain (قوس هندسی برگ مدرن) */
export function MarkRobinhood({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={cn('h-9 w-9 shrink-0', className)} aria-hidden>
      <rect width="36" height="36" rx="10" fill="#0F9D6B" fillOpacity="0.14" />
      <rect x="0.5" y="0.5" width="35" height="35" rx="9.5" stroke="#0F9D6B" strokeOpacity="0.3" />
      <path
        d="M11 25C11.8 17.5 16.8 11.8 25 10.5C24.2 18.2 19.6 23.2 12.6 24.4"
        fill="#0F9D6B"
        fillOpacity="0.22"
        stroke="#0F9D6B"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M11.5 24.5L21 15" stroke="#0B7F57" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}

/** لوگوی مینیمال صندوق آتیه مفید (سه‌ضلعی رشد مرکب) */
export function MarkAtiyeh({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" fill="none" className={cn('h-9 w-9 shrink-0', className)} aria-hidden>
      <defs>
        <linearGradient id="tg-atiyeh" x1="0" y1="36" x2="36" y2="0" gradientUnits="userSpaceOnUse">
          <stop stopColor="#0F9D6B" />
          <stop offset="1" stopColor="#2E5BFF" />
        </linearGradient>
      </defs>
      <rect width="36" height="36" rx="10" fill="url(#tg-atiyeh)" />
      <path d="M9.5 24L15.5 18L19.5 21.5L26.5 12.5" stroke="white" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M22.5 12.5H26.5V16.5" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** نشان‌های مینیمال هندسی حوزه‌های قضایی بین‌المللی (غیرکارتونی، بدون ایموجی) */
export function MarkJurisdiction({ code, className }: { code: JurisdictionCode; className?: string }) {
  if (code === 'US') {
    return (
      <svg viewBox="0 0 40 28" fill="none" className={cn('h-7 w-10 shrink-0 rounded-md shadow-xs ring-1 ring-divider', className)} aria-hidden>
        <rect width="40" height="28" rx="4" fill="#FFFFFF" />
        <rect y="0" width="40" height="4" fill="#DC2626" />
        <rect y="8" width="40" height="4" fill="#DC2626" />
        <rect y="16" width="40" height="4" fill="#DC2626" />
        <rect y="24" width="40" height="4" fill="#DC2626" />
        <rect width="18" height="16" rx="3" fill="#1E3A8A" />
        <circle cx="5.5" cy="5.5" r="1.1" fill="#FFFFFF" />
        <circle cx="12.5" cy="5.5" r="1.1" fill="#FFFFFF" />
        <circle cx="9" cy="8.5" r="1.1" fill="#FFFFFF" />
        <circle cx="5.5" cy="11.5" r="1.1" fill="#FFFFFF" />
        <circle cx="12.5" cy="11.5" r="1.1" fill="#FFFFFF" />
      </svg>
    );
  }
  if (code === 'UK') {
    return (
      <svg viewBox="0 0 40 28" fill="none" className={cn('h-7 w-10 shrink-0 rounded-md shadow-xs ring-1 ring-divider', className)} aria-hidden>
        <rect width="40" height="28" rx="4" fill="#1E3A8A" />
        <path d="M0 0L40 28M40 0L0 28" stroke="#FFFFFF" strokeWidth="5" />
        <path d="M0 0L40 28M40 0L0 28" stroke="#DC2626" strokeWidth="2.2" />
        <path d="M20 0V28M0 14H40" stroke="#FFFFFF" strokeWidth="7.5" />
        <path d="M20 0V28M0 14H40" stroke="#DC2626" strokeWidth="4.2" />
      </svg>
    );
  }
  if (code === 'AU') {
    return (
      <svg viewBox="0 0 40 28" fill="none" className={cn('h-7 w-10 shrink-0 rounded-md shadow-xs ring-1 ring-divider', className)} aria-hidden>
        <rect width="40" height="28" rx="4" fill="#0F172A" />
        <rect width="40" height="28" rx="4" fill="#1D4ED8" fillOpacity="0.85" />
        <rect width="19" height="14" rx="2" fill="#1E3A8A" />
        <path d="M9.5 0V14M0 7H19" stroke="#FFFFFF" strokeWidth="3.2" />
        <path d="M9.5 0V14M0 7H19" stroke="#DC2626" strokeWidth="1.6" />
        <circle cx="30" cy="8.5" r="1.5" fill="#FBBF24" />
        <circle cx="33" cy="14" r="1.3" fill="#FFFFFF" />
        <circle cx="27" cy="15.5" r="1.3" fill="#FFFFFF" />
        <circle cx="30" cy="21" r="1.7" fill="#FFFFFF" />
        <circle cx="10" cy="21" r="2.2" fill="#FFFFFF" />
      </svg>
    );
  }
  // PROP
  return (
    <svg viewBox="0 0 40 28" fill="none" className={cn('h-7 w-10 shrink-0 rounded-md shadow-xs', className)} aria-hidden>
      <defs>
        <linearGradient id="tg-prop" x1="0" y1="0" x2="40" y2="28" gradientUnits="userSpaceOnUse">
          <stop stopColor="#0891B2" />
          <stop offset="1" stopColor="#0F9D6B" />
        </linearGradient>
      </defs>
      <rect width="40" height="28" rx="6" fill="url(#tg-prop)" />
      <path d="M12 18.5L17.5 13L21.5 16.5L28 9.5" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M24.2 9.5H28V13.3" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
