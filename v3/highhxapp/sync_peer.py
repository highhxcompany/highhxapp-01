"""Opaque remote snapshot storage for a directly connected HIGHHXAPP peer."""

from hashlib import sha256
from hmac import compare_digest
from pathlib import Path
from tempfile import NamedTemporaryFile
from threading import Lock
import os

from highhxapp.sync_transport import TRANSPORT_LIMIT


class SnapshotPeer:
    def __init__(self,root,token):
        if not isinstance(token,str) or len(token)<32 or not token.isascii() or any(ch.isspace() for ch in token):
            raise ValueError("Configure a peer sync bearer token of at least 32 characters.")
        self.token=token
        self.path=Path(root)/".highhx-peer-snapshot.enc"
        self.guard=Lock()

    def authorized(self,headers):
        return compare_digest(headers.get("Authorization","").encode(),("Bearer "+self.token).encode())

    def current(self):
        if self.path.is_symlink():raise ValueError("The peer snapshot must be a regular local file.")
        if not self.path.exists():return None,None
        if not self.path.is_file() or self.path.stat().st_size>TRANSPORT_LIMIT:
            raise ValueError("The peer snapshot file is invalid.")
        with self.path.open("rb") as source:data=source.read(TRANSPORT_LIMIT+1)
        if len(data)>TRANSPORT_LIMIT:raise ValueError("The peer snapshot exceeds its storage limit.")
        return data,'"'+sha256(data).hexdigest()+'"'

    def read(self):
        with self.guard:return self.current()

    def write(self,headers,content):
        with self.guard:
            _,tag=self.current()
            matched=headers.get("If-Match")==tag if tag else headers.get("If-None-Match")=="*"
            if not matched:return None
            with NamedTemporaryFile(dir=self.path.parent,prefix=".highhx-peer-",delete=False) as file:
                temporary=Path(file.name)
                try:
                    file.write(content);file.flush();os.fsync(file.fileno())
                    file.close();os.replace(temporary,self.path)
                finally:temporary.unlink(missing_ok=True)
            return '"'+sha256(content).hexdigest()+'"'
