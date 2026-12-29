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

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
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

export const useFamilyFundStore = create<FamilyFundStore>()(
  persist(
    (set, get) => ({
      data: EMPTY_FUND_DATA,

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

        set({
          data: {
            version: 1,
            config,
            lots,
            sales: [],
            transfers: []
          }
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
        set((s) => ({
          data: { ...s.data, lots: [...s.data.lots, lot] }
        }));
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
        set((s) => ({
          data: {
            ...s.data,
            lots: s.data.lots.map((l) =>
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
          }
        }));
        return check;
      },

      deleteUsdtLot: (id) => {
        const current = get().data;
        const check = validateLotMutation(current, id, null);
        if (!check.ok) return check;
        set((s) => ({
          data: { ...s.data, lots: s.data.lots.filter((l) => l.id !== id) }
        }));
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
        set((s) => ({
          data: { ...s.data, sales: [...s.data.sales, sale] }
        }));
        return { ok: true };
      },

      updateSale: (id, input) => {
        const current = get().data;
        const check = validateSale(current, input, id);
        if (!check.ok) return check;
        set((s) => ({
          data: {
            ...s.data,
            sales: s.data.sales.map((item) =>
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
          }
        }));
        return { ok: true };
      },

      deleteSale: (id) => {
        const current = get().data;
        const check = validateSaleDelete(current, id);
        if (!check.ok) return check;
        set((s) => ({
          data: { ...s.data, sales: s.data.sales.filter((item) => item.id !== id) }
        }));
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
        set((s) => ({
          data: { ...s.data, transfers: [...s.data.transfers, transfer] }
        }));
        return { ok: true };
      },

      updateTransfer: (id, input) => {
        const current = get().data;
        const check = validateTransfer(current, input, id);
        if (!check.ok) return check;
        const withdrawn = Math.round(input.withdrawnToman);
        const fee = Math.round(input.bankFeeToman);
        set((s) => ({
          data: {
            ...s.data,
            transfers: s.data.transfers.map((tr) =>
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
          }
        }));
        return { ok: true };
      },

      deleteTransfer: (id) => {
        set((s) => ({
          data: { ...s.data, transfers: s.data.transfers.filter((tr) => tr.id !== id) }
        }));
        return { ok: true };
      },

      resetFund: () => {
        set({ data: EMPTY_FUND_DATA });
      },

      importData: (next) => {
        if (!next || next.version !== 1 || !Array.isArray(next.lots) || !Array.isArray(next.sales) || !Array.isArray(next.transfers)) {
          return { ok: false, error: 'ساختار فایل پشتیبان نامعتبر است.' };
        }
        set({ data: next });
        return { ok: true };
      }
    }),
    {
      name: STORAGE_KEY,
      storage: createJSONStorage(() => localStorage)
    }
  )
);
