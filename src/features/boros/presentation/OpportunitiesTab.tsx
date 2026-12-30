import { useState } from 'react';
import { Surface } from '@/shared/components/ui/GlassCard';
import { Button } from '@/shared/components/ui/Button';
import { Field, Select } from '@/shared/components/ui/Input';
import { PercentValue, QuantityValue } from '@/shared/components/ui/FinancialValue';
import { Badge } from '@/shared/components/ui/Badge';
import type { Tone } from '@/shared/components/ui/Badge';
import type { BorosDirection, BorosMarket } from '../domain/types';
import { MarketWarnings } from './MarketWarnings';
import { MarketIdentity } from './MarketIdentity';
import { borosAssetName } from './borosLabels';
export const STATUS_LABEL: Record<string, string> = { potential: 'فرصت بالقوه', conditional: 'فرصت مشروط', 'not-attractive': 'جذاب نیست', 'insufficient-data': 'داده ناکافی', 'anomaly-detected': 'ناهنجاری نرخ' };
export const STATUS_TONE: Record<string, Tone> = { potential: 'gain', conditional: 'info', 'not-attractive': 'warn', 'insufficient-data': 'neutral', 'anomaly-detected': 'loss' };
export function OpportunitiesTab({ markets,onInspect,compareIds=[],compareTokenId,onCompare }: { markets: BorosMarket[];onInspect?:(marketId:number,direction?:BorosDirection)=>void;onRecommend?:()=>void;compareIds?:number[];compareTokenId?:number;onCompare?:(id:number)=>void }) {
  const [asset, setAsset] = useState('all');
  return <div className="space-y-5">
    <section className="space-y-3.5" aria-label="بازارهای بوروس">
      <div className="flex flex-wrap items-end justify-between gap-3"><h2 className="text-base font-bold">بازارها</h2><Field label="دارایی"><Select value={asset} onChange={e => setAsset(e.target.value)}><option value="all">همه دارایی‌ها</option>{[...new Set(markets.map(m => m.asset))].map(value => <option key={value} value={value}>{borosAssetName(value)}</option>)}</Select></Field></div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{markets.filter(m => asset === 'all' || m.asset === asset).map(m => <Surface key={m.marketId} className="boros-market-card p-3.5 sm:p-4 space-y-3">
        <div className="flex items-center justify-between gap-2"><MarketIdentity market={m} /><Badge tone={m.status === 'GOOD' ? 'gain' : 'warn'} className="shrink-0">{m.status === 'GOOD' ? 'فعال' : 'ورود بسته'}</Badge></div>
        <MarketWarnings market={m}/>
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-field bg-surface-2/55 px-2.5 py-2">
            <p className="text-2xs font-semibold text-muted">نرخ مارک</p>
            <p className="mt-0.5 text-xs sm:text-sm font-extrabold text-ink"><PercentValue value={m.markApr * 100} signed={false} tone="none" /></p>
          </div>
          <div className="rounded-field bg-surface-2/55 px-2.5 py-2">
            <p className="text-2xs font-semibold text-muted">نرخ شناور</p>
            <p className="mt-0.5 text-xs sm:text-sm font-extrabold text-ink"><PercentValue value={m.floatingApr * 100} signed={false} tone="none" /></p>
          </div>
          <div className="rounded-field bg-surface-2/55 px-2.5 py-2">
            <p className="text-2xs font-semibold text-muted">اختلاف (شناور - مارک)</p>
            <p className="mt-0.5 text-xs sm:text-sm font-extrabold"><PercentValue value={(m.floatingApr - m.markApr) * 100} /></p>
          </div>
          <div className="rounded-field bg-surface-2/55 px-2.5 py-2">
            <p className="text-2xs font-semibold text-muted">تا سررسید</p>
            <p className="mt-0.5 text-xs sm:text-sm font-extrabold text-ink"><QuantityValue value={Math.max(0, (m.maturity * 1000 - Date.now()) / 86400000)} digits={1} unit="روز" /></p>
          </div>
        </div>
        {onCompare&&<label className="min-h-9 flex items-center gap-2 text-xs text-muted cursor-pointer"><input type="checkbox" aria-label={'انتخاب برای مقایسه '+m.marketId} checked={compareIds.includes(m.marketId)} disabled={m.tokenId!==compareTokenId||(!compareIds.includes(m.marketId)&&compareIds.length>=3)} onChange={()=>onCompare(m.marketId)}/>انتخاب برای مقایسه{m.tokenId!==compareTokenId&&<span className="text-2xs text-subtle">· وثیقهٔ متفاوت</span>}</label>}
        <div className="flex items-center justify-between gap-2 border-t border-divider pt-2.5"><span className="text-xs text-muted">{m.floatingApr>m.markApr?'شناور بالاتر از مارک':m.floatingApr<m.markApr?'شناور پایین‌تر از مارک':'نرخ‌ها برابرند'}</span><Button size="sm" variant="outline" onClick={()=>onInspect?.(m.marketId)} disabled={m.status!=='GOOD'}>بررسی ورود</Button></div>
      </Surface>)}</div>
    </section>

  </div>;
}
