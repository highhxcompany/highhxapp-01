"""Shared rooms, durable CRDT history, presence, and backend authorization."""

from base64 import b64encode
from hashlib import sha256
import secrets
from time import time
from uuid import uuid4

from highhxapp.collaboration_crdt import CollaborativeText
from highhxapp.local_database import LocalDatabase
from highhxapp.storage import NOTE_WRITES, note_path, split_meta, join_meta, write_atomic, snapshot

SCHEMA=((
    "CREATE TABLE rooms (id TEXT PRIMARY KEY, title TEXT NOT NULL, path TEXT NOT NULL, file_digest TEXT NOT NULL, head INTEGER NOT NULL, markdown TEXT NOT NULL)",
    "CREATE TABLE revisions (room TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE, number INTEGER NOT NULL, state BLOB NOT NULL, PRIMARY KEY(room,number))",
    "CREATE TABLE members (id TEXT PRIMARY KEY, room TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE, name TEXT NOT NULL, role TEXT NOT NULL, token TEXT UNIQUE NOT NULL, cursor INTEGER NOT NULL DEFAULT 0, selection INTEGER NOT NULL DEFAULT 0, seen REAL NOT NULL DEFAULT 0)",
    "CREATE TABLE invitations (key TEXT PRIMARY KEY, room TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE, role TEXT NOT NULL, expiry INTEGER NOT NULL)",
    "CREATE TABLE mutations (room TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE, actor TEXT NOT NULL, key TEXT NOT NULL, time REAL NOT NULL, PRIMARY KEY(room,actor,key))",
    "CREATE TABLE comments (id INTEGER PRIMARY KEY, room TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE, actor TEXT NOT NULL, body TEXT NOT NULL, position INTEGER NOT NULL, time REAL NOT NULL)",
    "CREATE TABLE reviews (id INTEGER PRIMARY KEY, room TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE, actor TEXT NOT NULL, revision INTEGER NOT NULL, decision TEXT NOT NULL, body TEXT NOT NULL, time REAL NOT NULL)",
    "CREATE TABLE activity (id INTEGER PRIMARY KEY, room TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE, actor TEXT NOT NULL, action TEXT NOT NULL, time REAL NOT NULL)",
),(
    "CREATE TABLE spaces (id TEXT PRIMARY KEY, title TEXT NOT NULL)",
    "ALTER TABLE rooms ADD COLUMN space TEXT REFERENCES spaces(id)",
    "INSERT INTO spaces SELECT id,title FROM rooms",
    "UPDATE rooms SET space=id WHERE space IS NULL",
    "ALTER TABLE invitations ADD COLUMN scope TEXT NOT NULL DEFAULT 'room'",
    "ALTER TABLE members ADD COLUMN scope TEXT NOT NULL DEFAULT 'room'",
    "ALTER TABLE members ADD COLUMN active_room TEXT NOT NULL DEFAULT ''",
    "CREATE INDEX rooms_space ON rooms(space,title)",
),(
    "CREATE TABLE room_files (id TEXT PRIMARY KEY, room TEXT NOT NULL REFERENCES rooms(id) ON DELETE CASCADE, name TEXT NOT NULL, body BLOB NOT NULL)",
    "CREATE INDEX room_files_room ON room_files(room,name)",
))
ROLES={"admin","editor","commenter","viewer"}
EDITORS={"owner","admin","editor"}
COMMENTERS=EDITORS|{"commenter"}
ADMINS={"owner","admin"}


def digest(token):
    return sha256(token.encode()).hexdigest()


def short(value, length, label, allow_empty=False):
    if not isinstance(value,str) or len(value)>length or (not allow_empty and not value.strip()):
        raise ValueError("Invalid "+label+".")
    return value.strip()


class CollaborationStore:
    def __init__(self, root):
        self.db=LocalDatabase(root/".highhx-collaboration.sqlite3",SCHEMA)
        self.crdt=CollaborativeText()

    def create(self, db, data, remote=False):
        title=short(data["title"],150,"room title")
        path="" if remote else data.get("path","")
        body,file_digest=("" if remote else data.get("body", "")), ""
        if path:
            file=note_path(path)
            if file.stat().st_size>600000:raise ValueError("The selected note exceeds the shared document limit.")
            original=file.read_text(encoding="utf-8")
            body,_=split_meta(original)
            file_digest=digest(original)
        state=self.crdt.initial(body)
        room=uuid4().hex
        space=data.get("space")
        if space:
            if not db.execute("SELECT 1 FROM spaces WHERE id=?",(space,)).fetchone():
                raise ValueError("This shared workspace is unavailable.")
        else:
            space=uuid4().hex
            label=short(data.get("workspace") or title,150,"workspace name")
            db.execute("INSERT INTO spaces VALUES (?,?)",(space,label))
        db.execute("INSERT INTO rooms (id,title,path,file_digest,head,markdown,space) VALUES (?,?,?,?,1,?,?)",
                   (room,title,path,file_digest,body,space))
        db.execute("INSERT INTO revisions VALUES (?,1,?)",(room,state))
        if not remote:
            for name, body in data.get("attachments", []):
                db.execute("INSERT INTO room_files VALUES (?,?,?,?)", (uuid4().hex, room, name, body))
        self.log(db,room,"Workspace owner","created room")
        return {"id":room,"title":title,"space":space}

    @staticmethod
    def log(db,room,actor,action):
        db.execute("INSERT INTO activity(room,actor,action,time) VALUES (?,?,?,?)",(room,actor,action,time()))

    def enter(self,db,data):
        invitation=short(data["invitation"],120,"invitation")
        row=db.execute("SELECT room,role,expiry,scope FROM invitations WHERE key=?",(digest(invitation),)).fetchone()
        if not row or row["expiry"]<=time():
            raise ValueError("This invitation is invalid, expired, or already used.")
        name=short(data["name"],80,"display name")
        if db.execute("SELECT COUNT(*) FROM members WHERE room=?",(row["room"],)).fetchone()[0]>=60:
            raise ValueError("This room has reached its member limit.")
        key=secrets.token_urlsafe(32)
        user=uuid4().hex
        db.execute("INSERT INTO members(id,room,name,role,token,scope) VALUES (?,?,?,?,?,?)",(user,row["room"],name,row["role"],digest(key),row["scope"]))
        db.execute("DELETE FROM invitations WHERE key=?",(digest(invitation),))
        self.log(db,row["room"],name,"joined as "+row["role"])
        return {"room":row["room"],"token":key,"name":name,"role":row["role"],"user":user}

    @staticmethod
    def identity(db,room,owner,token):
        if owner:return {"role":"owner","name":"Workspace owner","id":"owner","scope":"workspace"}
        if not isinstance(token,str) or not 32<=len(token)<=120:
            raise ValueError("Join this collaboration room first.")
        row=db.execute("SELECT m.id,m.name,m.role,m.scope FROM members m JOIN rooms course ON course.id=m.room "
                       "JOIN rooms target ON target.id=? WHERE m.token=? AND "
                       "(m.room=target.id OR (m.scope='workspace' AND course.space=target.space))",(room,digest(token))).fetchone()
        if not row:raise ValueError("This collaboration session is unavailable or was revoked.")
        return dict(row)

    def state(self,db,room,actor,data):
        position=data.get("cursor")
        if type(position) is int and actor["id"]!="owner":
            selected=data.get("selection",position)
            db.execute("UPDATE members SET cursor=?,selection=?,seen=?,active_room=? WHERE id=?",
                       (min(len(room["markdown"]),max(0,position)),min(len(room["markdown"]),max(0,selected)) if type(selected) is int else 0,time(),room["id"],actor["id"]))
        elif actor["id"]!="owner":
            db.execute("UPDATE members SET seen=?,active_room=? WHERE id=?",(time(),room["id"],actor["id"]))
        active=[dict(item) for item in db.execute("SELECT id,name,role,cursor,selection FROM members WHERE active_room=? AND seen>? ORDER BY name",
                                                (room["id"],time()-8))]
        data_out={"id":room["id"],"title":room["title"],"head":room["head"],"role":actor["role"],"user":actor["id"],
                  "presence":active,"scope":actor["scope"],"space":room["space"],
                  "comments":[dict(row) for row in db.execute("SELECT * FROM comments WHERE room=? ORDER BY id DESC LIMIT 100",(room["id"],))],
                  "reviews":[dict(row) for row in db.execute("SELECT * FROM reviews WHERE room=? ORDER BY id DESC LIMIT 100",(room["id"],))],
                  "activity":[dict(row) for row in db.execute("SELECT actor,action,time FROM activity WHERE room=? ORDER BY id DESC LIMIT 80",(room["id"],))]}
        data_out["files"] = [dict(item) for item in db.execute(
            "SELECT id,name,length(body) AS size FROM room_files WHERE room=? ORDER BY name", (room["id"],))]
        if data.get("after")!=room["head"]:data_out["markdown"]=room["markdown"]
        if actor["role"] in ADMINS:
            data_out["members"]=[dict(row) for row in db.execute(
                "SELECT m.id,m.name,m.role,m.scope FROM members m JOIN rooms source ON source.id=m.room "
                "WHERE (m.room=? AND m.scope='room') OR (m.scope='workspace' AND source.space=? AND ?='workspace') ORDER BY name",
                (room["id"],room["space"],actor["scope"]))]
        if actor["role"]=="owner":data_out["source"]=room["path"]
        return data_out

    def edit(self,db,room,actor,data):
        if actor["role"] not in EDITORS:raise ValueError("Your room role cannot edit this document.")
        key=short(data["key"],80,"edit identifier")
        fields=(room["id"],actor["id"],key)
        if db.execute("SELECT 1 FROM mutations WHERE room=? AND actor=? AND key=?",fields).fetchone():
            return self.state(db,room,actor,{})
        base=data.get("base")
        if type(base) is not int or base>room["head"]:
            raise ValueError("Edit base revision is invalid.")
        prior=db.execute("SELECT state FROM revisions WHERE room=? AND number=?",(room["id"],base)).fetchone()
        if not prior:raise ValueError("This offline base expired. Keep a copy of your draft, then reopen the room.")
        head=db.execute("SELECT state FROM revisions WHERE room=? AND number=?",(room["id"],room["head"])).fetchone()
        state,markdown=self.crdt.merge(prior["state"],head["state"],data["markdown"])
        db.execute("INSERT INTO mutations VALUES (?,?,?,?)",(*fields,time()))
        if state!=head["state"]:
            number=room["head"]+1
            db.execute("INSERT INTO revisions VALUES (?,?,?)",(room["id"],number,state))
            db.execute("UPDATE rooms SET head=?,markdown=? WHERE id=?",(number,markdown,room["id"]))
            db.execute("DELETE FROM revisions WHERE room=? AND number<?",(room["id"],number-96))
            db.execute("DELETE FROM mutations WHERE room=? AND time<?",(room["id"],time()-30*86400))
            if base!=room["head"]:self.log(db,room["id"],actor["name"],"merged concurrent edits")
            room={**dict(room),"head":number,"markdown":markdown}
        return self.state(db,room,actor,{})

    def action(self, data, owner=False, token=""):
        action=data.get("action")
        with NOTE_WRITES, self.db.transaction() as db:
            if action=="list" and owner:
                return [dict(row) for row in db.execute("SELECT rooms.id,rooms.title,rooms.head,path,space,spaces.title AS workspace FROM rooms JOIN spaces ON rooms.space=spaces.id ORDER BY spaces.title,rooms.title LIMIT 300")]
            if action=="create" and owner:return self.create(db,data)
            if action=="join" and not owner:return self.enter(db,data)
            key=short(data.get("room"),40,"room identifier")
            actor=self.identity(db,key,owner,token)
            room=db.execute("SELECT * FROM rooms WHERE id=?",(key,)).fetchone()
            if not room:raise ValueError("This collaboration room is unavailable.")
            role,name=actor["role"],actor["name"]
            if action=="documents":
                if actor["scope"]!="workspace":return [{"id":key,"title":room["title"]}]
                return [dict(row) for row in db.execute("SELECT id,title FROM rooms WHERE space=? ORDER BY title LIMIT 300",(room["space"],))]
            if action=="new_document" and role in ADMINS and actor["scope"]=="workspace":
                return self.create(db,{"title":data["title"],"space":room["space"]},remote=not owner)
            if action=="state":return self.state(db,room,actor,data)
            if action=="download_file":
                file = db.execute("SELECT name,body FROM room_files WHERE room=? AND id=?", (key, data["file"])).fetchone()
                if not file:
                    raise ValueError("This file is unavailable in the current room.")
                return {"name":file["name"],"data":b64encode(file["body"]).decode("ascii")}
            if action=="edit":return self.edit(db,room,actor,data)
            if action=="invite" and role in ADMINS:
                invited=data.get("role")
                if invited not in ROLES or (invited=="admin" and not owner):
                    raise ValueError("Your role cannot issue that invitation.")
                scope=data.get("scope","room")
                if scope not in ("room","workspace") or scope=="workspace" and actor["scope"]!="workspace":
                    raise ValueError("Your role cannot invite a member to this workspace.")
                code=secrets.token_urlsafe(32)
                db.execute("DELETE FROM invitations WHERE expiry<?",(time(),))
                if db.execute("SELECT COUNT(*) FROM invitations WHERE room=?",(key,)).fetchone()[0]>=40:
                    raise ValueError("This room has too many outstanding invitations.")
                db.execute("INSERT INTO invitations (key,room,role,expiry,scope) VALUES (?,?,?,?,?)",(digest(code),key,invited,int(time()+86400),scope))
                self.log(db,key,name,"invited "+invited)
                return {"invitation":code}
            if action=="member" and role in ADMINS:
                member=db.execute("SELECT m.id,m.role,m.name FROM members m JOIN rooms source ON source.id=m.room "
                                  "WHERE m.id=? AND ((m.room=? AND m.scope='room') OR (source.space=? AND m.scope='workspace' AND ?='workspace'))",
                                  (data["user"],key,room["space"],actor["scope"])).fetchone()
                desired=data.get("role")
                if not member or not owner and (member["role"]=="admin" or desired=="admin"):
                    raise ValueError("Your role cannot change that member.")
                if desired=="revoke":
                    db.execute("DELETE FROM members WHERE id=?",(member["id"],))
                elif desired in ROLES:
                    db.execute("UPDATE members SET role=? WHERE id=?",(desired,member["id"]))
                else:raise ValueError("Invalid collaboration role.")
                self.log(db,key,name,desired+" "+member["name"])
                return {"ok":True}
            if action=="comment" and role in COMMENTERS:
                body=short(data["body"],5000,"comment")
                point=int(data.get("position",0))
                db.execute("INSERT INTO comments(room,actor,body,position,time) VALUES (?,?,?,?,?)",
                           (key,name,body,max(0,min(len(room["markdown"]),point)),time()))
                self.log(db,key,name,"commented")
                return {"ok":True}
            if action=="review":
                decision=data["decision"]
                if decision not in ("requested","approved","changes requested") or role not in (EDITORS if decision=="requested" else ADMINS):
                    raise ValueError("Your role cannot record this review action.")
                if data.get("base")!=room["head"]:raise ValueError("Review the current revision before recording a decision.")
                db.execute("INSERT INTO reviews(room,actor,revision,decision,body,time) VALUES (?,?,?,?,?,?)",
                           (key,name,room["head"],decision,short(data.get("body",""),5000,"review details",True),time()))
                self.log(db,key,name,decision+" review for revision "+str(room["head"]))
                return {"ok":True}
            if action=="publish" and owner:
                if not room["path"]:raise ValueError("This room has no linked Markdown file.")
                file=note_path(room["path"]);current=file.read_text(encoding="utf-8")
                if digest(current)!=room["file_digest"]:raise ValueError("The vault file changed. Export shared Markdown and reconcile it manually.")
                _,metadata=split_meta(current)
                updated=join_meta(room["markdown"],metadata,original=current)
                snapshot(file,current);write_atomic(file,updated)
                db.execute("UPDATE rooms SET file_digest=? WHERE id=?",(digest(updated),key))
                self.log(db,key,name,"published Markdown to the local vault")
                return {"ok":True}
        raise ValueError("Your collaboration role cannot perform this action.")
