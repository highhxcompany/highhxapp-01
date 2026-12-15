#!/usr/bin/env python3
"""Native messaging host. Its folder is fixed at installation, never supplied by the browser."""
from pathlib import Path
from uuid import uuid4
import base64,json,struct,sys

def handle(root,m):
    if not root.is_dir() or root.is_symlink():raise ValueError("Clip folder unavailable")
    action=m["action"]
    if action=="search":
        term=m["term"].strip().casefold()
        if not term:raise ValueError("Enter a search term.")
        found=[]
        for p in root.glob("*.md"):
            if p.name.startswith(".") or p.is_symlink() or not p.is_file() or p.stat().st_size>1000000:continue
            if term in p.name.casefold() or term in p.read_text(errors="replace").casefold():found.append(p.name)
            if len(found)>=50:break
        return {"matches":found}
    name="Clip-"+uuid4().hex
    if action=="save":
        title=" ".join(str(m["title"]).split())[:160]
        data=(title+"\n\n"+m["body"]).encode()
    elif action=="screenshot":
        image=base64.b64decode(m['image'].removeprefix('data:image/jpeg;base64,'),validate=True)
        if not image.startswith(b'\xff\xd8\xff') or not image.endswith(b'\xff\xd9'):raise ValueError("Invalid JPEG")
        with (root/(name+".jpg")).open("xb") as f:f.write(image)
        data=("Image clip\n\n![]("+name+".jpg)").encode()
    else:raise ValueError("Unknown operation")
    with (root/(name+".md")).open("xb") as f:f.write(data)
    return {"name":name+".md"}

def main():
    stream=sys.stdin.buffer
    root=Path(__file__).with_suffix('.folder').read_text().strip()
    while size:=stream.read(4):
        count=struct.unpack("=I",size)[0]
        if not 0<count<=1000000:break
        try:reply=handle(Path(root),json.loads(stream.read(count)))
        except Exception:reply={"error":"Clip operation failed. Check the configured folder and input."}
        data=json.dumps(reply).encode()
        sys.stdout.buffer.write(struct.pack("=I",len(data))+data);sys.stdout.buffer.flush()
if __name__=="__main__":main()
