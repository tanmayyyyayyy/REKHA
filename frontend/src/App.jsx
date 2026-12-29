import { BrowserRouter, Route, Routes } from "react-router-dom";
import DemoPage from "./pages/DemoPage";
import { ProductHome } from "./pages/ProductFlow";
import { GuardianPage } from "./pages/OpsPages";
import IntelligenceLab from "./pages/IntelligenceLab";
import InvestigationFlow from "./pages/InvestigationFlow";
import MerchantCheckout from "./pages/MerchantCheckout";
import LakshmanBank from "./pages/LakshmanBank";
import PublicHome from "./pages/PublicHome";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<PublicHome />} />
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