import { HashRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { lazy, Suspense, useState } from 'react';
import { AppShell } from '@/app/providers/AppProviders';
import { MarketsHomePage } from '@/features/market/presentation/MarketsHomePage';
import { PageSkeleton } from '@/shared/components/ui/Skeleton';
import { AuthBootstrap, AuthGate } from '@/features/auth/AuthGate';
import { lastVenue } from '@/shared/components/layout/SectionTabs';

// ⚠️ فقط صفحه اصلی (بازار) مستقیم import می‌شود — بقیه lazy تا باندل
// اولیه سبک بماند و اپ زود بالا بیاید (تغییر اساسی برای روان‌سازی)
const DashboardPage = lazy(() => import('@/features/eth-summary/presentation/DashboardPage').then((m) => ({ default: m.DashboardPage })));
const MarketPerformancePage = lazy(() => import('@/features/cryptomarkets/presentation/MarketPerformancePage').then((m) => ({ default: m.MarketPerformancePage })));
const SimulationPage = lazy(() => import('@/features/simulation/presentation/SimulationPage').then((m) => ({ default: m.SimulationPage })));
const DeFiPage = lazy(() => import('@/features/defi/presentation/DeFiPage').then((m) => ({ default: m.DeFiPage })));
const CarMarketPage = lazy(() => import('@/features/carMarket/presentation/CarMarketPage').then((m) => ({ default: m.CarMarketPage })));
const PropertyMarketPage = lazy(() => import('@/features/propertyMarket/presentation/PropertyMarketPage').then((m) => ({ default: m.PropertyMarketPage })));
const CalculatorsPage = lazy(() => import('@/features/calculators/presentation/CalculatorsPage').then((m) => ({ default: m.CalculatorsPage })));
const HoldingsPage = lazy(() => import('@/features/custody/presentation/HoldingsPage'));
const PerpsPage = lazy(() => import('@/features/perps/presentation/PerpsPage'));
const TxflowPage = lazy(() => import('@/features/perps/presentation/TxflowPage'));
const VariationalPage = lazy(() => import('@/features/perps/presentation/VariationalPage'));
const ArcusPage = lazy(() => import('@/features/arcus/presentation/ArcusPage'));
const ConnectedPage = lazy(() => import('@/features/connected/presentation/ConnectedPage'));
const AssistantPage = lazy(() => import('@/features/connected/presentation/AssistantPage'));
const SecurityPage = lazy(() => import('@/features/auth/SecurityPage'));
const AlertsPage = lazy(() => import('@/features/alerts/presentation/AlertsPage'));
const BorosPage = lazy(() => import('@/features/boros/presentation/BorosDashboard'));
const ShoppingPage = lazy(() => import('@/features/shopping/presentation/ShoppingPage'));
const DesignSystemPage = lazy(() => import('@/features/design-system/DesignSystemPage'));
const IntelHubPage = lazy(() => import('@/features/intel/presentation/IntelHubPage'));
const JournalPage = lazy(() => import('@/features/journal/presentation/JournalPage'));
const FundingPage = lazy(() => import('@/features/funding/presentation/FundingPage'));
const CompareSimulationPage = lazy(() => import('@/features/simulation/presentation/CompareSimulationPage'));
const StableYieldPage = lazy(() => import('@/features/simulation/presentation/StableYieldPage'));
const CarryLabPage = lazy(() => import('@/features/carry-lab/presentation/CarryLabPage'));
const EomPage = lazy(() => import('@/features/intel/presentation/EomPage'));
const PerformancePage = lazy(() => import('@/features/performance/presentation/PerformancePage'));
const GoldPage = lazy(() => import('@/features/intel/presentation/GoldPage'));
const IrExchangesPage = lazy(() => import('@/features/intel/presentation/IrExchangesPage'));
const IranBoursePage = lazy(() => import('@/features/iran-desk/presentation/IranBoursePage').then((m) => ({ default: m.IranBoursePage })));
const FounderLabPage = lazy(() => import('@/features/founder-lab/presentation/FounderLabPage').then((m) => ({ default: m.FounderLabPage })));
const TaxGuidePage = lazy(() => import('@/features/tax-guide/presentation/TaxGuidePage').then((m) => ({ default: m.TaxGuidePage })));
const FamilyFundPage = lazy(() => import('@/features/family-fund/presentation/FamilyFundPage').then((m) => ({ default: m.FamilyFundPage })));

/** صفحهٔ «دارایی من» — فقط پس از ورود با Passkey (کنترل واقعی روی سرور است) */
/** /intel و /traders (نام قبلی میز معامله) ← /desk با همان پارامترها؛ تب طلای قبلی ← صفحهٔ مستقل /gold */
function DeskRedirect() {
  const { search } = useLocation();
  const params = new URLSearchParams(search);
  if (params.get('tab') === 'gold') return <Navigate to="/gold" replace />;
  return <Navigate to={{ pathname: '/desk', search }} replace />;
}

/** «حساب‌های صرافی»: آخرین صرافی بازشده روی همین دستگاه (پیش‌فرض لایتر) */
function VenuesRedirect() {
  return <Navigate to={lastVenue()} replace />;
}

function Private({ children, label }: { children: React.ReactNode; label?: string }) {
  return (
    <AuthGate>
      <Lazy label={label}>{children}</Lazy>
    </AuthGate>
  );
}

/** Suspense مشترک برای همه صفحات lazy — اسکلتون هم‌ریتم صفحه (نه اسپلش لوگو) */
function Lazy({ children, label }: { children: React.ReactNode; label?: string }) {
  return <Suspense fallback={<PageSkeleton label={label} />}>{children}</Suspense>;
}

export function App() {
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <HashRouter>
      <AppShell
        settingsOpen={settingsOpen}
        onOpenSettings={() => setSettingsOpen(true)}
        onCloseSettings={() => setSettingsOpen(false)}
      >
        <AuthBootstrap />
        <Routes>
          <Route path="/" element={<MarketsHomePage />} />
          <Route path="/market" element={<MarketsHomePage />} />
          <Route
            path="/dashboard"
            element={
              <Private>
                <DashboardPage />
              </Private>
            }
          />
          <Route path="/market-performance" element={<Lazy><MarketPerformancePage /></Lazy>} />
          <Route path="/desk" element={<Lazy label="میز معامله"><IntelHubPage /></Lazy>} />
          <Route path="/iran-stocks" element={<Lazy label="بورس ایران و میز تحلیل"><IranBoursePage /></Lazy>} />
          <Route path="/bourse" element={<Lazy label="بورس ایران و میز تحلیل"><IranBoursePage /></Lazy>} />
          <Route path="/iran-desk" element={<Navigate to="/iran-stocks?view=desk" replace />} />
          <Route path="/gold" element={<Lazy label="طلای ایران"><GoldPage /></Lazy>} />
          <Route path="/exchanges" element={<Lazy label="صرافی‌های ایران"><IrExchangesPage /></Lazy>} />
          <Route path="/journal" element={<Private label="ژورنال معاملاتی"><JournalPage /></Private>} />
          <Route path="/funding" element={<Lazy label="درآمد فاندینگ"><FundingPage /></Lazy>} />
          <Route path="/venues" element={<VenuesRedirect />} />
          <Route path="/simulation/compare" element={<Lazy label="اگر خریده بودم"><CompareSimulationPage /></Lazy>} />
          <Route path="/simulation/stable" element={<Lazy label="دلار بازده‌دار"><StableYieldPage /></Lazy>} />
          <Route path="/carry-lab" element={<Lazy label="آزمایشگاه کری فاندینگ"><CarryLabPage /></Lazy>} />
          <Route path="/eom" element={<Lazy label="ستاپ پایان ماه (EOM)"><EomPage /></Lazy>} />
          <Route path="/performance" element={<Private label="عملکرد و مقایسه سرمایه"><PerformancePage /></Private>} />
          {/* نشانی‌های قبلی میز معامله؛ پارامترها (?tab= ، ?a= ، ?m=) حفظ می‌شوند */}
          <Route path="/intel" element={<DeskRedirect />} />
          <Route path="/traders" element={<DeskRedirect />} />
          <Route
            path="/simulation"
            element={
              <Lazy>
                <SimulationPage onOpenScenario={() => setSettingsOpen(true)} />
              </Lazy>
            }
          />
          <Route
            path="/defi"
            element={
              <Lazy>
                <DeFiPage />
              </Lazy>
            }
          />
          <Route
            path="/calculators"
            element={
              <Lazy>
                <CalculatorsPage />
              </Lazy>
            }
          />
          <Route
            path="/founder-lab"
            element={
              <Lazy label="آزمایشگاه ایده کسب‌وکار">
                <FounderLabPage />
              </Lazy>
            }
          />
          <Route
            path="/tax-guide"
            element={
              <Lazy label="مرجع تشخیص درآمد و غیردرآمد">
                <TaxGuidePage />
              </Lazy>
            }
          />
          <Route
            path="/family-fund"
            element={
              <Lazy label="صندوق حمایتی خانواده">
                <FamilyFundPage />
              </Lazy>
            }
          />
          <Route
            path="/accounting"
            element={<Navigate to="/dashboard" replace/>}
          />
          <Route
            path="/holdings"
            element={
              <Private label="دارایی‌های چندشبکه‌ای">
                <HoldingsPage />
              </Private>
            }
          />
          <Route
            path="/arcus"
            element={
              <Private label="آرکوس">
                <ArcusPage />
              </Private>
            }
          />
          <Route
            path="/security"
            element={
              <Private label="امنیت و دستگاه‌ها">
                <SecurityPage />
              </Private>
            }
          />
          <Route
            path="/alerts"
            element={
              <Private label="اعلان‌ها">
                <AlertsPage />
              </Private>
            }
          />
          <Route
            path="/boros"
            element={
              <Lazy label="تحلیل بوروس">
                <BorosPage />
              </Lazy>
            }
          />
          <Route
            path="/vehicle"
            element={
              <Lazy label="بازار خودرو">
                <CarMarketPage />
              </Lazy>
            }
          />
          <Route
            path="/realestate"
            element={
              <Lazy label="بازار املاک">
                <PropertyMarketPage />
              </Lazy>
            }
          />
          <Route
            path="/property-market"
            element={
              <Lazy label="بازار املاک">
                <PropertyMarketPage />
              </Lazy>
            }
          />
          <Route
            path="/shopping"
            element={
              <Private label="دستیار و راهنمای خرید">
                <ShoppingPage />
              </Private>
            }
          />
          <Route path="/digikala" element={<Navigate to="/shopping?tab=digikala" replace />} />
          <Route
            path="/design-system"
            element={
              <Lazy label="سیستم طراحی">
                <DesignSystemPage />
              </Lazy>
            }
          />
          <Route path="/lighter" element={<Private label="لایتر"><PerpsPage provider="lighter" initialTab="perp" /></Private>} />
          <Route path="/lighter-robinhood" element={<Private label="لایتر رابین‌هود"><PerpsPage provider="lighter" /></Private>} />
          <Route path="/txflow" element={<Private label="تی‌اکس‌فلو"><TxflowPage /></Private>} />
          <Route path="/variational" element={<Private label="وریشنال"><VariationalPage /></Private>} />
          <Route path="/ondo-perps" element={<Private label="اوندو پرپس"><PerpsPage provider="ondo" /></Private>} />
          <Route path="/wallets" element={<Private label="مدیریت کیف پول‌ها"><ConnectedPage /></Private>} />
          <Route path="/assistant" element={<Private label="دستیار پرتفولیو"><AssistantPage /></Private>} />
          <Route path="*" element={<MarketsHomePage />} />
        </Routes>
      </AppShell>
    </HashRouter>
  );
}
