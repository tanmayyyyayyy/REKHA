export default function RekhaLine({ status = "idle", amount = 0 }) {
  const isHeld = status === "held" || status === "high" || status === "critical";
  const isSafe = status === "safe";

  return (
    <div className="w-full py-3 px-4 bg-[#F3F5F8] rounded-lg border border-[#151A2D]/10">
      <div className="flex items-center justify-between text-xs text-[#151A2D]/70 mb-2">
        <span>Your money</span>
        <span className="font-medium text-[#C8322D]">Lakshman Rekha</span>
        <span>Recipient</span>
      </div>
      <div className="relative h-10 flex items-center">
        {/* Track */}
        <div className="w-full h-0.5 bg-[#151A2D]/15" />

        {/* The Red Line */}
        <div
          className="absolute left-1/2 -translate-x-1/2 w-0.5 h-8 bg-[#C8322D]"
          aria-hidden="true"
        />

        {/* Payment marker */}
        {status !== "idle" && (
          <div
            className={`absolute left-4 px-2.5 py-1 rounded text-xs font-semibold tabular-nums text-white ${
              isSafe
                ? "bg-[#1B7A4E] animate-rekha-pass"
                : isHeld
                ? "bg-[#C8322D] animate-rekha-stop"
                : "bg-[#151A2D]"
            }`}
          >
            ₹{Number(amount || 0).toLocaleString("en-IN")}
          </div>
        )}
      </div>
      <div className="mt-1.5 text-xs text-[#151A2D]/75">
        {status === "idle" && "Waiting for payment"}
        {isHeld && "Payment stopped at the line"}
        {isSafe && "Payment passed through"}
        {status === "checking" && "Checking payment risk"}
      </div>
    </div>
  );
}

