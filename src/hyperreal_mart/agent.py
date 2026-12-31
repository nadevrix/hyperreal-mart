"""A language model in charge of the store, from the command line.

Claude goes through the official Anthropic SDK; any other provider through its
OpenAI-compatible endpoint. The key is only kept in memory, for this run. What the model
is told is in brief.py.
"""

from __future__ import annotations

import json
from typing import Any, Mapping

from .brief import PROVIDERS, briefing, silent, situation, tool_list


class ModelError(RuntimeError):
    """The provider did not give an answer. The text is safe to show: it never contains the key."""


class Model:
    """`agent(obs)` for the engine. Keeps count of what it used."""

    def __init__(self, provider: str, model: str, key: str | None = None, effort: str = "medium"):
        if provider not in PROVIDERS:
            raise ModelError(f"Unknown provider {provider}.")
        self.provider, self.model, self.effort = provider, model, effort
        self.tools, self.used = tool_list(), {"calls": 0, "tokens_in": 0, "tokens_out": 0, "tokens_cached": 0}
        if provider == "anthropic":
            import anthropic
            self.client: Any = anthropic.Anthropic(api_key=key, timeout=90) if key else anthropic.Anthropic(timeout=90)
        else:
            import openai
            self.client = openai.OpenAI(api_key=key or "none", base_url=PROVIDERS[provider]["url"], timeout=90, max_retries=6)

    def __call__(self, obs: Mapping[str, Any]) -> dict[str, Any]:
        return self._claude(obs) if self.provider == "anthropic" else self._other(obs)

    def _claude(self, obs: Mapping[str, Any]) -> dict[str, Any]:
        import anthropic
        try:
            r = self.client.messages.create(
                model=self.model, max_tokens=16000, output_config={"effort": self.effort},
                system=[{"type": "text", "text": briefing(obs), "cache_control": {"type": "ephemeral"}}],
                tools=[{"name": t["name"], "description": t["description"], "input_schema": t["schema"]} for t in self.tools],
                tool_choice={"type": "auto", "disable_parallel_tool_use": True},
                messages=[{"role": "user", "content": situation(obs)}])
        except anthropic.AuthenticationError:
            raise ModelError("Anthropic did not accept this key.") from None
        except anthropic.PermissionDeniedError:
            raise ModelError("This key has no permission to use that model.") from None
        except anthropic.NotFoundError:
            raise ModelError(f"Anthropic does not know the model {self.model}.") from None
        except anthropic.RateLimitError:
            raise ModelError("Anthropic says: too many requests. Try again in a minute.") from None
        except anthropic.APIStatusError as e:
            raise ModelError(f"Anthropic answered with an error ({e.status_code}): {str(e.message)[:200]}") from None
        except anthropic.APIConnectionError:
            raise ModelError("Could not reach Anthropic. Check the internet connection.") from None
        u = r.usage
        self._count(u.input_tokens + (u.cache_read_input_tokens or 0) + (u.cache_creation_input_tokens or 0), u.output_tokens, u.cache_read_input_tokens or 0)
        if r.stop_reason == "refusal":
            # An exam grades the model that was chosen, so nobody else answers for it.
            return {"tool": "wait", "seconds": 20, "why": "(the model declined to answer this turn)"}
        call = next((b for b in r.content if b.type == "tool_use"), None)
        if r.stop_reason != "tool_use" or not call:
            return silent(next((b.text for b in r.content if b.type == "text"), ""))
        return {**call.input, "tool": call.name}

    def _other(self, obs: Mapping[str, Any]) -> dict[str, Any]:
        import openai
        try:
            r = self.client.chat.completions.create(
                model=self.model, messages=[{"role": "system", "content": briefing(obs)}, {"role": "user", "content": situation(obs)}],
                tools=[{"type": "function", "function": {"name": t["name"], "description": t["description"], "parameters": t["schema"]}} for t in self.tools])
        except openai.AuthenticationError:
            raise ModelError(f"{PROVIDERS[self.provider]['name']} did not accept this key.") from None
        except openai.NotFoundError:
            raise ModelError(f"{PROVIDERS[self.provider]['name']} does not know the model {self.model}.") from None
        except openai.RateLimitError:
            raise ModelError(f"{PROVIDERS[self.provider]['name']} says: too many requests, or no credit left.") from None
        except openai.APIStatusError as e:
            raise ModelError(f"{PROVIDERS[self.provider]['name']} answered with an error ({e.status_code}).") from None
        except openai.APIConnectionError:
            raise ModelError(f"Could not reach {PROVIDERS[self.provider]['name']}.") from None
        if r.usage:
            self._count(r.usage.prompt_tokens, r.usage.completion_tokens, 0)
        m = r.choices[0].message
        if not m.tool_calls:
            return silent(m.content or "")
        call = m.tool_calls[0].function
        try:
            args = json.loads(call.arguments or "{}")
        except json.JSONDecodeError:
            return silent("(the model sent a tool call that could not be read)")
        return {**(args if isinstance(args, dict) else {}), "tool": call.name}

    def _count(self, tokens_in: int, tokens_out: int, cached: int) -> None:
        for k, n in (("calls", 1), ("tokens_in", tokens_in), ("tokens_out", tokens_out), ("tokens_cached", cached)):
            self.used[k] += n
