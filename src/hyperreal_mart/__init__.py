"""HyperReal Mart: a simulator that tests AI agents on real supermarket incidents."""

from .engine import HyperRealMart
from .run import register, run_day

__all__ = ["HyperRealMart", "register", "run_day"]
