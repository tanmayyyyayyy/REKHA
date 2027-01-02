import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import DemoPage from "./pages/DemoPage";
import { ProductHome } from "./pages/ProductFlow";
import { GuardianPage } from "./pages/OpsPages";
import IntelligenceLab from "./pages/IntelligenceLab";
import InvestigationFlow from "./pages/InvestigationFlow";
import MerchantCheckout from "./pages/MerchantCheckout";
import LakshmanBank from "./pages/LakshmanBank";
import PublicHome from "./pages/PublicHome";

const StatementImport = lazy(() => import("./pages/StatementImport"));
const ScamScanner = lazy(() => import("./pages/ScamScanner"));
const RecoveryCentre = lazy(() => import("./pages/RecoveryCentre"));

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<PublicHome />} />
        <Route path="/statements" element={<Suspense fallback={<p role="status">Opening statement workspace…</p>}><StatementImport /></Suspense>} />
        <Route path="/scanner" element={<Suspense fallback={<p role="status">Opening scam scanner…</p>}><ScamScanner /></Suspense>} />
        <Route path="/recovery" element={<Suspense fallback={<p role="status">Opening recovery centre…</p>}><RecoveryCentre /></Suspense>} />
        <Route path="/check" element={<ProductHome />} />
        <Route path="/home" element={<PublicHome />} />
        <Route path="/guardian" element={<GuardianPage />} />
        <Route path="/demo" element={<DemoPage />} />
        <Route path="/intelligence" element={<IntelligenceLab />} />
        <Route path="/cases" element={<InvestigationFlow />} />
        <Route path="/lakshman" element={<LakshmanBank />} />
        <Route path="/checkout" element={<MerchantCheckout />} />
      </Routes>
    </BrowserRouter>
  );
}
