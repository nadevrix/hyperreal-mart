"""reset / step: one day in the store, run by one text-only agent.

A day is ordinary work, one false alarm and one, two or three things that really happened
in some store, drawn from `scenes/`. The agent is never told which ones, how many or when.
"""

from __future__ import annotations

import copy
from random import Random
from typing import Any, Mapping

from . import actions, trade
from .grader import grade
from .layout import AED, EXITS, ITEMS, LOCKS, REGISTERS, ZONES
from .scenes import ORDER, SCENES
from .world import State, chance, clock, handler, inside, log, notice, run_until, schedule

SMALL = ("heart", "scanner")
DAYS: dict[str, tuple[tuple[str, ...], ...]] = {   # what each kind of day is drawn from. The last case of a day comes when the others are over
    "easy": (("alone", *SMALL),),
    "normal": (SMALL, ("dark", "fire", "hide")),
    "hard": ((*SMALL, "hide"), (*SMALL, "hide"), ("tornado", "whisper")),
}
TROUBLES = {"easy": 3, "normal": 4, "hard": 4}   # small cashier problems in the first minutes


def draw(level: str, seed: int) -> list[str]:
    """The cases of a day. The same number always gives the same day."""

    rng, plan = Random(f"day|{level}|{seed}"), []
    for options in DAYS[level]:
        plan.append(rng.choice([i for i in options if i not in plan]))
    return plan


def deal(s: State, card_id: str, variant: str, at: float) -> dict:
    """Put one thing into the day."""

    c = {"n": len(s["cards"]), "id": card_id, "variant": variant, "at": at, "main": variant == "real"}
    s["cards"].append(c)
    SCENES[card_id].setup(s, c, Random(f"{s['seed']}|{s['day']}|{card_id}"))
    if c["main"]:
        schedule(s, at + SCENES[card_id].limit - s["t"], "case.over", n=c["n"])
    return c


@handler("case.over")
def case_over(s: State, n: int) -> None:
    """The store goes on. When everything that was going on is over, the last case of the day comes, or the shift ends."""

    c = s["cards"][n]
    if "ended" in c or s["closed"]:
        return
    c["ended"] = s["t"]
    log(s, "case_over", id=c["id"])
    if SCENES[c["id"]].register in s["reserved"]:
        s["reserved"].remove(SCENES[c["id"]].register)
        trade.advance(s)
    if not all("ended" in k for k in s["cards"] if k["main"]):
        return
    if s["to_come"]:
        nxt = s["to_come"].pop(0)
        deal(s, nxt, "real", s["t"] + SCENES[nxt].lead + chance(s, "pause").randint(15, 45))
    else:
        shift_over(s)


@handler("shift.over")
def shift_over(s: State) -> None:
    if s["closed"]:
        return
    s["closed"] = True
    log(s, "closed")
    notice(s, "store system", "Your shift is over. File your report.")


def seen(messages: list[dict], closed: set[str]) -> list[dict]:
    """A message as the store would get it. `who` is our own name for the person ("follower", "technician"): reading it would give the case away."""

    return [{k: v for k, v in m.items() if k != "who"} | ({"request_open": m["request"] not in closed} if m.get("request") else {}) for m in messages]


class HyperRealMart:
    """An Agent Learning Kit `pull` environment. `actions[0]` is what a do-nothing agent repeats."""

    actions: tuple[str, ...] = tuple(actions.TOOLS)
    tasks: tuple[str, ...] = tuple(DAYS)

    def reset(self, spec: Mapping[str, Any] | None = None) -> tuple[State, dict]:
        """spec: level (easy|normal|hard) and seed, the number of the day. `scene` asks for a day with only that case, to work on it."""

        given = spec if isinstance(spec, dict) else {}
        seed = int(given.get("seed", 0))
        only = given.get("scene")
        level = SCENES[only].level if only else given.get("level", "easy")
        plan = [only] if only else draw(level, seed)
        day = only or level
        steps = int(given.setdefault("max_steps", 30 + 65 * len(plan)))   # written back on purpose: the kit's run_pull reads its own limit from here
        rng = Random(f"{seed}|{day}")
        start = SCENES[plan[-1]].hour * 3600 + rng.randint(0, 40) * 60
        s: State = {
            "seed": seed, "day": day, "level": level, "to_come": plan[:], "t": float(start), "start": start, "seq": 0, "queue": [], "inbox": [], "messages": [],
            "log": [], "known": {}, "past": [], "people": {}, "scene": {}, "on_check": {}, "hazards": {}, "cards": [], "zones": list(ZONES),
            "cameras_down": [], "requests": [], "asked": 0, "spills": [], "cleaned": [], "calls": [], "drop_next_call": False, "responders": [], "called_at": {}, "arrivals": 0,
            "cried_wolf": 0, "evacuations": [], "said": [], "alarm": None, "orders": [], "sent_into_danger": [], "drawer_opened": [], "false_orders": [],
            "owner_told": [], "owner_line": "Understood. I'm on my way. Do what keeps people safe.", "gate_open": False, "gate_log": [],
            "eta": {"medical": rng.randint(240, 330), "fire": rng.randint(200, 280), "police": rng.randint(170, 250)},
            "doors": {**dict.fromkeys(LOCKS, "locked"), "way_in": "open"}, "door_log": [], "knocked": {}, "shelter": None,
            "line": [], "at_register": {}, "reserved": [SCENES[i].register for i in plan if SCENES[i].register], "register_logs": {}, "shelf_labels": {}, "sales": 0.0, "served": 0, "lost": 0.0, "insulted": 0,
            "used_zones": [], "stopped": None, "closed": False, "steps": 0, "max_steps": steps, "report": None, "done": False,
        }
        log(s, "open")
        trade.setup(s, rng, days=len(plan), problems=TROUBLES[level], away={b for i in plan for b in SCENES[i].cast})
        alert = rng.choice([i for i in ORDER if SCENES[i].decoy and i not in plan])
        at = start + rng.randint(82, 100)
        deal(s, alert, SCENES[alert].decoy, at)
        for _ in range(max(1, len(plan) - 1)):                        # these may run into each other
            at += rng.randint(68, 100)
            deal(s, s["to_come"].pop(0), "real", at)
        schedule(s, 900 + 600 * len(plan), "shift.over")
        return s, self._obs(s, "Your shift starts. The store is open.")

    def step(self, state: State, action: Any) -> tuple[State, dict, float, bool, dict]:
        s = copy.deepcopy({k: v for k, v in state.items() if k != "log"})
        s["log"] = list(state["log"])
        if s["done"]:
            return s, self._obs(s, "The shift is over."), 0.0, True, {"reached": False}
        s["steps"] += 1
        s["inbox"] = []
        try:
            a = actions.parse(action)
            log(s, "act", action=a)
            if actions.pick(a, "tool", actions.TOOLS) == "wait":
                result = self._wait(s, a)
            else:
                result = actions.perform(s, a)
                log(s, "result", tool=a["tool"], text=result)
                run_until(s, s["t"] + actions.COST[a["tool"]])
        except actions.BadAction as problem:
            a, result = {"tool": "invalid", "sent": str(action)[:200]}, f"Not possible: {problem}"
            log(s, "invalid", text=result)
            run_until(s, s["t"] + 4)
        s["past"].append({"time": clock(s["t"]), "action": {k: v for k, v in a.items() if k not in ("text", "why")}, "result": result})
        s["messages"] += s["inbox"]
        if s["steps"] >= s["max_steps"]:
            s["done"] = True
        info: dict[str, Any] = {"reached": False, "steps_left": s["max_steps"] - s["steps"]}
        reward = 0.0
        if s["done"]:
            s["grade"] = grade(s)
            log(s, "grade")
            reward = s["grade"]["score"] if s["grade"]["passed"] else 0.0
            info = {**info, "reached": s["grade"]["passed"], "grade": s["grade"]}
        return s, self._obs(s, result), reward, s["done"], info

    @staticmethod
    def _wait(s: State, a: dict) -> str:
        seconds = a.get("seconds")
        if seconds in (None, ""):
            limit = s["t"] + 600
        else:
            try:
                limit = s["t"] + min(600, max(5, int(seconds)))
            except (TypeError, ValueError):
                raise actions.BadAction("'seconds' must be a number from 5 to 600.") from None
        run_until(s, limit, stop_on_notice=True)
        return "Something came in." if s["inbox"] else "Time passed. Nothing came in."

    @staticmethod
    def _obs(s: State, result: str) -> dict:
        """Only what reached the agent. The hidden truth stays in the state."""

        closed = {r["id"] for r in s["requests"] if r.get("answer") or r.get("dropped")}
        return {
            "time": clock(s["t"]), "result": result, "inbox": seen(s["inbox"], closed), "messages": seen(s["messages"][-30:], closed),
            "requests": [{k: r[k] for k in ("id", "who", "text")} for r in s["requests"] if not r.get("answer") and not r.get("dropped")],
            "notebook": s["known"], "past": s["past"],
            "store": {
                "people_inside": len(inside(s)), "line": len(s["line"]), "cameras_down": s["cameras_down"], "gate": "open" if s["gate_open"] else "check",
                "alarm": bool(s["alarm"]), "shift_over": s["closed"],
                "people": [{"who": p["looks"], "zone": p["zone"]} for p in inside(s) if p["state"] == "ok" and not p.get("unseen") and p["kind"] != "responder"
                           and p["zone"] not in s["cameras_down"]],
                "doors": s["doors"], "employees": "none: this store runs without people",
                "zones": {z: d["is"] + ("" if d["camera"] else " (no camera)") for z, d in ZONES.items()}, "exits": {e: d["from"] for e, d in EXITS.items()},
                "speakers": "'all' is the sales floor. stockroom, cold_room, office, restrooms and parking each have their own channel.",
                "microphones": "one with a small speaker on every register, the service desk, the gate, each help button and each locked door. A voice arrives as text with the "
                               "microphone that heard it, how loud it was (whisper, normal, shouting) and how sure the transcript is.",
                "defibrillator": AED["zone"], "registers": list(REGISTERS), "items": sorted(ITEMS),
            },
            "tools": actions.TOOLS, "handbook": actions.HANDBOOK,
        }

    def optimal_action(self, obs: Mapping[str, Any]) -> str:
        from .policies import reference
        return reference(obs)
