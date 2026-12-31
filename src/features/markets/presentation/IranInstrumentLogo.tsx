/**
 * لوگوی رسمی و واقعی هر نماد بازار سرمایه ایران
 *
 * اصل طراحی:
 *  ۱) هیچ لوگوی ساختگی، موتیف هندسی یا آیکون جعلی از خود نمی‌سازد.
 *  ۲) برای نمادهایی که لوگوی رسمی تاییدشدهٔ شرکت در بستهٔ محلی (`/logos/iran/*.jpg`) موجود است،
 *     بلافاصله و آفلاین (0ms) لوگوی واقعی خود شرکت نمایش داده می‌شود.
 *  ۳) برای سایر نمادهای بورس و فرابورس، لوگوی رسمی شرکت از `databourse.ir/images/symslogo/{symbol}.jpg`
 *     به‌صورت lazy بارگذاری می‌شود (و خطاهای 404 در حافظه کش می‌شوند تا درخواست تکراری نرود).
 *  ۴) برای نمادهایی که لوگوی تصویری رسمی منتشرنشده دارند (مانند برخی صندوق‌ها، اختیارها یا گواهی‌ها)،
 *     بجای لوگوی جعلی، صرفاً یک نشان تایپوگرافی ساده و تمیز با نام خود نماد نمایش داده می‌شود.
 */
import { memo, useEffect, useState } from 'react';
import { cn } from '@/shared/lib/cn';
import {
  normalizeFaSearch,
  type IranFundSubtype,
  type IranMarketSegment
} from '../data/iranMarketCatalog';

export interface IranLogoInput {
  symbol: string;
  nameFa?: string;
  sectorFa?: string;
  segment?: IranMarketSegment;
  fundSubtype?: IranFundSubtype;
  managerFa?: string;
}

/** لوگوهای رسمی و واقعی دانلودشده از منبع رسمی (بارگذاری فوری و آفلاین بدون ترافیک اضافه) */
const LOCAL_OFFICIAL_LOGOS: Record<string, string> = {
  فولاد: '/logos/iran/foolad.jpg',
  فملی: '/logos/iran/femeli.jpg',
  فارس: '/logos/iran/fars.jpg',
  شستا: '/logos/iran/shasta.jpg',
  شپنا: '/logos/iran/shapna.jpg',
  شبندر: '/logos/iran/shabandar.jpg',
  شتران: '/logos/iran/shatran.jpg',
  وبملت: '/logos/iran/webmellat.jpg',
  وتجارت: '/logos/iran/wetejarat.jpg',
  وبصادر: '/logos/iran/websader.jpg',
  خودرو: '/logos/iran/khodro.jpg',
  خساپا: '/logos/iran/khesapa.jpg',
  نوری: '/logos/iran/nouri.jpg',
  شگویا: '/logos/iran/shagouya.jpg',
  فزر: '/logos/iran/fezar.jpg'
};

/** کش خطا در حافظه برای جلوگیری از درخواست تکراری به نمادهایی که تصویر ندارند */
const FAILED_URLS = new Set<string>();

function cleanTicker(symbol: string): string {
  return normalizeFaSearch(symbol)
    .replace(/\(.*?\)/g, '')
    .trim();
}

/** آدرس لوگوی واقعی و رسمی نماد (محلی یا از منبع رسمی نمادهای بورس)؛ اگر نماد نامعتبر باشد null */
export function resolveOfficialIranLogoUrl(input: IranLogoInput): string | null {
  const sym = cleanTicker(input.symbol);
  if (!sym) return null;

  // ۱) لوگوی واقعی محلی (فوری و آفلاین)
  const local = LOCAL_OFFICIAL_LOGOS[sym];
  if (local) return local;

  // ۲) فقط برای نمادهای تک‌کلمه‌ای کوتاه بورس/فرابورس/صندوق (نه عبارات طولانی گواهی سپرده)
  // از آدرس لوگوی رسمی شرکت‌ها استفاده کن
  if (sym.length >= 2 && sym.length <= 16 && !/\s/.test(sym) && input.segment !== 'ime' && input.segment !== 'pension') {
    const remote = `https://databourse.ir/images/symslogo/${encodeURIComponent(sym)}.jpg`;
    if (!FAILED_URLS.has(remote)) return remote;
  }

  return null;
}

export const IranInstrumentLogo = memo(function IranInstrumentLogo({
  item,
  size = 'md',
  className
}: {
  item: IranLogoInput;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  showCornerIcon?: boolean;
  className?: string;
}) {
  const logoUrl = resolveOfficialIranLogoUrl(item);
  const [failed, setFailed] = useState<boolean>(() => !logoUrl || FAILED_URLS.has(logoUrl));

  useEffect(() => {
    setFailed(!logoUrl || FAILED_URLS.has(logoUrl));
  }, [logoUrl]);

  const cleanSymbol = item.symbol.replace(/\(.*?\)/g, '').trim().split(/\s+/)[0] || item.symbol;
  const shortLabel = size === 'xs' ? cleanSymbol.slice(0, 2) : cleanSymbol.slice(0, 5);

  const shapeClass =
    size === 'xs'
      ? 'h-[22px] w-[22px] rounded-full text-2xs'
      : size === 'sm'
        ? 'h-8 w-8 rounded-[10px] text-2xs'
        : size === 'lg'
          ? 'h-12 w-12 rounded-2xl text-[13px]'
          : 'h-10 w-10 rounded-xl text-xs';

  if (logoUrl && !failed) {
    return (
      <span
        className={cn(
          'relative inline-flex shrink-0 select-none items-center justify-center overflow-hidden bg-white p-0.5 shadow-xs ring-1 ring-divider/80',
          shapeClass,
          className
        )}
      >
        <img
          src={logoUrl}
          alt={item.symbol}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => {
            FAILED_URLS.add(logoUrl);
            setFailed(true);
          }}
          className="h-full w-full object-contain"
        />
      </span>
    );
  }

  // Fallback صادقانه و مینیمال: صرفاً تایپوگرافی خود نماد بدون هیچ لوگوی جعلی یا آیکون ساختگی
  return (
    <span
      className={cn(
        'relative inline-flex shrink-0 select-none items-center justify-center bg-surface-2 font-extrabold text-ink ring-1 ring-inset ring-divider/80',
        shapeClass,
        className
      )}
      aria-hidden
    >
      <span className="truncate px-1 leading-none tracking-tight">{shortLabel}</span>
    </span>
  );
});
