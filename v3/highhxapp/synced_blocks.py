"""Stable Markdown blocks with optimistic cross-note updates."""

from hashlib import sha256
import re

from highhxapp.storage import note_path, snapshot, write_atomic

ANCHOR = re.compile(r"(?:^|[ \t])\^([A-Za-z0-9_-]{1,80})[ \t]*$")
FENCE = re.compile(r"^ {0,3}(`{3,}|~{3,})(.*)$")


def find_block(markdown, identifier):
    lines = markdown.splitlines(keepends=True)
    candidates = []
    fence = None
    for index, line in enumerate(lines):
        marker = FENCE.match(line)
        if marker:
            if not fence:
                fence = marker[1]
            elif marker[1][0] == fence[0] and len(marker[1]) >= len(fence) and not marker[2].strip():
                fence = None
            continue
        if not fence:
            match = ANCHOR.search(line.rstrip("\r\n"))
            if match and match[1] == identifier:
                candidates.append((index,match.start()))
    if len(candidates) != 1:
        raise ValueError("The synced block is missing or its identifier is ambiguous.")
    index, offset = candidates[0]
    prefix = lines[index][:offset].rstrip()
    if prefix.strip():
        return lines, index, index+1, prefix
    end = index
    while end and not lines[end-1].strip():
        end -= 1
    start = end
    while start and lines[start-1].strip():
        start -= 1
    return lines, start, index+1, "".join(lines[start:end]).rstrip("\r\n")


def block_action(data):
    identifier=data.get("id")
    if not isinstance(identifier,str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,80}",identifier):
        raise ValueError("Enter a valid synced block identifier.")
    path=note_path(data["path"])
    with path.open("rb") as stream:
        original=stream.read(2*1024*1024+1)
    if len(original)>2*1024*1024:
        raise ValueError("The source note exceeds the synced-block editor limit.")
    markdown=original.decode("utf-8")
    revision=sha256(original).hexdigest()
    lines,start,end,value=find_block(markdown,identifier)
    if data.get("action")=="load":return {"content":value,"revision":revision}
    if data.get("action")!="save":raise ValueError("Unknown synced block action.")
    if revision!=data.get("revision"):
        raise ValueError("The source note changed. Reload the synced block before saving.")
    content=data["content"]
    if not isinstance(content,str) or len(content.encode())>120000 or "\0" in content:
        raise ValueError("Synced blocks are limited to 120 KB.")
    if path.read_bytes()!=original:
        raise ValueError("The source note changed during the update.")
    prefix=content.strip("\r\n")
    new="".join(lines[:start])+prefix+"\n\n^"+identifier+"\n"+"".join(lines[end:])
    snapshot(path,markdown);write_atomic(path,new)
    return {"content":content,"revision":sha256(new.encode()).hexdigest()}
