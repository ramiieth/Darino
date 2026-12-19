/**
 * موتور تحلیل ترکیبی وضعیت شغلی، بیمه، دارایی‌ها (BTC/ETH/SOL/طلا/سهام توکنایزشده)،
 * ایردراپ، چرخه بازار (صعودی/رنج/ضرر) و آماده کردن پرامپت دقیق برای دستیار AI (Gemini).
 */
import { ANNUAL_INFLATION_RATE, type GuideTone } from './taxGuideData';

export type EmploymentId =
  | 'low-salary-insured'
  | 'contract-3m'
  | 'contract-3m-expired'
  | 'contract-6m-plus'
  | 'no-job-self-insured'
  | 'no-job-uninsured'
  | 'freelance-prop';

export type AssetSourceId =
  | 'btc'
  | 'eth'
  | 'sol'
  | 'gold'
  | 'tokenized-stocks'
  | 'perp-trade'
  | 'airdrop'
  | 'staking-funding'
  | 'fixed-atiyeh';

export type MarketRegimeId = 'bull' | 'range' | 'bear';

export interface EmploymentOption {
  id: EmploymentId;
  title: string;
  shortLabel: string;
  badge: string;
  keywords: string;
  hasInsurance: boolean;
  hasFixedSalary: boolean;
  stabilityScore: number; // 0..100
  tone: GuideTone;
}

export interface AssetSourceOption {
  id: AssetSourceId;
  title: string;
  symbol: string;
  keywords: string;
  taxCategory: string;
  isExemptInIran: boolean;
  volatility: 'low' | 'medium' | 'high';
  tone: GuideTone;
}

export interface MarketRegimeOption {
  id: MarketRegimeId;
  title: string;
  subtitle: string;
  tone: GuideTone;
}

export const EMPLOYMENT_OPTIONS: EmploymentOption[] = [
  {
    id: 'low-salary-insured',
    title: 'شاغل با حقوق ماهانه کم + بیمه و مزایا',
    shortLabel: 'حقوق کم + بیمه',
    badge: 'بیمه + عیدی و سنوات',
    keywords: 'شاغل حقوق ماهانه کم بیمه تامین اجتماعی تکمیلی عیدی سنوات کارمند',
    hasInsurance: true,
    hasFixedSalary: true,
    stabilityScore: 78,
    tone: 'blue'
  },
  {
    id: 'contract-3m',
    title: 'استخدام با قرارداد ۳ ماهه (آزمایشی/موقت)',
    shortLabel: 'قرارداد ۳ ماهه',
    badge: 'شکننده / کوتاه‌مدت',
    keywords: 'استخدام قرارداد سه ماهه 3 ماه آزمایشی موقت بیمه',
    hasInsurance: true,
    hasFixedSalary: true,
    stabilityScore: 48,
    tone: 'amber'
  },
  {
    id: 'contract-3m-expired',
    title: 'قرارداد ۳ ماهه تمدیدنشده ← بیکار شده',
    shortLabel: 'تمدیدنشده (بیکار)',
    badge: 'قطع حقوق و بیمه',
    keywords: 'تمدید نشده بیکار قرارداد سه ماهه 3 ماه اخراج قطع بیمه',
    hasInsurance: false,
    hasFixedSalary: false,
    stabilityScore: 15,
    tone: 'rose'
  },
  {
    id: 'contract-6m-plus',
    title: 'قرارداد تمدیدشده (۶ ماه و بیشتر)',
    shortLabel: 'تمدیدشده ۶+ ماه',
    badge: 'پایدارتر + بیمه',
    keywords: 'تمدید شده شش ماه 6 ماه یک سال پایدار قرارداد بیمه عیدی سنوات',
    hasInsurance: true,
    hasFixedSalary: true,
    stabilityScore: 86,
    tone: 'emerald'
  },
  {
    id: 'no-job-self-insured',
    title: 'فاقد شغل ثابت — با بیمه خویش‌فرما / اختیاری',
    shortLabel: 'بی‌شغل + بیمه خویش‌فرما',
    badge: 'پوشش ۱۲٪ تا ۲۶٪',
    keywords: 'بیمه خویش فرما اختیاری مشاغل آزاد فاقد شغل بدون حقوق ماهانه بازنشستگی',
    hasInsurance: true,
    hasFixedSalary: false,
    stabilityScore: 52,
    tone: 'cyan'
  },
  {
    id: 'no-job-uninsured',
    title: 'فاقد شغل ثابت — بدون هیچ بیمه‌ای',
    shortLabel: 'بی‌شغل + بی‌بیمه',
    badge: 'ریسک بالای پوشش',
    keywords: 'بدون بیمه بیکار فاقد شغل بدون حقوق ماهانه هیچ بیمه',
    hasInsurance: false,
    hasFixedSalary: false,
    stabilityScore: 20,
    tone: 'rose'
  },
  {
    id: 'freelance-prop',
    title: 'فریلنسر / پروژه‌ای / پراپ‌فرم (Payout)',
    shortLabel: 'فریلنس / پراپ',
    badge: 'درآمد خدمات',
    keywords: 'فریلنسر پروژه پراپ فرم payout خوداشتغال خدمات',
    hasInsurance: false,
    hasFixedSalary: false,
    stabilityScore: 44,
    tone: 'violet'
  }
];

export const ASSET_SOURCE_OPTIONS: AssetSourceOption[] = [
  {
    id: 'btc',
    title: 'بیت‌کوین',
    symbol: 'BTC',
    keywords: 'بیت کوین بیت‌کوین btc bitcoin رمزارز کریپتو هولد',
    taxCategory: 'رمزارز (معاوضه معاف با صورتحساب / فروش نقدی ریسک ۱۴۰۴)',
    isExemptInIran: false,
    volatility: 'high',
    tone: 'amber'
  },
  {
    id: 'eth',
    title: 'اتریوم',
    symbol: 'ETH',
    keywords: 'اتریوم eth ethereum رمزارز کریپتو دیفای',
    taxCategory: 'رمزارز (تحقق در لحظه فروش یا سواپ)',
    isExemptInIran: false,
    volatility: 'high',
    tone: 'blue'
  },
  {
    id: 'sol',
    title: 'سولانا',
    symbol: 'SOL',
    keywords: 'سولانا sol solana رمزارز کریپتو',
    taxCategory: 'رمزارز (تحقق در لحظه فروش یا سواپ)',
    isExemptInIran: false,
    volatility: 'high',
    tone: 'violet'
  },
  {
    id: 'gold',
    title: 'طلا (فیزیکی / صندوق)',
    symbol: 'GOLD',
    keywords: 'طلا سکه آبشده صندوق طلا فیزیکی',
    taxCategory: 'صندوق طلا: معاف ۰٪ · طلای فیزیکی: قانون ۱۴۰۴ با کسر تورم',
    isExemptInIran: false,
    volatility: 'medium',
    tone: 'amber'
  },
  {
    id: 'tokenized-stocks',
    title: 'سهام توکنایزشده',
    symbol: 'RHC',
    keywords: 'سهام توکنایز توکنایزشده رابین هود robinhood chain erc20',
    taxCategory: 'مصداق رمزارز (بند ۲۵ ماده ۳) — بدون معافیت بورسی',
    isExemptInIran: false,
    volatility: 'high',
    tone: 'emerald'
  },
  {
    id: 'perp-trade',
    title: 'ترید فعال (فارکس / Lighter)',
    symbol: 'TRADE',
    keywords: 'ترید معامله فارکس لایتر lighter perp dex فیوچرز',
    taxCategory: 'سود بسته‌شده درآمد عملیاتی — خارج از معافیت بورسی',
    isExemptInIran: false,
    volatility: 'high',
    tone: 'cyan'
  },
  {
    id: 'airdrop',
    title: 'ایردراپ، پوینت و پاداش',
    symbol: 'AIRDROP',
    keywords: 'ایردراپ پاداش پوینت lit جایزه airdrop',
    taxCategory: 'درآمد عادی به ارزش روز بازار در لحظه تسلط در کیف‌پول',
    isExemptInIran: false,
    volatility: 'high',
    tone: 'violet'
  },
  {
    id: 'staking-funding',
    title: 'استیکینگ و فاندینگ ساعتی',
    symbol: 'YIELD',
    keywords: 'استیکینگ فاندینگ سود ساعتی ییلد staking funding',
    taxCategory: 'درآمد مستمر محقق‌شده در لحظه تسویه',
    isExemptInIran: false,
    volatility: 'medium',
    tone: 'blue'
  },
  {
    id: 'fixed-atiyeh',
    title: 'صندوق ثابت / آتیه مفید',
    symbol: 'FUND',
    keywords: 'صندوق درآمد ثابت آتیه مفید بازنشستگی بورس معاف',
    taxCategory: 'معاف کامل از مالیات (۰٪ — تبصره ۱ ماده ۱۴۳ مکرر)',
    isExemptInIran: true,
    volatility: 'low',
    tone: 'emerald'
  }
];

export const MARKET_REGIME_OPTIONS: MarketRegimeOption[] = [
  { id: 'bull', title: 'بازار صعودی / پرسود', subtitle: 'سود محقق یا شناور فعال', tone: 'emerald' },
  { id: 'range', title: 'بازار رنج / خنثی', subtitle: 'درآمد معاملاتی متوقف یا اندک', tone: 'amber' },
  { id: 'bear', title: 'بازار خراب / ریزشی و ضرر', subtitle: 'افت پورتفولیو یا زیان تحقق‌یافته', tone: 'rose' }
];

export interface HybridProfileSelection {
  employmentId: EmploymentId;
  assetIds: AssetSourceId[];
  marketRegime: MarketRegimeId;
  /** حقوق ثابت ماهانه (میلیون تومان - اختیاری) */
  monthlySalaryM: number;
  /** سود یا زیان ماهانه بازار/ترید (میلیون تومان - می‌تواند منفی باشد) */
  monthlyMarketPnlM: number;
  /** ایردراپ/پاداش ماهانه (میلیون تومان - اختیاری) */
  monthlyRewardM: number;
}

export interface DeepAnalysisReport {
  headline: string;
  resilienceScore: number; // 0..100
  resilienceTone: GuideTone;
  iloStatus: string;
  publicPerception: string;
  marketImpact: string;
  insuranceAndBenefits: string;
  taxSummary: string;
  estimatedNetMonthlyM: number | null;
  actionPlan: string[];
}

export function generateDeepLocalAnalysis(selection: HybridProfileSelection): DeepAnalysisReport {
  const emp = EMPLOYMENT_OPTIONS.find((e) => e.id === selection.employmentId) ?? EMPLOYMENT_OPTIONS[0];
  const assets = ASSET_SOURCE_OPTIONS.filter((a) => selection.assetIds.includes(a.id));
  const market = MARKET_REGIME_OPTIONS.find((m) => m.id === selection.marketRegime) ?? MARKET_REGIME_OPTIONS[0];

  const hasCryptoOrTrade = assets.some((a) =>
    ['btc', 'eth', 'sol', 'perp-trade', 'tokenized-stocks', 'airdrop', 'staking-funding'].includes(a.id)
  );
  const hasExemptFund = assets.some((a) => a.id === 'fixed-atiyeh');
  const hasGold = assets.some((a) => a.id === 'gold');
  const hasAirdrop = assets.some((a) => a.id === 'airdrop');

  // محاسبه امتیاز تاب‌آوری مالی (0 تا 100)
  let score = emp.stabilityScore;
  if (hasExemptFund) score += 10;
  if (hasGold) score += 6;
  if (market.id === 'bull') score += 12;
  if (market.id === 'range') score -= 12;
  if (market.id === 'bear') score -= 24;
  if (!emp.hasFixedSalary && assets.length === 0) score -= 20;
  if (emp.hasFixedSalary && hasCryptoOrTrade && market.id === 'bear') score += 6; // حقوق ثابت ضربه‌گیر ریزش بازار است
  score = Math.max(8, Math.min(98, Math.round(score)));

  const resilienceTone: GuideTone =
    score >= 70 ? 'emerald' : score >= 45 ? 'amber' : 'rose';

  // ۱. وضعیت ILO و حقوقی
  const iloStatus = emp.hasFixedSalary
    ? `شاغل رسمی (${emp.shortLabel}) با جریان درآمد ترکیبی؛ سود دارایی‌های انتخاب‌شده درآمد مکمل محسوب می‌شود.`
    : hasCryptoOrTrade || hasGold || hasExemptFund
      ? market.id === 'bear'
        ? 'در آمار ILO بیکار محسوب نمی‌شوید اما جریان نقدی فعلی آسیب‌پذیر و نزدیک به صفر/زیان است.'
        : 'طبق ILO «بیکار» نیستید؛ بسته به حجم معاملات در رده «خوداشتغال» یا دارای «درآمد بدون کار» قرار می‌گیرید.'
      : 'فاقد شغل و منبع دارایی فعال؛ در آمار رسمی در جست‌وجوی شغل (بیکار) یا غیرفعال اقتصادی محسوب می‌شوید.';

  // ۲. نگاه عرف و مردم
  const publicPerception = emp.hasFixedSalary
    ? emp.id === 'contract-3m'
      ? 'در چشم مردم «سر کار» هستید اما قرارداد ۳ ماهه از نظر امنیت شغلی و وام بانکی شکننده دیده می‌شود.'
      : 'داشتن فیش حقوقی، بیمه و عیدی/سنوات باعث می‌شود از نظر عرف و بانک «شاغل معتبر» شناخته شوید، حتی اگر حقوق کم باشد.'
    : emp.id === 'contract-3m-expired'
      ? 'پس از تمدید نشدن قرارداد ۳ ماهه، در چشم مردم و بانک «بیکار» دیده می‌شوید؛ حتی اگر سود رمزارز یا طلا داشته باشید.'
      : emp.hasInsurance
        ? 'بیمه خویش‌فرما خلأ بازنشستگی را می‌پوشاند، اما به دلیل نداشتن فیش حقوقی ثابت همچنان در عرف «شغل آزاد/نامطمئن» دیده می‌شود.'
        : 'به‌دلیل نداشتن حقوق ماهانه، بیمه، تکمیلی، عیدی و سنوات، در نگاه عموم «بیکار» فرض می‌شوید حتی اگر سرمایه بالایی داشته باشید.';

  // ۳. اثر وضعیت بازار
  const marketImpact =
    market.id === 'bull'
      ? `در بازار صعودی، ${assets.map((a) => a.title).join('، ') || 'دارایی‌های شما'} سودآورند؛ اما سود قبل از فروش صرفاً «شناور» است و با فروش یا سواپ به «درآمد واقعی» تبدیل می‌شود.${hasAirdrop ? ' ایردراپ/پاداش در لحظه تسلط به ارزش روز بازار درآمد عادی محسوب می‌شود.' : ''}`
      : market.id === 'range'
        ? emp.hasFixedSalary
          ? 'در بازار رنج، سود ترید و ایردراپ نزدیک به صفر می‌شود؛ حقوق ماهانه (حتی کم) نقش حیاتی در پرداخت مخارج ثابت دارد.'
          : 'در بازار رنج، نبود حقوق ثابت باعث می‌شود هزینه‌های زندگی مستقیماً از اصل سرمایه برداشت شود که ریسک فرسایش دارایی را بالا می‌برد.'
        : emp.hasFixedSalary
          ? 'در بازار ریزشی/ضرر، تنها لنگر امنیت شما حقوق ماهانه و بیمه است؛ زیان تحقق‌یافته باعث کاهش درآمد خالص کل می‌شود.'
          : 'هشدار جدی: ترکیب «بازار ریزشی + نبود حقوق ثابت» خطرناک‌ترین حالت مالی است؛ فروش دارایی در ضرر هم اصل سرمایه را می‌سوزاند و هم پوشش بیمه/هزینه زندگی را مختل می‌کند.';

  // ۴. بیمه و مزایای کارمندی
  const insuranceAndBenefits = emp.hasInsurance
    ? emp.hasFixedSalary
      ? `پوشش بیمه و مزایا برقرار است${emp.id === 'contract-3m' ? ' (ولی در صورت عدم تمدید پس از ۳ ماه قطع می‌شود).' : '.'} برای مقایسه دقیق با درآمد مستقل، ارزش عیدی و سنوات را سالانه حدود ۲ تا ۳ ماه حقوق پایه در نظر بگیرید.`
      : 'با بیمه خویش‌فرما (۱۲٪ تا ۲۶٪)، سابقه بازنشستگی حفظ می‌شود؛ اما عیدی، سنوات و بیمه تکمیلی کارفرما ندارید و باید خودتان از سود تأمین کنید.'
    : 'هیچ بیمه تأمین اجتماعی و تکمیلی ندارید. برای رسیدن به حداقل امنیت مالی، ماهانه باید معادل ۱۲٪ تا ۲۶٪ یک حقوق پایه را برای بیمه اختیاری/مشاغل آزاد و تکمیلی کنار بگذارید.';

  // ۵. خلاصه مالیاتی ایران ۱۴۰۴–۱۴۰۵
  const taxNotes: string[] = [];
  if (emp.hasFixedSalary) taxNotes.push('حقوق کارمندی مشمول مالیات حقوق (ماده ۸۲)');
  if (hasExemptFund) taxNotes.push('صندوق‌های مجاز بورسی و آتیه مفید کاملاً معاف (۰٪)');
  if (assets.some((a) => ['btc', 'eth', 'sol'].includes(a.id))) {
    taxNotes.push('معاوضه رمزارز با رمزارز (با صورتحساب الکترونیکی) معاف؛ فروش نقدی غیرشفاف ریسک ماده ۱۱۹ دارد');
  }
  if (assets.some((a) => a.id === 'tokenized-stocks')) {
    taxNotes.push('سهام توکنایزشده مصداق رمزارز است (بند ۲۵ ماده ۳) و معافیت ۰٪ بورس تهران را ندارد');
  }
  if (hasAirdrop) taxNotes.push('ایردراپ/پاداش در لحظه تسلط درآمد عادی محسوب می‌شود');
  if (hasGold) taxNotes.push('طلای فیزیکی با کسر تورم در قانون ۱۴۰۴ و صندوق طلا معاف ۰٪');
  if (taxNotes.length === 0) taxNotes.push('منبع درآمدی مشمول خاصی انتخاب نشده است.');

  // ۶. برآورد جریان نقدی خالص ماهانه (اگر عدد وارد شده باشد)
  const hasAnyNumber =
    selection.monthlySalaryM > 0 || selection.monthlyMarketPnlM !== 0 || selection.monthlyRewardM > 0;
  const estimatedNetMonthlyM = hasAnyNumber
    ? Number((selection.monthlySalaryM + selection.monthlyMarketPnlM + selection.monthlyRewardM).toFixed(1))
    : null;

  // ۷. برنامه اقدام ۳ مرحله‌ای
  const actionPlan: string[] = [];
  if (!emp.hasInsurance) {
    actionPlan.push('بیمه خویش‌فرما/اختیاری تأمین اجتماعی (۱۲٪–۲۶٪) و بیمه تکمیلی انفرادی را فوری فعال کنید.');
  } else if (emp.id === 'contract-3m') {
    actionPlan.push('برای سناریوی تمدید نشدن قرارداد ۳ ماهه، حداقل ۳ تا ۶ ماه هزینه زندگی در صندوق نقدشونده (معاف ۰٪) ذخیره کنید.');
  } else {
    actionPlan.push('حقوق/بیمه فعلی را حفظ کرده و سود مازاد بازار را جداگانه مدیریت کنید.');
  }

  if (market.id === 'bear' || market.id === 'range') {
    actionPlan.push('در بازار رنج یا ریزشی، از برداشت مداوم از اصل دارایی‌های پرنوسان خودداری کنید و هزینه‌ها را روی جریان ثابت/نقد قفل کنید.');
  } else {
    actionPlan.push(`بخشی از سود محقق‌شده را به ابزارهای معاف از مالیات و تورم‌گریز (تورم ${ANNUAL_INFLATION_RATE}٪) مانند صندوق آتیه مفید یا صندوق طلا منتقل کنید.`);
  }

  if (hasCryptoOrTrade) {
    actionPlan.push('حساب بانکی خرج روزمره را از صرافی جدا کنید، از P2P ناشناس بالای ۵۰ م.ت پرهیز کنید و خروجی CSV تمام معاملات و ایردراپ‌ها را نگه دارید.');
  } else {
    actionPlan.push('فاکتور خرید دارایی‌ها (به‌خصوص طلا و صندوق‌ها) را برای تفکیک اصل سرمایه از سود واقعی بایگانی کنید.');
  }

  const headline =
    emp.id === 'contract-3m-expired'
      ? 'وضعیت بحرانی موقت: قطع حقوق/بیمه هم‌زمان با مدیریت دارایی'
      : emp.hasFixedSalary && market.id === 'bear'
        ? 'استراتژی ترکیبی مقاوم: حقوق ثابت ضربه‌گیر ضرر بازار است'
        : !emp.hasFixedSalary && market.id === 'bull'
          ? 'پردرآمدِ بدون فیش: سود بالا اما نیازمند بیمه و تثبیت دارایی'
          : !emp.hasFixedSalary && market.id === 'bear'
            ? 'هشدار فرسایش سرمایه: نبود حقوق ثابت + بازار ریزشی'
            : emp.hasFixedSalary && market.id === 'bull'
              ? 'ترکیب متوازن و رو به رشد: حقوق + بیمه + سود بازار'
              : 'وضعیت ترکیبی نیازمند مدیریت نقدینگی و پوشش تورم';

  return {
    headline,
    resilienceScore: score,
    resilienceTone,
    iloStatus,
    publicPerception,
    marketImpact,
    insuranceAndBenefits,
    taxSummary: taxNotes.join(' · '),
    estimatedNetMonthlyM,
    actionPlan
  };
}

/** ساخت پرامپت دقیق و فشرده برای ارسال به دستیار AI جمینای دارینو */
export function buildAssistantPrompt(selection: HybridProfileSelection): string {
  const emp = EMPLOYMENT_OPTIONS.find((e) => e.id === selection.employmentId) ?? EMPLOYMENT_OPTIONS[0];
  const assets = ASSET_SOURCE_OPTIONS.filter((a) => selection.assetIds.includes(a.id));
  const market = MARKET_REGIME_OPTIONS.find((m) => m.id === selection.marketRegime) ?? MARKET_REGIME_OPTIONS[0];

  const assetList = assets.length > 0 ? assets.map((a) => `${a.title} (${a.symbol})`).join('، ') : 'ندارد';
  const nums = [
    selection.monthlySalaryM > 0 ? `حقوق ثابت ماهانه: ${selection.monthlySalaryM} م.ت` : null,
    selection.monthlyMarketPnlM !== 0 ? `سود/زیان ماهانه بازار: ${selection.monthlyMarketPnlM} م.ت` : null,
    selection.monthlyRewardM > 0 ? `ایردراپ/پاداش ماهانه: ${selection.monthlyRewardM} م.ت` : null
  ]
    .filter(Boolean)
    .join(' | ');

  return [
    'یک تحلیل عمیق، کاربردی و بدون کلی‌گویی از وضعیت ترکیبی شغلی، درآمدی، بیمه‌ای و مالیاتی من در ایران (قوانین ۱۴۰۴–۱۴۰۵ و تورم ۹۵٪) ارائه بده:',
    `- وضعیت شغلی و قرارداد: ${emp.title}`,
    `- منابع سرمایه‌گذاری/درآمد: ${assetList}`,
    `- وضعیت فعلی بازار: ${market.title} (${market.subtitle})`,
    nums ? `- برآورد ارقام ماهانه: ${nums}` : null,
    'لطفاً در پاسخ دقیقاً این ۴ بخش را پوشش بده:',
    '۱) آیا از نظر قانون، آمار ILO و اقتصاد درآمد دارم یا بیکار محسوب می‌شوم؟ (با مقایسه نسبت به چشم مردم)',
    '۲) مقایسه خالص واقعی وضعیت من با کارمند تمام‌وقت (بیمه تأمین اجتماعی ۱۲٪–۲۶٪، بیمه تکمیلی، عیدی و سنوات و تورم ۹۵٪)',
    '۳) ریسک مالیاتی ایران روی هر کدام از منابع من (معافیت ۰٪ صندوق، معاوضه رمزارز، سهام توکنایز، ایردراپ، ماده ۱۱۹)',
    '۴) ۳ اقدام فوری و مشخص برای ۶ ماه آینده (مخصوصاً اگر بازار رنج/ریزش شود یا قرارداد تمدید نشود).'
  ]
    .filter(Boolean)
    .join('\n');
}
