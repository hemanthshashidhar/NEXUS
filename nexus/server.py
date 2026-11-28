"""Single producer, latest-frame delivery. Slow readers skip intermediate frames."""
import hmac
import json
import secrets
import signal
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

from .collector import Collector
from .diagnostics import Diagnostics

ASSETS = {"/": ("index.html", "text/html"), "/app.js": ("app.js", "text/javascript"),
          "/style.css": ("style.css", "text/css")}


class Engine:
    def __init__(self, interval, store=None, journal=False):
        self.collector = Collector(journal=journal)
        self.diagnostics = Diagnostics(interval)
        self.interval = interval
        self.store = store
        self.stop = threading.Event()
        self.seq = 0
        self.latest = None
        self.condition = threading.Condition()

    def run(self):
        while not self.stop.is_set():
            tick = time.monotonic()
            frame = self.collector.sample()
            frame["settings"] = dict(interval_seconds=self.interval, recording=bool(self.store),
                                     retention_days=self.store.days if self.store else None,
                                     storage_mib=self.store.limit//1048576 if self.store else None)
            frame["incidents"] = self.diagnostics.evaluate(frame)
            if self.store:
                try:
                    self.store.record(frame)
                    for incident in frame["incidents"]:
                        self.store.report("incident", incident)
                except Exception as exc:
                    frame["errors"]["history"] = type(exc).__name__
            with self.condition:
                self.latest = json.dumps(frame, separators=(",", ":")).encode()
                self.seq += 1
                self.condition.notify_all()
            self.stop.wait(max(.1, self.interval-(time.monotonic()-tick)))


class Server(ThreadingHTTPServer):
    daemon_threads = True
    def __init__(self, port, engine):
        self.engine = engine
        self.token = secrets.token_urlsafe(32)
        self.slots = threading.BoundedSemaphore(12)
        super().__init__(("127.0.0.1", port), Handler)

    def process_request(self, request, address):
        if not self.slots.acquire(False):
            request.close()
            return
        super().process_request(request, address)

    def process_request_thread(self, request, address):
        try:
            super().process_request_thread(request, address)
        finally:
            self.slots.release()


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def setup(self):
        super().setup()
        self.connection.settimeout(8)

    def headers_for(self, mime):
        self.send_response(200)
        self.send_header("Content-Type", mime)
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy", "default-src 'self'; connect-src 'self'; frame-ancestors 'none'; object-src 'none'")
        self.end_headers()

    def do_GET(self):
        server = self.server
        if self.headers.get("Host") != f"127.0.0.1:{server.server_port}":
            return self.send_error(403)
        if len(self.path)>1024 or self.headers.get("Transfer-Encoding") or self.headers.get("Content-Length","0")!="0":
            return self.send_error(400)
        try:
            url = urlsplit(self.path)
        except ValueError:
            return self.send_error(400)
        if url.path in ASSETS and not url.query:
            file, mime = ASSETS[url.path]
            self.headers_for(mime)
            self.wfile.write((Path(__file__).parent/"web"/file).read_bytes())
            return
        if not hmac.compare_digest(self.headers.get("Authorization", "").encode(),
                                   ("Bearer "+server.token).encode()):
            return self.send_error(403)
        engine = server.engine
        if url.path == "/stream":
            self.headers_for("text/event-stream")
            last = 0
            try:
                while not engine.stop.is_set():
                    with engine.condition:
                        engine.condition.wait_for(lambda: engine.seq != last or engine.stop.is_set(), 3)
                        data, seq = engine.latest, engine.seq
                    packet = b"data: "+data+b"\n\n" if last != seq else b": ping\n\n"
                    self.wfile.write(packet)
                    self.wfile.flush()
                    last = seq
            except OSError:
                pass
        elif engine.store and url.path in ("/history","/frame","/incidents","/benchmarks","/audit"):
            try:
                data = engine.store.query(url.path, url.query)
            except ValueError:
                return self.send_error(400)
            self.headers_for("application/json")
            self.wfile.write(json.dumps(data).encode())
        else:
            self.send_error(404)


def serve(port, interval, store=None, journal=False):
    engine = Engine(interval, store, journal)
    with Server(port, engine) as server:
        print(f"Open http://127.0.0.1:{server.server_port}/#{server.token}", flush=True)
        worker = threading.Thread(target=engine.run)
        worker.start()
        def stop_server(*_):
            raise KeyboardInterrupt
        previous = signal.signal(signal.SIGTERM, stop_server)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
        finally:
            signal.signal(signal.SIGTERM, previous)
            engine.stop.set()
            with engine.condition:
                engine.condition.notify_all()
            worker.join()
