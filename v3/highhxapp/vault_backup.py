"""Private streaming vault snapshots and validated, non-destructive restoration."""

from datetime import datetime
import os
from pathlib import Path, PurePosixPath
import shutil
import stat
from tempfile import NamedTemporaryFile, mkdtemp
from threading import Lock
from zipfile import ZIP_DEFLATED, BadZipFile, ZipFile

from highhxapp.sqlite_backup import APPLICATION_DATABASES, archive_sqlite, is_database_sidecar

LIMIT_FILE=2*1024*1024*1024
LIMIT_RESTORE=20*1024*1024*1024


class VaultBackup:
    lock=Lock()

    def __init__(self,root,directory,excluded):
        self.root,self.directory,self.excluded=root.resolve(),directory,excluded

    def create(self,reason,checkpoint=None):
        if self.directory.is_symlink():raise ValueError("Backup destination must be a local directory.")
        self.directory.mkdir(parents=True,mode=0o700,exist_ok=True)
        stamp=datetime.now().strftime("%Y%m%d-%H%M%S-%f")
        name=f"jot-{stamp}-{reason}.zip"
        count, skipped = 0, []
        with self.lock, NamedTemporaryFile(dir=self.directory,prefix=".highhx-backup-",delete=False) as staging:
            tmp=Path(staging.name)
            try:
                staging.close()
                with ZipFile(tmp,"w",ZIP_DEFLATED,allowZip64=True) as archive:
                    for parent,dirs,files in os.walk(self.root):
                        dirs[:]=[d for d in dirs if d not in (".jot-profile",".git","node_modules",".highhx-db-migrations")
                                 and not (Path(parent)/d).is_symlink()
                                 and (Path(parent)/d).resolve()!=self.directory.resolve()]
                        for filename in files:
                            if checkpoint:checkpoint()
                            if filename in self.excluded or is_database_sidecar(filename):continue
                            path=Path(parent)/filename;relative=path.relative_to(self.root).as_posix()
                            if path.is_symlink() or not path.is_file() or path.stat().st_size>LIMIT_FILE:
                                if len(skipped)<40:skipped.append(relative)
                                continue
                            try:
                                if path.parent==self.root and filename in APPLICATION_DATABASES:
                                    archive_sqlite(archive,path,relative)
                                else:archive.write(path,relative)
                                count+=1
                            except FileNotFoundError:
                                if len(skipped)<40:skipped.append(relative)
                with tmp.open("rb") as stream:os.fsync(stream.fileno())
                if checkpoint:checkpoint()
                target=self.directory/name
                os.replace(tmp,target)
                for kind in ("manual","daily","before-update"):
                    previous=sorted(self.directory.glob("jot-*-"+kind+".zip"))
                    for old in previous[:-8]:old.unlink(missing_ok=True)
                return {"name":name,"files":count,"size":target.stat().st_size,"skipped":skipped}
            finally:tmp.unlink(missing_ok=True)

    @staticmethod
    def member(entry):
        name=entry.filename
        rel=PurePosixPath(name)
        mode=entry.external_attr>>16
        kind=stat.S_IFMT(mode)
        if (not name or "\\" in name or "\0" in name or len(name)>2500 or rel.is_absolute()
                or not rel.parts or any(x in (".","..") or ":" in x for x in rel.parts)
                or kind not in (0,stat.S_IFREG,stat.S_IFDIR)):
            raise ValueError("The backup contains an unsafe or unsupported archive entry.")
        return rel

    def restore(self, filename):
        if filename!=Path(filename).name or not filename.startswith("jot-") or not filename.endswith(".zip"):
            raise ValueError("Choose an existing HIGHHXAPP backup.")
        source=self.directory/filename
        if source.is_symlink() or not source.is_file():raise ValueError("That backup is unavailable.")
        stamp=datetime.now().strftime("%Y%m%d-%H%M%S")
        destination=Path(mkdtemp(prefix="highhxapp restored "+stamp+"-",dir=self.root.parent))
        try:
            with ZipFile(source) as archive:
                items=archive.infolist()
                if len(items)>150000 or sum(entry.file_size for entry in items)>LIMIT_RESTORE:
                    raise ValueError("The backup exceeds the restore size limit.")
                seen=set()
                for entry in items:
                    relative=self.member(entry)
                    normalized=str(relative).casefold()
                    if normalized in seen or entry.file_size>LIMIT_FILE:
                        raise ValueError("The backup contains duplicate names or an oversized entry.")
                    seen.add(normalized)
                    target=destination.joinpath(*relative.parts)
                    if entry.is_dir():
                        target.mkdir(parents=True,mode=0o700,exist_ok=True)
                        continue
                    target.parent.mkdir(parents=True,mode=0o700,exist_ok=True)
                    fd=os.open(target,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
                    with os.fdopen(fd,"wb") as output,archive.open(entry) as stream:
                        shutil.copyfileobj(stream,output,1024*1024)
        except BaseException:
            shutil.rmtree(destination)
            raise
        return {"dir":str(destination)}
