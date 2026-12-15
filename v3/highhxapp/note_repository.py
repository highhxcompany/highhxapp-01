"""Domain representation and storage contract for portable Markdown notes."""

from dataclasses import dataclass
from pathlib import Path
from typing import Protocol

from highhxapp.markdown_metadata import split_yaml
from highhxapp.storage import join_meta, note_path, split_meta, write_atomic, snapshot


class NoteFiles(Protocol):
    def read(self,path:Path)->str: ...
    def replace(self,path:Path,text:str)->None: ...
    def modified(self,path:Path)->float: ...


class LocalNoteFiles:
    def read(self,path):
        return path.read_text(encoding="utf-8")

    def replace(self,path,text):
        write_atomic(path,text)

    def modified(self,path):
        return path.stat().st_mtime


@dataclass(frozen=True)
class MarkdownNote:
    path: Path
    body: str
    metadata: dict
    modified: float
    original: str

    def source(self):
        _,_,frontmatter=split_yaml(self.original)
        return (frontmatter or "")+self.body

    def payload(self,raw=False):
        return {"content":self.source() if raw else self.body,"props":self.metadata,"mtime":self.modified}


class NoteRepository(Protocol):
    def load(self,path:str)->MarkdownNote: ...
    def update_properties(self,path:str,properties:dict)->MarkdownNote: ...


class MarkdownRepository:
    def __init__(self,files:NoteFiles):
        self.files=files

    def load(self,path):
        canonical=note_path(path)
        original=self.files.read(canonical)
        body,props=split_meta(original)
        return MarkdownNote(canonical,body,props,self.files.modified(canonical),original)

    def update_properties(self,path,properties):
        if not isinstance(properties,dict) or len(properties)>250 or any(not key or len(key)>120 for key in properties):
            raise ValueError("Provide valid note property changes.")
        current=self.load(path)
        combined=dict(current.metadata)
        for key,value in properties.items():
            if value is None or value=="":combined.pop(key,None)
            else:combined[key]=value
        raw=join_meta(current.body,combined,original=current.original)
        if self.files.read(current.path)!=current.original:
            raise ValueError("The note changed while editing its properties.")
        snapshot(current.path,current.original)
        self.files.replace(current.path,raw)
        return MarkdownNote(current.path,current.body,combined,self.files.modified(current.path),raw)
