"""Application-owned service cleanup and signal-aware server shutdown."""

from dataclasses import dataclass
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import signal
from threading import Thread, current_thread, main_thread
from typing import Callable, Protocol


class Closeable(Protocol):
    def close(self) -> None: ...


@dataclass(frozen=True)
class Cleanup:
    name: str
    close: Callable[[],None]


class Lifecycle:
    def __init__(self, services, log):
        self.services=services
        self.log=log

    def close(self):
        for service in self.services:
            try:
                service.close()
            except Exception as error:
                self.log(service.name,error)

    def run(self, server:ThreadingHTTPServer):
        previous={}
        try:
            if current_thread() is main_thread():
                def stop(signum,frame):
                    Thread(target=server.shutdown,name="server-shutdown",daemon=True).start()
                for code in (signal.SIGINT,signal.SIGTERM):
                    previous[code]=signal.signal(code,stop)
            with server:
                server.serve_forever()
        finally:
            for code,handler in previous.items():
                signal.signal(code,handler)
            self.close()
