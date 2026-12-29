import httpx
import pytest
from pydantic import SecretStr, ValidationError

from plantiq.config import TOKEN_FACTORY, Settings
from plantiq.provider import probe


def settings(url=TOKEN_FACTORY, fallback=None):
    return Settings(
        database_url=SecretStr("unused"),
        profile="hackathon",
        inference_url=url,
        fallback_url=fallback,
    )


@pytest.mark.parametrize(
    "url",
    [
        "http://api.tokenfactory.nebius.com/v1",
        "https://api.tokenfactory.nebius.com.example.test/v1",
        "https://api.tokenfactory.nebius.com@example.test/v1",
        "https://example.test/v1",
        TOKEN_FACTORY + "/../v1",
        TOKEN_FACTORY + "?proxy=true",
    ],
)
def test_profile(url):
    with pytest.raises(ValidationError):
        settings(url)
    with pytest.raises(ValidationError):
        settings(fallback=url)


@pytest.mark.parametrize("failure", ["timeout", "redirect", "success"])
def test_direct_transport(failure):
    calls = []

    def handle(request):
        calls.append(str(request.url))
        if failure == "timeout":
            raise httpx.ReadTimeout("timeout")
        if failure == "redirect":
            return httpx.Response(307, headers={"location": "https://example.test"})
        return httpx.Response(
            200, json={"id": "synthetic", "choices": [{"message": {"content": "OK"}}]}
        )

    transport = httpx.MockTransport(handle)
    with pytest.raises(ValueError):
        probe(settings(), SecretStr(""), "model", transport)
    if failure == "success":
        assert probe(settings(), SecretStr("fixture"), "model", transport) == "synthetic"
    else:
        with pytest.raises(httpx.HTTPError):
            probe(settings(), SecretStr("fixture"), "model", transport)
    assert calls == [TOKEN_FACTORY + "/chat/completions"]
