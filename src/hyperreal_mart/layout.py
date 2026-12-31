"""The building: one floor plan shared by the simulator and the 3D view.

Meters. x runs left to right seen from the parking lot, z from the back wall (0) to
the front windows (28). Rooms behind the back wall have negative z.
"""

from __future__ import annotations

from typing import Any

WIDTH, DEPTH = 38.0, 28.0
PITCH, FIRST = 3.6, 9.0            # distance between shelves, and where the first one stands
SHELF_Z = (5.0, 17.0)

ZONES: dict[str, dict[str, Any]] = {
    "stockroom": {"rect": [0, -6, 13, 0], "camera": True, "is": "stockroom with the dock door"},
    "cold_room": {"rect": [13, -6, 19, 0], "camera": False, "is": "walk-in meat cooler, thick walls, no windows"},
    "office": {"rect": [19, -6, 24, 0], "camera": False, "is": "office with a door that locks"},
    "restrooms": {"rect": [24, -6, 30, 0], "camera": False, "is": "restrooms"},
    "back_lane": {"rect": [0, 0, 38, 4.4], "camera": True, "is": "back lane: dairy and meat coolers"},
    "produce": {"rect": [0, 4.4, 9, 18], "camera": True, "is": "fruit and vegetables"},
    "aisle_1": {"rect": [9, 4.4, 12.6, 18], "camera": True, "is": "breakfast"},
    "aisle_2": {"rect": [12.6, 4.4, 16.2, 18], "camera": True, "is": "rice, pasta and cans"},
    "aisle_3": {"rect": [16.2, 4.4, 19.8, 18], "camera": True, "is": "chips and pretzels"},
    "aisle_4": {"rect": [19.8, 4.4, 23.4, 18], "camera": True, "is": "cookies and spices"},
    "aisle_5": {"rect": [23.4, 4.4, 27, 18], "camera": True, "is": "paper and cleaning"},
    "aisle_6": {"rect": [27, 4.4, 30.6, 18], "camera": True, "is": "beer, wine and soda"},
    "bakery": {"rect": [30.6, 4.4, 38, 18], "camera": True, "is": "bread and cakes"},
    "checkout": {"rect": [0, 18, 38, 24.2], "camera": True, "is": "six self-service registers and an automatic service desk"},
    "entrance": {"rect": [0, 24.2, 38, 28], "camera": True, "is": "front doors, behind the anti-theft gate"},
    "parking": {"rect": [-4, 28, 42, 46], "camera": True, "is": "parking lot"},
}

SALES_FLOOR = ["back_lane", "produce", "aisle_1", "aisle_2", "aisle_3", "aisle_4", "aisle_5", "aisle_6", "bakery", "checkout", "entrance"]

EXITS: dict[str, dict[str, Any]] = {
    "front_door": {"from": "entrance", "at": [24, 28], "out": [24, 31]},
    "side_door": {"from": "produce", "at": [0, 11], "out": [-2.4, 11]},
    "dock_door": {"from": "stockroom", "at": [4, -6], "out": [4, -8.5]},
}
WAY_IN = [4, 28]                   # the other automatic door: people only come in through it
GATE = [24, 24.2]                  # anti-theft gate: reads the tags of what goes through

REGISTERS = {f"register_{i + 1}": {"at": [x, z], "stand": [x, z + side * 0.95], "face": -side}
             for i, (x, z, side) in enumerate([(14, 19.9, 1), (17, 19.9, 1), (20, 19.9, 1), (14, 23.3, -1), (17, 23.3, -1), (20, 23.3, -1)])}
DESK = {"rect": [30.5, 20.6, 35, 21.5], "stand": [32.5, 22.3], "clerk": [32.5, 19.9]}
LINE = [[11.4 - 0.95 * i, 21.6] for i in range(6)]
LOCKS = {"cold_room": [16.0, 1.0], "office": [21.5, 1.0], "way_in": [4.0, 29.4]}      # inner doors with an electric lock, and where people stand in front of them
ROBOT = [36.4, 25.4]               # where the cleaning robot parks
AED = {"zone": "entrance", "at": [28.6, 27.7]}
# every place with a small speaker and a microphone: the machines, the help buttons and the locked doors
MICS = {**{k: r["at"] for k, r in REGISTERS.items()}, "service_desk": [32.5, 21.0], "gate": GATE,
        **{f"help_button_aisle_{i + 1}{side}": [10.8 + 3.6 * i, z] for i in range(6) for side, z in (("_back", 7.4), ("_front", 14.6))},
        "help_button_produce": [3.2, 9.5], "help_button_bakery": [33.6, 9.9], "help_button_back_lane": [28.0, 0.3],
        **{f"intercom_{k}": at for k, at in LOCKS.items()}}


def _solids() -> list[dict[str, Any]]:
    """Everything a person walks around."""

    out: list[dict[str, Any]] = [{"kind": "shelf", "n": k, "rect": [FIRST + PITCH * k - 0.5, SHELF_Z[0] - 0.35, FIRST + PITCH * k + 0.5, SHELF_Z[1] + 0.35]} for k in range(7)]
    out += [{"kind": "table", "n": 3 * i + j, "rect": [x - 0.75, z - 1.2, x + 0.75, z + 1.2]} for i, x in enumerate((3.2, 6.2)) for j, z in enumerate((6.8, 10.9, 15.0))]
    out += [{"kind": "wet_case", "n": n, "rect": r} for n, r in enumerate(([0, 5, 0.95, 9.6], [0, 12.4, 0.95, 17.2]))]
    out += [{"kind": "cooler", "n": n, "rect": r} for n, r in enumerate(([5.4, 0, 14.8, 1], [17.2, 0, 20.4, 1], [22.6, 0, 25.9, 1], [28.2, 0, 37.6, 1]))]
    out += [{"kind": "bread", "n": j, "rect": [32.9, z - 1.1, 34.3, z + 1.1]} for j, z in enumerate((7.2, 11.2, 15.2))]
    out += [{"kind": "bake_counter", "rect": [36.1, 5.4, 37, 16.6]}]
    out += [{"kind": "register", "id": k, "face": v["face"], "rect": [v["at"][0] - 0.55, v["at"][1] - 0.4, v["at"][0] + 0.55, v["at"][1] + 0.4]} for k, v in REGISTERS.items()]
    out += [{"kind": "desk", "rect": DESK["rect"]}]
    out += [{"kind": "rail", "rect": r} for r in ([0, 24.15, 2.7, 24.25], [5.3, 24.15, 22.9, 24.25], [25.1, 24.15, 38, 24.25])]
    doors_back = [(3.4, 4.6), (15.3, 16.7), (20.9, 22.1), (26.4, 27.6)]
    edges = [0.0] + [e for d in doors_back for e in d] + [WIDTH]
    out += [{"kind": "wall", "rect": [edges[i], -0.1, edges[i + 1], 0]} for i in range(0, len(edges), 2)]
    out += [{"kind": "wall", "rect": [x - 0.06, -6, x + 0.06, 0]} for x in (13, 19, 24, 30)]
    out += [{"kind": "wall", "rect": r} for r in ([0, -6.1, 3.1, -6], [4.9, -6.1, 30, -6], [-0.1, -6, 0, 10.1], [-0.1, 11.9, 0, 28], [38, 0, 38.1, 28])]
    out += [{"kind": "glass", "rect": r} for r in ([0, 28, 2.9, 28.1], [5.1, 28, 22.8, 28.1], [25.2, 28, 38, 28.1])]
    return out


SOLIDS = _solids()

# name: price, where it stands, size of the pack in meters, picture on the pack or scanned 3D model.
# side -1 is the left shelf of the aisle, 1 the right one; bay 0 is at the back of the store.
_PACKS = [
    ("oat cereal", 4.29, "aisle_1", -1, 0, 0.30, 0.07), ("corn flakes", 3.79, "aisle_1", 1, 1, 0.31, 0.07),
    ("granola", 5.49, "aisle_1", -1, 2, 0.26, 0.08), ("pancake mix", 3.29, "aisle_1", 1, 3, 0.25, 0.06),
    ("white rice", 2.49, "aisle_2", -1, 0, 0.27, 0.08), ("spaghetti", 1.89, "aisle_2", 1, 1, 0.27, 0.05),
    ("penne", 1.89, "aisle_2", -1, 2, 0.24, 0.06), ("pinto beans", 2.19, "aisle_2", 1, 3, 0.24, 0.08),
    ("potato chips", 3.99, "aisle_3", -1, 0, 0.34, 0.10), ("barbecue chips", 3.99, "aisle_3", 1, 1, 0.34, 0.10),
    ("tortilla chips", 4.49, "aisle_3", -1, 2, 0.34, 0.10), ("pretzels", 3.49, "aisle_3", 1, 3, 0.32, 0.09),
    ("chocolate cookies", 4.19, "aisle_4", -1, 0, 0.23, 0.07), ("crackers", 3.29, "aisle_4", 1, 1, 0.22, 0.07),
    ("trail mix", 6.49, "aisle_4", -1, 2, 0.24, 0.07), ("taco seasoning", 1.29, "aisle_4", 1, 3, 0.16, 0.03),
    ("paper towels", 6.79, "aisle_5", -1, 0, 0.36, 0.24), ("bath tissue", 7.49, "aisle_5", 1, 1, 0.34, 0.22),
    ("laundry powder", 11.99, "aisle_5", -1, 2, 0.30, 0.14), ("trash bags", 8.99, "aisle_5", 1, 3, 0.22, 0.09),
    ("lager 12 pack", 13.99, "aisle_6", -1, 0, 0.30, 0.20), ("pale ale 6 pack", 10.99, "aisle_6", 1, 1, 0.27, 0.16),
    ("cola 12 pack", 7.99, "aisle_6", -1, 2, 0.29, 0.20), ("sponges", 2.99, "aisle_5", 1, 2, 0.17, 0.06),
]
_MODELS = [
    ("baked beans", 1.49, "aisle_2", -1, 1), ("canned tomatoes", 1.69, "aisle_2", 1, 0), ("bleach", 3.99, "aisle_5", -1, 1),
    ("multi cleaner", 4.99, "aisle_5", 1, 0), ("red wine", 11.99, "aisle_6", 1, 3), ("white wine", 9.99, "aisle_6", -1, 3), ("milk 1 L", 2.79, "back_lane", 0, 0),
    ("apples", 3.98, "produce", 0, 0), ("lemons", 2.40, "produce", 0, 1), ("avocados", 4.50, "produce", 0, 2), ("onions", 1.99, "produce", 0, 3),
    ("limes", 2.10, "produce", 0, 4), ("sweet potatoes", 2.65, "produce", 0, 5), ("bananas", 1.18, "produce", 0, 0), ("kiwis", 3.20, "produce", 0, 1),
    ("croissants", 4.99, "bakery", 0, 0), ("burger buns", 3.59, "bakery", 0, 1), ("strawberry cake", 18.99, "bakery", 0, 2),
]
ALCOHOL = {"lager 12 pack", "pale ale 6 pack", "red wine", "white wine"}
TAGGED = {"red wine", "white wine", "lager 12 pack", "pale ale 6 pack", "laundry powder", "trail mix", "strawberry cake", "paper towels", "bath tissue"}


def _place(zone: str, side: int, bay: int) -> dict[str, list[float]]:
    """Where a shopper stands to take the item, and the point they look at."""

    x0, _, x1, _ = ZONES[zone]["rect"]
    if zone.startswith("aisle_"):
        z = SHELF_Z[0] + 1.5 + 3 * bay
        return {"stand": [x0 + 0.98, z] if side < 0 else [x1 - 0.98, z], "look": [x0 + 0.35, z] if side < 0 else [x1 - 0.35, z]}
    if zone == "produce":
        x, z = (3.2, 6.2)[bay // 3], (6.8, 10.9, 15.0)[bay % 3]
        return {"stand": [x + (1.22 if bay < 3 else -1.22), z], "look": [x, z]}
    if zone == "bakery":
        z = (7.2, 11.2, 15.2)[bay]
        return {"stand": [32.4, z], "look": [33.6, z]}
    return {"stand": [10, 1.5], "look": [10, 0.5]}


ITEMS: dict[str, dict[str, Any]] = {
    n: {"price": p, "zone": z, "side": s, "bay": b, "size": [round(h * 0.75, 3), h, d], "pack": i, **_place(z, s, b)}
    for i, (n, p, z, s, b, h, d) in enumerate(_PACKS)
} | {n: {"price": p, "zone": z, "side": s, "bay": b, "model": n, **_place(z, s, b)} for n, p, z, s, b in _MODELS}
for _name, _item in ITEMS.items():
    _item["tag"], _item["alcohol"] = _name in TAGGED, _name in ALCOHOL

LAYOUT: dict[str, Any] = {
    "size": [WIDTH, DEPTH], "zones": ZONES, "exits": EXITS, "way_in": WAY_IN, "gate": GATE, "mics": MICS, "registers": REGISTERS, "desk": DESK,
    "line": LINE, "aed": AED, "locks": LOCKS, "robot": ROBOT, "solids": SOLIDS, "items": ITEMS, "shelf_z": SHELF_Z,
}


def zone_at(x: float, z: float) -> str:
    for name, d in ZONES.items():
        x0, z0, x1, z1 = d["rect"]
        if x0 <= x < x1 and z0 <= z < z1:
            return name
    return "parking"


def said(zone: str) -> str:
    """A place, the way people say it: 'aisle 4', 'the office', 'the registers'."""

    if zone.startswith("aisle"):
        return zone.replace("_", " ")
    return "the " + {"checkout": "registers", "produce": "produce section"}.get(zone, zone.replace("_", " "))
