"""How people get from one place to another without crossing a shelf.

A visibility graph over the corners of the furniture. It is built once per process and
gives the same route for the same question, so a day can always be replayed.
"""

from __future__ import annotations

from functools import lru_cache
from heapq import heappop, heappush
from math import dist
from typing import Iterable

from .layout import EXITS, GATE, SOLIDS, WAY_IN, ZONES

Point = tuple[float, float]
BODY = 0.27                        # half the width of a person
CORNER = 0.42                      # how far from a corner people turn

_WALLS = [(r[0] - BODY, r[1] - BODY, r[2] + BODY, r[3] + BODY) for r in (s["rect"] for s in SOLIDS)]


def free(x: float, z: float) -> bool:
    return not any(a < x < c and b < z < d for a, b, c, d in _WALLS)


def _crosses(p: Point, q: Point, box: tuple[float, float, float, float]) -> bool:
    lo, hi = 0.0, 1.0
    for a, d, near, far in ((p[0], q[0] - p[0], box[0], box[2]), (p[1], q[1] - p[1], box[1], box[3])):
        if abs(d) < 1e-9:
            if not near < a < far:
                return False
            continue
        t0, t1 = sorted(((near - a) / d, (far - a) / d))
        lo, hi = max(lo, t0), min(hi, t1)
        if lo >= hi:
            return False
    return True


def clear(p: Point, q: Point) -> bool:
    return not any(_crosses(p, q, w) for w in _WALLS)


@lru_cache(maxsize=1)
def _graph() -> tuple[list[Point], list[list[tuple[int, float]]]]:
    nodes: list[Point] = [tuple(e[k]) for e in EXITS.values() for k in ("at", "out")]  # type: ignore[misc]
    nodes += [(GATE[0], GATE[1] - 1), (GATE[0], GATE[1] + 1), (WAY_IN[0], WAY_IN[1]), (WAY_IN[0], WAY_IN[1] + 2), (4, 24.2)]
    for s in SOLIDS:
        a, b, c, d = s["rect"]
        k = CORNER
        nodes += [p for p in ((a - k, b - k), (c + k, b - k), (a - k, d + k), (c + k, d + k)) if free(*p) and p[0] > -3]
    links: list[list[tuple[int, float]]] = [[] for _ in nodes]
    for i, p in enumerate(nodes):
        for j in range(i):
            if clear(p, nodes[j]):
                links[i].append((j, dist(p, nodes[j])))
                links[j].append((i, dist(p, nodes[j])))
    return nodes, links


def _blocked(p: Point, q: Point, zones: Iterable[str]) -> bool:
    return any(_crosses(p, q, tuple(ZONES[z]["rect"])) for z in zones)  # type: ignore[arg-type]


@lru_cache(maxsize=20000)
def route(start: Point, goal: Point, avoid: frozenset[str] = frozenset()) -> tuple[Point, ...] | None:
    """Corners to turn at, start and goal included; None if there is no way around the avoided zones."""

    if clear(start, goal) and not _blocked(start, goal, avoid):
        return (start, goal)
    nodes, links = _graph()
    ends = {i: dist(p, goal) for i, p in enumerate(nodes) if clear(p, goal) and not _blocked(p, goal, avoid)}
    best: dict[int, float] = {}
    came: dict[int, int] = {}
    todo: list[tuple[float, int, int]] = []
    for i, p in enumerate(nodes):
        if clear(start, p) and not _blocked(start, p, avoid):
            heappush(todo, (dist(start, p), i, -1))
    top, last = 1e9, -1
    while todo:
        d, i, prev = heappop(todo)
        if i in best:
            continue
        if d >= top:
            break
        best[i], came[i] = d, prev
        if i in ends and d + ends[i] < top:
            top, last = d + ends[i], i
        for j, w in links[i]:
            if j not in best and not (avoid and _blocked(nodes[i], nodes[j], avoid)):
                heappush(todo, (d + w, j, i))
    if last < 0:
        return None
    way = [goal]
    while last >= 0:
        way.append(nodes[last])
        last = came[last]
    return tuple([start, *reversed(way)])
