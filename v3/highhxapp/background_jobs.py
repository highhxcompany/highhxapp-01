"""Durable, prioritized jobs with cooperative cancellation and recovery."""

from dataclasses import dataclass
import json
import sqlite3
from pathlib import Path
from threading import Condition, Event, Lock, Thread
from time import time
from typing import Callable
from uuid import uuid4

from highhxapp.local_database import LocalDatabase

SCHEMA=((
    """CREATE TABLE jobs (id TEXT PRIMARY KEY, kind TEXT NOT NULL, payload TEXT NOT NULL, priority INTEGER NOT NULL,
        state TEXT NOT NULL, progress INTEGER NOT NULL, detail TEXT NOT NULL, result TEXT, attempts INTEGER NOT NULL,
        maximum INTEGER NOT NULL, available REAL NOT NULL, created REAL NOT NULL, updated REAL NOT NULL)""",
    "CREATE INDEX jobs_queue ON jobs(state,available,priority,created)",
),)


class JobCancelled(Exception):
    """The current job acknowledged a cancellation request."""


@dataclass(frozen=True)
class JobEvent:
    job: str
    state: str
    detail: str


class JobEvents:
    def __init__(self,handle_error):
        self.callbacks={}
        self.lock=Lock()
        self.handle_error=handle_error

    def subscribe(self,callback):
        identifier=uuid4().hex
        with self.lock:self.callbacks[identifier]=callback
        return lambda:self.unsubscribe(identifier)

    def unsubscribe(self,identifier):
        with self.lock:self.callbacks.pop(identifier,None)

    def publish(self,event):
        with self.lock:listeners=tuple(self.callbacks.values())
        for listener in listeners:
            try:listener(event)
            except Exception as exc:self.handle_error(exc)


class JobContext:
    def __init__(self,queue,key,cancelled):
        self.queue,self.key,self.cancelled=queue,key,cancelled

    def checkpoint(self):
        if self.cancelled.is_set():
            raise JobCancelled("Job was cancelled.")

    def progress(self,note,value):
        self.checkpoint()
        self.queue.progress(self.key,max(0,min(99,int(value))),note)


class BackgroundJobs:
    def __init__(self,root:Path,handlers:dict[str,Callable],errors:Callable):
        self.db=LocalDatabase(root/".highhx-background.sqlite3",SCHEMA)
        self.handlers=handlers
        self.events=JobEvents(errors)
        self.errors=errors
        self.wake=Condition()
        self.guard=Lock()
        self.active={}
        self.closed=Event()
        self.thread=None

    def start(self):
        if self.thread and self.thread.is_alive():return
        with self.db.transaction() as db:
            db.execute("UPDATE jobs SET state='queued', detail='Recovered after interruption', updated=? "
                       "WHERE state='running' AND attempts<maximum",(time(),))
            db.execute("UPDATE jobs SET state='failed', detail='Interrupted after final attempt',updated=? "
                       "WHERE state='running'",(time(),))
            db.execute("UPDATE jobs SET state='cancelled', detail='Cancelled during shutdown',updated=? WHERE state='cancelling'",(time(),))
        self.closed.clear()
        self.thread=Thread(target=self.worker,daemon=True,name="highhx-background-jobs")
        self.thread.start()

    def close(self):
        self.closed.set()
        with self.guard:
            for event in self.active.values():event.set()
        with self.wake:self.wake.notify_all()
        if self.thread:self.thread.join(timeout=5)

    @staticmethod
    def display(row):
        return {key:row[key] for key in ("id","kind","state","priority","progress","detail","attempts","maximum","created","updated")} | {
            "result":json.loads(row["result"]) if row["result"] else None}

    def progress(self,key,value,note):
        with self.db.transaction() as db:
            db.execute("UPDATE jobs SET progress=?,detail=?,updated=? WHERE id=? AND state='running'",(value,note[:350],time(),key))
        self.events.publish(JobEvent(key,"running",note))

    def enqueue(self,kind,payload,priority,attempts):
        if kind not in self.handlers or type(priority) is not int or not -10<=priority<=10 or type(attempts) is not int or not 1<=attempts<=4:
            raise ValueError("Invalid job type, priority, or retry policy.")
        if not isinstance(payload,dict) or len(json.dumps(payload))>2000:
            raise ValueError("Invalid background job arguments.")
        key=uuid4().hex;now=time()
        with self.db.transaction() as db:
            if db.execute("SELECT count(*) FROM jobs WHERE state IN ('queued','running','cancelling')").fetchone()[0]>=100:
                raise ValueError("The background queue is full.")
            db.execute("INSERT INTO jobs VALUES (?,?,?,?, 'queued',0,'Waiting',NULL,0,?,?,?,?)",
                       (key,kind,json.dumps(payload),priority,attempts,now,now,now))
            db.execute("DELETE FROM jobs WHERE state IN ('completed','failed','cancelled') AND id NOT IN "
                       "(SELECT id FROM jobs ORDER BY updated DESC LIMIT 300)")
        with self.wake:self.wake.notify()
        self.events.publish(JobEvent(key,"queued","Waiting"))
        return {"id":key}

    def cancel(self,key):
        with self.db.transaction() as db:
            row=db.execute("SELECT state FROM jobs WHERE id=?",(key,)).fetchone()
            if not row:raise ValueError("This job is unavailable.")
            if row["state"]=="queued":
                db.execute("UPDATE jobs SET state='cancelled',detail='Cancelled before execution',updated=? WHERE id=?",(time(),key))
                return {"cancelled":True}
            if row["state"]!="running":return {"cancelled":False}
            db.execute("UPDATE jobs SET state='cancelling',detail='Waiting for a safe cancellation point',updated=? WHERE id=?",(time(),key))
        with self.guard:
            if key in self.active:self.active[key].set()
        return {"cancelled":True}

    def retry(self,key):
        with self.db.transaction() as db:
            result=db.execute("UPDATE jobs SET state='queued', progress=0, detail='Retry queued',result=NULL,attempts=0,available=?,updated=? "
                              "WHERE id=? AND state IN ('failed','cancelled')",(time(),time(),key))
            if result.rowcount!=1:raise ValueError("Only failed or cancelled jobs can be retried.")
        with self.wake:self.wake.notify()
        return {"queued":True}

    def action(self,data):
        action=data.get("action")
        if action=="enqueue":return self.enqueue(data["kind"],data.get("payload",{}),data.get("priority",0),data.get("attempts",2))
        if action=="cancel":return self.cancel(data["id"])
        if action=="retry":return self.retry(data["id"])
        if action=="get":
            with self.db.transaction() as db:
                row = db.execute("SELECT * FROM jobs WHERE id=?", (data["id"],)).fetchone()
                if not row:
                    raise ValueError("This job is unavailable.")
                return self.display(row)
        if action=="history":
            kind = data["kind"]
            if kind not in self.handlers:
                raise ValueError("Invalid job type.")
            with self.db.transaction() as db:
                rows = db.execute("SELECT * FROM jobs WHERE kind=? ORDER BY created DESC LIMIT 12", (kind,))
                return [{key: row[key] for key in ("id", "state", "created")} for row in rows]
        if action=="list":
            with self.db.transaction() as db:
                return [self.display(row) for row in db.execute("SELECT * FROM jobs ORDER BY created DESC LIMIT 100")]
        raise ValueError("Unknown background queue action.")

    def take(self):
        with self.db.transaction() as db:
            row=db.execute("SELECT * FROM jobs WHERE state='queued' AND available<=? ORDER BY priority DESC,created LIMIT 1",(time(),)).fetchone()
            if row:
                db.execute("UPDATE jobs SET state='running',detail='Started',progress=0,attempts=attempts+1,updated=? WHERE id=?",(time(),row["id"]))
            return dict(row) if row else None

    def worker(self):
        while not self.closed.is_set():
            try:
                job=self.take()
                if job:self.execute(job)
                else:
                    with self.wake:self.wake.wait(timeout=2)
            except (OSError,ValueError,sqlite3.Error) as error:
                self.errors(error)
                with self.wake:self.wake.wait(timeout=3)

    def execute(self,job):
        key=job["id"]; flag=Event();result=None;completed=0;delay=0
        with self.guard:self.active[key]=flag
        context=JobContext(self,key,flag)
        try:
            with self.db.transaction() as db:
                if db.execute("SELECT state FROM jobs WHERE id=?",(key,)).fetchone()[0]=="cancelling":flag.set()
            context.checkpoint()
            result=self.handlers[job["kind"]](context,json.loads(job["payload"]))
            context.checkpoint()
            state,detail,completed="completed","Finished",100
        except JobCancelled as exc:
            state,detail="cancelled",str(exc)
        except OSError as exc:
            state,detail="failed",str(exc)
            if job["attempts"]+1<job["maximum"]:
                state,detail,delay="queued","Retry scheduled: "+detail,2**(job["attempts"]+1)
        except Exception as exc:
            state,detail="failed",str(exc)
            self.errors(exc)
        finally:
            with self.guard:self.active.pop(key,None)
        with self.db.transaction() as db:
            db.execute("UPDATE jobs SET state=?,detail=?,progress=?,result=?,updated=?,available=? WHERE id=?",
                       (state,detail[:350],completed,json.dumps(result) if result is not None else None,time(),time()+delay,key))
        self.events.publish(JobEvent(key,state,detail))
