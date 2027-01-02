"""Authorized bank/PSP rail and telecom SIM-swap adapter interfaces (sandbox default)."""
from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any


class BankRailsAdapter(ABC):
    @abstractmethod
    def place_hold(self, tx_id: str, reason: str) -> dict[str, Any]:
        """Request a real bank-enforced hold on a pending payment."""


class PspPaymentAdapter(ABC):
    @abstractmethod
    def verify_payment_status(self, upi_ref: str) -> dict[str, Any]:
        """Verify UPI/payment status with an authorized PSP provider."""


class TelecomSimSwapAdapter(ABC):
    @abstractmethod
    def check_recent_sim_swap(self, phone_hash: str) -> dict[str, Any]:
        """Check authorized telecom signal for a recent SIM swap."""


class SandboxBankRailsAdapter(BankRailsAdapter):
    def place_hold(self, tx_id: str, reason: str) -> dict[str, Any]:
        return {"tx_id": tx_id, "status": "SIMULATED_HOLD", "enforced_by_bank": False, "reason": reason}


class SandboxPspPaymentAdapter(PspPaymentAdapter):
    def verify_payment_status(self, upi_ref: str) -> dict[str, Any]:
        return {"upi_ref": upi_ref, "status": "unavailable", "verified": None, "source": "sandbox_stub"}


class SandboxTelecomSimSwapAdapter(TelecomSimSwapAdapter):
    def check_recent_sim_swap(self, phone_hash: str) -> dict[str, Any]:
        return {"phone_hash": phone_hash, "sim_swap_detected": None, "status": "unavailable", "source": "sandbox_stub"}


class ProviderRegistry:
    """Registry managing bank, PSP, and telecom adapters with explicit availability status."""

    def __init__(
        self,
        bank: BankRailsAdapter | None = None,
        psp: PspPaymentAdapter | None = None,
        telecom: TelecomSimSwapAdapter | None = None,
    ) -> None:
        self.bank = bank or SandboxBankRailsAdapter()
        self.psp = psp or SandboxPspPaymentAdapter()
        self.telecom = telecom or SandboxTelecomSimSwapAdapter()

    def status(self) -> dict[str, str]:
        all_sandbox = (
            isinstance(self.bank, SandboxBankRailsAdapter)
            and isinstance(self.psp, SandboxPspPaymentAdapter)
            and isinstance(self.telecom, SandboxTelecomSimSwapAdapter)
        )
        return {
            "bank_adapter": type(self.bank).__name__,
            "psp_adapter": type(self.psp).__name__,
            "telecom_adapter": type(self.telecom).__name__,
            "mode": "sandbox_only" if all_sandbox else "live_configured",
        }

