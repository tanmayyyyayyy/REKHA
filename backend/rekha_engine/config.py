"""REKHA Thresholds & Synthetic Watchlist Configuration."""

# Layer 1 thresholds
SUSPICIOUS_COLLECT_KEYWORDS = ("refund", "cashback", "prize", "receive")
UNUSUAL_AMOUNT_MULTIPLIER = 3.0  # > 3x user's median payment
EXTREME_PERSONAL_AMOUNT_MULTIPLIER = 10.0  # > 10x a sufficiently covered personal median
MIN_PERSONAL_AMOUNT_HISTORY = 30
SUSPICIOUS_FREQUENCY_COUNT = 3   # 3+ payments to new payees in 1 hour

# Synthetic watchlists (prototype only)
HIGH_RISK_UPI_IDS = {
    "refund.support@okaxis",
    "kyc.verify@ybl",
    "rbi.compliance@icici",
    "prize.claim@paytm",
    "customs.clear@okicici",
}

RISKY_QR_DESTINATIONS = {
    "qr://merchant-unknown-991",
    "qr://fast-refund-portal",
    "qr://kyc-update-link",
}

# Layer 2 thresholds
WINDOW_HOURS = 72  # strictly less than 72h: (now - event_time) < 72h
PLANNED_MIN_ADVANCE_HOURS = 24
SMALL_TRANSFER_MAX_RS = 1000
SMALL_TRANSFER_MIN_COUNT = 2
LARGE_FIRST_TRANSFER_MIN_RS = 50000

