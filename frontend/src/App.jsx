import { BrowserRouter, Route, Routes } from "react-router-dom";
import DemoPage from "./pages/DemoPage";
import { ProductHome } from "./pages/ProductFlow";
import { GuardianPage } from "./pages/OpsPages";
import IntelligenceLab from "./pages/IntelligenceLab";
import InvestigationFlow from "./pages/InvestigationFlow";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<ProductHome />} />
        <Route path="/guardian" element={<GuardianPage />} />
        <Route path="/demo" element={<DemoPage />} />
        <Route path="/intelligence" element={<IntelligenceLab />} />
        <Route path="/cases" element={<InvestigationFlow />} />
      </Routes>
    </BrowserRouter>
  );
}
