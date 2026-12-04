"""API tests against the local JSON store. Run: pytest"""
import importlib
import os

import pytest
from fastapi.testclient import TestClient


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("LOCAL_DATA_FILE", str(tmp_path / "counts.json"))
    monkeypatch.setenv("ADMIN_EMAILS", "admin@example.org")
    monkeypatch.setenv("DEV_USER", "admin@example.org")
    import app.main as main
    importlib.reload(main)
    return TestClient(main.app)


def test_save_read_and_clear(client):
    r = client.post("/api/counts", json={"date": "2026-11-29", "group": "jhb", "values": {"youtube": 539, "facebook": 118}})
    assert r.status_code == 200 and r.json() == {"saved": 2, "cleared": 0}
    rows = client.get("/api/counts").json()["rows"]
    assert {(x["channel"], x["count"]) for x in rows} == {("youtube", 539), ("facebook", 118)}
    r = client.post("/api/counts", json={"date": "2026-11-29", "group": "jhb", "values": {"youtube": 540, "facebook": None}})
    assert r.json() == {"saved": 1, "cleared": 1}
    rows = client.get("/api/counts").json()["rows"]
    assert [(x["channel"], x["count"]) for x in rows] == [("youtube", 540)]


def test_viewer_cannot_save(client, monkeypatch):
    monkeypatch.setenv("DEV_USER", "pastor@example.org")
    assert client.get("/api/me").json() == {"email": "pastor@example.org", "admin": False}
    r = client.post("/api/counts", json={"date": "2026-11-29", "group": "jhb", "values": {"youtube": 1}})
    assert r.status_code == 403
    assert client.get("/api/counts").status_code == 200


@pytest.mark.parametrize("body", [
    {"date": "2026-11-29", "group": "nope", "values": {"youtube": 1}},
    {"date": "2026-11-29", "group": "charlotte", "values": {"zoom": 1}},
    {"date": "2026-11-29", "group": "jhb", "values": {"youtube": -1}},
    {"date": "2999-01-01", "group": "jhb", "values": {"youtube": 1}},
    {"date": "2026-02-30", "group": "jhb", "values": {"youtube": 1}},
    {"date": "29/11/2026", "group": "jhb", "values": {"youtube": 1}},
])
def test_bad_input_is_refused(client, body):
    assert client.post("/api/counts", json=body).status_code == 400


def test_no_identity_is_refused(client, monkeypatch):
    monkeypatch.delenv("DEV_USER")
    assert client.get("/api/counts").status_code == 401
    r = client.get("/api/me", headers={"x-goog-authenticated-user-email": "accounts.google.com:Admin@Example.org"})
    assert r.json() == {"email": "admin@example.org", "admin": True}
