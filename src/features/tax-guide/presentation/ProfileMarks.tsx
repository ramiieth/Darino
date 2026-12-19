/**
 * نشان‌های برداری مینیمال و رنگی (غیرکارتونی) برای هر یک از وضعیت‌های شغلی،
 * رمزارزها (BTC/ETH/SOL)، طلا، سهام توکنایزشده، ترید، ایردراپ، استیکینگ، صندوق و چرخه بازار.
 */
import { cn } from '@/shared/lib/cn';
import type { AssetSourceId, EmploymentId, MarketRegimeId } from '../domain/profileAnalyzer';

/** لوگوهای مینیمال رمزارزها و منابع دارایی */
export function AssetLogoBadge({ id, className }: { id: AssetSourceId; className?: string }) {
  const base = cn('h-8 w-8 shrink-0', className);

  if (id === 'btc') {
    return (
      <svg viewBox="0 0 32 32" fill="none" className={base} aria-hidden>
        <rect width="32" height="32" rx="9" fill="#F59E0B" fillOpacity="0.16" />
        <rect x="0.5" y="0.5" width="31" height="31" rx="8.5" stroke="#F59E0B" strokeOpacity="0.4" />
        <circle cx="16" cy="16" r="8.5" fill="#F59E0B" />
        <path d="M14.2 11.5H17.3C18.6 11.5 19.4 12.2 19.4 13.3C19.4 14.3 18.8 14.9 18 15.1C19 15.3 19.8 16 19.8 17.2C19.8 18.6 18.8 19.4 17.3 19.4H14.2V11.5Z" stroke="white" strokeWidth="1.7" strokeLinejoin="round" />
        <path d="M15.8 9.8V11.5M15.8 19.4V21.2M17.8 9.8V11.5M17.8 19.4V21.2M14.2 15.2H18" stroke="white" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }
  if (id === 'eth') {
    return (
      <svg viewBox="0 0 32 32" fill="none" className={base} aria-hidden>
        <rect width="32" height="32" rx="9" fill="#3B82F6" fillOpacity="0.14" />
        <rect x="0.5" y="0.5" width="31" height="31" rx="8.5" stroke="#3B82F6" strokeOpacity="0.35" />
        <path d="M16 6.5L10.5 16L16 19.2L21.5 16L16 6.5Z" fill="#2563EB" />
        <path d="M16 6.5L16 19.2L21.5 16L16 6.5Z" fill="#60A5FA" />
        <path d="M16 20.6L10.5 17.4L16 25.5L21.5 17.4L16 20.6Z" fill="#1D4ED8" />
      </svg>
    );
  }
  if (id === 'sol') {
    return (
      <svg viewBox="0 0 32 32" fill="none" className={base} aria-hidden>
        <defs>
          <linearGradient id="tg-sol" x1="8" y1="9" x2="24" y2="23" gradientUnits="userSpaceOnUse">
            <stop stopColor="#8B5CF6" />
            <stop offset="1" stopColor="#06B6D4" />
          </linearGradient>
        </defs>
        <rect width="32" height="32" rx="9" fill="#0F172A" />
        <path d="M9.5 11.8H21L22.5 9.8H11L9.5 11.8Z" fill="url(#tg-sol)" />
        <path d="M11 17H22.5L21 15H9.5L11 17Z" fill="url(#tg-sol)" />
        <path d="M9.5 22.2H21L22.5 20.2H11L9.5 22.2Z" fill="url(#tg-sol)" />
      </svg>
    );
  }
  if (id === 'gold') {
    return (
      <svg viewBox="0 0 32 32" fill="none" className={base} aria-hidden>
        <rect width="32" height="32" rx="9" fill="#D97706" fillOpacity="0.14" />
        <rect x="0.5" y="0.5" width="31" height="31" rx="8.5" stroke="#D97706" strokeOpacity="0.35" />
        <path d="M9.5 21L12.5 13H19.5L22.5 21H9.5Z" fill="#F59E0B" stroke="#B45309" strokeWidth="1.4" strokeLinejoin="round" />
        <path d="M13 15.5H19" stroke="#FEF3C7" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    );
  }
  if (id === 'tokenized-stocks') {
    return (
      <svg viewBox="0 0 32 32" fill="none" className={base} aria-hidden>
        <rect width="32" height="32" rx="9" fill="#0F9D6B" fillOpacity="0.14" />
        <rect x="0.5" y="0.5" width="31" height="31" rx="8.5" stroke="#0F9D6B" strokeOpacity="0.35" />
        <path d="M10 22C10.8 15.6 15 10.8 22 9.5C21.2 16 17.2 20.5 11.4 21.6" fill="#0F9D6B" fillOpacity="0.25" stroke="#0F9D6B" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M10.5 21.5L18.5 13.5" stroke="#0B7F57" strokeWidth="1.6" strokeLinecap="round" />
      </svg>
    );
  }
  if (id === 'perp-trade') {
    return (
      <svg viewBox="0 0 32 32" fill="none" className={base} aria-hidden>
        <rect width="32" height="32" rx="9" fill="#0891B2" fillOpacity="0.14" />
        <rect x="0.5" y="0.5" width="31" height="31" rx="8.5" stroke="#0891B2" strokeOpacity="0.35" />
        <path d="M11 10V22M11 13H13V18H9V13H11Z" fill="#0F9D6B" stroke="#0F9D6B" strokeWidth="1.2" />
        <path d="M21 9V21M21 12H23V16H19V12H21Z" fill="#E11D48" stroke="#E11D48" strokeWidth="1.2" />
        <path d="M16 11V23M16 14H17.5V20H14.5V14H16Z" fill="#0891B2" stroke="#0891B2" strokeWidth="1.2" />
      </svg>
    );
  }
  if (id === 'airdrop') {
    return (
      <svg viewBox="0 0 32 32" fill="none" className={base} aria-hidden>
        <rect width="32" height="32" rx="9" fill="#7C3AED" fillOpacity="0.14" />
        <rect x="0.5" y="0.5" width="31" height="31" rx="8.5" stroke="#7C3AED" strokeOpacity="0.35" />
        <path d="M16 7.5L18.4 12.8L24 13.4L19.8 17.2L21 22.8L16 20L11 22.8L12.2 17.2L8 13.4L13.6 12.8L16 7.5Z" fill="#7C3AED" fillOpacity="0.25" stroke="#7C3AED" strokeWidth="1.7" strokeLinejoin="round" />
      </svg>
    );
  }
  if (id === 'staking-funding') {
    return (
      <svg viewBox="0 0 32 32" fill="none" className={base} aria-hidden>
        <rect width="32" height="32" rx="9" fill="#2E5BFF" fillOpacity="0.12" />
        <rect x="0.5" y="0.5" width="31" height="31" rx="8.5" stroke="#2E5BFF" strokeOpacity="0.3" />
        <path d="M10 14C11.2 10.8 14.3 9 17.5 9.5C20.2 9.9 22.2 11.8 22.7 14.5" stroke="#2E5BFF" strokeWidth="1.9" strokeLinecap="round" />
        <path d="M22 18C20.8 21.2 17.7 23 14.5 22.5C11.8 22.1 9.8 20.2 9.3 17.5" stroke="#0891B2" strokeWidth="1.9" strokeLinecap="round" />
        <circle cx="16" cy="16" r="2.2" fill="#0F9D6B" />
      </svg>
    );
  }
  // fixed-atiyeh
  return (
    <svg viewBox="0 0 32 32" fill="none" className={base} aria-hidden>
      <defs>
        <linearGradient id="tg-fund-ico" x1="0" y1="32" x2="32" y2="0" gradientUnits="userSpaceOnUse">
          <stop stopColor="#0F9D6B" />
          <stop offset="1" stopColor="#2E5BFF" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#tg-fund-ico)" />
      <path d="M8.5 21L13.5 16L17 19L23.5 11.5" stroke="white" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M20 11.5H23.5V15" stroke="white" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** نشان مینیمال وضعیت شغلی و قرارداد */
export function EmploymentLogoBadge({ id, className }: { id: EmploymentId; className?: string }) {
  const base = cn('h-8 w-8 shrink-0', className);
  const color =
    id === 'low-salary-insured'
      ? '#2E5BFF'
      : id === 'contract-3m'
        ? '#D97706'
        : id === 'contract-3m-expired'
          ? '#E11D48'
          : id === 'contract-6m-plus'
            ? '#0F9D6B'
            : id === 'no-job-self-insured'
              ? '#0891B2'
              : id === 'no-job-uninsured'
                ? '#DC2626'
                : '#7C3AED';

  return (
    <svg viewBox="0 0 32 32" fill="none" className={base} aria-hidden>
      <rect width="32" height="32" rx="9" fill={color} fillOpacity="0.14" />
      <rect x="0.5" y="0.5" width="31" height="31" rx="8.5" stroke={color} strokeOpacity="0.35" />
      {id === 'low-salary-insured' && (
        <>
          <rect x="8.5" y="12" width="15" height="11" rx="2.2" stroke={color} strokeWidth="1.8" />
          <path d="M12.5 12V10.5C12.5 9.7 13.2 9 14 9H18C18.8 9 19.5 9.7 19.5 10.5V12" stroke={color} strokeWidth="1.8" />
          <path d="M16 15.5V19.5M14 17.5H18" stroke={color} strokeWidth="1.6" strokeLinecap="round" />
        </>
      )}
      {id === 'contract-3m' && (
        <>
          <rect x="9" y="10" width="14" height="13" rx="2.5" stroke={color} strokeWidth="1.8" />
          <path d="M9 14H23M13 8V11M19 8V11" stroke={color} strokeWidth="1.7" strokeLinecap="round" />
          <text x="16" y="20.5" textAnchor="middle" fill={color} fontSize="7" fontWeight="800">3M</text>
        </>
      )}
      {id === 'contract-3m-expired' && (
        <>
          <rect x="9" y="10" width="14" height="13" rx="2.5" stroke={color} strokeWidth="1.8" />
          <path d="M13 14.5L19 20.5M19 14.5L13 20.5" stroke={color} strokeWidth="1.9" strokeLinecap="round" />
        </>
      )}
      {id === 'contract-6m-plus' && (
        <>
          <path d="M16 8.5L22.5 11.2V16.2C22.5 20.2 19.6 22.8 16 24C12.4 22.8 9.5 20.2 9.5 16.2V11.2L16 8.5Z" stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M13 16L15 18L19.5 13.5" stroke={color} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
      {id === 'no-job-self-insured' && (
        <>
          <path d="M16 8.5L22.5 11.2V16.2C22.5 20.2 19.6 22.8 16 24C12.4 22.8 9.5 20.2 9.5 16.2V11.2L16 8.5Z" fill={color} fillOpacity="0.2" stroke={color} strokeWidth="1.8" strokeLinejoin="round" />
          <circle cx="16" cy="16" r="2.2" fill={color} />
        </>
      )}
      {id === 'no-job-uninsured' && (
        <>
          <path d="M16 8.5L22.5 11.2V16.2C22.5 20.2 19.6 22.8 16 24C12.4 22.8 9.5 20.2 9.5 16.2V11.2L16 8.5Z" stroke={color} strokeWidth="1.8" strokeDasharray="3 2" strokeLinejoin="round" />
          <path d="M16 13V17M16 19.5V20" stroke={color} strokeWidth="2" strokeLinecap="round" />
        </>
      )}
      {id === 'freelance-prop' && (
        <>
          <path d="M9.5 21L15 15.5L18.5 19L23 11.5" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="23" cy="11.5" r="2" fill={color} />
        </>
      )}
    </svg>
  );
}

/** نشان مینیمال وضعیت چرخه بازار */
export function MarketRegimeDot({ id }: { id: MarketRegimeId }) {
  const color = id === 'bull' ? '#0F9D6B' : id === 'range' ? '#D97706' : '#E11D48';
  return (
    <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg" style={{ backgroundColor: `${color}1f` }}>
      <svg viewBox="0 0 20 20" fill="none" className="h-4 w-4" aria-hidden>
        {id === 'bull' && <path d="M3 14L8 9L11.5 12L17 6M13 6H17V10" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />}
        {id === 'range' && <path d="M3 10H17M6 7L3 10L6 13M14 7L17 10L14 13" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />}
        {id === 'bear' && <path d="M3 6L8 11L11.5 8L17 14M13 14H17V10" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />}
      </svg>
    </span>
  );
}
