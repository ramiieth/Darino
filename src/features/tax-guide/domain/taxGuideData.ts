/**
 * داده‌های ساختاریافتهٔ «مرجع تشخیص درآمد و غیردرآمد»
 * برگرفته از سند ۱۴ صفحه‌ای قوانین مالیاتی ایران (۱۴۰۴–۱۴۰۵) و استانداردهای بین‌المللی،
 * همراه با لوپ نقد سناریوهای واقعی (بدون حقوق ثابت/بیمه، رمزارزها: BTC/ETH/SOL، طلا و سهام توکنایزشده).
 */

export type GuideTone = 'emerald' | 'blue' | 'amber' | 'cyan' | 'violet' | 'rose' | 'slate';

export interface GuideChapter {
  id: string;
  num: string;
  shortTitle: string;
  tone: GuideTone;
}

export const GUIDE_CHAPTERS: GuideChapter[] = [
  { id: 'basics', num: '۱', shortTitle: 'مبانی و تعریف', tone: 'blue' },
  { id: 'classifier', num: '۲', shortTitle: 'تشخیص سریع', tone: 'emerald' },
  { id: 'hybrid', num: '۳', shortTitle: 'تحلیل ترکیبی و AI', tone: 'violet' },
  { id: 'critique', num: '۴', shortTitle: 'بیکار یا پردرآمد؟', tone: 'cyan' },
  { id: 'global', num: '۵', shortTitle: 'معیارهای جهانی', tone: 'blue' },
  { id: 'platforms', num: '۶', shortTitle: 'بازارها و نرخ‌ها', tone: 'amber' },
  { id: 'funds', num: '۷', shortTitle: 'تورم ۹۵٪ و ابطال', tone: 'amber' },
  { id: 'boundaries', num: '۸', shortTitle: 'فهرست ۱۲گانه', tone: 'rose' }
];

// ---------- تشخیص‌گر سریع: آیا این «درآمد» است؟ ----------
export type VerdictType = 'income' | 'unrealized' | 'non-income';

export interface QuickScenario {
  id: string;
  label: string;
  shortAsset: string;
  verdict: VerdictType;
  verdictBadge: string;
  publicView: string;
  lawView: string;
  taxNote: string;
  actionTip: string;
  tone: GuideTone;
}

export const QUICK_SCENARIOS: QuickScenario[] = [
  {
    id: 'crypto-sold',
    label: 'فروش بیت‌کوین، اتریوم یا سولانا با سود',
    shortAsset: 'BTC / ETH / SOL',
    verdict: 'income',
    verdictBadge: 'درآمد تحقق‌یافته',
    publicView: 'اغلب «شغل» دیده نمی‌شود چون فیش حقوقی و بیمه ندارد.',
    lawView: 'چون معامله بسته شده، مازاد فروش بر خرید قطعاً درآمد است.',
    taxNote: 'معاوضه رمزارز با رمزارز (با صورتحساب الکترونیکی) معاف؛ فروش نقدی غیرشفاف مشمول ریسک ماده ۱۱۹ و قانون ۱۴۰۴.',
    actionTip: 'تاریخچه خرید/فروش و نرخ تبدیل (CSV) را بایگانی کنید.',
    tone: 'emerald'
  },
  {
    id: 'crypto-hold',
    label: 'نگهداری طلا، BTC، ETH، SOL یا توکن سهام (بدون فروش)',
    shortAsset: 'هولد / شناور',
    verdict: 'unrealized',
    verdictBadge: 'هنوز درآمد نیست',
    publicView: 'در چشم مردم ثروت بیشتر شده، ولی «درآمد ماهانه» ندارد.',
    lawView: 'سود شناور (Unrealized) تا قبل از فروش یا سواپ درآمد مالیاتی نیست.',
    taxNote: 'هیچ مالیاتی تا لحظه تحقق (فروش/تسویه) تعلق نمی‌گیرد.',
    actionTip: 'در محاسبه شخصی، فقط مازاد بر تورم ۹۵٪ را رشد واقعی حساب کنید.',
    tone: 'amber'
  },
  {
    id: 'trade-profit',
    label: 'سود ترید بدون حقوق ثابت و بیمه',
    shortAsset: 'ترید / فارکس / پرپ',
    verdict: 'income',
    verdictBadge: 'درآمد (خوداشتغال)',
    publicView: 'به دلیل نداشتن حقوق ماهانه، بیمه، عیدی و سنوات «بیکار» فرض می‌شود.',
    lawView: 'طبق ILO و اقتصاد، نه بیکار است و نه بی‌درآمد؛ خوداشتغال یا دارای درآمد مالی است.',
    taxNote: 'در فارکس/دکس معافیت بورسی ۰٪ ندارد؛ سود بسته‌شده و فاندینگ مثبت درآمد محسوب می‌شوند.',
    actionTip: 'برای مقایسه منصفانه با کارمند، هزینه بیمه (۱۲٪–۲۶٪) و عیدی/سنوات را از سود کم کنید.',
    tone: 'blue'
  },
  {
    id: 'gold-physical',
    label: 'فروش طلای فیزیکی با سود اسمی',
    shortAsset: 'طلای فیزیکی',
    verdict: 'income',
    verdictBadge: 'درآمد (با تعدیل تورم)',
    publicView: 'معمولاً پس‌انداز دیده می‌شود، نه درآمد جاری.',
    lawView: 'مازاد واقعی فروش بر قیمت خرید درآمد سرمایه‌ای است؛ رشد صرفاً تورمی درآمد نیست.',
    taxNote: 'غیربورسی و مشمول قانون سوداگری ۱۴۰۴ (تبصره ۲ ماده ۴۹ کسر تورم را لحاظ می‌کند).',
    actionTip: 'فاکتور خرید را نگه دارید تا اصل سرمایه و رشد تورمی از سود واقعی تفکیک شود.',
    tone: 'amber'
  },
  {
    id: 'tokenized-stock',
    label: 'فروش یا سواپ سهام توکنایزشده (Robinhood Chain)',
    shortAsset: 'سهام توکنایز',
    verdict: 'income',
    verdictBadge: 'درآمد رمزارزی',
    publicView: 'سرمایه‌گذاری مدرن دیده می‌شود، بدون فیش و بیمه.',
    lawView: 'در لحظه فروش یا سواپ توکن ERC-20، سود تحقق‌یافته درآمد است.',
    taxNote: 'در ایران مصداق رمزارز است (بند ۲۵ ماده ۳) و معافیت ۰٪ بورس تهران را ندارد.',
    actionTip: 'ضریب سود سهام (multiplier) و سواپ‌ها را جداگانه ثبت کنید.',
    tone: 'cyan'
  },
  {
    id: 'fund-redeem',
    label: 'ابطال واحدهای صندوق آتیه مفید یا طلا',
    shortAsset: 'ابطال صندوق',
    verdict: 'income',
    verdictBadge: 'فقط سودش درآمد است',
    publicView: 'کل مبلغ واریزی به حساب ممکن است اشتباهاً درآمد فرض شود.',
    lawView: 'بخش اصل سرمایه «غیردرآمد» و فقط مازاد بر قیمت خرید «درآمد سرمایه‌ای» است.',
    taxNote: 'صندوق‌های مجاز بورس ایران کاملاً معاف از مالیات (۰٪) هستند.',
    actionTip: 'مقدار اصل و سود را با شبیه‌ساز ابطال در همین صفحه تفکیک کنید.',
    tone: 'emerald'
  },
  {
    id: 'staking-airdrop',
    label: 'استیکینگ، فاندینگ مثبت، ماینینگ و ایردراپ',
    shortAsset: 'پاداش و ییلد',
    verdict: 'income',
    verdictBadge: 'درآمد عادی/مستمر',
    publicView: 'درآمد غیررسمی و خارج از مدارک بانکی شناخته می‌شود.',
    lawView: 'در لحظه دریافت و قابلیت برداشت در کیف‌پول، به ارزش روز بازار درآمد است.',
    taxNote: 'ارزش روز دریافت، مبنای قیمت خرید بعدی برای محاسبه سود/زیان فروش می‌شود.',
    actionTip: 'زمان و قیمت دلاری لحظه دریافت توکن (مثل LIT) را ثبت کنید.',
    tone: 'violet'
  },
  {
    id: 'transfer-loan',
    label: 'وام، قرض یا جابه‌جایی بین حساب‌های خودتان',
    shortAsset: 'انتقال / وام',
    verdict: 'non-income',
    verdictBadge: 'درآمد نیست',
    publicView: 'گردش حساب بالا ممکن است سوءتفاهم ایجاد کند.',
    lawView: 'ثروت جدیدی خلق نمی‌شود؛ وام تعهد بازپرداخت دارد و انتقال شخصی جابه‌جایی است.',
    taxNote: 'نیازمند نگهداری قرارداد وام و جداسازی حساب شخصی از حساب صرافی.',
    actionTip: 'برای جلوگیری از ریسک ماده ۱۱۹، حساب مخارج روزمره را جدا کنید.',
    tone: 'rose'
  }
];

// ---------- صفحه ۱: سه تعریف پایه + آزمون ۳مرحله‌ای تشخیص درآمد ----------
export interface CoreConcept {
  id: 'income' | 'salary' | 'investment';
  title: string;
  enTerm: string;
  summary: string;
  example: string;
  tag: string;
  tone: GuideTone;
}

export const CORE_CONCEPTS: CoreConcept[] = [
  {
    id: 'income',
    title: 'درآمد',
    enTerm: 'Income',
    summary: 'هر افزایش خالص و محقق‌شده در قدرت خرید: حقوق، سود ترید، رمزارز، طلا، سود سهام و عایدی سرمایه.',
    example: 'خرید بیت‌کوین در ۵۰۰ م.ت و فروش در ۷۰۰ م.ت ← فقط ۲۰۰ م.ت سود تحقق‌یافته درآمد است.',
    tag: 'مفهوم مادر',
    tone: 'emerald'
  },
  {
    id: 'salary',
    title: 'حقوق',
    enTerm: 'Salary / Wage',
    summary: 'فقط پاداش کارمندی در رابطه کارفرمایی؛ نداشتن فیش حقوقی، بیمه و عیدی یعنی «بی‌حقوق»، نه «بی‌درآمد».',
    example: 'تریدر بدون فیش حقوقی ممکن است درآمد بالاتری از کارمند داشته باشد، ولی بیمه و سنوات ندارد.',
    tag: 'زیرمجموعه درآمد',
    tone: 'blue'
  },
  {
    id: 'investment',
    title: 'سرمایه‌گذاری',
    enTerm: 'Investment',
    summary: 'اصل پول درآمد نیست؛ فقط سود نقدی دوره‌ای و مازاد واقعی فروش دارایی «درآمد سرمایه‌ای» است.',
    example: 'واریز ۱۰۰ م.ت به صندوق درآمد نیست؛ سود ماهانه یا مازاد فروش آن درآمد است.',
    tag: 'رشد دارایی',
    tone: 'amber'
  }
];

export interface GlenshawStep {
  id: string;
  num: string;
  title: string;
  enTerm: string;
  question: string;
  passExample: string;
  failExample: string;
  tone: GuideTone;
}

export const GLENSHAW_STEPS: GlenshawStep[] = [
  {
    id: 'wealth',
    num: '۱',
    title: 'افزایش قطعی ثروت',
    enTerm: 'Accession to Wealth',
    question: 'آیا ثروت خالص شما واقعاً بیشتر شده است؟',
    passExample: 'سود بسته‌شده معامله، پاداش ایردراپ، اجاره یا حقوق.',
    failExample: 'وام بانکی (تعهد بازپرداخت دارد) یا انتقال بین حساب‌های خودتان.',
    tone: 'blue'
  },
  {
    id: 'realized',
    num: '۲',
    title: 'تحقق روشن',
    enTerm: 'Clearly Realized',
    question: 'آیا رویداد فروش، سواپ یا تسویه اتفاق افتاده است؟',
    passExample: 'فروش طلا، BTC/ETH/SOL، بستن پوزیشن یا ابطال واحد صندوق.',
    failExample: 'رشد قیمت طلا یا هولد رمزارز بدون فروش (سود شناور).',
    tone: 'emerald'
  },
  {
    id: 'dominion',
    num: '۳',
    title: 'تسلط کامل مودی',
    enTerm: 'Complete Dominion',
    question: 'آیا پول یا دارایی آزادانه در اختیار و قابل برداشت است؟',
    passExample: 'توکن قابل برداشت در ولت، سود واریزی به حساب یا فاندینگ تسویه‌شده.',
    failExample: 'پول پیش مسکن، تنخواه شرکت یا پاداش قفل‌شده بدون حق برداشت.',
    tone: 'violet'
  }
];

// ---------- صفحه ۲: چهار شاخص کلان ----------
export interface MacroMetricCard {
  id: 'speculation-cap' | 'glenshaw' | 'bourse-exempt' | 'inflation';
  source: string;
  value: string;
  title: string;
  summary: string;
  tone: GuideTone;
}

export const MACRO_METRICS: MacroMetricCard[] = [
  {
    id: 'speculation-cap',
    source: 'ماده ۲۹ قانون سوداگری ۱۴۰۴',
    value: '۳۵٪',
    title: 'سقف مالیات عایدی کوتاه‌مدت',
    summary: 'دارایی غیربورسی زیر ۱ سال (۱۰ واحد بالاتر از ماده ۱۳۱).',
    tone: 'rose'
  },
  {
    id: 'glenshaw',
    source: 'استاندارد Glenshaw',
    value: '۳ شرط',
    title: 'معیار تحقق درآمد',
    summary: 'افزایش قطعی ثروت، تحقق روشن (فروش) و تسلط کامل مودی.',
    tone: 'blue'
  },
  {
    id: 'bourse-exempt',
    source: 'تبصره ۱ ماده ۱۴۳ مکرر',
    value: '۰٪',
    title: 'مالیات صندوق‌های بورسی ایران',
    summary: 'درآمد محسوب می‌شوند اما کاملاً معاف از مالیات‌اند.',
    tone: 'emerald'
  },
  {
    id: 'inflation',
    source: 'بانک مرکزی (آبان ۱۴۰۵)',
    value: '۹۵٪',
    title: 'تورم سالانه مناطق شهری',
    summary: 'فقط مازاد بازدهی بر این نرخ، سود واقعی و افزایش قدرت خرید است.',
    tone: 'amber'
  }
];

export const ANNUAL_INFLATION_RATE = 95;

// ---------- لوپ نقد: چشم مردم vs قانون و اقتصاد ----------
export interface RealityCheckRow {
  id: string;
  aspect: string;
  publicPerception: string;
  legalEconomicReality: string;
  tone: GuideTone;
}

export const REALITY_CHECK_ROWS: RealityCheckRow[] = [
  {
    id: 'status',
    aspect: 'وضعیت اشتغال',
    publicPerception: 'چون کارمند نیست و ساعت اداری ندارد، «بیکار» دیده می‌شود.',
    legalEconomicReality: 'طبق ILO بیکار فقط فرد جویای کار است؛ تریدر/سرمایه‌گذار تمام‌وقت خوداشتغال یا دارای «درآمد بدون کار» است.',
    tone: 'blue'
  },
  {
    id: 'payslip',
    aspect: 'حقوق ماهانه و فیش',
    publicPerception: 'درآمد یعنی واریز ثابت اول ماه و گواهی کسر از حقوق.',
    legalEconomicReality: 'درآمد می‌تواند نامنظم یا فصلی باشد (فروش BTC/ETH/SOL، طلا، ترید یا ابطال صندوق).',
    tone: 'cyan'
  },
  {
    id: 'benefits',
    aspect: 'بیمه، تکمیلی، عیدی و سنوات',
    publicPerception: 'داشتن بیمه و عیدی نشانه «شغل واقعی» و امنیت مالی است.',
    legalEconomicReality: 'درآمد مستقل بدون این مزایا «ناخالص» است؛ برای مقایسه با حقوق کارمند باید ۱۲٪–۲۶٪ بیمه + تکمیلی + عیدی/سنوات کسر شود.',
    tone: 'amber'
  },
  {
    id: 'inflation',
    aspect: 'سود اسمی vs واقعی',
    publicPerception: 'اگر سرمایه عددی بیشتر شد، یعنی سود کرده است.',
    legalEconomicReality: 'با تورم ۹۵٪، رشد کمتر از آن حتی با معافیت مالیاتی، کاهش قدرت خرید واقعی است.',
    tone: 'rose'
  }
];

// ---------- صفحه ۳: چهار لنز تحلیلی ----------
export interface AnalyticalLens {
  id: string;
  num: string;
  title: string;
  summary: string;
  criterion: string;
  tone: GuideTone;
}

export const ANALYTICAL_LENSES: AnalyticalLens[] = [
  {
    id: 'economic',
    num: '۱',
    title: 'لنز اقتصادی (هیکس)',
    summary: 'تفاوتی بین حقوق، ترید و رشد دارایی نیست؛ تنها تغییر خالص قدرت خرید واقعی پس از کسر تورم درآمد است.',
    criterion: 'حفظ قدرت خرید واقعی',
    tone: 'blue'
  },
  {
    id: 'legal',
    num: '۲',
    title: 'لنز حقوقی و مالیاتی',
    summary: 'سود شناور درآمد مالیاتی نیست؛ درآمد در لحظه تحقق (فروش/بستن معامله) ایجاد می‌شود نه واریز بانکی.',
    criterion: 'بستن معامله یا دریافت نقدی',
    tone: 'cyan'
  },
  {
    id: 'accounting',
    num: '۳',
    title: 'لنز حسابداری (IFRS / ایران)',
    summary: 'در استاندارد ۱۵، رشد سرمایه‌گذاری بلندمدت قبل از فروش در «مازاد تجدید ارزیابی» می‌رود نه سود دوره.',
    criterion: 'تفکیک دارایی جاری و بلندمدت',
    tone: 'emerald'
  },
  {
    id: 'labor',
    num: '۴',
    title: 'لنز بازار کار (ILO)',
    summary: 'کسی که از ترید یا سود سرمایه زندگی می‌کند بیکار نیست؛ خوداشتغال است یا دارای «درآمد بدون کار».',
    criterion: 'جستجوی کار یا خویش‌فرمایی',
    tone: 'amber'
  }
];

// ---------- صفحه ۴: جمعیت در سن کار ایران (تابستان ۱۴۰۴) ----------
export interface WorkforceSlice {
  id: 'inactive' | 'employed' | 'unemployed';
  label: string;
  millions: number;
  percent: number;
  color: string;
  tone: GuideTone;
}

export const WORKFORCE_TOTAL_MILLIONS = 66.09;

export const WORKFORCE_SLICES: WorkforceSlice[] = [
  { id: 'inactive', label: 'غیرفعال اقتصادی (شامل درآمد بدون کار)', millions: 39.11, percent: 59.2, color: '#06B6D4', tone: 'cyan' },
  { id: 'employed', label: 'شاغل و خوداشتغال (۱۵ سال به بالا)', millions: 24.96, percent: 37.8, color: '#2E5BFF', tone: 'blue' },
  { id: 'unemployed', label: 'بیکاران در جستجوی شغل', millions: 2.02, percent: 3.0, color: '#E11D48', tone: 'rose' }
];

// ---------- صفحه ۵: استانداردهای بین‌المللی و چالش‌های ایران ----------
export type JurisdictionCode = 'US' | 'UK' | 'PROP' | 'AU';

export interface JurisdictionRule {
  code: JurisdictionCode;
  title: string;
  badge: string;
  summary: string;
  criterion: string;
  tone: GuideTone;
}

export const JURISDICTION_RULES: JurisdictionRule[] = [
  {
    code: 'US',
    title: 'آمریکا (IRS) — وضعیت TTS',
    badge: 'Section 475(f)',
    summary: 'حدود ۷۲۰ معامله در سال (۴ روز در هفته، نگهداری تا ۳۱ روز). با انتخاب 475(f) سود/زیان به درآمد عادی تبدیل می‌شود.',
    criterion: 'معامله‌گر روزانه تمام‌وقت',
    tone: 'blue'
  },
  {
    code: 'UK',
    title: 'بریتانیا (HMRC)',
    badge: '۲۰٪ تا ۴۵٪',
    summary: 'فقط با بسامد بسیار بالا و ساختار سازمانی مشمول مالیات درآمد است؛ در غیر این صورت عایدی سرمایه (۱۸٪ و ۲۴٪).',
    criterion: 'بسامد و سازمان‌یافتگی',
    tone: 'rose'
  },
  {
    code: 'PROP',
    title: 'پراپ‌فرم‌ها (Prop Firms)',
    badge: 'درآمد خدمات',
    summary: 'چون معامله با سرمایه شرکت ثالث است، Payout عایدی سرمایه نیست؛ درآمد خدمات و خویش‌فرمایی محسوب می‌شود.',
    criterion: 'ارائه خدمات معاملاتی',
    tone: 'cyan'
  },
  {
    code: 'AU',
    title: 'استرالیا (ATO)',
    badge: 'حساب درآمدی',
    summary: 'به‌دلیل قصد نوسان‌گیری کوتاه‌مدت، مالیات پلکانی عادی دارد و از تخفیف ۵۰٪ نگهداری بالای ۱۲ ماه محروم است.',
    criterion: 'قصد کسب سود کوتاه‌مدت',
    tone: 'amber'
  }
];

export interface IranChallenge {
  id: 'insurance' | 'credit' | 'visa';
  title: string;
  challenge: string;
  solution: string;
  tone: GuideTone;
}

export const IRAN_CHALLENGES: IranChallenge[] = [
  {
    id: 'insurance',
    title: 'بیمه و بازنشستگی',
    challenge: 'فقدان بیمه کارفرما، تکمیلی، عیدی و سنوات.',
    solution: 'بیمه حرف و مشاغل آزاد یا اختیاری تأمین اجتماعی (۱۲٪ تا ۲۶٪) + بیمه تکمیلی انفرادی.',
    tone: 'emerald'
  },
  {
    id: 'credit',
    title: 'وام و اعتبار بانکی',
    challenge: 'نبود گواهی کسر از حقوق و رتبه سنتی.',
    solution: 'وام مبتنی بر میانگین حساب (نئوبانک‌ها) یا وثیقه رمزارز و صندوق (۴۰٪ تا ۷۵٪).',
    tone: 'amber'
  },
  {
    id: 'visa',
    title: 'ویزا و تمکن مالی',
    challenge: 'ریسک واریز یکجای پول بدون مدرک شغلی.',
    solution: 'گردش حساب منظم ۶ ماهه، سند ملکی، ثبت شرکت یا پرونده مالیاتی شفاف.',
    tone: 'blue'
  }
];

// ---------- صفحه ۶: چهار جریان مالی پلتفرم‌های مدرن ----------
export interface PlatformFlowLayer {
  id: string;
  num: string;
  title: string;
  badge: string;
  summary: string;
  taxMoment: string;
  tone: GuideTone;
  isIncome: boolean;
}

export const PLATFORM_FLOW_LAYERS: PlatformFlowLayer[] = [
  {
    id: 'realized',
    num: '۱',
    title: 'سود بسته‌شده (Realized)',
    badge: 'درآمد قطعی',
    summary: 'بستن پوزیشن در Lighter یا فروش/سواپ توکن سهام (ERC-20) در Robinhood و رمزارزها (BTC/ETH/SOL).',
    taxMoment: 'بستن معامله یا سواپ',
    tone: 'emerald',
    isIncome: true
  },
  {
    id: 'funding-div',
    num: '۲',
    title: 'فاندینگ ساعتی و سود سهام',
    badge: 'درآمد مستمر',
    summary: 'تسویه ساعتی فاندینگ در Lighter یا بازسرمایه‌گذاری سود سهام از طریق ضریب multiplier در Robinhood.',
    taxMoment: 'تسویه ساعتی / معادل سود سهام',
    tone: 'blue',
    isIncome: true
  },
  {
    id: 'airdrop',
    num: '۳',
    title: 'ایردراپ LIT، استیکینگ و پوینت‌ها',
    badge: 'درآمد عادی',
    summary: 'در لحظه تسلط و قابلیت برداشت به ارزش روز بازار درآمد عادی است و مبنای خرید بعدی می‌شود.',
    taxMoment: 'دریافت و تسلط در کیف‌پول',
    tone: 'violet',
    isIncome: true
  },
  {
    id: 'unrealized',
    num: '۴',
    title: 'سود شناور پوزیشن باز (Unrealized)',
    badge: 'هنوز درآمد نیست',
    summary: 'رشد قیمت طلا، BTC/ETH/SOL یا پوزیشن باز در دکس پیش از فروش یا تسویه.',
    taxMoment: 'سود کاغذی تا زمان تسویه',
    tone: 'slate',
    isIncome: false
  }
];

// ---------- صفحه ۷: مقایسه نرخ‌های مالیاتی ایران، آمریکا و آلمان ----------
export const TAX_RATE_COMPARISON = {
  labels: ['سود صندوق و سهام بورس', 'عایدی بلندمدت بالای ۱ سال'],
  iran: [0, 25],
  usa: [37, 20],
  germany: [25, 26.37]
};

// ---------- صفحه ۸: جدول تطبیقی سه میدان معاملاتی ----------
export interface TradingVenueComparison {
  id: 'forex' | 'lighter' | 'robinhood';
  name: string;
  tag: string;
  structure: string;
  iranStatus: string;
  globalStandard: string;
  tone: GuideTone;
}

export const TRADING_VENUES_TABLE: TradingVenueComparison[] = [
  {
    id: 'forex',
    name: 'فارکس (Forex)',
    tag: 'CFD & FX',
    structure: 'جفت‌ارز و CFD؛ تحقق در لحظه بستن معامله.',
    iranStatus: 'مشمول ماده ۱ و نرخ پلکانی ماده ۱۳۱ (۱۵٪ تا ۲۵٪) هنگام رصد بانکی.',
    globalStandard: 'آمریکا: بخش 988 (درآمد عادی)؛ آتی CME: بخش 1256 (60/40).',
    tone: 'blue'
  },
  {
    id: 'lighter',
    name: 'Lighter.xyz',
    tag: 'Perp DEX',
    structure: 'Rollup اتریوم؛ کارمزد ۰، فاندینگ ساعتی و ایردراپ LIT.',
    iranStatus: 'درآمد عملیاتی رمزارزی؛ خارج از معافیت بورسی؛ بدون فرم خودکار.',
    globalStandard: 'آمریکا: خارج از بخش 1256؛ آلمان: نرخ ۲۵٪ سرمایه بدون معافیت سالانه.',
    tone: 'cyan'
  },
  {
    id: 'robinhood',
    name: 'Robinhood Chain',
    tag: 'L2 Arbitrum',
    structure: 'لایه ۲ Arbitrum؛ توکن سهام با پشتوانه ۱:۱.',
    iranStatus: 'مصداق رمزارز (بند ۲۵ ماده ۳)؛ بدون معافیت بورسی (تبصره ۷ ماده ۴۶).',
    globalStandard: 'عایدی سرمایه اسپات + احتمال مالیات معادل سود سهام (Look-through).',
    tone: 'emerald'
  }
];

// ---------- صفحه ۹: بازدهی اسمی در برابر واقعی صندوق‌ها (تورم ۹۵٪) ----------
export interface FundRealReturn {
  id: string;
  name: string;
  nominalPct: number;
  pdfRealPct: number;
  fisherRealPct: number;
  hasPdfDiscrepancyNote?: boolean;
}

export function calcFisherRealReturn(nominalPct: number, inflationPct = ANNUAL_INFLATION_RATE): number {
  const real = ((1 + nominalPct / 100) / (1 + inflationPct / 100) - 1) * 100;
  return Number(real.toFixed(1));
}

export const FUND_RETURNS: FundRealReturn[] = [
  {
    id: 'lotus',
    name: 'صندوق درآمد ثابت لوتوس',
    nominalPct: 35.12,
    pdfRealPct: -3.6,
    fisherRealPct: calcFisherRealReturn(35.12),
    hasPdfDiscrepancyNote: true
  },
  {
    id: 'avand',
    name: 'صندوق درآمد ثابت آوند',
    nominalPct: 37.15,
    pdfRealPct: -21.4,
    fisherRealPct: calcFisherRealReturn(37.15)
  },
  {
    id: 'afra',
    name: 'صندوق درآمد ثابت افرا',
    nominalPct: 42.5,
    pdfRealPct: -18.3,
    fisherRealPct: calcFisherRealReturn(42.5)
  },
  {
    id: 'atiyeh',
    name: 'صندوق بازنشستگی آتیه مفید',
    nominalPct: 164.1,
    pdfRealPct: 51.3,
    fisherRealPct: calcFisherRealReturn(164.1)
  }
];

// ---------- صفحه ۱۰: ترکیب دارایی صندوق آتیه مفید ----------
export interface PortfolioAllocationSlice {
  id: string;
  label: string;
  percent: number;
  color: string;
  tone: GuideTone;
}

export const ATIYEH_ALLOCATION: PortfolioAllocationSlice[] = [
  { id: 'equity', label: 'سهام بورسی و فرابورسی', percent: 63.02, color: '#2E5BFF', tone: 'blue' },
  { id: 'cash', label: 'نقد و سپرده بانکی', percent: 17.62, color: '#06B6D4', tone: 'cyan' },
  { id: 'gold', label: 'شمش و گواهی طلا', percent: 15.15, color: '#D97706', tone: 'amber' },
  { id: 'fixed', label: 'اوراق درآمد ثابت و سایر', percent: 4.21, color: '#0F9D6B', tone: 'emerald' }
];

// ---------- صفحه ۱۱: شبیه‌سازی برداشت ۱۰۰ میلیون تومانی ----------
export interface RedemptionScenario {
  id: string;
  label: string;
  principalShare: number;
  gainShare: number;
  totalGrowthPct: number;
}

export function calcRedemptionSplit(withdrawalAmount: number, totalGrowthPct: number): {
  principalAmount: number;
  gainAmount: number;
  principalPct: number;
  gainPct: number;
} {
  const safeWithdrawal = Math.max(0, withdrawalAmount);
  const safeGrowth = Math.max(0, totalGrowthPct);
  const principalRatio = 1 / (1 + safeGrowth / 100);
  const principalAmount = safeWithdrawal * principalRatio;
  const gainAmount = safeWithdrawal - principalAmount;
  return {
    principalAmount,
    gainAmount,
    principalPct: Number((principalRatio * 100).toFixed(1)),
    gainPct: Number(((1 - principalRatio) * 100).toFixed(1))
  };
}

export const REDEMPTION_SCENARIOS: RedemptionScenario[] = [
  { id: 'atiyeh-y1', label: 'آتیه مفید (سال اول، رشد ۱۶۴٪)', principalShare: 37.9, gainShare: 62.1, totalGrowthPct: 164 },
  { id: 'atiyeh-y2', label: 'آتیه مفید (سال دوم، مرکب)', principalShare: 18.9, gainShare: 81.1, totalGrowthPct: 429 },
  { id: 'fixed', label: 'درآمد ثابت (رشد ۳۷٪)', principalShare: 72.9, gainShare: 27.1, totalGrowthPct: 37.15 }
];

// ---------- صفحات ۱۲ و ۱۳: مرزبندی قطعی درآمد / غیردرآمد ----------
export interface IncomeClassificationItem {
  id: string;
  num: string;
  title: string;
  summary: string;
  example: string;
  badge: string;
  isIncome: boolean;
  iconKey:
    | 'trade'
    | 'briefcase'
    | 'chart-up'
    | 'coins'
    | 'award'
    | 'rotate'
    | 'transfer'
    | 'clock'
    | 'inflation'
    | 'loan'
    | 'deposit'
    | 'shield';
}

export const INCOME_CLASSIFICATIONS: IncomeClassificationItem[] = [
  {
    id: 'inc-1',
    num: '۱',
    title: 'سود ترید و فروش رمزارز',
    summary: 'سود بسته‌شده فارکس، Lighter، فروش BTC/ETH/SOL و سواپ سهام توکنایزشده در Robinhood.',
    example: 'بستن پوزیشن ETH با ۸۰۰ دلار سود یا فروش توکن سهام با سود محقق‌شده.',
    badge: 'درآمد',
    isIncome: true,
    iconKey: 'trade'
  },
  {
    id: 'inc-2',
    num: '۲',
    title: 'حقوق، فریلنسری و پراپ',
    summary: 'حقوق کارمندی (ماده ۸۲)، مشاغل (ماده ۹۳) و سهم سود پراپ‌فرم‌ها (Payout).',
    example: 'فیش حقوقی ماهانه، قرارداد طراحی یا برداشت سود ۱,۵۰۰ دلاری از حساب پراپ.',
    badge: 'قطعاً درآمد',
    isIncome: true,
    iconKey: 'briefcase'
  },
  {
    id: 'inc-3',
    num: '۳',
    title: 'مازاد فروش دارایی و ابطال صندوق',
    summary: 'مابه‌التفاوت مثبت در سهام/صندوق (معاف ۰٪) و در طلای فیزیکی، ملک و خودرو (مشمول ۱۴۰۴).',
    example: 'ابطال واحد ۱۰۰ م.ت که ۶۰ م.ت خریداری شده ← فقط ۴۰ م.ت مازاد درآمد است.',
    badge: 'درآمد',
    isIncome: true,
    iconKey: 'chart-up'
  },
  {
    id: 'inc-4',
    num: '۴',
    title: 'سود، استیکینگ و ایردراپ',
    summary: 'سود سپرده/صندوق ثابت (معاف)، سود نقدی سهام، اجاره، استیکینگ، ماینینگ و ایردراپ قابل برداشت.',
    example: 'دریافت ایردراپ LIT به ارزش ۵۰۰ دلار یا سود نقدی ماهانه صندوق درآمد ثابت.',
    badge: 'درآمد',
    isIncome: true,
    iconKey: 'coins'
  },
  {
    id: 'inc-5',
    num: '۵',
    title: 'جوایز و فروش غیرشفاف رمزارز',
    summary: 'جوایز معاملاتی و فروش ارز/رمزارز خارج از بستر مجاز بدون صورتحساب (تبصره ۵ ماده ۴۶).',
    example: 'واریز مکرر بابت فروش تتر در P2P ناشناس بدون مستندات رسمی خرید و فروش.',
    badge: 'درآمد',
    isIncome: true,
    iconKey: 'award'
  },
  {
    id: 'non-1',
    num: '۱',
    title: 'استرداد اصل سرمایه',
    summary: 'بخش معادل قیمت خرید اولیه در فروش رمزارز، طلا، سهام، ملک یا ابطال صندوق.',
    example: 'فروش طلایی که با ۲۰۰ م.ت خریدید به مبلغ ۲۸۰ م.ت ← ۲۰۰ م.ت اول درآمد نیست.',
    badge: 'درآمد نیست',
    isIncome: false,
    iconKey: 'rotate'
  },
  {
    id: 'non-2',
    num: '۲',
    title: 'انتقال بین حساب و ولت خودتان',
    summary: 'کارت‌به‌کارت شخصی، جابه‌جایی بین کیف‌پول‌ها و برداشت اصل پول از صرافی.',
    example: 'انتقال ۵۰ م.ت از بانک ملی به بلو یا انتقال ETH از متامسک به کیف‌پول سخت‌افزاری.',
    badge: 'درآمد نیست',
    isIncome: false,
    iconKey: 'transfer'
  },
  {
    id: 'non-3',
    num: '۳',
    title: 'سود شناور (تحقق‌نیافته)',
    summary: 'رشد قیمت BTC/ETH/SOL، طلا، خانه، توکن سهام یا پوزیشن باز قبل از فروش.',
    example: 'ارزش بیت‌کوین شما ۳۰٪ رشد کرده اما هنوز نفروخته‌اید ← درآمد مالیاتی نیست.',
    badge: 'درآمد نیست',
    isIncome: false,
    iconKey: 'clock'
  },
  {
    id: 'non-4',
    num: '۴',
    title: 'رشد صرفاً تورمی دارایی',
    summary: 'افزایش اسمی هم‌اندازه تورم عمومی؛ در تبصره ۲ ماده ۴۹ قانون ۱۴۰۴ کسر تورم آمده است.',
    example: 'ملک یا طلایی که هم‌پای تورم ۹۵٪ گران شده ولی قدرت خرید واقعی اضافه نکرده است.',
    badge: 'درآمد نیست',
    isIncome: false,
    iconKey: 'inflation'
  },
  {
    id: 'non-5',
    num: '۵',
    title: 'وام، تسهیلات و قرض',
    summary: 'وام بانکی یا وثیقه رمزارز، قرض و بازپرداخت آن (با نگهداری قرارداد).',
    example: 'دریافت وام ۱۰۰ م.ت یا قرض از دوست؛ چون بدهی بازپرداختی دارید درآمد نیست.',
    badge: 'درآمد نیست',
    isIncome: false,
    iconKey: 'loan'
  },
  {
    id: 'non-6',
    num: '۶',
    title: 'ودیعه، رهن، تنخواه و شارژ مشترک',
    summary: 'پول پیش مسکن، تنخواه شرکت، شارژ ساختمان و سهم هزینه سفر مشترک.',
    example: 'بازگشت ودیعه اجاره از صاحب‌خانه یا تسویه سهم دوستان در یک سفر گروهی.',
    badge: 'درآمد نیست',
    isIncome: false,
    iconKey: 'deposit'
  },
  {
    id: 'non-7',
    num: '۷',
    title: 'خسارت، بیمه، ارث، مهریه و جهیزیه',
    summary: 'جبران خسارت یا انتقال ثروت خانوادگی (ماده ۱۳۵ ق.م.م).',
    example: 'دریافت خسارت تصادف از بیمه یا انتقال ملک/وجه به‌عنوان ارث یا مهریه.',
    badge: 'درآمد نیست',
    isIncome: false,
    iconKey: 'shield'
  }
];

// ---------- صفحه ۱۴: ۴ اقدام کلیدی صیانت مالی و مالیاتی ----------
export interface ActionStepItem {
  id: 'separate-accounts' | 'dex-csv' | 'avoid-p2p' | 'inflation-hedge';
  num: string;
  title: string;
  summary: string;
  tag: string;
  tone: GuideTone;
}

export const ACTION_STEPS: ActionStepItem[] = [
  {
    id: 'separate-accounts',
    num: '۱',
    title: 'تفکیک حساب‌های بانکی',
    summary: 'حساب خرج روزمره را از حساب صرافی و سرمایه‌گذاری جدا کنید.',
    tag: 'تفکیک ۱۰۰٪ حساب‌ها',
    tone: 'cyan'
  },
  {
    id: 'dex-csv',
    num: '۲',
    title: 'بایگانی تاریخچه DEX و رمزارز',
    summary: 'خروجی CSV خرید، فروش، فاندینگ و کارمزدها را مرتب ذخیره کنید.',
    tag: 'بایگانی منظم CSV',
    tone: 'blue'
  },
  {
    id: 'avoid-p2p',
    num: '۳',
    title: 'پرهیز از P2P ناشناس',
    summary: 'واریز مکرر بالای ۵۰ م.ت از حساب ناشناس ریسک درآمد اتفاقی دارد.',
    tag: 'ریسک ماده ۱۱۹ ق.م.م',
    tone: 'rose'
  },
  {
    id: 'inflation-hedge',
    num: '۴',
    title: 'بیمه خویش‌فرما و صندوق تورم‌گریز',
    summary: 'بخشی از سود را به بیمه انفرادی، طلا یا صندوق‌های معاف (مثل آتیه مفید) ببرید.',
    tag: 'معاف از مالیات + تورم‌گریز',
    tone: 'emerald'
  }
];
