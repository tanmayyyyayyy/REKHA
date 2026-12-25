import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import UpiPhone from "../components/UpiPhone";

const API = "http://localhost:8000";

export default function PublicHome() {
  const [reasons, setReasons] = useState([
    "Deceptive/suspicious collect request",
    "Confirmed high-risk beneficiary",
    "Unusual amount",
  ]);

  useEffect(() => {
    fetch(`${API}/api/assess/layer1`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        transaction_type: "COLLECT_REQUEST",
        payee_upi_id: "refund.support@okaxis",
        amount: 25000,
        note: "Refund pending. Approve to receive.",
        user_median_amount: 2500,
        is_new_beneficiary: true,
      }),
    })
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.risk_factors) && d.risk_factors.length > 0) {
          setReasons(d.risk_factors);
        }
      })
      .catch(() => {});
  }, []);

  return (
    <div className="min-h-screen bg-white text-[#151A2D] flex flex-col justify-between">
      {/* Slim Top Bar */}
      <header className="w-full max-w-[1200px] mx-auto px-6 py-5 flex items-center justify-between">
        <Link to="/" className="text-xl font-bold tracking-tight">
          REKHA
        </Link>
        <div className="flex items-center gap-6 text-sm font-medium">
          <Link to="/demo" className="hover:underline">
            Try the demo
          </Link>
          <Link to="/signin" className="px-4 py-2 rounded-lg bg-[#151A2D] text-white">
            Sign in
          </Link>
        </div>
      </header>

      {/* 1200px Centred Two-Column Hero */}
      <main className="w-full max-w-[1200px] mx-auto px-6 flex-1 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-6 space-y-6">
          <h1 className="text-5xl lg:text-6xl font-bold tracking-tight leading-[1.08]">
            Stop. Check. Then pay.
          </h1>
          <p className="text-lg text-[#151A2D]/75 max-w-md">
            REKHA checks UPI payments for fraud and potential coercion before money leaves your account, and alerts someone you trust.
          </p>
          <div>
            <Link
              to="/demo"
              className="inline-block px-6 py-3.5 rounded-lg bg-[#C8322D] text-white text-base font-semibold"
            >
              Try the demo
            </Link>
          </div>
        </div>

        <div className="lg:col-span-6 flex justify-center lg:justify-end">
          <UpiPhone
            payeeName="Refund Support"
            upiId="refund.support@okaxis"
            amount={25000}
            reasons={reasons}
            status="held"
          />
        </div>
      </main>

      <footer className="w-full max-w-[1200px] mx-auto px-6 py-4 text-xs text-[#151A2D]/50">
        Simulated bank. Synthetic data.
      </footer>
    </div>
  );
}

