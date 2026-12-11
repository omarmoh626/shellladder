"""Mission registry. A mission exists only if its module is listed here.

  0-33     ladder levels (levels/lNN.py), recreating the official progression
  100-108  practice exercises P00-P08 (levels/mNNN.py), optional bridges
  201-206  topic variations V01-V06 (levels/mNNN.py), fresh data every time
"""
import importlib

LADDER = list(range(0, 34))
PRACTICE = list(range(100, 109))
VARIATIONS = list(range(201, 207))
IMPLEMENTED = LADDER + PRACTICE + VARIATIONS


def load(n):
    if n not in IMPLEMENTED:
        raise KeyError(f"mission {n} is not implemented")
    return importlib.import_module(f"levels.l{n:02d}" if n < 100 else f"levels.m{n}")
