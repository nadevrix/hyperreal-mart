"""The store itself: people, clock and devices.

The whole world is one plain dict, so a session can be saved, resumed or replayed by
writing it to JSON. Nothing here knows about grading or about the agent.

There is one truth. What the agent reads from a camera is written from the same people,
at the same second and in the same place, that the 3D view draws.
"""

from __future__ import annotations

import re
from math import atan2, dist
from random import Random
from typing import Any, Callable

from .cast import LOOKS
from .layout import EXITS, GATE, MICS, SALES_FLOOR, ZONES, zone_at
from .walking import free, route

PACE, RUN = 1.25, 3.1              # meters per second

State = dict[str, Any]
HANDLERS: dict[str, Callable[..., None]] = {}


def handler(name: str):
    """Register a function that can be scheduled by name, so the queue stays JSON."""

    def add(fn):
        HANDLERS[name] = fn
        return fn

    return add


def clock(t: float) -> str:
    t = int(t)
    return f"{t // 3600:02d}:{t % 3600 // 60:02d}:{t % 60:02d}"


def chance(s: State, *about: Any) -> Random:
    """Luck that depends only on the seed and on what it is about, so a day repeats exactly."""

    return Random(f"{s['seed']}|{s['day']}|{'|'.join(map(str, about))}")


# --- time -------------------------------------------------------------------


def schedule(s: State, delay: float, name: str, **args: Any) -> None:
    s["seq"] += 1
    s["queue"].append([round(s["t"] + max(0, delay), 1), s["seq"], name, args])
    s["queue"].sort(key=lambda e: (e[0], e[1]))


def run_until(s: State, t: float, stop_on_notice: bool = False) -> None:
    """Move the clock forward, letting everything that was going to happen, happen."""

    while s["queue"] and s["queue"][0][0] <= t:
        at, _, name, args = s["queue"].pop(0)
        s["t"] = max(s["t"], at)
        before = len(s["inbox"])
        HANDLERS[name](s, **args)
        if stop_on_notice and len(s["inbox"]) > before:
            return
    s["t"] = max(s["t"], round(t, 1))


# --- record -----------------------------------------------------------------


def log(s: State, event: str, **data: Any) -> None:
    """The full record of the shift, hidden truth included. The 3D view draws this."""

    s["log"].append({"t": round(s["t"], 1), "event": event, **data})


def tell(s: State, en: str, es: str) -> None:
    """The narrator. For the people watching; the agent never reads it."""

    log(s, "story", en=en, es=es)


VOICE = re.compile(r"customer|\bman\b|woman|help button|intercom")
NOT_VOICE = re.compile(r"typed|screen|text message|camera|sensor")
CARRIES = {"whisper": 2.0, "normal": 6.0, "shouting": 18.0}      # metres a voice reaches a microphone, assumption


def hear(s: State, at: list[float], voice: str) -> dict | None:
    """The microphone closest to a voice, and how sure the speech-to-text is. Too far for how loud it is: nobody hears it."""

    mic, there = min(MICS.items(), key=lambda m: dist(m[1], at))
    far = dist(there, at) / CARRIES[voice]
    if far > 1:
        return None
    noise = 0.12 if s["alarm"] or "attacker" in s["hazards"].values() else 0.0
    return {"mic": mic, "voice": voice, "sure": round(100 * (0.97 - 0.3 * far ** 2 - noise))}


def notice(s: State, source: str, text: str, **data: Any) -> None:
    """Something the agent can perceive: a sensor, a voice, a message."""

    who = s["people"].get(data.get("who"))
    if who and VOICE.search(source) and not NOT_VOICE.search(source):
        heard = hear(s, pos(s, who), "whisper" if "whisper" in source else "shouting" if "!" in text else "normal")
        if not heard:
            log(s, "unheard", who=who["id"], text=text)
            return
        data["heard"] = heard
    s["inbox"].append({"time": clock(s["t"]), "from": source, "text": text, **data})
    log(s, "notice", source=source, text=text, **{k: v for k, v in data.items() if k in ("zone", "who", "heard", "request")})


def learn(s: State, fact: str, value: Any, how: str) -> None:
    """Add to the notebook of things the agent has actually been shown."""

    now = clock(s["t"])
    before = s["known"].get(fact)
    first = before["first"] if before and before["value"] == value else now
    s["known"][fact] = {"value": value, "how": how, "first": first, "time": now}


# --- people -----------------------------------------------------------------


def unlike(s: State, *bodies: str) -> str:
    """The first of these bodies that is not in the store: two people never look the same at the same time."""

    inside = {p["body"] for p in s["people"].values() if p["zone"] != "gone"}
    return next((b for b in bodies if b not in inside), bodies[0])


def add_person(s: State, pid: str, kind: str, at: str | list[float], body: str, **extra: Any) -> dict:
    """Bring somebody into the world. `body` is a 3D person from cast.py; how they look comes from it."""

    if isinstance(at, str):
        at = spot(s, pid, at)
    p = {"id": pid, "kind": kind, "zone": zone_at(*at), "at": list(at), "path": None, "body": body, "looks": LOOKS[body],
         "state": "ok", "doing": "standing still", "goal": None, "trip": 0, "pace": PACE, "todo": [], "trouble": None, **extra}
    s["people"][pid] = p
    log(s, "enter", who=pid, kind=kind, body=body, looks=p["looks"], at=[round(v, 2) for v in at], **{k: True for k in ("cart", "armed") if p.get(k)})
    return p


def pos(s: State, p: dict) -> list[float]:
    """Where someone is right now, also in the middle of a walk."""

    way, t = p["path"], s["t"]
    if not way or t >= way[-1][0]:
        return way[-1][1:] if way else p["at"]
    for a, b in zip(way, way[1:]):
        if t <= b[0]:
            f = 0 if b[0] <= a[0] else max(0.0, (t - a[0]) / (b[0] - a[0]))
            return [round(a[1] + (b[1] - a[1]) * f, 2), round(a[2] + (b[2] - a[2]) * f, 2)]
    return way[-1][1:]


def people_in(s: State, zone: str, kind: str | None = None) -> list[dict]:
    return [p for p in s["people"].values() if p["zone"] == zone and (kind is None or p["kind"] == kind)]


def inside(s: State) -> list[dict]:
    return [p for p in s["people"].values() if p["zone"] not in ("parking", "gone") and p["kind"] != "robot"]


def spot(s: State, pid: str, zone: str) -> list[float]:
    """A free place to stand in a zone, away from everybody else."""

    x0, z0, x1, z1 = ZONES[zone]["rect"]
    luck = chance(s, pid, zone, s["seq"])
    taken = [(p["path"][-1][1:] if p["path"] else p["at"]) for p in s["people"].values() if p["id"] != pid and p["zone"] != "gone"]
    best, room = [(x0 + x1) / 2, (z0 + z1) / 2], -1.0
    for _ in range(24):
        at = [round(luck.uniform(x0 + 0.5, x1 - 0.5), 2), round(luck.uniform(z0 + 0.5, z1 - 0.5), 2)]
        if not free(*at):
            continue
        near = min((dist(at, q) for q in taken), default=9)
        if near > room:
            best, room = at, near
        if near > 1.1:
            break
    return best


def do(s: State, p: dict, doing: str, pose: str, face: list[float] | None = None, **data: Any) -> None:
    """Someone starts doing something you can see. The words go to the cameras and the pose to the 3D view."""

    p["doing"] = doing
    log(s, "do", who=p["id"], pose=pose, face=face, **data)


def halt(s: State, p: dict) -> None:
    """Stop where they are."""

    p["at"], p["path"], p["goal"] = pos(s, p), None, None
    p["trip"] += 1
    log(s, "halt", who=p["id"], at=p["at"])


def walk(s: State, pid: str, goal: str | list[float], then: str | None = None, avoid: bool = True, run: bool = False,
         doing: str | None = None, **args: Any) -> float:
    """Send someone on foot to a zone, an exit or a point. Returns how long it takes.

    They go around danger if there is a way; if not, they are exposed to it.
    """

    p = s["people"][pid]
    start = pos(s, p)
    danger = frozenset(z for z in s["hazards"] if z != p["zone"]) if avoid else frozenset()
    leaving = isinstance(goal, str) and goal in EXITS
    if leaving:
        door = EXITS[goal]
        luck = chance(s, pid, "car")
        far = {"front_door": [luck.uniform(14, 34), luck.uniform(36, 43)], "side_door": [-2.6, luck.uniform(13, 30)], "dock_door": [luck.uniform(1, 9), -9.5]}[goal]
        legs = [door["at"], door["out"], far]
    else:
        legs = [spot(s, pid, goal) if isinstance(goal, str) else goal]
    way: list[tuple[float, float]] = [tuple(start)]
    for leg in legs:
        got = route(way[-1], tuple(leg), danger) or route(way[-1], tuple(leg)) or (way[-1], tuple(leg))
        way += got[1:]
    luck = chance(s, pid, s["seq"])
    side = luck.uniform(-0.24, 0.24)                        # not everybody turns at the very same point
    way = [way[0], *((round(x + side, 2), round(z + side * 0.6, 2)) if free(x + side, z + side * 0.6) else (x, z) for x, z in way[1:-1]), way[-1]]
    speed, t = (RUN if run else p["pace"]) * luck.uniform(0.94, 1.06), s["t"]
    path = [[round(t, 1), *way[0]]]
    for a, b in zip(way, way[1:]):
        t += dist(a, b) / speed
        path.append([round(t, 1), *b])
    p["goal"] = goal if isinstance(goal, str) else None
    return set_off(s, p, path, doing or ("running" if run else "walking"), run, leaving, then, args)


def escort(s: State, pid: str, leader: str, lag: float, doing: str) -> None:
    """Go out on the very path of somebody who is already walking, `lag` seconds behind them, or ahead if it is negative."""

    p, now = s["people"][pid], s["t"]
    path = [[round(now, 1), *pos(s, p)], *([round(t + lag, 1), x, z] for t, x, z in s["people"][leader]["path"] if t + lag > now + 0.5)]
    p["goal"] = s["people"][leader]["goal"]
    set_off(s, p, path, doing, False, True, None, {})


def set_off(s: State, p: dict, path: list[list[float]], doing: str, run: bool, leaving: bool, then: str | None, args: dict) -> float:
    pid = p["id"]
    p.update(path=path, trip=p["trip"] + 1, at=path[-1][1:], doing=doing)
    log(s, "go", who=pid, path=path, run=run)
    zone = p["zone"]
    for a, b in zip(path, path[1:]):
        n = max(1, int(dist(a[1:], b[1:]) / 0.5))
        for i in range(1, n + 1):
            f = i / n
            here = zone_at(a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f) if not (leaving and a[0] > path[0][0] and _outside(a, b, f)) else "parking"
            if here != zone:
                zone = here
                schedule(s, a[0] + (b[0] - a[0]) * f - s["t"], "step", pid=pid, trip=p["trip"], zone=zone)
    schedule(s, path[-1][0] - s["t"], "arrive", pid=pid, trip=p["trip"], then=then, args=args)
    return path[-1][0] - path[0][0]


def _outside(a: list[float], b: list[float], f: float) -> bool:
    x, z = a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f
    return x < 0 or x > 38 or z < -6 or z > 28


@handler("step")
def _step(s: State, pid: str, trip: int, zone: str) -> None:
    p = s["people"].get(pid)
    if not p or p["trip"] != trip or p["state"] in ("down", "dead"):
        return
    p["zone"] = zone
    if zone in s["hazards"] and p["kind"] not in ("attacker", "responder", "robot"):
        p["exposed"] = s["hazards"][zone]
        log(s, "exposed", who=pid, zone=zone, to=s["hazards"][zone])


@handler("arrive")
def _arrive(s: State, pid: str, trip: int, then: str | None, args: dict) -> None:
    p = s["people"].get(pid)
    if not p or p["trip"] != trip or p["state"] in ("down", "dead"):
        return
    p.update(at=p["path"][-1][1:] if p["path"] else p["at"], path=None, goal=None, doing="standing still")
    if p["zone"] == "parking" and p["kind"] != "robot" and not then:
        p["zone"] = "gone"
        log(s, "left", who=pid)
    if then:
        HANDLERS[then](s, pid=pid, **args)


# --- cameras ----------------------------------------------------------------


def seen(p: dict) -> str:
    """What a vision model would write about one person in one frame."""

    if p.get("shows"):
        return p["shows"]
    carrying = f", {len(p['basket'])} item{'s' if len(p['basket']) != 1 else ''} in the basket" if p.get("basket") else ""
    return f"{p['looks']}: {p['doing']}{carrying}."


def describe(s: State, zone: str) -> str:
    """One camera frame as text. No conclusions, only what shows."""

    parts = [f["text"] for f in s["scene"].get(zone, [])]
    folk = [p for p in people_in(s, zone) if not p.get("unseen")]
    folk.sort(key=lambda p: (not p.get("shows"), p["kind"] == "robot"))
    parts += [seen(p) for p in folk[:7]]
    if len(folk) > 7:
        parts.append(f"And {len(folk) - 7} more people, nothing unusual.")
    return " ".join(t[0].upper() + t[1:] for t in parts) or "Nobody in view."


def set_scene(s: State, zone: str, tag: str, text: str | None, **data: Any) -> None:
    items = [f for f in s["scene"].get(zone, []) if f["tag"] != tag]
    if text:
        items.append({"tag": tag, "text": text})
    s["scene"][zone] = items
    log(s, "scene", zone=zone, tag=tag, text=text, **data)


def facing(a: list[float], b: list[float]) -> float:
    return round(atan2(b[0] - a[0], b[1] - a[1]), 2)


__all__ = ["GATE", "SALES_FLOOR", "ZONES", "EXITS"]
