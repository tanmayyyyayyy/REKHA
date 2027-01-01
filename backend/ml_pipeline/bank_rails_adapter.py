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
        return {"phone_hash": phone_hash, "sim_swap_detected": False, "source": "sandbox_stub"}

