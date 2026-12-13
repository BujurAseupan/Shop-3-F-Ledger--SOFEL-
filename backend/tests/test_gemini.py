"""Klien Gemini: dipalsukan dengan httpx.MockTransport (tanpa jaringan)."""

import json

import httpx
import pytest

from app.config import get_settings
from app.telegram.gemini import parse_with_gemini

HASIL = {"jual": [{"menu": "Matcha OG", "qty": 5}], "belanja": [], "nontunai": [], "jne": [], "tidak_dipahami": []}


def _ok_body():
    return {"candidates": [{"content": {"parts": [
        {"text": "mikir dulu", "thought": True},
        {"text": json.dumps(HASIL)},
    ]}}]}


@pytest.fixture
def key(monkeypatch):
    s = get_settings()
    monkeypatch.setattr(s, "gemini_api_key", "kunci-uji")
    monkeypatch.setattr(s, "gemini_model", "utama")
    monkeypatch.setattr(s, "gemini_fallback_model", "cadangan")


def _client(handler):
    return httpx.Client(transport=httpx.MockTransport(handler))


def test_tanpa_key_langsung_none(monkeypatch):
    monkeypatch.setattr(get_settings(), "gemini_api_key", None)
    assert parse_with_gemini("apa saja", ["Matcha OG"]) is None


def test_sukses_dan_abaikan_bagian_thought(key):
    seen = {}

    def h(req):
        seen["key"] = req.headers["x-goog-api-key"]
        seen["body"] = json.loads(req.content)
        return httpx.Response(200, json=_ok_body())

    assert parse_with_gemini("laku matcha og 5", ["Matcha OG"], _client(h)) == HASIL
    assert seen["key"] == "kunci-uji"
    assert "Matcha OG" in seen["body"]["contents"][0]["parts"][0]["text"]
    assert seen["body"]["generationConfig"]["responseMimeType"] == "application/json"


def test_model_utama_sibuk_pakai_cadangan(key):
    calls = []

    def h(req):
        calls.append(req.url.path)
        return httpx.Response(503) if "utama" in req.url.path else httpx.Response(200, json=_ok_body())

    assert parse_with_gemini("x", ["Matcha OG"], _client(h)) == HASIL
    assert ["utama" in calls[0], "cadangan" in calls[1]] == [True, True]


def test_semua_gagal_kembalikan_none(key):
    assert parse_with_gemini("x", ["Matcha OG"], _client(lambda req: httpx.Response(503))) is None
    assert parse_with_gemini("x", ["Matcha OG"], _client(lambda req: httpx.Response(200, text="bukan json"))) is None
