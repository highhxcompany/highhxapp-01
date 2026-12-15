"""Advanced local Git operations composed with the application's Git runner."""

from hashlib import sha256
from pathlib import Path
import re
from os.path import abspath

from .storage import write_atomic


def status_records(output):
    records = iter(output.split("\0"))
    header = next(records, "")
    if not header.startswith("## "):
        records = iter(output.split("\0"))
        header = ""
    files = []
    for record in records:
        if len(record) < 4:
            continue
        staged, worktree, filename = record[0], record[1], record[3:]
        if staged in "RC" or worktree in "RC":
            next(records, "")  # The second record stores the former path.
        files.append({"p": filename, "x": staged, "y": worktree})
    return header, files


class GitWorkspace:
    def __init__(self,root,run,friendly):
        self.root=Path(root).resolve()
        self.run=run
        self.friendly=friendly

    def checked(self,args,*,timeout=30):
        code,out,err=self.run(self.root,args,timeout)
        if code:
            raise ValueError(self.friendly(err or out or "Git did not complete the operation."))
        return out

    def file(self,raw,*,allow_link=False):
        if not isinstance(raw,str) or not raw or len(raw)>2048 or "\x00" in raw:
            raise ValueError("Choose a Git file.")
        path=Path(raw)
        candidate=Path(abspath(self.root/path))
        if candidate.parent.resolve()!=candidate.parent or candidate.is_symlink() and not allow_link:
            raise ValueError("Git editing does not follow symbolic links.")
        try:relative=candidate.relative_to(self.root)
        except ValueError as error:
            raise ValueError("Choose a file inside this repository.") from error
        if not relative.parts or ".git" in relative.parts:
            raise ValueError("Choose a working-tree file.")
        return relative.as_posix()

    def revision(self,name):
        if not isinstance(name,str) or not name or len(name)>200 or name.startswith("-") or re.search(r"\s|[\x00-\x1f]",name):
            raise ValueError("Enter an existing branch, tag, or commit.")
        return self.checked(["rev-parse","--verify","--end-of-options",name+"^{commit}"]).strip()

    @staticmethod
    def confirm(data):
        if data.get("confirmed") is not True:
            raise ValueError("Confirm this Git operation first.")

    def clean(self):
        if self.checked(["status","--porcelain=v1","-uall"]).strip():
            raise ValueError("Commit or stash working changes before starting this operation.")

    def _file_data(self,relative):
        path=self.root/relative
        if not path.exists():
            return None,""
        if path.is_symlink() or not path.is_file():
            raise ValueError("Choose a regular Git file.")
        with path.open("rb") as stream:body=stream.read(1024*1024+1)
        if len(body)>1024*1024 or b"\0" in body:
            raise ValueError("The comparison editor supports text files up to 1 MiB.")
        return sha256(body).hexdigest(),body.decode("utf-8")

    def _revision_text(self,args,*,missing=False):
        code,out,err=self.run(self.root,args,30)
        if code:
            if missing and any(text in err.lower() for text in ("does not exist","exists on disk, but not","bad revision","not at stage","invalid object name")):
                return ""
            raise ValueError(self.friendly(err or out))
        if len(out.encode("utf-8"))>1024*1024 or "\0" in out:
            raise ValueError("The comparison editor supports text files up to 1 MiB.")
        return out

    def _conflicts(self):
        return self.checked(["diff","--name-only","--diff-filter=U","-z"]).split("\0")[:-1]

    def _edit_conflict(self,data,save=False):
        relative=self.file(data.get("path"))
        if relative not in self._conflicts():
            raise ValueError("This file has no unresolved Git conflict.")
        revision,current=self._file_data(relative)
        if not save:
            return {"path":relative,"revision":revision,"current":current,
                    "base":self._revision_text(["show",":1:"+relative],missing=True),
                    "ours":self._revision_text(["show",":2:"+relative],missing=True),
                    "theirs":self._revision_text(["show",":3:"+relative],missing=True)}
        if revision!=data.get("revision"):
            raise ValueError("The working-tree file changed. Reopen the conflict before saving.")
        text=data.get("text")
        if not isinstance(text,str) or len(text.encode("utf-8"))>1024*1024 or "\0" in text:
            raise ValueError("Enter a UTF-8 text resolution up to 1 MiB.")
        if data.get("stage") and re.search(r"(?m)^(?:<{7}|={7}|>{7})(?: |$)",text):
            raise ValueError("Remove the conflict markers before staging.")
        target=self.root/relative
        if not target.parent.is_dir():
            raise ValueError("The file’s original directory is missing.")
        write_atomic(target,text)
        if data.get("stage"):
            self.checked(["--literal-pathspecs","add","--",relative])
        return {"ok":True}

    def action(self,data):
        operation=data.get("action")
        if operation=="graph":
            return {"graph":self.checked(["log","--graph","--all","--decorate","--oneline","--date-order","--no-color","-n","150"])}
        if operation=="compare":
            left=self.revision(data.get("left"));right=self.revision(data.get("right"))
            return {"summary":self.checked(["diff","--stat",left,right])[:30000],
                    "changes":self.checked(["diff","--name-status",left,right])[:50000],
                    "commits":self.checked(["log","--left-right","--oneline","-n","150",left+"..."+right])[:80000]}
        if operation=="history":
            relative=self.file(data.get("path"))
            raw=self.checked(["--literal-pathspecs","log","--follow","-n","120",
                "--pretty=format:%H%x1f%an%x1f%aI%x1f%s","--",relative])
            return {"items":[line.split("\x1f",3) for line in raw.splitlines() if line]}
        if operation=="blame":
            relative=self.file(data.get("path"))
            self._file_data(relative)
            raw=self.checked(["blame","--line-porcelain","--",relative])
            lines=[];record={}
            for line in raw.split("\n"):
                if line.startswith("\t"):
                    lines.append({**record,"text":line[1:]})
                    if len(lines)>=1500:break
                elif re.fullmatch(r"[0-9a-f]{40,64} \d+ \d+(?: \d+)?",line):
                    fields=line.split()
                    record={"commit":fields[0],"line":int(fields[2])}
                elif line.startswith(("author ","summary ")):
                    key,_,value=line.partition(" ");record[key]=value
            return {"lines":lines}
        if operation=="pair":
            relative=self.file(data.get("path"))
            source=data.get("commit")
            if source:
                key=self.revision(source)
                before=self._revision_text(["show",key+"^:"+relative],missing=True)
                after=self._revision_text(["show",key+":"+relative],missing=True)
            elif data.get("staged"):
                before=self._revision_text(["show","HEAD:"+relative],missing=True)
                after=self._revision_text(["show",":"+relative],missing=True)
            else:
                before=self._revision_text(["show",":"+relative],missing=True)
                _,after=self._file_data(relative)
            return {"before":before,"after":after}
        if operation=="conflicts":
            return {"paths":self._conflicts()}
        if operation in ("conflict","resolve"):
            return self._edit_conflict(data,operation=="resolve")
        if operation=="tags":
            out=self.checked(["for-each-ref","--count=300","--sort=-creatordate","--format=%(refname:short)%09%(objectname:short)%09%(subject)","refs/tags"])
            return {"tags":[line.split("\t",2) for line in out.splitlines() if line]}
        if operation=="tag_create":
            name=data.get("name")
            if not isinstance(name,str) or not re.fullmatch(r"[A-Za-z0-9_.][A-Za-z0-9_./-]{0,119}",name):
                raise ValueError("Enter a valid local tag name.")
            self.checked(["check-ref-format","refs/tags/"+name])
            target=self.revision(data.get("revision") or "HEAD")
            message=data.get("message","")
            if not isinstance(message,str) or len(message)>5000:raise ValueError("Invalid tag message.")
            args=["tag","-a","-m",message,"--",name,target] if message else ["tag","--",name,target]
            return {"output":self.checked(args)}
        if operation=="tag_delete":
            self.confirm(data)
            name=data.get("name")
            if not isinstance(name,str) or name.startswith("-") or not name:raise ValueError("Choose a local tag.")
            return {"output":self.checked(["tag","-d","--",name])}
        if operation in ("merge","rebase","cherry-pick"):
            self.confirm(data);self.clean()
            target=self.revision(data.get("revision"))
            args=[operation,target]
            if operation=="merge":args.insert(1,"--no-edit")
            return {"output":self.checked(args,timeout=60)}
        if operation in ("rebase_continue","rebase_abort","cherry_continue","cherry_abort","merge_abort"):
            self.confirm(data)
            name,mode=operation.split("_")
            if name=="cherry":name="cherry-pick"
            return {"output":self.checked([name,"--"+mode],timeout=60)}
        raise ValueError("Unknown Git operation.")
