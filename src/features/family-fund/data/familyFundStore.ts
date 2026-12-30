import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  EMPTY_FUND_DATA,
  validateLotMutation,
  validateSale,
  validateSaleDelete,
  validateTransfer
} from '../domain/ledger';
import type {
  BankTransferRecord,
  FamilyFundData,
  FundConfig,
  SetupMode,
  TransferStatus,
  UsdtLotRecord,
  UsdtSaleRecord,
  ValidationResult
} from '../domain/types';

/** کلید کاملاً مستقل از دارایی‌های شخصی، حساب‌های بانکی و دفتر کل اصلی دارینو */
const STORAGE_KEY = 'darino:family-fund:v1';

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'offline' | 'unauth' | 'error';

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
}

function isValidFundData(val: unknown): val is FamilyFundData {
  if (!val || typeof val !== 'object') return false;
  const d = val as FamilyFundData;
  return (
    d.version === 1 &&
    Array.isArray(d.lots) &&
    Array.isArray(d.sales) &&
    Array.isArray(d.transfers)
  );
}

function hasFundContent(data: FamilyFundData): boolean {
  return Boolean(
    data.config?.setupCompleted ||
      data.lots.length > 0 ||
      data.sales.length > 0 ||
      data.transfers.length > 0
  );
}

export interface SetupFundInput {
  mode: SetupMode;
  date: string;
  grossUsdt: number;
  transferFeeUsdt: number;
  entryRateToman: number | null;
  referenceTomanValue?: number | null;
  /** فقط در روش «شروع از موجودی فعلی» */
  initialExchangeToman?: number;
  historicalBankTotalToman?: number;
  note?: string;
}

export interface AddLotInput {
  date: string;
  grossUsdt: number;
  transferFeeUsdt: number;
  entryRateToman: number | null;
  note?: string;
}

export interface SaleInput {
  date: string;
  usdtSold: number;
  saleRateToman: number;
  exchangeFeeToman: number;
  otherDeductionsToman: number;
  note?: string;
}

export interface TransferInput {
  date: string;
  withdrawnToman: number;
  bankFeeToman: number;
  status: TransferStatus;
  note?: string;
}

interface FamilyFundStore {
  data: FamilyFundData;
  localUpdatedAt: number;
  lastSyncedAt: number | null;
  syncStatus: SyncStatus;
  syncFromServer: () => Promise<void>;
  pushToServer: (payload?: FamilyFundData) => Promise<void>;
  setupFund: (input: SetupFundInput) => ValidationResult;
  addUsdtLot: (input: AddLotInput) => ValidationResult;
  updateUsdtLot: (id: string, input: AddLotInput) => ValidationResult;
  deleteUsdtLot: (id: string) => ValidationResult;
  addSale: (input: SaleInput) => ValidationResult;
  updateSale: (id: string, input: SaleInput) => ValidationResult;
  deleteSale: (id: string) => ValidationResult;
  addTransfer: (input: TransferInput) => ValidationResult;
  updateTransfer: (id: string, input: TransferInput) => ValidationResult;
  deleteTransfer: (id: string) => ValidationResult;
  resetFund: () => void;
  importData: (next: FamilyFundData) => ValidationResult;
}

/** ذخیرهٔ غیرمسدودکننده روی سرور تا PWA حتی در حالت آفلاین هم سریع کار کند */
async function postFamilyFund(
  body: { action: 'save'; payload: FamilyFundData } | { action: 'reset' }
): Promise<{ status: SyncStatus; updatedAt?: number; error?: string }> {
  try {
    const res = await fetch('/api/familyFund', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        accept: 'application/json',
        'x-darino-csrf': '1'
      },
      credentials: 'include',
      body: JSON.stringify(body)
    });
    if (res.status === 401) return { status: 'unauth', error: 'unauthenticated' };
    if (!res.ok) return { status: 'error', error: `HTTP ${res.status}` };
    const json = (await res.json()) as { ok?: boolean; configured?: boolean; updatedAt?: number; error?: string };
    if (json.configured === false) return { status: 'offline' };
    if (json.ok) return { status: 'synced', updatedAt: json.updatedAt };
    return { status: 'error', error: json.error ?? 'save_failed' };
  } catch {
    return { status: 'offline' };
  }
}

export const useFamilyFundStore = create<FamilyFundStore>()(
  persist(
    (set, get) => {
      const commitLocal = (nextData: FamilyFundData) => {
        const now = Date.now();
        set({ data: nextData, localUpdatedAt: now, syncStatus: 'syncing' });
        void postFamilyFund({ action: 'save', payload: nextData }).then((res) => {
          set((s) => ({
            syncStatus: res.status,
            lastSyncedAt: res.status === 'synced' ? (res.updatedAt ?? Date.now()) : s.lastSyncedAt,
            localUpdatedAt: res.status === 'synced' && res.updatedAt ? res.updatedAt : s.localUpdatedAt
          }));
        });
      };

      return {
        data: EMPTY_FUND_DATA,
        localUpdatedAt: 0,
        lastSyncedAt: null,
        syncStatus: 'idle',

        syncFromServer: async () => {
          set({ syncStatus: 'syncing' });
          try {
            const res = await fetch('/api/familyFund', {
              credentials: 'include',
              headers: {
                accept: 'application/json',
                'x-darino-csrf': '1'
              }
            });
            if (res.status === 401) {
              set({ syncStatus: 'unauth' });
              return;
            }
            if (!res.ok) {
              set({ syncStatus: 'error' });
              return;
            }
            const json = (await res.json()) as {
              configured?: boolean;
              state?: unknown;
              updatedAt?: number | null;
            };
            if (json.configured === false) {
              set({ syncStatus: 'offline' });
              return;
            }

            const serverData = isValidFundData(json.state) ? json.state : null;
            const serverUpdatedAt = typeof json.updatedAt === 'number' ? json.updatedAt : 0;
            const localState = get();
            const localHasData = hasFundContent(localState.data);
            const serverHasData = serverData !== null && hasFundContent(serverData);

            if (serverHasData && !localHasData) {
              // دستگاه جدید (مثلاً وب): دریافت کامل داده‌ها از سرور
              set({
                data: serverData,
                localUpdatedAt: serverUpdatedAt || Date.now(),
                lastSyncedAt: serverUpdatedAt || Date.now(),
                syncStatus: 'synced'
              });
              return;
            }

            if (localHasData && !serverHasData) {
              // اولین بار پس از فعال‌سازی همگام‌سازی: آپلود داده‌های محلی موجود به سرور
              const pushed = await postFamilyFund({ action: 'save', payload: localState.data });
              set({
                syncStatus: pushed.status,
                lastSyncedAt: pushed.status === 'synced' ? (pushed.updatedAt ?? Date.now()) : localState.lastSyncedAt,
                localUpdatedAt:
                  pushed.status === 'synced' && pushed.updatedAt
                    ? pushed.updatedAt
                    : localState.localUpdatedAt
              });
              return;
            }

            if (serverHasData && localHasData) {
              if (serverUpdatedAt >= localState.localUpdatedAt) {
                set({
                  data: serverData,
                  localUpdatedAt: serverUpdatedAt,
                  lastSyncedAt: serverUpdatedAt,
                  syncStatus: 'synced'
                });
              } else {
                const pushed = await postFamilyFund({ action: 'save', payload: localState.data });
                set({
                  syncStatus: pushed.status,
                  lastSyncedAt: pushed.status === 'synced' ? (pushed.updatedAt ?? Date.now()) : localState.lastSyncedAt,
                  localUpdatedAt:
                    pushed.status === 'synced' && pushed.updatedAt
                      ? pushed.updatedAt
                      : localState.localUpdatedAt
                });
              }
              return;
            }

            set({ syncStatus: 'synced', lastSyncedAt: Date.now() });
          } catch {
            set({ syncStatus: 'offline' });
          }
        },

        pushToServer: async (payload) => {
          const next = payload ?? get().data;
          set({ syncStatus: 'syncing' });
          const res = await postFamilyFund({ action: 'save', payload: next });
          set((s) => ({
            syncStatus: res.status,
            lastSyncedAt: res.status === 'synced' ? (res.updatedAt ?? Date.now()) : s.lastSyncedAt,
            localUpdatedAt: res.status === 'synced' && res.updatedAt ? res.updatedAt : s.localUpdatedAt
          }));
        },

        setupFund: (input) => {
          if (!Number.isFinite(input.grossUsdt) || input.grossUsdt < 0) {
            return { ok: false, error: 'مقدار تتر نمی‌تواند منفی باشد.' };
          }
          if (!Number.isFinite(input.transferFeeUsdt) || input.transferFeeUsdt < 0) {
            return { ok: false, error: 'کارمزد انتقال نمی‌تواند منفی باشد.' };
          }
          if (input.transferFeeUsdt > input.grossUsdt) {
            return { ok: false, error: 'کارمزد انتقال نباید بیشتر از مقدار کل تتر باشد.' };
          }
          const netUsdt = Math.max(0, input.grossUsdt - input.transferFeeUsdt);
          const rate = input.entryRateToman && input.entryRateToman > 0 ? input.entryRateToman : null;
          const refToman =
            input.referenceTomanValue && input.referenceTomanValue > 0
              ? input.referenceTomanValue
              : rate !== null
                ? Math.round(input.grossUsdt * rate)
                : null;

          const config: FundConfig = {
            setupMode: input.mode,
            setupCompleted: true,
            setupDate: input.date,
            initialExchangeToman: input.mode === 'current_balance' ? Math.max(0, Math.round(input.initialExchangeToman ?? 0)) : 0,
            historicalBankTotalToman: input.mode === 'current_balance' ? Math.max(0, Math.round(input.historicalBankTotalToman ?? 0)) : 0,
            note: input.note?.trim() || undefined
          };

          const lots: UsdtLotRecord[] =
            netUsdt > 0 || input.grossUsdt > 0
              ? [
                  {
                    id: makeId('lot'),
                    kind: 'initial',
                    date: input.date,
                    grossUsdt: input.grossUsdt,
                    transferFeeUsdt: input.transferFeeUsdt,
                    netUsdt,
                    entryRateToman: rate,
                    referenceTomanValue: refToman,
                    note: input.note?.trim() || undefined,
                    createdAt: Date.now()
                  }
                ]
              : [];

          commitLocal({
            version: 1,
            config,
            lots,
            sales: [],
            transfers: []
          });
          return { ok: true };
        },

        addUsdtLot: (input) => {
          if (!Number.isFinite(input.grossUsdt) || input.grossUsdt <= 0) {
            return { ok: false, error: 'مقدار تتر اضافه‌شده باید بیشتر از صفر باشد.' };
          }
          if (input.transferFeeUsdt < 0 || input.transferFeeUsdt >= input.grossUsdt) {
            return { ok: false, error: 'کارمزد انتقال نامعتبر است.' };
          }
          const netUsdt = input.grossUsdt - input.transferFeeUsdt;
          const rate = input.entryRateToman && input.entryRateToman > 0 ? input.entryRateToman : null;
          const lot: UsdtLotRecord = {
            id: makeId('lot'),
            kind: 'addition',
            date: input.date,
            grossUsdt: input.grossUsdt,
            transferFeeUsdt: input.transferFeeUsdt,
            netUsdt,
            entryRateToman: rate,
            referenceTomanValue: rate !== null ? Math.round(input.grossUsdt * rate) : null,
            note: input.note?.trim() || undefined,
            createdAt: Date.now()
          };
          const current = get().data;
          commitLocal({ ...current, lots: [...current.lots, lot] });
          return { ok: true };
        },

        updateUsdtLot: (id, input) => {
          const current = get().data;
          if (!Number.isFinite(input.grossUsdt) || input.grossUsdt <= 0) {
            return { ok: false, error: 'مقدار تتر باید بیشتر از صفر باشد.' };
          }
          if (input.transferFeeUsdt < 0 || input.transferFeeUsdt >= input.grossUsdt) {
            return { ok: false, error: 'کارمزد انتقال نامعتبر است.' };
          }
          const netUsdt = input.grossUsdt - input.transferFeeUsdt;
          const check = validateLotMutation(current, id, netUsdt);
          if (!check.ok) return check;
          const rate = input.entryRateToman && input.entryRateToman > 0 ? input.entryRateToman : null;
          commitLocal({
            ...current,
            lots: current.lots.map((l) =>
              l.id === id
                ? {
                    ...l,
                    date: input.date,
                    grossUsdt: input.grossUsdt,
                    transferFeeUsdt: input.transferFeeUsdt,
                    netUsdt,
                    entryRateToman: rate,
                    referenceTomanValue: rate !== null ? Math.round(input.grossUsdt * rate) : null,
                    note: input.note?.trim() || undefined
                  }
                : l
            )
          });
          return check;
        },

        deleteUsdtLot: (id) => {
          const current = get().data;
          const check = validateLotMutation(current, id, null);
          if (!check.ok) return check;
          commitLocal({ ...current, lots: current.lots.filter((l) => l.id !== id) });
          return check;
        },

        addSale: (input) => {
          const current = get().data;
          const check = validateSale(current, input);
          if (!check.ok) return check;
          const sale: UsdtSaleRecord = {
            id: makeId('sale'),
            date: input.date,
            usdtSold: input.usdtSold,
            saleRateToman: Math.round(input.saleRateToman),
            exchangeFeeToman: Math.round(input.exchangeFeeToman),
            otherDeductionsToman: Math.round(input.otherDeductionsToman),
            note: input.note?.trim() || undefined,
            createdAt: Date.now()
          };
          commitLocal({ ...current, sales: [...current.sales, sale] });
          return { ok: true };
        },

        updateSale: (id, input) => {
          const current = get().data;
          const check = validateSale(current, input, id);
          if (!check.ok) return check;
          commitLocal({
            ...current,
            sales: current.sales.map((item) =>
              item.id === id
                ? {
                    ...item,
                    date: input.date,
                    usdtSold: input.usdtSold,
                    saleRateToman: Math.round(input.saleRateToman),
                    exchangeFeeToman: Math.round(input.exchangeFeeToman),
                    otherDeductionsToman: Math.round(input.otherDeductionsToman),
                    note: input.note?.trim() || undefined
                  }
                : item
            )
          });
          return { ok: true };
        },

        deleteSale: (id) => {
          const current = get().data;
          const check = validateSaleDelete(current, id);
          if (!check.ok) return check;
          commitLocal({ ...current, sales: current.sales.filter((item) => item.id !== id) });
          return check;
        },

        addTransfer: (input) => {
          const current = get().data;
          const check = validateTransfer(current, input);
          if (!check.ok) return check;
          const withdrawn = Math.round(input.withdrawnToman);
          const fee = Math.round(input.bankFeeToman);
          const transfer: BankTransferRecord = {
            id: makeId('tr'),
            date: input.date,
            withdrawnToman: withdrawn,
            bankFeeToman: fee,
            depositedToman: Math.max(0, withdrawn - fee),
            status: input.status,
            note: input.note?.trim() || undefined,
            createdAt: Date.now()
          };
          commitLocal({ ...current, transfers: [...current.transfers, transfer] });
          return { ok: true };
        },

        updateTransfer: (id, input) => {
          const current = get().data;
          const check = validateTransfer(current, input, id);
          if (!check.ok) return check;
          const withdrawn = Math.round(input.withdrawnToman);
          const fee = Math.round(input.bankFeeToman);
          commitLocal({
            ...current,
            transfers: current.transfers.map((tr) =>
              tr.id === id
                ? {
                    ...tr,
                    date: input.date,
                    withdrawnToman: withdrawn,
                    bankFeeToman: fee,
                    depositedToman: Math.max(0, withdrawn - fee),
                    status: input.status,
                    note: input.note?.trim() || undefined
                  }
                : tr
            )
          });
          return { ok: true };
        },

        deleteTransfer: (id) => {
          const current = get().data;
          commitLocal({ ...current, transfers: current.transfers.filter((tr) => tr.id !== id) });
          return { ok: true };
        },

        resetFund: () => {
          const now = Date.now();
          set({ data: EMPTY_FUND_DATA, localUpdatedAt: now, syncStatus: 'syncing' });
          void postFamilyFund({ action: 'reset' }).then((res) => {
            set((s) => ({
              syncStatus: res.status,
              lastSyncedAt: res.status === 'synced' ? (res.updatedAt ?? Date.now()) : s.lastSyncedAt
            }));
          });
        },

        importData: (next) => {
          if (!isValidFundData(next)) {
            return { ok: false, error: 'ساختار فایل پشتیبان نامعتبر است.' };
          }
          commitLocal(next);
          return { ok: true };
        }
      };
    },
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        data: state.data,
        localUpdatedAt: state.localUpdatedAt,
        lastSyncedAt: state.lastSyncedAt
      })
    }
  )
);
