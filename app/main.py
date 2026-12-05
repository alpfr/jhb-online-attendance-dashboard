"""JHB attendance dashboard: one small web app.

GET  /               the page (dashboard, programs, and for admins the entry form)
GET  /api/me         who is signed in and whether they are an admin
GET  /api/config     services, programs and channel names
GET  /api/counts     every saved count
POST /api/counts     save or clear the counts for one date and group (admins only)
GET  /healthz        liveness check
"""
import datetime
import json
import re
import threading
import time
from pathlib import Path

from fastapi import Depends, FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from .auth import current_user
from .store import doc_id, get_store

BASE = Path(__file__).parent
CONFIG = json.loads((BASE / "config.json").read_text())
GROUPS = {g["key"]: g for g in CONFIG["groups"]}
DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
CACHE_SECONDS = 30
MAX_COUNT = 1_000_000

app = FastAPI(title=CONFIG["title"], docs_url=None, redoc_url=None, openapi_url=None)
_store = None
_cache = {"at": 0.0, "rows": None}
_lock = threading.Lock()


def store():
    global _store
    if _store is None:
        _store = get_store()
    return _store


def all_counts() -> list:
    with _lock:
        if _cache["rows"] is None or time.time() - _cache["at"] > CACHE_SECONDS:
            _cache["rows"] = sorted(store().all(), key=lambda r: (r["date"], r["group"], r["channel"]))
            _cache["at"] = time.time()
        return _cache["rows"]


class Entry(BaseModel):
    date: str
    group: str
    values: dict[str, int | None]


@app.get("/healthz")
def healthz():
    return {"ok": True}


@app.get("/api/me")
def me(user: dict = Depends(current_user)):
    return user


@app.get("/api/config")
def config(user: dict = Depends(current_user)):
    return CONFIG


@app.get("/api/counts")
def counts(user: dict = Depends(current_user)):
    rows = [{k: r[k] for k in ("date", "kind", "group", "channel", "count")} for r in all_counts()]
    return {"rows": rows}


@app.post("/api/counts")
def save_counts(entry: Entry, user: dict = Depends(current_user)):
    if not user["admin"]:
        raise HTTPException(status_code=403, detail="Only admins can save counts")
    group = GROUPS.get(entry.group)
    if not group:
        raise HTTPException(status_code=400, detail="Unknown service or program")
    if not DATE_RE.match(entry.date):
        raise HTTPException(status_code=400, detail="Date must be YYYY-MM-DD")
    try:
        day = datetime.date.fromisoformat(entry.date)
    except ValueError:
        raise HTTPException(status_code=400, detail="That date does not exist")
    # One day of slack so an evening service entered from any time zone is accepted.
    if day > datetime.datetime.now(datetime.timezone.utc).date() + datetime.timedelta(days=1):
        raise HTTPException(status_code=400, detail="The date is in the future")
    now = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")
    to_set, to_delete = {}, []
    for channel, count in entry.values.items():
        if channel not in group["channels"]:
            raise HTTPException(status_code=400, detail=f"{channel} is not a channel of {group['name']}")
        key = doc_id(entry.date, entry.group, channel)
        if count is None:  # an empty box: no count was taken, so remove any saved number
            to_delete.append(key)
            continue
        if count < 0 or count > MAX_COUNT:
            raise HTTPException(status_code=400, detail="Counts must be whole numbers of 0 or more")
        to_set[key] = {"date": entry.date, "kind": group["kind"], "group": entry.group, "channel": channel,
                       "count": count, "by": user["email"], "at": now}
    if to_set:
        store().set_many(to_set)
    if to_delete:
        store().delete_many(to_delete)
    with _lock:
        _cache["rows"] = None
    return {"saved": len(to_set), "cleared": len(to_delete)}


class NoCacheStaticFiles(StaticFiles):
    async def get_response(self, path: str, scope):
        response = await super().get_response(path, scope)
        response.headers["Cache-Control"] = "no-cache"
        return response


@app.get("/")
def index():
    return FileResponse(BASE / "static" / "index.html", headers={"Cache-Control": "no-cache"})


app.mount("/static", NoCacheStaticFiles(directory=BASE / "static"), name="static")
