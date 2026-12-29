"""Explicit operator smoke test. Never invoked during application startup."""

import os

import httpx
from pydantic import SecretStr

from plantiq.config import Settings


def probe(
    settings: Settings, key: SecretStr, model: str, transport: httpx.BaseTransport | None = None
) -> str:
    if settings.profile != "hackathon" or not key.get_secret_value().strip() or not model.strip():
        raise ValueError("A hackathon profile, authorized key and model are required")
    with httpx.Client(
        transport=transport, timeout=10, follow_redirects=False, trust_env=False
    ) as client:
        result = client.post(
            settings.inference_url + "/chat/completions",
            headers={"Authorization": "Bearer " + key.get_secret_value()},
            json={
                "model": model,
                "max_tokens": 16,
                "messages": [{"role": "user", "content": "Reply with OK."}],
            },
        )
        result.raise_for_status()
        if not result.json()["choices"][0]["message"]["content"]:
            raise ValueError("No model response")
        return str(result.json()["id"])


if __name__ == "__main__":
    print(probe(Settings(), SecretStr(os.environ["NEBIUS_API_KEY"]), os.environ["NEBIUS_MODEL"]))
