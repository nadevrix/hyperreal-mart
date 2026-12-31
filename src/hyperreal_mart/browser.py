"""The same days, run inside a web page.

The page loads this package into Python for the browser (Pyodide), so nobody has to install
anything and no key ever reaches a server of ours: the page itself asks the model, and this
keeps the store.
"""

from __future__ import annotations

import json

from .brief import briefing, silent, situation, tool_list
from .engine import HyperRealMart
from .policies import AGENTS
from .run import recording


class Day:
    """One day in the store. Everything goes in and out as JSON."""

    def __init__(self, level: str, seed: int, who: str):
        self.env, self.who, self.sent = HyperRealMart(), who, 0
        self.state, self.obs = self.env.reset({"level": level, "seed": seed})

    def tools(self) -> str:
        return json.dumps(tool_list())

    def ask(self) -> str:
        return json.dumps({"system": briefing(self.obs), "now": situation(self.obs)})

    def act(self, action: str) -> str:
        """What the model decided: a tool call, or plain words if it did not use any tool."""

        got = json.loads(action)
        self.state, self.obs, _, _, _ = self.env.step(self.state, got if isinstance(got, dict) else silent(str(got)))
        return self.news()

    def play(self, agent: str) -> str:
        """One turn of a test agent from policies.py."""

        return self.act(AGENTS[agent](self.obs))

    def news(self) -> str:
        out = {**recording(self.state, self.who), "log": self.state["log"][self.sent:]}
        self.sent = len(self.state["log"])
        return json.dumps(out)
