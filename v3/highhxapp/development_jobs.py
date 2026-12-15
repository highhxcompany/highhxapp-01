"""Bounded, project-scoped child processes for development tools."""

from collections import deque
import os
from pathlib import Path
import signal
import subprocess
from threading import Lock, Thread
from time import monotonic
from uuid import uuid4


class DevelopmentJob:
    def __init__(self, root, label, command, environment, timeout=None, stdin=subprocess.DEVNULL):
        self.root, self.label = root, label
        self.key = uuid4().hex
        self.lock = Lock()
        self.records = deque(maxlen=600)
        self.revision = 0
        self.started = monotonic()
        self.finished_reading = False
        self.process = subprocess.Popen(command, cwd=root, env=environment, stdin=stdin,
                                        stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                        start_new_session=True)
        self.timeout = timeout
        self.error = ""
        Thread(target=self.read, daemon=True, name="development-output").start()
        if timeout:
            Thread(target=self.wait, daemon=True, name="development-timeout").start()

    def read(self):
        with self.process.stdout as stream:
            for data in iter(lambda: stream.readline(8192), b""):
                with self.lock:
                    self.revision += 1
                    self.records.append((self.revision, data.decode("utf-8", errors="replace")))
        self.process.wait()
        self.finished_reading = True

    def wait(self):
        try:
            self.process.wait(timeout=self.timeout)
        except subprocess.TimeoutExpired:
            self.error = "Process reached its time limit."
            self.stop()

    def stop(self):
        if self.process.poll() is not None:
            return
        self.signal(signal.SIGTERM)
        try:
            self.process.wait(timeout=3)
        except subprocess.TimeoutExpired:
            self.signal(signal.SIGKILL)
            self.process.wait(timeout=4)

    def signal(self, sig):
        try:
            if os.name == "posix":
                os.killpg(self.process.pid, sig)
            elif sig == signal.SIGTERM:
                self.process.terminate()
            else:
                self.process.kill()
        except ProcessLookupError:
            return

    def info(self, after=None):
        result = {"id": self.key, "label": self.label, "pid": self.process.pid, "exit": self.process.poll() if self.finished_reading else None,
                  "seconds": round(monotonic() - self.started), "error": self.error}
        if after is not None:
            with self.lock:
                result["revision"] = self.revision
                result["output"] = "".join(text for serial, text in self.records if serial > after)
        return result


class DevelopmentJobs:
    def __init__(self):
        self.jobs = {}
        self.lock = Lock()

    def add(self, root: Path, label, command, environment, timeout=None):
        with self.lock:
            if sum(job.process.poll() is None for job in self.jobs.values()) >= 10:
                raise ValueError("Stop one of the running development processes first.")
            for key, _ in list((key, job) for key, job in self.jobs.items() if job.process.poll() is not None)[:-18]:
                del self.jobs[key]
            job = DevelopmentJob(root, label, command, environment, timeout)
            self.jobs[job.key] = job
        return job.info()

    def list(self, root):
        with self.lock:
            return [job.info() for job in reversed(tuple(self.jobs.values())) if job.root == root]

    def get(self, root, key):
        with self.lock:
            job = self.jobs.get(key)
            if job is None or job.root != root:
                raise ValueError("This development process is no longer available.")
            return job

    def close(self):
        with self.lock:
            jobs = list(self.jobs.values())
        for job in jobs:
            job.stop()
