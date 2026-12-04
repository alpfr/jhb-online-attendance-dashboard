#!/usr/bin/env python3
"""Load seed/counts.csv into the store.

Safe to run more than once: each row has a fixed id, so a rerun rewrites the
same documents and creates no duplicates. It never deletes anything.

Firestore (uses your gcloud application-default login, or the service account
on Cloud Run):
    GOOGLE_CLOUD_PROJECT=my-project python scripts/seed.py

Local JSON file:
    LOCAL_DATA_FILE=.local/counts.json python scripts/seed.py
"""
import csv
import datetime
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from app.store import doc_id, get_store  # noqa: E402


def main() -> None:
    path = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "seed" / "counts.csv"
    now = datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds")
    docs = {}
    with open(path, newline="") as f:
        for r in csv.DictReader(f):
            docs[doc_id(r["date"], r["group"], r["channel"])] = {
                "date": r["date"], "kind": r["kind"], "group": r["group"], "channel": r["channel"],
                "count": int(r["count"]), "by": "seed", "at": now,
            }
    get_store().set_many(docs)
    print(f"Loaded {len(docs)} counts from {path}")


if __name__ == "__main__":
    main()
