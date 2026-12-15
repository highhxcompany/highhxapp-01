"""Revocable browser sessions derived from the local launch secret."""

from dataclasses import dataclass
from hashlib import sha256
from hmac import compare_digest
import secrets
from threading import Lock
from time import monotonic

IDLE=12*3600
LIFETIME=7*86400


@dataclass
class Session:
    created: float
    touched: float


class OwnerSessions:
    def __init__(self):
        self.guard=Lock()
        self.entries={}

    @staticmethod
    def key(token):
        return sha256(token.encode()).digest()

    def issuer(self):
        value=secrets.token_urlsafe(32)
        now=monotonic()
        with self.guard:
            self.entries={key:session for key,session in self.entries.items()
                          if now-session.touched<IDLE and now-session.created<LIFETIME}
            if len(self.entries)>=128:
                victim=min(self.entries,key=lambda key:self.entries[key].touched)
                self.entries.pop(victim)
            self.entries[self.key(value)]=Session(now,now)
        return value

    def accept(self,cookie,launch_secret):
        if not cookie or len(cookie)>256:return False
        # Existing localhost automation can still authenticate with the per-process launch token.
        if compare_digest(cookie.encode(),launch_secret.encode()):
            return True
        now=monotonic()
        key=self.key(cookie)
        with self.guard:
            session=self.entries.get(key)
            if not session:return False
            if now-session.touched>=IDLE or now-session.created>=LIFETIME:
                self.entries.pop(key,None)
                return False
            session.touched=now
            return True

    def revoke(self,cookie):
        with self.guard:
            return self.entries.pop(self.key(cookie),None) is not None
