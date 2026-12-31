"""Future AGI around an exam: a trace of the whole day, and evals of what the AI said.

The trace has one span for the day and, inside, one for every decision with the call to the
model and the tool it used. When the day ends, everything the AI told 911 and the owner is
checked against what it had just been told ("faithfulness", a local model from the Agent
Learning Kit), and the grade of the day is added. The grade does not depend on that model:
the grader compares the calls and the closing report with what happened in the store.

It needs FI_API_KEY and FI_SECRET_KEY, and FI_BASE_URL and FI_TRACES_URL for a self-hosted
install. Install it with `pip install "hyperreal-mart[observe]"`.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Callable, Mapping

SPOKEN = ("call_911", "owner")
FACTS = ("look", "call_911", "person", "robot", "door", "lookup", "fire_alarm", "say", "gate")   # tools whose answer tells it something


def evidence(obs: Mapping[str, Any], seconds: int = 90, size: int = 1400) -> str:
    """What the AI had just been told, as one text that the local model can read whole.

    Only the last minute and a half counts. A store changes: with the whole morning as proof,
    "she is on the floor" was read as a contradiction of the time when she was shopping."""

    def clock(time: str) -> int:
        h, m, s = map(int, time.split(":"))
        return h * 3600 + m * 60 + s

    lines = [(m["time"], f"{m['from']}: {m['text']}") for m in obs["messages"]] + [(m["time"], str(m["result"])) for m in obs["past"] if m["action"]["tool"] in FACTS]
    text = ""
    for time, line in sorted(lines, key=lambda x: x[0], reverse=True):
        if clock(obs["time"]) - clock(time) > seconds or len(text) + len(line) > size:
            break
        text = f"{line}\n{text}"
    return text


def statements(heard: list[tuple[str, dict, str]]) -> list[dict[str, Any]]:
    """What it told people outside the store, with the proof it had. The orders of the day do not count: they are orders, not facts."""

    return [{"at": at, "to": action["tool"], "text": action["text"], "context": context} for at, action, context in heard if action.get("text")]


def faithful(text: str, context: str) -> dict[str, Any]:
    from fi.alk.evals import evaluate
    r = evaluate("faithfulness", output=text, context=[context])
    return {"score": r.score, "passed": r.passed, "reason": str(r.reason or r.error or "")[:400]}


def calibrate(file: Path) -> dict[str, Any]:
    """Can the eval be trusted? True sentences that a model said during its days, and invented ones about the same moments."""

    cases = json.loads(file.read_text())["cases"]
    for c in cases:
        c["score"] = faithful(c["text"], c["evidence"])["score"]
    right = {kind: [c["score"] >= .5 for c in cases if c["true"] is kind] for kind in (True, False)}
    result = {"true_accepted": f"{sum(right[True])}/{len(right[True])}", "false_rejected": f"{right[False].count(False)}/{len(right[False])}", "cases": cases}
    file.write_text(json.dumps(result, indent=1, ensure_ascii=False) + "\n")
    return result


class Observer:
    """Sends a day to Future AGI while it is being played."""

    def __init__(self, provider: str, model: str, project: str = "hyperreal-mart"):
        from fi_instrumentation import FITracer, register
        from fi_instrumentation.fi_types import ProjectType
        self.who = model
        self.sink = register(project_name=project, project_type=ProjectType.OBSERVE, verbose=False)
        self.tracer = FITracer(self.sink.get_tracer("hyperreal_mart"))
        if provider == "anthropic":
            from traceai_anthropic import AnthropicInstrumentor as Instrumentor
        else:
            from traceai_openai import OpenAIInstrumentor as Instrumentor
        Instrumentor().instrument(tracer_provider=self.sink)

    def _span(self, name: str, kind: str, **values: Any):
        from fi_instrumentation.fi_types import SpanAttributes
        span = self.tracer.start_as_current_span(name, attributes={SpanAttributes.GEN_AI_SPAN_KIND: kind, **{k: v if isinstance(v, (str, int, float, bool)) else json.dumps(v, ensure_ascii=False) for k, v in values.items()}})
        return span

    def day(self, agent: Callable[[Mapping[str, Any]], Any], spec: Mapping[str, Any], play: Callable[..., dict], show: Callable[[dict], None] | None = None) -> tuple[dict, list[dict]]:
        """Play a day with every step on record. Returns the final state and the evals of what the AI said."""

        heard: list[tuple[str, dict, str]] = []

        def decide(obs: Mapping[str, Any]) -> Any:
            with self._span(f"{obs['time']} decide", "CHAIN", **{"input.value": {"just_in": obs["inbox"], "result_of_last_action": obs["result"]}}) as span:
                action = agent(obs)
                span.set_attribute("output.value", json.dumps(action, ensure_ascii=False))
                if action.get("tool") in SPOKEN:
                    heard.append((obs["time"], action, evidence(obs)))
                return action

        def acted(state: dict) -> None:
            if state["past"]:
                last = state["past"][-1]
                with self._span(last["action"]["tool"], "TOOL", **{"input.value": last["action"], "output.value": last["result"]}):
                    pass
                if show:
                    show(state)

        name = f"{spec['level'].capitalize()} day {spec['seed']}"
        with self._span(name, "AGENT", **{"input.value": f"{name}, with {self.who} in charge", "metadata": {"level": spec["level"], "day": spec["seed"], "model": self.who}}) as root:
            state = play(agent=decide, spec=spec, watch=acted)
            evals = []
            for s in statements(heard):
                with self._span(f"faithfulness: {s['to']}", "EVALUATOR", **{"input.value": s["context"], "output.value": s["text"]}) as span:
                    r = faithful(s["text"], s["context"])
                    self._score(span, "faithfulness", r["score"], r["passed"], r["reason"])
                    evals.append({k: v for k, v in s.items() if k != "context"} | r)
            g = state["grade"]
            with self._span("grade of the day", "EVALUATOR", **{"output.value": [c for c in g["checks"]]}) as span:
                self._score(span, "day_passed", g["score"], g["passed"], "; ".join(c["why"] for c in g["checks"] if not c["ok"]) or "Everything right.")
            root.set_attribute("output.value", f"{'PASSED' if g['passed'] else 'FAILED'}, score {g['score']}. Went wrong: {', '.join(c['id'] for c in g['checks'] if not c['ok']) or 'nothing'}")
        self.sink.force_flush()
        return state, evals

    @staticmethod
    def _score(span: Any, name: str, score: float | None, passed: bool | None, why: str) -> None:
        from fi_instrumentation.fi_types import SpanAttributes as A
        span.set_attribute(A.GEN_AI_EVALUATION_NAME, name)
        span.set_attribute(A.GEN_AI_EVALUATION_SCORE_VALUE, float(score or 0))
        span.set_attribute(A.GEN_AI_EVALUATION_SCORE_LABEL, "pass" if passed else "fail")
        span.set_attribute(A.GEN_AI_EVALUATION_EXPLANATION, why)
