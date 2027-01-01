export default function UpiPhone({
  payeeName = "Refund Support",
  upiId = "refund.support@okaxis",
  amount = 25000,
  reasons = [],
  status = "held", // "request" | "checking" | "held" | "safe"
  silent = false,
  onCancel,
  onAskGuardian,
  onVerify,
}) {
  const isHeld = status === "held";
  const isSafe = status === "safe";

  return (
    <div className="w-full max-w-[370px] min-h-[620px] sm:min-h-[680px] bg-white text-[#151A2D] rounded-[36px] border-[3px] border-[#151A2D] shadow-xl flex flex-col justify-between overflow-hidden select-none">
      {/* Status Bar */}
      <div className="px-6 pt-3 pb-2 flex items-center justify-between text-xs font-semibold text-[#151A2D]/80">
        <span className="tabular-nums">9:41</span>
        <div className="w-20 h-4 bg-[#151A2D] rounded-full" aria-hidden="true" />
        <span>5G</span>
      </div>

      {/* Top: Payee */}
      <div className="px-6 pt-3 pb-2">
        <div className="flex items-center justify-between">
          <div className="text-base font-semibold">{payeeName}</div>
          <span className="text-xs font-medium text-[#151A2D]/60">New payee</span>
        </div>
        <div className="text-xs text-[#151A2D]/60 mt-0.5">{upiId}</div>

        {/* 56px Amount */}
        <div className="mt-4 text-[clamp(2.25rem,7vw,3.5rem)] leading-none font-bold tracking-tight tabular-nums">
          ₹{Number(amount || 0).toLocaleString("en-IN")}
        </div>
      </div>

      {/* Full-width Red Line */}
      <div className="relative py-3">
        <div className="px-6 pb-2 flex items-center justify-between">
          <span className={`text-xs font-semibold ${isSafe ? "text-[#1B7A4E]" : "text-[#C8322D]"}`}>
            {silent
              ? "Security review in progress."
              : isHeld
              ? "Payment held. Your money has not left."
              : isSafe
              ? "Payment cleared."
              : status === "request"
              ? "Incoming payment request."
              : "Checking payment..."}
          </span>
        </div>
        <div className="relative w-full h-1 bg-[#C8322D]">
          <div
            className={`absolute -top-1.5 w-4 h-4 rounded-full transition-all duration-700 ${
              isSafe ? "left-[85%] bg-[#1B7A4E]" : isHeld ? "left-1/2 -translate-x-1/2 bg-[#C8322D]" : "left-6 bg-[#151A2D]"
            }`}
          />
        </div>
      </div>

      {/* Middle: Reasons from API */}
      <div className="flex-1 px-6 py-3 overflow-y-auto">
        {silent ? (
          <p className="text-sm text-[#151A2D]/75">
            Your bank will confirm shortly.
          </p>
        ) : reasons.length > 0 ? (
          <div className="space-y-2">
            {reasons[0]?.startsWith("Approving will SEND") && (
              <div className="p-3 rounded-lg bg-[#B91C1C]/10 border border-[#B91C1C] text-sm font-bold text-[#B91C1C]">
                {reasons[0]}
              </div>
            )}
            <ul className="divide-y divide-[#151A2D]/10">
              {(reasons[0]?.startsWith("Approving will SEND") ? reasons.slice(1) : reasons).map((r, i) => (
                <li key={i} className="py-2">
                  <div className="text-sm font-medium">{r}</div>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p className="text-sm text-[#151A2D]/55">
            {status === "request" ? "Awaiting risk check." : "No risk signals."}
          </p>
        )}
      </div>

      {/* Bottom Actions */}
      <div className="px-6 pb-5 pt-3 space-y-2 border-t border-[#151A2D]/10">
        <button
          type="button"
          onClick={onCancel}
          className="w-full py-3 rounded-xl bg-[#1D4ED8] text-white text-sm font-semibold cursor-pointer"
        >
          Don&apos;t pay
        </button>
        {!silent && (
          <>
            <button
              type="button"
              onClick={onAskGuardian}
              className="w-full py-2.5 rounded-xl border border-[#151A2D]/25 text-[#151A2D] text-sm font-medium cursor-pointer"
            >
              Ask my Guardian
            </button>
            <button
              type="button"
              onClick={onVerify}
              className="w-full py-1 text-center text-xs font-medium text-[#151A2D]/70 underline cursor-pointer"
            >
              Verify this payee
            </button>
          </>
        )}
      </div>
    </div>
  );
}

