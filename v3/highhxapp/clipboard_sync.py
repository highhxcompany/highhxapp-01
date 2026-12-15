"""Transport opaque, client-encrypted local collections via a selected synced folder."""
import base64
import hashlib
import os
from pathlib import Path
import stat
from threading import Lock

from .storage import write_atomic

guard = Lock()
PREFIX = "HIGHHX-CLIP-1\n"
FILES = {key: f"highhx-{key}.enc" for key in ("clipboard","focus","tasks","snippets")}


def exchange(data, validate):
    folder = Path(data["folder"]).expanduser()
    if not folder.is_absolute() or folder!=validate(folder) or not folder.is_dir():
        raise ValueError("Choose a regular shared folder without symbolic links.")
    kind=data.get("collection","clipboard")
    if kind not in FILES:
        raise ValueError("Unknown encrypted collection.")
    path=folder/FILES[kind]
    with guard:
        prior = ""
        if path.is_symlink():
            raise ValueError("Encrypted shelf cannot be a link.")
        if path.exists():
            with os.fdopen(os.open(path,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK),"rb") as source:
                info = os.fstat(source.fileno())
                if not stat.S_ISREG(info.st_mode) or info.st_size>5_000_000 or info.st_nlink!=1:
                    raise ValueError("Invalid encrypted shelf.")
                prior=source.read().decode("ascii")
            if not prior.startswith(PREFIX):
                raise ValueError("A different file occupies the shelf location.")
        version=hashlib.sha256(prior.encode()).hexdigest()
        if data["action"]=="read":
            return {"version":version,"payload":prior.removeprefix(PREFIX)}
        if data["action"]!="merge" or data.get("confirm") is not True or data.get("version")!=version:
            raise ValueError("Remote collection changed. Review and sync again.")
        payload=data["payload"]
        if not isinstance(payload,str) or len(payload)>4_999_900 or len(base64.b64decode(payload,validate=True))<44:
            raise ValueError("Invalid encrypted payload.")
        if prior:
            write_atomic(path,PREFIX+payload)
        else:
            with path.open("x",encoding="ascii") as output:
                output.write(PREFIX+payload)
        return {"ok":True}
