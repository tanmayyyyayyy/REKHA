import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
const DemoPage = lazy(() => import("./pages/DemoPage"));
const ProductHome = lazy(() => import("./pages/ProductFlow").then(module => ({ default: module.ProductHome })));
const GuardianPage = lazy(() => import("./pages/OpsPages").then(module => ({ default: module.GuardianPage })));
const IntelligenceLab = lazy(() => import("./pages/IntelligenceLab"));
const InvestigationFlow = lazy(() => import("./pages/InvestigationFlow"));
const MerchantCheckout = lazy(() => import("./pages/MerchantCheckout"));
const LakshmanBank = lazy(() => import("./pages/LakshmanBank"));
const PublicHome = lazy(() => import("./pages/PublicHome"));
const CustomerDashboard = lazy(() => import("./pages/CustomerDashboard"));
const StatementImport = lazy(() => import("./pages/StatementImport"));
const ScamScanner = lazy(() => import("./pages/ScamScanner"));
const RecoveryCentre = lazy(() => import("./pages/RecoveryCentre"));
const SettingsPage = lazy(() => import("./pages/SettingsPage"));

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<div className="min-h-screen grid place-items-center text-slate-600" role="status">Opening REKHA…</div>}><Routes>
        <Route path="/" element={<PublicHome />} />
        <Route path="/statements" element={<Suspense fallback={<p role="status">Opening statement workspace…</p>}><StatementImport /></Suspense>} />
        <Route path="/scanner" element={<Suspense fallback={<p role="status">Opening scam scanner…</p>}><ScamScanner /></Suspense>} />
        <Route path="/recovery" element={<Suspense fallback={<p role="status">Opening recovery centre…</p>}><RecoveryCentre /></Suspense>} />
        <Route path="/settings" element={<Suspense fallback={<p role="status">Opening settings…</p>}><SettingsPage /></Suspense>} />
        <Route path="/check" element={<ProductHome />} />
        <Route path="/home" element={<CustomerDashboard />} />
        <Route path="/guardian" element={<GuardianPage />} />
        <Route path="/demo" element={<DemoPage />} />
        <Route path="/intelligence" element={<IntelligenceLab />} />
        <Route path="/cases" element={<InvestigationFlow />} />
        <Route path="/lakshman" element={<LakshmanBank />} />
        <Route path="/checkout" element={<MerchantCheckout />} />
      </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
