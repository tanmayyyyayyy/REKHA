"""Authorized bank/PSP rail and telecom SIM-swap adapter interfaces (sandbox default)."""
from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any


class BankRailsAdapter(ABC):
    @abstractmethod
    def place_hold(self, tx_id: str, reason: str) -> dict[str, Any]:
        """Request a real bank-enforced hold on a pending payment."""


class TelecomSimSwapAdapter(ABC):
    @abstractmethod
    def check_recent_sim_swap(self, phone_hash: str) -> dict[str, Any]:
        """Check authorized telecom signal for a recent SIM swap."""


class SandboxBankRailsAdapter(BankRailsAdapter):
    def place_hold(self, tx_id: str, reason: str) -> dict[str, Any]:
        return {"tx_id": tx_id, "status": "SIMULATED_HOLD", "enforced_by_bank": False, "reason": reason}


class SandboxTelecomSimSwapAdapter(TelecomSimSwapAdapter):
    def check_recent_sim_swap(self, phone_hash: str) -> dict[str, Any]:
        return {"phone_hash": phone_hash, "sim_swap_detected": None, "status": "unavailable", "source": "sandbox_stub"}


class ProviderRegistry:
    """Registry managing bank, PSP, and telecom adapters with explicit availability status."""

    def __init__(
        self,
        bank: BankRailsAdapter | None = None,
        telecom: TelecomSimSwapAdapter | None = None,
    ) -> None:
        self.bank = bank or SandboxBankRailsAdapter()
        self.telecom = telecom or SandboxTelecomSimSwapAdapter()

    def status(self) -> dict[str, str]:
        return {
            "bank_adapter": type(self.bank).__name__,
            "telecom_adapter": type(self.telecom).__name__,
            "mode": "sandbox_only" if isinstance(self.bank, SandboxBankRailsAdapter) else "live_configured",
        }

