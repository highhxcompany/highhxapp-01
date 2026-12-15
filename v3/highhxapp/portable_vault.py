"""Obsidian-compatible Markdown vault archives."""

from base64 import b64decode
from io import BytesIO
from pathlib import Path
import os
import re
import shutil
import tempfile
from urllib.parse import quote, unquote
from zipfile import ZipFile, ZIP_DEFLATED

from highhxapp.markdown_metadata import make_yaml, split_yaml
from highhxapp.storage import split_meta, write_atomic
from highhxapp.vault_backup import VaultBackup

MAX_ARCHIVE=18*1024*1024
MAX_CONTENT=160*1024*1024
MARKDOWN=(".md",".markdown")
LINK=re.compile(r'(?P<image>!?\[(?P<label>[^\]]*)\])\((?P<url>[^\r\n ]+?)\)|(?P<wiki>!?\[\[(?P<target>[^\]\r\n]+)\]\])')
ALLOWED={".png",".jpg",".jpeg",".gif",".webp",".svg",".pdf",".mp4",".mov",".webm",".mp3",".m4a",".wav",".csv",".txt",".xlsx",".docx",".json",".canvas"}


class PortableVault:
    def __init__(self,root):
        self.root=root.resolve()

    def export(self,destination):
        with ZipFile(destination,"w",ZIP_DEFLATED,allowZip64=True) as archive:
            for folder,dirs,names in os.walk(self.root):
                base=Path(folder)
                dirs[:]=[name for name in dirs if not name.startswith(".") and not (base/name).is_symlink()]
                for name in names:
                    path=base/name
                    relative=path.relative_to(self.root)
                    if name.startswith(".") or path.is_symlink() or not path.is_file():continue
                    if path.suffix.lower() in MARKDOWN and relative.parts[0]!="_assets":
                        raw=path.read_text(encoding="utf-8")
                        body,properties=split_meta(raw)
                        _,_,yaml_header=split_yaml(raw)
                        if yaml_header:
                            archive.writestr(relative.as_posix(),yaml_header+body)
                        elif properties:
                            try:clean=make_yaml(body,properties)
                            except ImportError:raise ValueError("Install PyYAML to export note properties as Obsidian frontmatter.") from None
                            archive.writestr(relative.as_posix(),clean)
                        else:archive.write(path,relative.as_posix())
                    elif path.suffix.lower() in ALLOWED:
                        archive.write(path,relative.as_posix())

    def import_archive(self,name,encoded):
        if not isinstance(name,str) or not re.fullmatch(r"[\w][\w .-]{0,80}",name) or name in (".",".."):
            raise ValueError("Enter a new visible folder name for the imported vault.")
        destination=self.root/name
        if destination.exists():raise ValueError("Choose a new folder to preserve existing vault contents.")
        raw=b64decode(encoded,validate=True)
        if len(raw)>MAX_ARCHIVE:raise ValueError("Vault ZIP files are limited to 18 MiB.")
        assets=self.root/"_assets";created=[]
        if assets.is_symlink():raise ValueError("The vault attachment folder must not be a symbolic link.")
        assets.mkdir(exist_ok=True)
        try:
            with tempfile.TemporaryDirectory(dir=self.root,prefix=".highhx-obsidian-") as stage:
                temporary=Path(stage);seen=set();attachments={};notes=[];expanded=0
                with ZipFile(BytesIO(raw)) as archive:
                    entries=archive.infolist()
                    if len(entries)>5000:raise ValueError("Import at most 5,000 entries.")
                    for entry in entries:
                        relative=VaultBackup.member(entry)
                        if entry.is_dir() or any(piece.startswith(".") or piece=="__MACOSX" for piece in relative.parts):continue
                        if relative.suffix.lower() not in ALLOWED.union(MARKDOWN):continue
                        normalized=relative.as_posix().casefold()
                        if normalized in seen:raise ValueError("The vault contains duplicate filenames.")
                        seen.add(normalized);expanded+=entry.file_size
                        if expanded>MAX_CONTENT or entry.file_size>48*1024*1024:raise ValueError("The expanded import exceeds the size limit.")
                        target=temporary.joinpath(*relative.parts)
                        target.parent.mkdir(parents=True,exist_ok=True)
                        with archive.open(entry) as source,target.open("xb") as output:
                            shutil.copyfileobj(source,output,1024*1024)
                        if relative.suffix.lower() in MARKDOWN:
                            notes.append(target)
                        elif relative.suffix.lower()!=".canvas":
                            clean=re.sub(r"[^\w.-]+","_",relative.stem).strip("._")[:80] or "attachment"
                            suffix=relative.suffix.lower()
                            with tempfile.NamedTemporaryFile(dir=assets,prefix=".obsidian-import-",delete=False) as staged:
                                file=Path(staged.name)
                            try:
                                shutil.copyfile(target,file)
                                index=1
                                while True:
                                    final=assets/(clean+(f"-{index}" if index>1 else "")+suffix)
                                    try:os.link(file,final);break
                                    except FileExistsError:index+=1
                                attachments[relative.as_posix()]=final.name;created.append(final)
                            finally:file.unlink(missing_ok=True)
                if not notes and not seen:raise ValueError("No supported vault documents were found.")
                by_name={}
                for full,asset in attachments.items():
                    basename=Path(full).name
                    by_name[basename]=None if basename in by_name else asset
                for note in notes:
                    relative=note.relative_to(temporary)
                    content=note.read_text(encoding="utf-8")
                    depth=len(relative.parts)
                    def links(match):
                        if match["target"]:
                            reference=match["target"].split("|",1)[0]
                        else:reference=match["url"].split("#",1)[0]
                        if reference.startswith(("http://","https://","mailto:","#")):return match[0]
                        decoded=unquote(reference)
                        local=Path(os.path.normpath(relative.parent/decoded)).as_posix()
                        attachment=attachments.get(local) or attachments.get(decoded) or by_name.get(Path(decoded).name)
                        if not attachment:return match[0]
                        prefix=("!" if match[0].startswith("!") else "")+"["+(match["label"] or "")+"]"
                        return prefix+"("+"../"*depth+"_assets/"+quote(attachment)+")"
                    write_atomic(note,LINK.sub(links,content))
                if destination.exists():raise ValueError("The destination folder was created by another operation.")
                os.rename(temporary,destination)
                return {"folder":name,"notes":len(notes),"attachments":len(created)}
        except BaseException:
            for path in created:path.unlink(missing_ok=True)
            raise
