"""Independent Python implementation of the engine rules in docs/architecture.md section 2.

Only tests import it. tests/test_differential.py requires it to agree with frontend/engine/.
"""

from tests.oracle.adjusted import adjusted_close_return
from tests.oracle.data import Market, load_dataset
from tests.oracle.plan import simulate
from tests.oracle.replay import replay

__all__ = ["Market", "adjusted_close_return", "load_dataset", "replay", "simulate"]
