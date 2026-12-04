"""Where counts are kept.

Two stores with the same three methods:
- FirestoreStore: used on Cloud Run. One document per count.
- FileStore: a JSON file, for running on a laptop and for tests.

A count document: {date, kind, group, channel, count, by, at}
Its id is "<date>~<group>~<channel>", so saving the same date, group and
channel again replaces the earlier number.
"""
import json
import os
import threading
from pathlib import Path


def doc_id(date: str, group: str, channel: str) -> str:
    return f"{date}~{group}~{channel}"


class FileStore:
    def __init__(self, path: str):
        self.path = Path(path)
        self.lock = threading.Lock()
        if not self.path.exists():
            self.path.parent.mkdir(parents=True, exist_ok=True)
            self.path.write_text("{}")

    def _read(self) -> dict:
        return json.loads(self.path.read_text() or "{}")

    def all(self) -> list:
        return list(self._read().values())

    def set_many(self, docs: dict) -> None:
        with self.lock:
            data = self._read()
            data.update(docs)
            self.path.write_text(json.dumps(data))

    def delete_many(self, ids: list) -> None:
        with self.lock:
            data = self._read()
            for i in ids:
                data.pop(i, None)
            self.path.write_text(json.dumps(data))


class FirestoreStore:
    def __init__(self, collection: str, database: str | None = None):
        from google.cloud import firestore  # imported here so local runs need no GCP library

        self.db = firestore.Client(database=database) if database else firestore.Client()
        self.col = self.db.collection(collection)

    def all(self) -> list:
        return [d.to_dict() for d in self.col.stream()]

    def set_many(self, docs: dict) -> None:
        items = list(docs.items())
        for i in range(0, len(items), 400):  # a Firestore batch holds at most 500 writes
            batch = self.db.batch()
            for key, doc in items[i:i + 400]:
                batch.set(self.col.document(key), doc)
            batch.commit()

    def delete_many(self, ids: list) -> None:
        for i in range(0, len(ids), 400):
            batch = self.db.batch()
            for key in ids[i:i + 400]:
                batch.delete(self.col.document(key))
            batch.commit()


def get_store():
    local = os.getenv("LOCAL_DATA_FILE")
    if local:
        return FileStore(local)
    return FirestoreStore(os.getenv("COUNTS_COLLECTION", "counts"), os.getenv("FIRESTORE_DATABASE") or None)
