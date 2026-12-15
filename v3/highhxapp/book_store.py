"""Book projects reference vault Markdown instead of duplicating source notes."""

from pathlib import Path
import re
from uuid import uuid4
from urllib.parse import urlsplit, unquote

from .local_database import LocalDatabase
from .finance_store import finance_text
from .storage import split_meta


SCHEMA = (
    """CREATE TABLE books (id TEXT PRIMARY KEY,title TEXT NOT NULL,author TEXT NOT NULL,
        language TEXT NOT NULL,description TEXT NOT NULL,cover TEXT NOT NULL,
        style TEXT NOT NULL, bibliography TEXT NOT NULL, revision INTEGER NOT NULL)""",
    """CREATE TABLE chapters (
        book TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
        position INTEGER NOT NULL, source TEXT NOT NULL, title TEXT NOT NULL,
        PRIMARY KEY(book,position))""",
)
STYLES = {"classic", "modern", "large"}
IMAGES = {".png":"image/png",".jpg":"image/jpeg",".jpeg":"image/jpeg",".gif":"image/gif",".webp":"image/webp"}


class BookStore:
    def __init__(self,root: Path):
        self.root=root.resolve()
        self.db=LocalDatabase(root/".highhx-books.sqlite3",(SCHEMA,))

    def _path(self, relative):
        value=Path(relative)
        if not value.parts or value.is_absolute() or any(part.startswith(".") for part in value.parts):
            raise ValueError("Choose a visible file inside the vault.")
        target=self.root/value
        if target.resolve()!=target or not target.is_file():
            raise ValueError("The vault document is missing or uses a symbolic link.")
        return target

    def note(self,relative):
        if not isinstance(relative,str) or not relative.lower().endswith(".md") or len(relative)>1024:
            raise ValueError("A chapter requires a vault Markdown path.")
        path=self._path(relative)
        with path.open("rb") as stream:
            data=stream.read(1024*1024+1)
        if len(data)>1024*1024:
            raise ValueError("Chapters are limited to 1 MiB of Markdown each.")
        return split_meta(data.decode("utf-8-sig"))[0]

    def image(self, source, reference):
        target=urlsplit(reference)
        if target.scheme or target.netloc or target.query or target.fragment:
            raise ValueError("Book images must be local vault files.")
        from posixpath import normpath
        relative=normpath(str(Path(source).parent/unquote(target.path)))
        path=self._path(relative)
        mime=IMAGES.get(path.suffix.lower())
        if not mime:
            raise ValueError("Use a PNG, JPEG, GIF, or WebP image.")
        with path.open("rb") as stream:
            data=stream.read(12*1024*1024+1)
        magic={"image/png":b"\x89PNG\r\n\x1a\n","image/jpeg":b"\xff\xd8\xff",
               "image/gif": b"GIF8","image/webp":b"RIFF"}
        if len(data)>12*1024*1024 or not data.startswith(magic[mime]) or mime=="image/webp" and data[8:12]!=b"WEBP":
            raise ValueError("Image is invalid or exceeds 12 MiB.")
        return path.suffix.lower(),mime,data

    @staticmethod
    def _key(value):
        if not isinstance(value,str) or not re.fullmatch(r"[a-f0-9]{32}",value):
            raise ValueError("Invalid book identifier.")
        return value

    def _book(self,connection,key):
        result=connection.execute("SELECT * FROM books WHERE id=?",(self._key(key),)).fetchone()
        if not result:
            raise ValueError("The book project no longer exists.")
        return {**dict(result),"chapters":[dict(row) for row in connection.execute(
            "SELECT source,title FROM chapters WHERE book=? ORDER BY position",(key,))]}

    def load(self,key):
        with self.db.transaction() as connection:
            return self._book(connection,key)

    def action(self,data):
        operation=data.get("action")
        with self.db.transaction() as connection:
            if operation=="list":
                return {"books":[dict(row) for row in connection.execute("SELECT id,title,author FROM books ORDER BY title")]}
            if operation=="load":
                return self._book(connection,data.get("id"))
            if operation=="delete":
                book=self._book(connection,data.get("id"))
                connection.execute("DELETE FROM books WHERE id=?",(book["id"],))
                return {"ok":True}
            if operation!="save":
                raise ValueError("Unknown book action.")
            title=finance_text(data.get("title"),200,require=True)
            author=finance_text(data.get("author",""),200)
            language=finance_text(data.get("language","en"),35,require=True)
            description=finance_text(data.get("description",""),3000)
            bibliography=finance_text(data.get("bibliography",""),30000)
            style=data.get("style","classic")
            if not re.fullmatch(r"[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*",language) or style not in STYLES:
                raise ValueError("Choose a valid language tag and typography.")
            cover=finance_text(data.get("cover",""),160)
            if cover:
                if "/" in cover or "\\" in cover:
                    raise ValueError("Choose a cover attachment.")
                self.image("cover.md","_assets/"+cover)
            chapter_data=data.get("chapters",[])
            if not isinstance(chapter_data,list) or len(chapter_data)>250:
                raise ValueError("A book supports up to 250 chapters.")
            chapters=[]
            for chapter in chapter_data:
                if not isinstance(chapter,dict):
                    raise ValueError("A chapter needs a source and title.")
                relative=chapter.get("source")
                if not isinstance(relative,str) or not relative.lower().endswith(".md") or len(relative)>1024:
                    raise ValueError("A chapter requires a valid vault Markdown path.")
                self._path(relative)
                label=finance_text(chapter.get("title",""),200) or Path(relative).stem
                chapters.append((relative,label))
            key=data.get("id")
            values=(title,author,language,description,cover,style,bibliography)
            if key is None:
                key=uuid4().hex
                connection.execute("INSERT INTO books VALUES(?,?,?,?,?,?,?,?,1)",(key,*values))
            else:
                existing=self._book(connection,key)
                if existing["revision"]!=data.get("revision"):
                    raise ValueError("The book changed. Reopen it before saving.")
                connection.execute("UPDATE books SET title=?,author=?,language=?,description=?,cover=?,style=?,bibliography=?,revision=revision+1 WHERE id=?",
                                   (*values,key))
                connection.execute("DELETE FROM chapters WHERE book=?",(key,))
            connection.executemany("INSERT INTO chapters VALUES(?,?,?,?)",
                                   [(key,position,path,label) for position,(path,label) in enumerate(chapters)])
            return self._book(connection,key)

    def asset_names(self):
        if not self.db.path.is_file():
            return set()
        with self.db.transaction() as connection:
            return {row[0] for row in connection.execute("SELECT cover FROM books WHERE cover!=''")}
