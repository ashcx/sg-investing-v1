"""Independent Python implementation of the engine rules in docs/architecture.md section 2.

Only tests import it. tests/test_differential.py requires it to agree with frontend/engine/.
"""

from tests.oracle.data import Market, load_dataset
from tests.oracle.plan import simulate
from tests.oracle.replay import replay

__all__ = ["Market", "load_dataset", "replay", "simulate"]
