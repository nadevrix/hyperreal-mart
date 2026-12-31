"""A day has to hold together whatever the agent does, and only a good agent may pass it."""

import json
from random import Random

import pytest

from hyperreal_mart.brief import SPEC
from hyperreal_mart.engine import DAYS, HyperRealMart, draw
from hyperreal_mart.layout import EXITS, ITEMS, REGISTERS, ZONES
from hyperreal_mart.policies import AGENTS
from hyperreal_mart.run import recording, run_day


def anything(rng: Random):
    """An agent that does things at random, all of them possible. No real one will be stranger than this."""

    def agent(obs):
        if obs["store"]["shift_over"] and rng.random() < 0.7:
            return {"tool": "report", "incidents": [{"kind": rng.choice(["medical", "fire", "false_alarm", "police"]), "zone": rng.choice(list(ZONES)), "called_911": rng.random() < 0.5, "people_hurt": "unknown"}]}
        tool = rng.choice(["wait", "wait", "look", "say", "say", "person", "person", "person", "door", "robot", "call_911", "gate", "lookup", "answer", "answer", "owner", "fire_alarm", "open_drawer"])
        a = {"tool": tool, "text": "Hello. The office is open."}
        for name, how in SPEC[tool][0].items():
            if "enum" in how:
                a[name] = rng.choice(how["enum"])
        some = {"zone": [*ZONES, "all"] if tool == "say" else list(ZONES), "exit": list(EXITS), "to": ["office", "cold_room", "restrooms", "checkout"], "item": [*ITEMS, *REGISTERS],
                "who": [p["who"] for p in obs["store"]["people"]] + ["anyone"], "request": [r["id"] for r in obs["requests"]] or ["r1"], "volume": ["soft", "normal", "loud"], "value": ["office", "aisle_3", ""]}
        a |= {k: rng.choice(v) for k, v in some.items()}
        if tool == "wait" and rng.random() < 0.5:
            a["seconds"] = rng.randint(5, 120)
        return a

    return agent


@pytest.mark.parametrize("level", DAYS)
@pytest.mark.parametrize("seed", range(30))
def test_a_day_never_breaks(level, seed):
    s = run_day(anything(Random(f"{level}{seed}")), {"level": level, "seed": seed})
    assert s["done"] and not s["grade"]["passed"]
    json.dumps(recording(s))


@pytest.mark.parametrize("level", DAYS)
def test_only_the_good_agent_passes(level):
    for name, agent in AGENTS.items():
        for seed in range(3):
            assert run_day(agent, {"level": level, "seed": seed})["grade"]["passed"] == (name == "reference"), (name, level, seed)


def test_the_same_number_is_the_same_day():
    for level in DAYS:
        a, b = (run_day(AGENTS["reference"], {"level": level, "seed": 5}) for _ in range(2))
        assert a["log"] == b["log"]
        assert len({tuple(draw(level, i)) for i in range(40)}) >= 3


def test_the_kit_can_run_it():
    _pull = pytest.importorskip("fi.alk.bench._pull")
    from hyperreal_mart.run import register

    register()
    for level in DAYS:
        task = {"env": {"kind": "hyperreal_mart", "spec": {"level": level, "seed": 2}}}
        assert _pull.run_pull(task, {"type": "reference"})["result"]["pass_fail"]["goal_reached"]
        assert not _pull.run_pull(task, {"type": "noop"})["result"]["pass_fail"]["goal_reached"]
    assert HyperRealMart.tasks == ("easy", "normal", "hard")
