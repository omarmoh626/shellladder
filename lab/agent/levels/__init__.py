"""Mission registry. A mission exists only if its module is listed here.

  0-33     ladder levels (levels/lNN.py), recreating the official progression
  100-108  practice exercises P00-P08 (levels/mNNN.py), optional bridges
  201-206  topic variations V01-V06 (levels/mNNN.py), fresh data every time
  301-312  original practical missions E01-E12 (levels/mNNN.py), each with a verifier run through `mission-check`
  400      the original capstone (app id C34, the 34th playable mission), levels/m400.py, same checker. Not E13: there is no E13.
"""
import importlib

LADDER = list(range(0, 34))
PRACTICE = list(range(100, 109))
VARIATIONS = list(range(201, 207))
EXTRA = [301, 302, 303, 304, 305, 306, 307, 308, 309, 310, 311, 312]
CAPSTONE = [400]
IMPLEMENTED = LADDER + PRACTICE + VARIATIONS + EXTRA + CAPSTONE


def load(n):
    if n not in IMPLEMENTED:
        raise KeyError(f"mission {n} is not implemented")
    return importlib.import_module(f"levels.l{n:02d}" if n < 100 else f"levels.m{n}")
