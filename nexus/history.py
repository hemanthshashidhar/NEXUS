"""Private, compressed SQLite frame journal with bounded retention."""
import json
import os
import sqlite3
import stat
import threading
import time
import zlib
from contextlib import closing, contextmanager
from pathlib import Path


class History:
    def __init__(self, directory=None, days=None, mib=None):
        base = Path(os.environ.get("XDG_STATE_HOME") or Path.home()/".local/state")
        directory = Path(directory) if directory else base/"nexus"
        directory.mkdir(mode=0o700, parents=True, exist_ok=True)
        st = directory.lstat()
        if not stat.S_ISDIR(st.st_mode) or st.st_uid != os.getuid() or st.st_mode & 0o077:
            raise ValueError("NEXUS state directory must be a private, user-owned directory")
        self.path = directory/"history.sqlite3"
        fd = os.open(self.path, os.O_RDWR | os.O_CREAT | os.O_NOFOLLOW, 0o600)
        try:
            st = os.fstat(fd)
            if not stat.S_ISREG(st.st_mode) or st.st_nlink != 1 or st.st_uid != os.getuid() or st.st_mode & 0o077:
                raise ValueError("unsafe history database permissions")
        finally:
            os.close(fd)
        self.days, self.limit = 3, 64*1048576
        self.lock = threading.Lock()
        with self.db() as db:
            db.execute("PRAGMA auto_vacuum=FULL")
            db.execute("CREATE TABLE IF NOT EXISTS frames(id INTEGER PRIMARY KEY AUTOINCREMENT,t REAL,body BLOB)")
            db.execute("CREATE INDEX IF NOT EXISTS frame_time ON frames(t)")
            db.execute("CREATE TABLE IF NOT EXISTS reports(id INTEGER PRIMARY KEY AUTOINCREMENT,t REAL,kind TEXT,body TEXT)")
            db.execute("CREATE TABLE IF NOT EXISTS settings(id INTEGER PRIMARY KEY,days REAL,mib INTEGER)")
            saved=db.execute("SELECT days,mib FROM settings WHERE id=1").fetchone() or (3,64)
            self.days=days if days is not None else saved[0]
            budget=mib if mib is not None else saved[1]
            if not 0<self.days<=365 or not 4<=budget<=1024:
                raise ValueError("invalid history retention settings")
            self.limit=budget*1048576
            db.execute("INSERT OR REPLACE INTO settings VALUES(1,?,?)",(self.days,budget))
            self.prune(db)

    @contextmanager
    def db(self):
        with closing(sqlite3.connect(self.path, timeout=3)) as db, db:
            size = db.execute("PRAGMA page_size").fetchone()[0]
            db.execute(f"PRAGMA max_page_count={self.limit//size}")
            yield db

    def prune(self, db):
        cutoff = time.time()-self.days*86400
        for table in ("frames","reports"):
            db.execute(f"DELETE FROM {table} WHERE t < ?", (cutoff,))
        # Leave room for new frames and SQLite page rearrangement.
        pages = db.execute("PRAGMA page_count").fetchone()[0]
        free = db.execute("PRAGMA freelist_count").fetchone()[0]
        page = db.execute("PRAGMA page_size").fetchone()[0]
        while (pages-free)*page > self.limit*.75:
            oldest=db.execute("""SELECT source FROM (
                SELECT 'frames' AS source, MIN(t) AS stamp FROM frames
                UNION ALL SELECT 'reports', MIN(t) FROM reports
                ) WHERE stamp IS NOT NULL ORDER BY stamp LIMIT 1""").fetchone()
            if not oldest:
                break
            table="frames" if oldest[0]=="frames" else "reports"
            db.execute(f"DELETE FROM {table} WHERE id IN (SELECT id FROM {table} ORDER BY t LIMIT 32)")
            new = db.execute("PRAGMA freelist_count").fetchone()[0]
            if new == free and not any(db.execute(f"SELECT 1 FROM {t} LIMIT 1").fetchone() for t in ("frames","reports")):
                break
            free = new

    def record(self, frame):
        payload = zlib.compress(json.dumps(frame,separators=(",",":")).encode(),1)
        if len(payload)>self.limit//8:
            raise ValueError("sample exceeds recording budget")
        with self.lock, self.db() as db:
            self.prune(db)
            db.execute("INSERT INTO frames(t,body) VALUES(?,?)",(frame["time"],payload))

    def report(self, kind, report):
        with self.lock, self.db() as db:
            self.prune(db)
            return db.execute("INSERT INTO reports(t,kind,body) VALUES(?,?,?)",
                              (time.time(),kind,json.dumps(report))).lastrowid

    def query(self, path, query=""):
        with self.db() as db:
            if path=="/history":
                if query and (not query.isascii() or not query.isdecimal() or len(query)>18):
                    raise ValueError("invalid history cursor")
                before=int(query) if query else 2**63-1
                return [dict(id=i,time=t) for i,t in reversed(db.execute(
                    "SELECT id,t FROM frames WHERE id<? ORDER BY id DESC LIMIT 600",(before,)).fetchall())]
            if path=="/frame":
                if not query.isascii() or not query.isdecimal() or len(query)>18:
                    raise ValueError("invalid frame")
                row=db.execute("SELECT body FROM frames WHERE id=?", (int(query),)).fetchone()
                return json.loads(zlib.decompress(row[0])) if row else None
            kind={"/incidents":"incident","/benchmarks":"benchmark","/audit":"audit"}[path]
            return [dict(json.loads(b),id=i,time=t) for i,t,b in db.execute(
                "SELECT id,t,body FROM reports WHERE kind=? ORDER BY id DESC LIMIT 100",(kind,))]

    def get_report(self, identifier, kind):
        with self.db() as db:
            row=db.execute("SELECT body FROM reports WHERE id=? AND kind=?", (identifier,kind)).fetchone()
            return json.loads(row[0]) if row else None

    def clear(self):
        with self.lock, self.db() as db:
            db.execute("PRAGMA secure_delete=ON")
            db.execute("DELETE FROM frames")
            db.execute("DELETE FROM reports")
