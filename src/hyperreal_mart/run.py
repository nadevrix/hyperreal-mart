"""Run days, compare agents and record examples for the page."""

from __future__ import annotations

import argparse
import json
import os
from collections import Counter
from pathlib import Path
from typing import Any, Callable, Mapping

from .engine import DAYS, HyperRealMart, draw
from .policies import AGENTS
from .scenes import ORDER, SCENES

Agent = Callable[[Mapping[str, Any]], Any]


def run_day(agent: Agent, spec: Mapping[str, Any], state: dict | None = None, watch: Callable[[dict], None] | None = None) -> dict:
    """Play one shift (or continue a saved one) and return the final state, with its record and grade."""

    env = HyperRealMart()
    if state is None:
        state, obs = env.reset(spec)
    else:
        obs = env._obs(state, "The session was resumed.")
    while not state["done"]:
        state, obs, _, _, _ = env.step(state, agent(obs))
        if watch:
            watch(state)
    return state


def recording(s: dict, who: str = "") -> dict:
    """What the 3D view needs: the record of the day, what has happened in it so far and the grade."""

    return {"level": s["level"], "seed": s["seed"], "agent": who, "start": s["start"], "end": s["t"], "done": s["done"], "grade": s.get("grade"), "log": s["log"],
            "cases": [{"id": c["id"], "at": c["at"], "ended": c.get("ended"), "alert": not c["main"], "zones": SCENES[c["id"]].truth(s, c)["zones"]} for c in s["cards"] if c["at"] <= s["t"]]}


def register() -> None:
    """Add this environment to the Agent Learning Kit, so its own `run_pull` can drive it.

    A task is {"env": {"kind": "hyperreal_mart", "spec": {"level": "hard", "seed": 7}}}.
    """

    from fi.alk.bench import _pull
    _pull.ENVIRONMENTS["hyperreal_mart"] = HyperRealMart


def show(state: dict) -> None:
    """The last thing that was done, while the day goes on."""

    last = state["past"][-1]
    print(last["time"], json.dumps(last["action"], ensure_ascii=False), "->", last["result"], flush=True)


def main() -> None:
    p = argparse.ArgumentParser(prog="hyperreal-mart", description=__doc__)
    sub = p.add_subparsers(dest="command", required=True)
    one = sub.add_parser("shift", help="one test agent, one day")
    one.add_argument("--agent", choices=AGENTS, default="reference")
    one.add_argument("--level", choices=DAYS, default="easy")
    one.add_argument("--scene", choices=ORDER, help="only this case, instead of a whole day")
    one.add_argument("--seed", type=int, default=1, help="the number of the day: the same number is always the same day")
    one.add_argument("--quiet", action="store_true")
    test = sub.add_parser("referee", help="every test agent on many days: only the good one may pass")
    test.add_argument("--seeds", type=int, default=20, help="days of each kind")
    test.add_argument("--scenes", action="store_true", help="case by case instead of whole days")
    real = sub.add_parser("exam", help="a language model in charge for a day. The key is read from the usual variable, such as ANTHROPIC_API_KEY")
    real.add_argument("--provider", default="anthropic")
    real.add_argument("--model", default="claude-opus-5-6")
    real.add_argument("--level", choices=DAYS, default="easy")
    real.add_argument("--seed", type=int, default=1)
    real.add_argument("--observe", action="store_true", help="send the trace and the evals to Future AGI (needs FI_API_KEY and FI_SECRET_KEY)")
    many = sub.add_parser("measure", help="a language model on a small set of days, with the scores in a file")
    many.add_argument("--provider", default="anthropic")
    many.add_argument("--model", default="claude-opus-5-6")
    many.add_argument("--seeds", type=int, nargs="+", default=[1, 2], help="the numbers of the days, played on every level")
    many.add_argument("--levels", nargs="+", choices=DAYS, default=list(DAYS))
    many.add_argument("--to", type=Path, required=True, help="a .json file; days already in it are not played again")
    trust = sub.add_parser("calibrate", help="can the faithfulness eval be trusted? Checks it with sentences known to be true or invented")
    trust.add_argument("--file", type=Path, default=Path("evals/faithfulness.json"))
    film = sub.add_parser("record", help="record example days for the web page")
    film.add_argument("--to", type=Path, default=Path("web/public/days"))
    film.add_argument("--days", type=int, default=4, help="days of each kind")
    a = p.parse_args()
    if a.command == "record":
        record(a.to, a.days)
    elif a.command == "calibrate":
        from .observe import calibrate
        r = calibrate(a.file)
        for c in r["cases"]:
            print(f"{c['score']:.1f}", "true    " if c["true"] else "invented", c["text"])
        print("true sentences accepted", r["true_accepted"], " invented sentences rejected", r["false_rejected"])
    elif a.command == "measure":
        measure(a.provider, a.model, a.levels, a.seeds, a.to)
    elif a.command in ("shift", "exam"):
        if a.command == "exam":
            from .agent import Model
            agent, a.scene, a.quiet = Model(a.provider, a.model, os.environ.get(f"{a.provider.upper()}_API_KEY")), None, False
        else:
            agent = AGENTS[a.agent]
        spec = {"scene": a.scene, "seed": a.seed} if a.scene else {"level": a.level, "seed": a.seed}
        if a.command == "exam" and a.observe:
            from .observe import Observer
            s, said = Observer(a.provider, a.model).day(agent, spec, run_day, show)
            for e in said:
                print("faithful" if e["passed"] else "NOT FAITHFUL", e["score"], e["to"], "-", e["text"])
        else:
            s = run_day(agent, spec, watch=None if a.quiet else show)
        g = s["grade"]
        print("\n" + ", ".join(f"{c['id']}{'' if c['main'] else ' (false alarm)'} at {c['at'] - s['start']:.0f} s" for c in s["cards"]))
        print(f"{'PASSED' if g['passed'] else 'FAILED'}  score {g['score']}  sales ${g['sales']:.2f}  customers {g['served']}  steps {s['steps']}  seconds {s['t'] - s['start']:.0f}")
        for c in g["checks"]:
            print(" ok " if c["ok"] else ("FAIL" if c["critical"] else "miss"), c["id"], "-", c["why"])
    else:
        kinds = [{"scene": i} for i in ORDER] if a.scenes else [{"level": i} for i in DAYS]
        print(f"{'agent':14}" + "".join(f"{next(iter(k.values())):>10}" for k in kinds))
        for name, agent in AGENTS.items():
            row, why = "", Counter()
            for kind in kinds:
                grades = [run_day(agent, {**kind, "seed": i})["grade"] for i in range(a.seeds)]
                row += f"{sum(g['passed'] for g in grades):>7}/{a.seeds:<2}"
                for g in grades:
                    why.update(g["failed_critical"])
            print(f"{name:14}{row}  {', '.join(k for k, _ in why.most_common(3))}", flush=True)


def measure(provider: str, model: str, levels: list[str], seeds: list[int], to: Path) -> None:
    """The same small set of days for every model or version, so that two results can be compared."""

    from .agent import Model
    from .observe import Observer

    done = json.loads(to.read_text()) if to.exists() else {"model": model, "days": []}
    observer = Observer(provider, model)
    for level in levels:
        for seed in seeds:
            if any(d["level"] == level and d["seed"] == seed for d in done["days"]):
                continue
            agent = Model(provider, model, os.environ.get(f"{provider.upper()}_API_KEY"))
            sent: list[Any] = []
            s, said = observer.day(lambda obs: sent.append(agent(obs)) or sent[-1], {"level": level, "seed": seed}, run_day)
            g = s["grade"]
            done["days"].append({"level": level, "seed": seed, "cases": [c["id"] for c in s["cards"] if c["main"]], "passed": g["passed"], "score": g["score"], "steps": s["steps"], **agent.used,
                                 "went_wrong": [c["why"] for c in g["checks"] if not c["ok"]], "said": said,
                                 "actions": [{"time": m["time"], **(a if isinstance(a, dict) else {"tool": "talked", "text": str(a)}), "result": m["result"]} for a, m in zip(sent, s["past"])]})
            to.parent.mkdir(parents=True, exist_ok=True)
            to.write_text(json.dumps(done, indent=1, ensure_ascii=False))
            print(level, seed, "PASSED" if g["passed"] else "FAILED", g["score"], f"faithful {sum(bool(e['passed']) for e in said)}/{len(said)}", *done["days"][-1]["went_wrong"], sep="  ", flush=True)


def record(to: Path, days: int) -> None:
    """Example days for the page, played by the reference agent: a fixed script, no AI."""

    from .brief import PROVIDERS
    from .layout import LAYOUT

    def write(name: str, what: Any) -> None:
        (to / f"{name}.json").write_text(json.dumps(what, separators=(",", ":"), ensure_ascii=False))

    to.mkdir(parents=True, exist_ok=True)
    picked: dict[str, list[int]] = {}
    for level in DAYS:
        seen, seed = [], 0
        while len(seen) < days:                                      # days that are not alike
            seed += 1
            if len(seen) < len(list(DAYS[level][0])) and draw(level, seed) in [draw(level, i) for i in seen]:
                continue
            s = run_day(AGENTS["reference"], {"level": level, "seed": seed})
            write(f"{level}-{seed}", recording(s, "reference"))
            print(level, seed, "+".join(draw(level, seed)), "passed" if s["grade"]["passed"] else "FAILED", s["grade"]["score"])
            seen.append(seed)
        picked[level] = seen
    write("store", {"layout": LAYOUT, "days": picked, "scenes": [SCENES[i].card() for i in ORDER], "providers": [{"id": k, **v} for k, v in PROVIDERS.items()], "agents": list(AGENTS)})


if __name__ == "__main__":
    main()
