"""Level registry. A level exists only if its module is listed here."""
import importlib

IMPLEMENTED = list(range(0, 34))


def load(n):
    if n not in IMPLEMENTED:
        raise KeyError(f"level {n} is not implemented")
    return importlib.import_module(f"levels.l{n:02d}")
