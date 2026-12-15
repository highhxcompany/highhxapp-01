"""Protection for integration secrets formerly stored in the vault JSON."""

from copy import deepcopy
from hashlib import sha256
import json
from pathlib import Path
from threading import RLock

from highhxapp.credentials import platform_credentials
from highhxapp.storage import write_atomic

FIELDS = {"mail": ("pass",), "oauth": ("client_secret", "refresh", "access")}


class IntegrationSecrets:
    def __init__(self,path:Path):
        self.path=path
        self.namespace=sha256(str(path.resolve()).encode()).hexdigest()
        self.lock=RLock()
        self.cached={}

    def key(self,field):
        return "integration:"+self.namespace+":"+".".join(field)

    @staticmethod
    def containers(config):
        for name,fields in FIELDS.items():
            if not isinstance(config.get(name),dict):continue
            if name=="mail":
                yield (name,),config[name],fields
            else:
                for provider,value in config[name].items():
                    if isinstance(value,dict):yield (name,provider),value,fields

    def open(self,config):
        with self.lock:
            for prefix,block,fields in self.containers(config):
                if not isinstance(block.get("_credential_fields"),list):continue
                for name in fields:
                    if name not in block["_credential_fields"]:continue
                    key=self.key((*prefix,name))
                    if key not in self.cached:self.cached[key]=platform_credentials().get(key)
                    if self.cached[key] is not None:block[name]=self.cached[key]
            return config

    def save(self,config):
        stored=deepcopy(config)
        with self.lock:
            existing = json.loads(self.path.read_text(encoding="utf-8")) if self.path.is_file() else {}
            previous = {(prefix, name) for prefix,block,fields in self.containers(existing)
                        for name in fields if name in block.get("_credential_fields",[])}
            retained = set()
            for prefix,block,fields in self.containers(stored):
                sealed=[]
                for name in fields:
                    key=self.key((*prefix,name))
                    value=block.pop(name,None)
                    if value:
                        if self.cached.get(key)!=value:platform_credentials().set(key,value)
                        self.cached[key]=value
                        sealed.append(name)
                        retained.add((prefix,name))

                if sealed:block["_credential_fields"]=sealed
                else:block.pop("_credential_fields",None)
            write_atomic(self.path,json.dumps(stored,ensure_ascii=False))
            for prefix,name in previous-retained:
                key=self.key((*prefix,name))
                platform_credentials().delete(key)
                self.cached.pop(key,None)
