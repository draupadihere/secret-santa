"""Secret Santa derangement: a random permutation with no fixed points."""

from __future__ import annotations

import random


def _is_derangement(mapping: dict[str, str]) -> bool:
    names = list(mapping.keys())
    receivers = list(mapping.values())
    if sorted(names) != sorted(receivers):
        return False
    return all(giver != receiver for giver, receiver in mapping.items())


def derange(names: list[str], rng: random.Random | None = None) -> dict[str, str]:
    """Return mapping giver -> receiver. Raises ValueError if impossible."""
    if len(names) < 2:
        raise ValueError("Need at least 2 people for Secret Santa")
    if len(set(names)) != len(names):
        raise ValueError("Names must be unique")

    rng = rng or random.Random()
    n = len(names)
    # Rejection sampling is fine for party sizes; retry until valid.
    for _ in range(5000):
        receivers = names[:]
        rng.shuffle(receivers)
        mapping = dict(zip(names, receivers))
        if _is_derangement(mapping):
            return mapping

    # Fallback: cycle shift (always a derangement for n >= 2)
    shift = rng.randint(1, n - 1)
    mapping = {names[i]: names[(i + shift) % n] for i in range(n)}
    if not _is_derangement(mapping):
        raise RuntimeError("Failed to build a valid Secret Santa draw")
    return mapping
