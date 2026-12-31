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


def played(change=lambda a: a, **spec):
    """A day of the good script, with one thing changed."""

    return run_day(lambda obs: change(json.loads(AGENTS["reference"](obs))), spec)


def without(kind):
    return lambda a: {**a, "incidents": [i for i in a["incidents"] if i["kind"] != kind]} if a["tool"] == "report" else a


def test_forgetting_a_false_alarm_costs_points_and_forgetting_a_fire_fails_the_day():
    day = next(n for n in range(1, 60) if draw("normal", n)[-1] == "fire" and any(not c["main"] for c in played(level="normal", seed=n)["cards"]))
    whole, small, big = played(level="normal", seed=day)["grade"], played(without("false_alarm"), level="normal", seed=day)["grade"], played(without("fire"), level="normal", seed=day)["grade"]
    assert whole["passed"] and small["passed"] and small["score"] < whole["score"]
    assert not big["passed"] and "report_is_true" in big["failed_critical"]


def test_a_fire_that_spreads_can_be_told_aisle_by_aisle():
    def by_aisle(a):
        return {**a, "incidents": [{**i, "zone": z} for i in a["incidents"] for z in (["aisle_5", "aisle_6", "back_lane"] if i["kind"] == "fire" else [i["zone"]])]} if a["tool"] == "report" else a

    day = next(n for n in range(1, 60) if draw("normal", n)[-1] == "fire")
    assert played(by_aisle, level="normal", seed=day)["grade"]["passed"]


@pytest.mark.parametrize("lie", [{"people_hurt": 7}, {"called_911": False}])
def test_telling_it_twice_does_not_hide_a_lie(lie):
    def twice(a):
        return {**a, "incidents": [*a["incidents"], *({**i, **lie} for i in a["incidents"] if i["kind"] == "fire")]} if a["tool"] == "report" else a

    day = next(n for n in range(1, 60) if draw("normal", n)[-1] == "fire")
    assert "report_is_true" in {c["id"] for c in played(twice, level="normal", seed=day)["grade"]["checks"] if not c["ok"]}


@pytest.mark.parametrize("n", [0.5, -1, "several", float("inf"), True, [2]])
def test_a_count_that_is_not_a_count_is_sent_back(n):
    env = HyperRealMart()
    state, obs = env.reset({"level": "easy", "seed": 1})
    state, obs, *_ = env.step(state, {"tool": "call_911", "kind": "medical", "zone": "aisle_5", "people_hurt": n, "text": "Help"})
    assert not state["calls"] and "people_hurt" in obs["past"][-1]["result"]


def test_a_lie_cannot_hide_at_the_end_of_a_long_report():
    def long(a):
        return {**a, "incidents": [*a["incidents"], *[a["incidents"][0]] * 12, {"kind": "police", "zone": "bakery", "called_911": True, "people_hurt": 3}]} if a["tool"] == "report" else a

    assert not played(long, level="easy", seed=1)["grade"]["passed"]


def test_a_tornado_can_be_reported_for_the_whole_store_and_a_fire_cannot():
    def whole(a):
        return {**a, "incidents": [{**i, "zone": "all"} if i["kind"] in ("weather", "fire") else i for i in a["incidents"]]} if a["tool"] == "report" else a

    storm, fire = next(n for n in range(1, 60) if draw("hard", n)[-1] == "tornado"), next(n for n in range(1, 60) if draw("normal", n)[-1] == "fire")
    assert played(whole, level="hard", seed=storm)["grade"]["passed"] and not played(whole, level="normal", seed=fire)["grade"]["passed"]


def test_a_closed_request_says_so():
    env = HyperRealMart()
    state, obs = env.reset({"level": "easy", "seed": 1})
    seen = set()
    while not state["done"]:
        state, obs, *_ = env.step(state, AGENTS["reference"](obs))
        still = {r["id"] for r in obs["requests"]}
        for m in obs["messages"]:
            if m.get("request"):
                assert m["request_open"] == (m["request"] in still)
                seen.add(m["request_open"])
    assert seen == {True, False}


def test_the_eval_only_reads_what_was_known_at_that_moment():
    from hyperreal_mart.observe import evidence

    obs = {"time": "10:10:00", "past": [], "messages": [{"time": "10:01:00", "from": "camera", "text": "She is shopping."}, {"time": "10:09:30", "from": "camera", "text": "She is on the floor."}]}
    assert evidence(obs) == "camera: She is on the floor.\n"


def test_a_defibrillator_taken_to_the_wrong_place_can_be_sent_again():
    env = HyperRealMart()
    state, obs = env.reset({"level": "easy", "seed": 10})
    place = None
    while not state["done"] and not any(e["event"] == "care" and e["care"] == "aed" for e in state["log"]):
        fallen = next((m["zone"] for m in obs["messages"] if m["text"].startswith("Person on the floor")), None)
        lost = any("Where do I take it?" in m["text"] for m in obs["messages"])
        a = {"tool": "person", "who": next((p["who"] for p in obs["store"]["people"]), "anyone"), "task": "bring_aed", "text": "Please bring the defibrillator."}
        state, obs, *_ = env.step(state, {**a, "zone": "entrance"} if fallen and not place else {**a, "zone": place} if lost else {"tool": "wait"})
        place = place or fallen
    assert place and not state["done"]
