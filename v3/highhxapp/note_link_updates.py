"""Conservative reference rewriting for renamed or moved Markdown notes."""

from collections import Counter
from pathlib import Path
import posixpath
import re
from urllib.parse import unquote, quote, urlsplit

WIKI=re.compile(r"(?P<escaped>\\)?(?P<open>!?\[\[)(?P<value>[^\]\r\n]+)\]\]")
LINK=re.compile(r"(?P<open>\]\()(?P<path>[^)\s<>]+)\)")
FENCE=re.compile(r"^ {0,3}(\x60{3,}|~{3,})")
CODE=re.compile(r"(`+[^\n]*?`+)")


def rewrite(text,old_source,new_source,changes,old_stems):
    output=[]
    fence=None
    for line in text.splitlines(keepends=True):
        match=FENCE.match(line)
        if match:
            marker=match[1]
            if not fence:fence=marker
            elif marker[0]==fence[0] and len(marker)>=len(fence):fence=None
            output.append(line);continue
        if fence:
            output.append(line);continue

        def wiki(match):
            if match["escaped"]:return match[0]
            value,separator,alias=match["value"].partition("|")
            name,hash_sign,heading=value.partition("#")
            if not name.strip():return match[0]
            requested=unquote(name.strip()).removesuffix(".md")
            relative=bool(requested.startswith("./") or requested.startswith("../"))
            target=(posixpath.normpath(posixpath.join(posixpath.dirname(old_source),requested)) if relative
                    else requested.strip("/"))+".md"
            canonical=changes.get(target)
            if not canonical and "/" not in requested and old_stems[requested.casefold()]==1:
                canonical=next((new for old,new in changes.items() if Path(old).stem.casefold()==requested.casefold()),None)
            if not canonical:return match[0]
            rendered=canonical.removesuffix(".md")
            if relative:
                rendered=posixpath.relpath(rendered,posixpath.dirname(new_source) or ".")
                if not rendered.startswith("."):rendered="./"+rendered
            elif name.startswith("/"):rendered="/"+rendered
            if name.strip().endswith(".md"):rendered+=".md"
            return match["open"]+rendered+(hash_sign+heading if hash_sign else "")+(separator+alias if separator else "")+"]]"

        def markdown(match):
            try:target=urlsplit(match["path"])
            except ValueError:return match[0]
            if target.scheme or target.netloc or not target.path or target.path.startswith("/"):return match[0]
            parent=posixpath.dirname(old_source)
            path=posixpath.normpath(posixpath.join(parent,unquote(target.path)))
            next_path=changes.get(path,path)
            if path==next_path and old_source==new_source:return match[0]
            if next_path.startswith("../") or path.startswith("../"):return match[0]
            updated=posixpath.relpath(next_path,posixpath.dirname(new_source) or ".")
            return match["open"]+quote(updated,safe="/-._~")+(("?"+target.query) if target.query else "")+(("#"+target.fragment) if target.fragment else "")+")"

        chunks=CODE.split(line)
        for index in range(0,len(chunks),2):
            chunks[index]=LINK.sub(markdown,WIKI.sub(wiki,chunks[index]))
        output.append("".join(chunks))
    return "".join(output)


def update_vault_links(root,notes,changes,write):
    files=list(notes())
    new_to_old={new:old for old,new in changes.items()}
    old_stems=Counter(Path(new_to_old.get(path.relative_to(root).as_posix(),path.name)).stem.casefold() for path in files)
    changed=[]
    for path in files:
        try:
            if path.stat().st_size>8*1024*1024:continue
            current=path.read_text(encoding="utf-8")
        except FileNotFoundError:
            continue
        relative=path.relative_to(root).as_posix()
        next_text=rewrite(current,new_to_old.get(relative,relative),relative,changes,old_stems)
        if next_text!=current:
            if path.read_text(encoding="utf-8")!=current:
                raise ValueError("A linked note changed during the rename. Reopen it before updating its links.")
            write(path,next_text);changed.append(relative)
    return changed
