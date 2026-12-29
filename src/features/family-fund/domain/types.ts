/**
 * صندوق حمایتی خانواده — مدل دادهٔ کاملاً مستقل
 * ⚠️ هیچ‌یک از این داده‌ها نباید به دارایی شخصی، حساب بانکی شخصی، درآمد شخصی یا دفتر کل اصلی اپ متصل شوند.
 * ⚠️ هیچ رمز عبور، کد پیامکی (OTP) یا کلید API صرافی در این ماژول ذخیره نمی‌شود.
 */

export type SetupMode = 'from_scratch' | 'current_balance';

export type TransferStatus = 'pending' | 'completed' | 'failed_returned';

export type LotKind = 'initial' | 'addition';

export type HistoryEventType = 'initial' | 'addition' | 'sale' | 'transfer';

export interface FundConfig {
  setupMode: SetupMode;
  setupCompleted: boolean;
  /** تاریخ شروع یا ثبت اولیه (ISO: YYYY-MM-DD) */
  setupDate: string;
  /** موجودی اولیهٔ تومانی صرافی صندوق حمایتی خانواده — مخصوص شروع از موجودی فعلی */
  initialExchangeToman: number;
  /** مجموع واریزهای قبلی به بانک صندوق حمایتی خانواده — مخصوص شروع از موجودی فعلی (بدون نیاز به ثبت تک‌تک سوابق قدیم) */
  historicalBankTotalToman: number;
  note?: string;
}

export interface UsdtLotRecord {
  id: string;
  kind: LotKind;
  /** تاریخ انتقال (ISO: YYYY-MM-DD) */
  date: string;
  /** کل تتر منتقل‌شده */
  grossUsdt: number;
  /** کارمزد انتقال تتر (اختیاری) */
  transferFeeUsdt: number;
  /** خالص تتر دریافت‌شده در صرافی صندوق حمایتی خانواده */
  netUsdt: number;
  /** نرخ تتر به تومان در زمان ورود (در صورت نبودن اطلاعات تاریخی می‌تواند null باشد) */
  entryRateToman: number | null;
  /** ارزش تومانی مرجع در زمان ورود (اگر نرخ موجود باشد) */
  referenceTomanValue: number | null;
  note?: string;
  createdAt: number;
}

export interface UsdtSaleRecord {
  id: string;
  /** تاریخ فروش (ISO: YYYY-MM-DD) */
  date: string;
  /** مقدار تتر فروخته‌شده */
  usdtSold: number;
  /** قیمت واقعی فروش هر تتر به تومان */
  saleRateToman: number;
  /** کارمزد صرافی به تومان */
  exchangeFeeToman: number;
  /** سایر کسورات به تومان */
  otherDeductionsToman: number;
  note?: string;
  createdAt: number;
}

export interface BankTransferRecord {
  id: string;
  /** تاریخ انتقال (ISO: YYYY-MM-DD) */
  date: string;
  /** مبلغ برداشت‌شده از کیف پول ریالی صرافی */
  withdrawnToman: number;
  /** کارمزد انتقال بانکی به تومان */
  bankFeeToman: number;
  /** مبلغ نهایی واریزشده به حساب بانکی صندوق حمایتی خانواده */
  depositedToman: number;
  status: TransferStatus;
  note?: string;
  createdAt: number;
}

export interface FamilyFundData {
  version: 1;
  config: FundConfig | null;
  lots: UsdtLotRecord[];
  sales: UsdtSaleRecord[];
  transfers: BankTransferRecord[];
}

export interface FifoAllocationPiece {
  lotId: string;
  lotKind: LotKind;
  lotDate: string;
  usdtUsed: number;
  entryRateToman: number | null;
  /** ارزش تومانی سهمی از لات در زمان ورود (null اگر نرخ ورود نامشخص باشد) */
  entryValueToman: number | null;
  /** ارزش ناخالص همان سهم در زمان فروش */
  saleGrossToman: number;
  /** اختلاف ارزش تتر در زمان ورود و فروش (null اگر نرخ ورود نامشخص باشد) */
  valuationDiffToman: number | null;
}

export interface ComputedSale extends UsdtSaleRecord {
  grossToman: number;
  totalDeductionsToman: number;
  netToman: number;
  fifoAllocations: FifoAllocationPiece[];
  /** اختلاف ارزش تتر در زمان ورود و فروش (فقط روی سهم‌هایی که نرخ ورود مشخص دارند) */
  valuationDiffToman: number | null;
  /** مقدار تتری از این فروش که نرخ ورود مشخصی داشته */
  matchedWithRateUsdt: number;
  hasIncompleteEntryRate: boolean;
}

export interface FundSummary {
  /** ۱. موجودی تتر در صرافی صندوق حمایتی خانواده */
  usdtBalance: number;
  /** ۲. موجودی تومانی صرافی صندوق حمایتی خانواده (تومان حاصل از فروش که هنوز واریز موفق بانکی نشده) */
  exchangeTomanBalance: number;
  /** مبلغی از موجودی ریالی که در انتقال‌های «در انتظار» قفل شده است */
  pendingTransferWithdrawnToman: number;
  /** مبلغ آزاد در کیف پول ریالی صرافی که می‌توان برداشت جدید برای آن ثبت کرد */
  availableToTransferToman: number;
  /** ۳. مجموع فروش تتر (تعداد و ارزش خالص/ناخالص) */
  totalUsdtSold: number;
  totalSalesGrossToman: number;
  totalSalesFeesToman: number;
  totalSalesNetToman: number;
  /** میانگین وزنی نرخ فروش تتر */
  weightedAvgSaleRateToman: number | null;
  /** ۴. مجموع واریز موفق به بانک صندوق حمایتی خانواده (شامل سوابق تجمیعی شروع از موجودی فعلی) */
  totalBankDepositedToman: number;
  totalBankFeesToman: number;
  completedWithdrawnToman: number;
  /** ۵. مانده در انتظار واریز (همان موجودی تومانی منتقل‌نشده به بانک صندوق حمایتی خانواده) */
  pendingDepositToman: number;
  /** مجموع تتر اولیه و اضافه‌شده */
  initialNetUsdt: number;
  addedNetUsdt: number;
  totalNetUsdtIn: number;
  /** اختلاف ارزش تتر در زمان ورود و فروش (روش FIFO، نه سود سرمایه‌گذاری شخصی) */
  valuationDiffToman: number | null;
  hasIncompleteEntryRate: boolean;
  allocationMethod: 'FIFO';
  /** تعداد عملیات */
  counts: {
    lots: number;
    sales: number;
    transfers: number;
    pendingTransfers: number;
    failedTransfers: number;
  };
}

export interface HistoryEvent {
  id: string;
  recordId: string;
  type: HistoryEventType;
  date: string;
  createdAt: number;
  title: string;
  subtitle: string;
  usdtDelta: number;
  tomanDelta: number;
  status?: TransferStatus;
  rawLot?: UsdtLotRecord;
  rawSale?: ComputedSale;
  rawTransfer?: BankTransferRecord;
}

export interface HistoryFilters {
  /** فیلتر نوع عملیات */
  type?: 'all' | HistoryEventType;
  /** فیلتر وضعیت انتقال بانکی */
  transferStatus?: 'all' | TransferStatus;
  /** سال شمسی یا میلادی (مثلاً "1405") */
  jalaliYear?: string;
  /** ماه شمسی دو رقمی (مثلاً "09") */
  jalaliMonth?: string;
  /** از تاریخ ISO */
  fromDate?: string;
  /** تا تاریخ ISO */
  toDate?: string;
}

export interface PeriodReport {
  /** کلید دوره (مثلاً "1405/09" یا "all") */
  key: string;
  label: string;
  usdtSold: number;
  weightedAvgSaleRateToman: number | null;
  salesGrossToman: number;
  salesFeesToman: number;
  salesNetToman: number;
  usdtAdded: number;
  bankDepositedToman: number;
  bankFeesToman: number;
  pendingTransferToman: number;
  valuationDiffToman: number | null;
  hasIncompleteEntryRate: boolean;
  /** مانده ریالی صرافی در پایان این دوره */
  endingExchangeToman: number;
  /** مانده تتر صرافی در پایان این دوره */
  endingUsdt: number;
  saleCount: number;
  transferCount: number;
}

export interface ValidationResult {
  ok: boolean;
  error?: string;
  warning?: string;
}
